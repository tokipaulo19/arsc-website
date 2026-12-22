import { jsonResponse, secureStringEqual } from "./kajabi.js";

const DEFAULT_FLOW_ID = "content20261019075359_300521";
const ACCOUNT = "givingtablebylilianasanelli";
const RETENTION_SECONDS = 120 * 86400;
const FLOW_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function isAllowedFlowId(flowId, env) {
  if (typeof flowId !== "string" || !FLOW_ID_PATTERN.test(flowId)) return false;
  const configured = String(env?.MANYCHAT_ALLOWED_FLOW_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!configured.length) return true;
  return configured.includes(flowId);
}

async function recipientKey(secret, flowId, day, contactId) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${flowId}|${day}|${contactId}`),
  );
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function getManychatDefaultFlowId() {
  return DEFAULT_FLOW_ID;
}

export async function handleManychatEvent(request, env, options = {}) {
  if (request.method !== "POST") return jsonResponse({ ok: false }, 405, { allow: "POST" });
  const supplied = request.headers.get("authorization") ?? "";
  if (!env.MANYCHAT_WEBHOOK_SECRET || !secureStringEqual(supplied, `Bearer ${env.MANYCHAT_WEBHOOK_SECRET}`)) {
    return jsonResponse({ ok: false }, 404);
  }
  if (!env.KAJABI_EVENTS) return jsonResponse({ ok: false }, 503);
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return jsonResponse({ ok: false }, 413);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 4096) return jsonResponse({ ok: false }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ ok: false }, 400);
  }
  if (!body || typeof body !== "object" || !isAllowedFlowId(body.flow_id, env) || !["link_message", "link_click"].includes(body.event)) {
    return jsonResponse({ ok: false }, 400);
  }
  const allowed = new Set(["flow_id", "event", "contact_id", "tracking_id"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return jsonResponse({ ok: false }, 400);

  const now = new Date(options.now ?? Date.now());
  const receivedAt = now.toISOString();
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  let trackingId;
  let sent;
  const contactId = String(body.contact_id ?? "");
  const validContact = /^\d{1,40}$/.test(contactId);
  const contactKey = validContact
    ? `manychat:latest:${await recipientKey(env.MANYCHAT_WEBHOOK_SECRET, body.flow_id, "latest", contactId)}`
    : null;

  if (body.event === "link_message") {
    if (!validContact) return jsonResponse({ ok: false }, 400);
    trackingId = await recipientKey(env.MANYCHAT_WEBHOOK_SECRET, body.flow_id, day, body.contact_id);
    sent = {
      flow_id: body.flow_id,
      account_username: ACCOUNT,
      snapshot_date: day,
      received_at: receivedAt,
      event: "link_message",
    };
    // One completed link-message step per contact/automation/day. Raw contact IDs
    // never enter storage, responses, dashboard payloads or application logs.
    const key = `manychat:sent:${trackingId}`;
    if (!await env.KAJABI_EVENTS.get(key)) {
      await env.KAJABI_EVENTS.put(key, JSON.stringify(sent), { expirationTtl: RETENTION_SECONDS });
    }
    // This opaque lookup lets the button action find the latest message cohort
    // without copying identifiers into ManyChat custom fields or storing raw IDs.
    await env.KAJABI_EVENTS.put(contactKey, trackingId, { expirationTtl: RETENTION_SECONDS });
  } else {
    trackingId = String(body.tracking_id ?? (contactKey ? await env.KAJABI_EVENTS.get(contactKey) : ""));
    if (!/^[a-f0-9]{64}$/.test(trackingId)) return jsonResponse({ ok: true, recorded: false });
    sent = await env.KAJABI_EVENTS.get(`manychat:sent:${trackingId}`, { type: "json" });
    if (!sent || sent.flow_id !== body.flow_id) return jsonResponse({ ok: true, recorded: false });
    const key = `manychat:click:${trackingId}`;
    if (!await env.KAJABI_EVENTS.get(key)) {
      await env.KAJABI_EVENTS.put(
        key,
        JSON.stringify({ ...sent, event: "link_click", received_at: receivedAt }),
        { expirationTtl: RETENTION_SECONDS },
      );
    }
  }
  await env.KAJABI_EVENTS.put("manychat:connection", JSON.stringify({ last_event_at: receivedAt }));
  return jsonResponse({ ok: true, recorded: true, tracking_id: trackingId });
}

export function aggregateManychatEvents(sent, clicked) {
  const groups = new Map();
  for (const event of sent) {
    const key = `${event.flow_id}|${event.snapshot_date}`;
    const row = groups.get(key) ?? {
      account_username: ACCOUNT,
      flow_id: event.flow_id,
      post_id: null,
      snapshot_date: event.snapshot_date,
      tracked_link_recipients: 0,
      tracked_link_clickers: 0,
      automation_sends: null,
      dm_interactions: null,
      contacts_captured: null,
      link_clicks: null,
    };
    row.tracked_link_recipients += 1;
    groups.set(key, row);
  }
  for (const event of clicked) {
    const row = groups.get(`${event.flow_id}|${event.snapshot_date}`);
    if (row) row.tracked_link_clickers += 1;
  }
  return [...groups.values()].sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
}
