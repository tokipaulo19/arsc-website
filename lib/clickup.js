const CALENDAR_TIMEZONE = "Australia/Brisbane";
const LIST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_PAGES_PER_LIST = 5;
const DRIVE_FOLDER_URL_PATTERN = /https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]+(?:\?[^\s"'<>)]*)?/i;
const DRIVE_ANY_URL_PATTERN = /https:\/\/drive\.google\.com\/[^\s"'<>)]+/i;
const INSTAGRAM_PERMALINK_PATTERN = /https:\/\/(?:www\.)?instagram\.com\/(?:p|reel|reels)\/[A-Za-z0-9_-]+\/?/i;

const SLOT_DEFAULTS = Object.freeze({
  "tgt-grid": { short: "TGT Grid", time: "7:00 am", sort_minutes: 420 },
  "tgt-trial-reel": { short: "TGT Trial Reel", time: "1:00 pm", sort_minutes: 780 },
  "tgt-poll": { short: "TGT Poll", time: "5:00 pm", sort_minutes: 1020 },
  "peg-grid": { short: "PEG Grid", time: "3:00 pm", sort_minutes: 900 },
  "linkedin-post": { short: "LinkedIn", time: "Morning", sort_minutes: 540 },
  "kajabi-email": { short: "Kajabi email", time: "10:00 am", sort_minutes: 600 },
});

function sanitizeHttpUrl(value) {
  if (!value || typeof value !== "string") return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function scrubSecret(message, secret) {
  let text = String(message ?? "").trim();
  if (secret) text = text.split(secret).join("[redacted]");
  return text.replace(/[\u2013\u2014]/g, "-").slice(0, 240);
}

export function parseClickupListIds(rawValue) {
  if (!rawValue) return [];
  return [...new Set(
    String(rawValue)
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => LIST_ID_PATTERN.test(entry)),
  )];
}

export function isExcludedClickupStatus(rawStatus) {
  const normalized = String(rawStatus ?? "")
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return normalized === "for review"
    || normalized === "jess - for review"
    || normalized === "jess for review"
    || /\bfor review\b/.test(normalized);
}

export function mapClickupStatus(rawStatus) {
  const normalized = String(rawStatus ?? "")
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  if (["posted", "live", "published"].includes(normalized)) {
    return { status: "posted", status_label: "Live" };
  }
  if (["approved", "ready", "approved / ready", "ready to post"].includes(normalized)) {
    return { status: "approved", status_label: "Approved" };
  }
  if (normalized === "scheduled") {
    return { status: "scheduled", status_label: "Scheduled" };
  }
  if (normalized === "editing") {
    return { status: "editing", status_label: "Editing" };
  }
  if (normalized === "filming") {
    return { status: "filming", status_label: "Filming" };
  }
  if (["not started", "to do", "todo", "backlog"].includes(normalized)) {
    return { status: "not_started", status_label: "Not started" };
  }
  return {
    status: normalized ? normalized.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") : "scheduled",
    status_label: normalized ? normalized.replace(/\b\w/g, (char) => char.toUpperCase()) : "Scheduled",
  };
}

export function toBrisbaneDateParts(dueDateValue) {
  if (dueDateValue === null || dueDateValue === undefined || dueDateValue === "") return null;
  const millis = Number(dueDateValue);
  if (!Number.isFinite(millis) || millis <= 0) return null;
  const parsed = new Date(millis);
  if (Number.isNaN(parsed.getTime())) return null;

  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: CALENDAR_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);

  const timeParts = new Intl.DateTimeFormat("en-AU", {
    timeZone: CALENDAR_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(parsed);
  const rawHour = Number(timeParts.find((part) => part.type === "hour")?.value ?? 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(timeParts.find((part) => part.type === "minute")?.value ?? 0);
  const hasExplicitTime = !(hour === 0 && minute === 0);
  const formattedTime = hasExplicitTime
    ? `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "pm" : "am"}`
    : null;

  return {
    date,
    time: formattedTime,
    sort_minutes: hasExplicitTime ? (hour * 60) + minute : null,
  };
}

function collectTaskTextCandidates(task) {
  const candidates = [];
  if (Array.isArray(task?.custom_fields)) {
    for (const field of task.custom_fields) {
      if (typeof field?.value === "string" && field.value.trim()) {
        candidates.push(field.value.trim());
      }
    }
  }
  if (typeof task?.description === "string" && task.description.trim()) {
    candidates.push(task.description);
  }
  if (typeof task?.text_content === "string" && task.text_content.trim()) {
    candidates.push(task.text_content);
  }
  if (Array.isArray(task?.attachments)) {
    for (const attachment of task.attachments) {
      if (typeof attachment?.url === "string" && attachment.url.trim()) {
        candidates.push(attachment.url.trim());
      }
    }
  }
  return candidates;
}

export function extractDriveFolderUrl(task) {
  const candidates = collectTaskTextCandidates(task);
  for (const text of candidates) {
    const folderMatch = text.match(DRIVE_FOLDER_URL_PATTERN);
    if (folderMatch) {
      const sanitized = sanitizeHttpUrl(folderMatch[0]);
      if (sanitized) return sanitized;
    }
  }
  for (const text of candidates) {
    const driveMatch = text.match(DRIVE_ANY_URL_PATTERN);
    if (driveMatch) {
      const sanitized = sanitizeHttpUrl(driveMatch[0]);
      if (sanitized) return sanitized;
    }
  }
  return null;
}

export function extractInstagramPermalink(task) {
  for (const text of collectTaskTextCandidates(task)) {
    const match = text.match(INSTAGRAM_PERMALINK_PATTERN);
    if (match) {
      const sanitized = sanitizeHttpUrl(match[0]);
      if (sanitized) return sanitized;
    }
  }
  return null;
}

export function resolveClickupSlotKey(task) {
  const tags = Array.isArray(task?.tags) ? task.tags.map((tag) => tag?.name ?? "").join(" ") : "";
  const listName = task?.list?.name ?? "";
  const folderName = task?.folder?.name ?? "";
  const customText = Array.isArray(task?.custom_fields)
    ? task.custom_fields.map((field) => `${field?.name ?? ""} ${typeof field?.value === "string" ? field.value : ""}`).join(" ")
    : "";
  const haystack = `${task?.name ?? ""} ${tags} ${listName} ${folderName} ${customText}`
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, "-");

  if (/\btrial[\s-]*reel\b/.test(haystack)) return "tgt-trial-reel";
  if (/\bpoll\b/.test(haystack)) return "tgt-poll";
  if (/\blinkedin\b/.test(haystack)) return "linkedin-post";
  if (/\bkajabi\b|\bnewsletter\b|\bbroadcast email\b|\bemail\b/.test(haystack)) return "kajabi-email";
  if (/\bpeg\b|\bperfect events\b|\bperfecteventsoz\b/.test(haystack)) return "peg-grid";
  return "tgt-grid";
}

function cleanTaskTitle(name) {
  return String(name ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function mapClickupTaskToEvent(task) {
  if (!task || typeof task !== "object" || task.archived) return null;
  const rawStatus = task.status?.status ?? task.status ?? "";
  if (isExcludedClickupStatus(rawStatus)) return null;

  const dateInfo = toBrisbaneDateParts(task.due_date);
  if (!dateInfo) return null;

  const slotKey = resolveClickupSlotKey(task);
  const slotDefaults = SLOT_DEFAULTS[slotKey] ?? SLOT_DEFAULTS["tgt-grid"];
  const { status, status_label: statusLabel } = mapClickupStatus(rawStatus);
  const title = cleanTaskTitle(task.name) || slotDefaults.short;

  return {
    id: `clickup:${String(task.id ?? `${dateInfo.date}:${slotKey}`)}`,
    date: dateInfo.date,
    slot_key: slotKey,
    label: `${slotDefaults.short}: ${statusLabel}`,
    title,
    time: dateInfo.time ?? slotDefaults.time,
    sort_minutes: dateInfo.sort_minutes ?? slotDefaults.sort_minutes,
    status,
    status_label: statusLabel,
    notes: "",
    clickup_url: sanitizeHttpUrl(task.url),
    assets_url: extractDriveFolderUrl(task),
    post_permalink: extractInstagramPermalink(task),
    source: "clickup",
  };
}

export async function fetchClickupCalendar(env, fetchImpl = fetch, options = {}) {
  const token = String(env?.CLICKUP_API_TOKEN ?? "").trim();
  const listIds = parseClickupListIds(env?.CLICKUP_CALENDAR_LIST_IDS);
  if (!token || !listIds.length) {
    return {
      source: "clickup",
      status: "not_connected",
      synced_at: null,
      events: [],
      error_message: null,
    };
  }

  const seenIds = new Set();
  const events = [];

  try {
    for (const listId of listIds) {
      for (let page = 0; page < MAX_PAGES_PER_LIST; page += 1) {
        const url = new URL(`https://api.clickup.com/api/v2/list/${encodeURIComponent(listId)}/task`);
        url.searchParams.set("include_closed", "true");
        url.searchParams.set("subtasks", "true");
        url.searchParams.set("page", String(page));

        const response = await fetchImpl(url, {
          headers: {
            authorization: token,
            accept: "application/json",
          },
        });
        if (!response.ok) {
          return {
            source: "clickup",
            status: "error",
            synced_at: null,
            events: [],
            error_message: scrubSecret(`ClickUp API returned HTTP ${response.status}.`, token),
          };
        }
        const payload = await response.json();
        const tasks = Array.isArray(payload?.tasks) ? payload.tasks : [];
        for (const task of tasks) {
          const event = mapClickupTaskToEvent(task);
          if (!event || seenIds.has(event.id)) continue;
          seenIds.add(event.id);
          events.push(event);
        }
        if (payload?.last_page === true || tasks.length === 0) break;
      }
    }

    events.sort((left, right) => (
      left.date.localeCompare(right.date)
      || left.sort_minutes - right.sort_minutes
      || left.title.localeCompare(right.title)
    ));

    return {
      source: "clickup",
      status: "ok",
      synced_at: new Date(options.now ?? Date.now()).toISOString(),
      events,
      error_message: null,
    };
  } catch (error) {
    return {
      source: "clickup",
      status: "error",
      synced_at: null,
      events: [],
      error_message: scrubSecret(error?.message || "ClickUp calendar sync failed.", token),
    };
  }
}
