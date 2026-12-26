export const CALENDAR_BRANDS = Object.freeze([
  { key: "all", label: "All brands", shortLabel: "All" },
  { key: "tgt", label: "The Giving Table", shortLabel: "TGT", handle: "givingtablebylilianasanelli" },
  { key: "peg", label: "Perfect Events Group", shortLabel: "PEG", handle: "perfecteventsoz" },
  { key: "linkedin", label: "LinkedIn", shortLabel: "LinkedIn", handle: null },
  { key: "kajabi", label: "Kajabi Email", shortLabel: "Kajabi", handle: null },
  { key: "empowher", label: "EmpowHER Fund", shortLabel: "EmpowHER", handle: "empowherfund" },
]);

export const CALENDAR_SLOTS = Object.freeze([
  {
    slot_key: "tgt-morning-reshare",
    label: "TGT Story reshare 7:05am",
    title: "The Giving Table morning story reshare",
    brand: "tgt",
    brand_label: "The Giving Table",
    brand_handle: "givingtablebylilianasanelli",
    channel: "Instagram Story",
    time: "7:05 am",
    sort_minutes: 425,
    days_of_week: [2, 4, 6],
    notes: "Placeholder slot for immediately resharing the 7:00 am TGT grid post to Instagram Stories.",
  },
  {
    slot_key: "linkedin-post",
    label: "LinkedIn post",
    title: "Liliana Sanelli LinkedIn post",
    brand: "linkedin",
    brand_label: "Liliana Sanelli (LinkedIn)",
    brand_handle: "lilianasanelli",
    channel: "LinkedIn",
    time: "Morning",
    sort_minutes: 540,
    days_of_week: [2, 4],
    notes: "Placeholder slot for the Tuesday and Thursday LinkedIn publishing cadence.",
  },
  {
    slot_key: "kajabi-email",
    label: "Kajabi email 10am",
    title: "Weekly Kajabi newsletter send",
    brand: "kajabi",
    brand_label: "Kajabi Email",
    brand_handle: "givingtablebylilianasanelli",
    channel: "Kajabi Email",
    time: "10:00 am",
    sort_minutes: 600,
    days_of_week: [4],
    notes: "Placeholder slot for Thursday 10:00 am AEDT Kajabi broadcast email.",
  },
  {
    slot_key: "tgt-trial-reel",
    label: "TGT Trial Reel",
    title: "The Giving Table daily trial reel",
    brand: "tgt",
    brand_label: "The Giving Table",
    brand_handle: "givingtablebylilianasanelli",
    channel: "Instagram Trial Reel",
    time: "1:00 pm",
    sort_minutes: 780,
    days_of_week: [0, 1, 2, 3, 4, 5, 6],
    notes: "Daily Instagram Trial Reel on @givingtablebylilianasanelli (Instagram only, Facebook share turned off).",
  },
  {
    slot_key: "peg-grid",
    label: "PEG Grid 3pm",
    title: "Perfect Events Group grid post",
    brand: "peg",
    brand_label: "Perfect Events Group",
    brand_handle: "perfecteventsoz",
    channel: "Instagram Grid",
    time: "3:00 pm",
    sort_minutes: 900,
    days_of_week: [1, 3, 5],
    notes: "Placeholder slot for Perfect Events Group Instagram feed post.",
  },
  {
    slot_key: "tgt-grid",
    label: "TGT Grid 7am",
    title: "The Giving Table grid post",
    brand: "tgt",
    brand_label: "The Giving Table",
    brand_handle: "givingtablebylilianasanelli",
    channel: "Instagram Grid",
    time: "7:00 am",
    sort_minutes: 420,
    days_of_week: [2, 4, 6],
    notes: "Placeholder slot for The Giving Table Instagram feed post at 7:00 am Brisbane time.",
  },
  {
    slot_key: "peg-story-reshare",
    label: "PEG Story reshare",
    title: "Perfect Events Group story reshare",
    brand: "peg",
    brand_label: "Perfect Events Group",
    brand_handle: "perfecteventsoz",
    channel: "Instagram Story",
    time: "3:30 pm",
    sort_minutes: 930,
    days_of_week: [1, 3, 5],
    notes: "Placeholder slot for resharing today's Perfect Events Group grid post to Stories.",
  },
  {
    slot_key: "tgt-poll",
    label: "TGT Poll 5pm",
    title: "The Giving Table engagement poll",
    brand: "tgt",
    brand_label: "The Giving Table",
    brand_handle: "givingtablebylilianasanelli",
    channel: "Instagram Story Poll",
    time: "5:00 pm",
    sort_minutes: 1020,
    days_of_week: [2, 4, 6],
    notes: "Placeholder slot for evening Instagram Story poll to drive replies and interaction.",
  },
]);

const SLOT_BY_KEY = new Map(CALENDAR_SLOTS.map((slot) => [slot.slot_key, slot]));

// Date-specific verified calendar entries (posted, Jess-scheduled, held, and approved).
// These replace the recurring placeholder slot with the same slot_key on that date.
// Note: 3 future polls (Relationships, Outgrowing Friendships, Decision Fatigue) have
// updated clean frames ready for when their paired grid posts are approved.
export const CALENDAR_DATED_EVENTS = Object.freeze([
  {
    id: "2026-12-20:tgt-grid",
    date: "2026-12-20",
    slot_key: "tgt-grid",
    label: "TGT Grid: Live",
    title: "Why Women Still Under-Refer Other Women",
    channel: "Instagram Reel",
    time: "3:58 pm",
    sort_minutes: 958,
    status: "posted",
    status_label: "Live",
    notes: "Live Reel on @givingtablebylilianasanelli (3:58 pm Brisbane / 1:58 pm Manila).",
    clickup_url: "https://app.clickup.com/t/14z97xgkrdy",
    post_permalink: "https://www.instagram.com/reel/DhKNLZOjU4X/",
    source: "clickup",
  },
  {
    id: "2026-12-20:tgt-poll",
    date: "2026-12-20",
    slot_key: "tgt-poll",
    label: "TGT Poll: Approved",
    title: "TGT Evening Poll (Why Women Still Under-Refer Other Women)",
    channel: "Instagram Story Poll",
    time: "5:00 pm",
    sort_minutes: 1020,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Approved evening poll cleared by Nico to post retroactively alongside the 20 Dec live Reel.",
    clickup_url: "https://app.clickup.com/t/14z97xgphfd",
    source: "clickup",
  },
  {
    id: "2026-12-22:tgt-grid",
    date: "2026-12-22",
    slot_key: "tgt-grid",
    label: "TGT Grid: Live",
    title: "Networking to Give vs Networking to Get Carousel",
    channel: "Instagram Carousel",
    time: "3:33 pm",
    sort_minutes: 933,
    status: "posted",
    status_label: "Live",
    notes: "Live 5-slide Carousel on @givingtablebylilianasanelli (3:33 pm Brisbane / 1:33 pm Manila). ManyChat keyword NETWORK live.",
    clickup_url: "https://app.clickup.com/t/14z97xgkrdx",
    post_permalink: "https://www.instagram.com/p/DhPT6LzmCXJ/",
    source: "clickup",
  },
  {
    id: "2026-12-22:tgt-poll",
    date: "2026-12-22",
    slot_key: "tgt-poll",
    label: "TGT Poll: Approved",
    title: "TGT Evening Poll (Networking to Give vs Networking to Get)",
    channel: "Instagram Story Poll",
    time: "5:00 pm",
    sort_minutes: 1020,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. New portrait frame is ready. Cleared from hold; confirm whether to post retroactively or drop.",
    clickup_url: "https://app.clickup.com/t/14z97xgph7d",
    assets_url: "https://drive.google.com/file/d/1Xn5AcRetPEsz5vIguxur6eNCZ1ivQYTV/view",
    source: "clickup",
  },
  {
    id: "2026-12-22:peg-grid",
    date: "2026-12-22",
    slot_key: "peg-grid",
    label: "PEG Grid: Jess",
    title: "Liliana Reel on Perfect Events Group (Jess)",
    channel: "Instagram Reel",
    time: "3:00 pm",
    sort_minutes: 900,
    status: "scheduled",
    status_label: "Scheduled",
    notes: "Handled and posted by Jess on @perfecteventsoz today.",
    source: "clickup",
  },
  {
    id: "2026-12-23:tgt-trial-reel",
    date: "2026-12-23",
    slot_key: "tgt-trial-reel",
    label: "TGT Trial Reel: Approved",
    title: "Setting a table for women who give (Trial Reel, Hook A)",
    channel: "Instagram Trial Reel",
    time: "1:00 pm",
    sort_minutes: 780,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Both hooks now have TGT logo end cards and Hook B uses TABLE. Confirm posting history before reposting if run retroactively.",
    clickup_url: "https://app.clickup.com/t/14z97xgp2ha",
    source: "clickup",
  },
  {
    id: "2026-12-23:peg-grid",
    date: "2026-12-23",
    slot_key: "peg-grid",
    label: "PEG Grid: Held",
    title: "The outcome behind the event",
    channel: "Instagram Grid",
    time: "3:00 pm",
    sort_minutes: 900,
    status: "held",
    status_label: "Held",
    notes: "Slides 1 to 4 creative fixed. Still held pending PEG @perfecteventsoz ManyChat congratulations setup and confirming the 3 Dec approval still stands.",
    clickup_url: "https://app.clickup.com/t/14z97xgma5v",
    assets_url: "https://drive.google.com/drive/folders/1VSD35V1USe48c02F4o8urU143MJi7tjC",
    source: "clickup",
  },
  {
    id: "2026-12-24:tgt-trial-reel",
    date: "2026-12-24",
    slot_key: "tgt-trial-reel",
    label: "TGT Trial Reel: Approved",
    title: "Women changing the world rarely do it alone (Trial Reel)",
    channel: "Instagram Trial Reel",
    time: "1:00 pm",
    sort_minutes: 780,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish for the Thu 24 Dec trial reel slot. Both hooks now have TGT logo end cards and fixed audio.",
    clickup_url: "https://app.clickup.com/t/14z97xgp2jf",
    source: "clickup",
  },
  {
    id: "2026-12-24:tgt-grid",
    date: "2026-12-24",
    slot_key: "tgt-grid",
    label: "TGT Grid: Scheduled",
    title: "Early Bird Ends Tomorrow (Liliana Reel)",
    channel: "Instagram Reel",
    time: "3:00 pm",
    sort_minutes: 905,
    status: "scheduled",
    status_label: "Scheduled",
    notes: "Christmas Eve Reel. Scheduled by Jess.",
    source: "clickup",
  },
  {
    id: "2026-12-25:peg-grid",
    date: "2026-12-25",
    slot_key: "peg-grid",
    label: "PEG Grid: Scheduled",
    title: "Perfect Events Group Christmas Day Post",
    channel: "Instagram Grid",
    time: "3:00 pm",
    sort_minutes: 900,
    status: "scheduled",
    status_label: "Scheduled",
    notes: "Christmas Day post scheduled by Jess.",
    source: "clickup",
  },
  {
    id: "2026-12-25:tgt-grid",
    date: "2026-12-25",
    slot_key: "tgt-grid",
    label: "TGT Grid: Scheduled",
    title: "The Giving Table Christmas Day Post",
    channel: "Instagram Grid",
    time: "3:00 pm",
    sort_minutes: 905,
    status: "scheduled",
    status_label: "Scheduled",
    notes: "Christmas Day post scheduled by Jess.",
    source: "clickup",
  },
  {
    id: "2026-12-26:tgt-trial-reel",
    date: "2026-12-26",
    slot_key: "tgt-trial-reel",
    label: "TGT Trial Reel: Approved",
    title: "3 Ways to Give (Trial Reel, Hook A)",
    channel: "Instagram Trial Reel",
    time: "1:00 pm",
    sort_minutes: 780,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Evergreen TGT Trial Reel (Hook A) on @givingtablebylilianasanelli (Instagram only, Facebook share turned off).",
    assets_url: "https://drive.google.com/drive/folders/1yRWLJi-h1RJlFwNh4pxlk_D4zY5Fyl-N",
    source: "clickup",
  },
  {
    id: "2026-12-26:tgt-grid",
    date: "2026-12-26",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "20% of Every Membership Goes to EmpowHer Fund Carousel",
    channel: "Instagram Carousel",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Cleared by Nico. GIVE and caption fixed. Do not reuse EmpowHer poll 14z97xgph7c, already posted on 19 Dec.",
    clickup_url: "https://app.clickup.com/t/14z97xgkrea",
    assets_url: "https://drive.google.com/drive/folders/1fPhmNzt507xxXC2DY8efEiKwlx-SiI3S",
    source: "clickup",
  },
  {
    id: "2026-12-27:tgt-trial-reel",
    date: "2026-12-27",
    slot_key: "tgt-trial-reel",
    label: "TGT Trial Reel: Approved",
    title: "3 Ways to Give (Trial Reel, Hook B)",
    channel: "Instagram Trial Reel",
    time: "1:00 pm",
    sort_minutes: 780,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Evergreen TGT Trial Reel (Hook B) on @givingtablebylilianasanelli (Instagram only, Facebook share turned off).",
    assets_url: "https://drive.google.com/drive/folders/1yRWLJi-h1RJlFwNh4pxlk_D4zY5Fyl-N",
    source: "clickup",
  },
  {
    id: "2026-12-28:peg-grid",
    date: "2026-12-28",
    slot_key: "peg-grid",
    label: "PEG Grid: Approved",
    title: "What nobody tells you about event week",
    channel: "Instagram Carousel",
    time: "3:00 pm",
    sort_minutes: 900,
    status: "approved",
    status_label: "Approved",
    notes: "Approved PEG Carousel ready to publish on @perfecteventsoz. Moved from Sat 26 Dec to Mon 28 Dec for the Mon/Wed/Fri PEG cadence.",
    clickup_url: "https://app.clickup.com/t/14z97xgmveg",
    assets_url: "https://drive.google.com/drive/folders/1xeJ6NZ9ixHS0T_axHMnCXylOFe8vHkfg",
    source: "clickup",
  },
  {
    id: "2026-12-29:tgt-grid",
    date: "2026-12-29",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "Sometimes We Need to Receive Too Reel",
    channel: "Instagram Reel",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Approved",
    notes: "Ready to publish. Jess approved the general Giving Table reel on 22 Dec. Separate from the LOOP static post. Comment GIVE to get more details. Original ClickUp date: 10 Jan 2027.",
    clickup_url: "https://app.clickup.com/t/14z97xgpm27",
    assets_url: "https://drive.google.com/drive/folders/158oyXQhc3M96PH_LfrRc22OeXITmjXAl",
    source: "clickup",
  },
  {
    id: "2026-12-30:peg-grid",
    date: "2026-12-30",
    slot_key: "peg-grid",
    label: "PEG Grid: Approved",
    title: "Things I wish I knew before I became an event producer",
    channel: "Instagram Carousel",
    time: "3:00 pm",
    sort_minutes: 900,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Slide 6 blacklisted photo replaced and larger CTA already fixed. Shifted from Mon 28 Dec to Wed 30 Dec to preserve PEG order.",
    clickup_url: "https://app.clickup.com/t/14z97xgmvem",
    assets_url: "https://drive.google.com/drive/folders/1J1yJ2r5BxnpKKnZIrN7O-za3fPCuDl86",
    source: "clickup",
  },
  {
    id: "2026-12-31:tgt-grid",
    date: "2026-12-31",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "LOOP: Is This Room for You Carousel",
    channel: "Instagram Carousel",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Slide 1 replaced. Standard post-Early Bird price is $295, matching the live LOOP page. ManyChat LEADER automation is verified live. Original ClickUp date: 19 Jan 2027.",
    clickup_url: "https://app.clickup.com/t/14z97xgpm2a",
    assets_url: "https://drive.google.com/drive/folders/1Gs_jmN3aiaBt2QUdgUPWTXSunzJ4Bt2s",
    source: "clickup",
  },
  {
    id: "2027-01-02:tgt-grid",
    date: "2027-01-02",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "LOOP: Save the Date Post",
    channel: "Instagram Grid",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Standard post-Early Bird price is $295. ManyChat ROOMS and LEADER ticket link -> https://www.thegivingtable.com.au/leaders-of-our-pack-2027 are verified live. Original ClickUp date: 16 Jan 2027.",
    clickup_url: "https://app.clickup.com/t/14z97xgpm29",
    assets_url: "https://drive.google.com/drive/folders/1-A_ZJXsaefdWOUgYJfbll7euEAQQsrTo",
    source: "clickup",
  },
  {
    id: "2027-01-05:tgt-grid",
    date: "2027-01-05",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "What to do in the 48 hours after an event",
    channel: "Instagram Carousel",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. 8 verified slides. IG Comment - FOLLOW UP ManyChat flow is live. Placed on Tue 5 Jan to space away from the other pink and red text carousel per Jess's note.",
    clickup_url: "https://app.clickup.com/t/14z97xgp2h3",
    assets_url: "https://drive.google.com/drive/folders/1ZCBHTXjlto2irC_9QfosntUMdDvwOo9H",
    source: "clickup",
  },
  {
    id: "2027-01-07:tgt-grid",
    date: "2027-01-07",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "LOOP: Your 2027 Intention Carousel",
    channel: "Instagram Carousel",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. Standard post-Early Bird price is $295. ManyChat ROOMS -> https://www.thegivingtable.com.au/leaders-of-our-pack-2027 is verified live. Moved from Sun 27 Dec to Thu 7 Jan for the Tue/Thu/Sat TGT cadence. Original ClickUp date: 2 Jan 2027.",
    clickup_url: "https://app.clickup.com/t/14z97xgpm25",
    assets_url: "https://drive.google.com/drive/folders/1o-QTXzPrV6YewDYQvNWGf9NLCeUQTpkT",
    source: "clickup",
  },
  {
    id: "2027-01-09:tgt-grid",
    date: "2027-01-09",
    slot_key: "tgt-grid",
    label: "TGT Grid: Approved",
    title: "LOOP: They Sit at Your Table Carousel",
    channel: "Instagram Carousel",
    time: "7:00 am",
    sort_minutes: 420,
    status: "approved",
    status_label: "Ready to publish",
    notes: "Ready to publish. 4 verified slides. Pricing confirmed at $295 standard / $5,000 VIP. Moved from Sun 3 Jan to Sat 9 Jan for the Tue/Thu/Sat TGT cadence.",
    clickup_url: "https://app.clickup.com/t/14z97xgpm1z",
    assets_url: "https://drive.google.com/drive/folders/1viTwacAmfByymRFxyOb8w9CDTxG2F4ui",
    source: "clickup",
  },
]);

export const STATUS_LABELS = Object.freeze({
  placeholder: "Placeholder",
  not_started: "Not started",
  filming: "Filming",
  editing: "Editing",
  held: "Held",
  in_review: "In review",
  approved: "Approved",
  scheduled: "Scheduled",
  posted: "Posted",
});

export function sanitizeExternalUrl(value) {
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

export function formatMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

export function parseMonthKey(monthKey) {
  const match = String(monthKey ?? "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isInteger(year) || monthIndex < 0 || monthIndex > 11) return null;
  return { year, monthIndex };
}

export function shiftMonth(year, monthIndex, deltaMonths) {
  const shifted = new Date(Date.UTC(year, monthIndex + deltaMonths, 1));
  return {
    year: shifted.getUTCFullYear(),
    monthIndex: shifted.getUTCMonth(),
  };
}

export function toCalendarDateKey(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normalizeCalendarEvent(raw, fallbackDate = null) {
  if (!raw || typeof raw !== "object") return null;
  const date = String(raw.date ?? fallbackDate ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const template = SLOT_BY_KEY.get(raw.slot_key) ?? null;
  const statusKey = String(raw.status ?? (raw.source === "clickup" ? "scheduled" : "placeholder")).toLowerCase().replaceAll(" ", "_");
  const sortMinutes = Number.isFinite(Number(raw.sort_minutes))
    ? Number(raw.sort_minutes)
    : template?.sort_minutes ?? 720;
  return {
    id: String(raw.id ?? `${date}:${raw.slot_key ?? raw.label ?? "item"}`),
    date,
    time: String(raw.time ?? template?.time ?? "Flexible"),
    sort_minutes: sortMinutes,
    brand: String(raw.brand ?? template?.brand ?? "tgt").toLowerCase(),
    brand_label: String(raw.brand_label ?? template?.brand_label ?? "The Giving Table"),
    brand_handle: raw.brand_handle ?? template?.brand_handle ?? null,
    slot_key: String(raw.slot_key ?? template?.slot_key ?? "custom"),
    label: String(raw.label ?? template?.label ?? raw.title ?? "Scheduled item"),
    title: String(raw.title ?? template?.title ?? raw.label ?? "Scheduled item"),
    channel: String(raw.channel ?? template?.channel ?? "Social"),
    status: statusKey,
    status_label: String(raw.status_label ?? STATUS_LABELS[statusKey] ?? raw.status ?? "Scheduled"),
    notes: String(raw.notes ?? template?.notes ?? ""),
    clickup_url: sanitizeExternalUrl(raw.clickup_url),
    assets_url: sanitizeExternalUrl(raw.assets_url),
    post_permalink: sanitizeExternalUrl(raw.post_permalink),
    source: raw.source === "clickup" ? "clickup" : "placeholder",
  };
}

export function getPlaceholderEventsForDate(dateKey) {
  const match = String(dateKey ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return [];
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const dayOfWeek = utcDate.getUTCDay();
  return CALENDAR_SLOTS
    .filter((slot) => slot.days_of_week.includes(dayOfWeek))
    .map((slot) => normalizeCalendarEvent({
      ...slot,
      id: `${dateKey}:${slot.slot_key}`,
      date: dateKey,
      status: "placeholder",
      source: "placeholder",
      clickup_url: null,
      assets_url: null,
      post_permalink: null,
    }))
    .sort((a, b) => a.sort_minutes - b.sort_minutes || a.label.localeCompare(b.label));
}

export function getEventsForDate(dateKey, options = {}) {
  const { syncedEvents = [], brandFilter = "all" } = options;
  // A task approval alone cannot clear an editorial hold for the same slot.
  const heldSlots = new Set(CALENDAR_DATED_EVENTS
    .filter((event) => event.date === dateKey && event.status === "held")
    .map((event) => event.slot_key));
  const syncedForDate = syncedEvents
    .map((event) => normalizeCalendarEvent(event))
    .filter((event) => event && event.date === dateKey && (!heldSlots.has(event.slot_key) || event.status === "posted"));
  const syncedSlots = new Set(syncedForDate.map((event) => event.slot_key));
  const datedForDate = CALENDAR_DATED_EVENTS
    .map((event) => normalizeCalendarEvent(event))
    .filter((event) => event && event.date === dateKey && !syncedSlots.has(event.slot_key));
  const overrides = [...syncedForDate, ...datedForDate];

  let combined;
  if (overrides.length) {
    const overrideSlots = new Set(overrides.map((event) => event.slot_key));
    const remainingPlaceholders = getPlaceholderEventsForDate(dateKey)
      .filter((event) => !overrideSlots.has(event.slot_key));
    combined = [...overrides, ...remainingPlaceholders];
  } else {
    combined = getPlaceholderEventsForDate(dateKey);
  }

  const filtered = brandFilter && brandFilter !== "all"
    ? combined.filter((event) => event.brand === brandFilter)
    : combined;

  return filtered.sort((a, b) => a.sort_minutes - b.sort_minutes || a.label.localeCompare(b.label));
}

export function buildMonthGrid(year, monthIndex, options = {}) {
  const { todayKey = "", syncedEvents = [], brandFilter = "all" } = options;
  const firstDayUtc = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  // Monday-first offset: Mon=0 ... Sun=6
  const leadingBlanks = (firstDayUtc.getUTCDay() + 6) % 7;
  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = toCalendarDateKey(year, monthIndex, day);
    const state = todayKey
      ? dateKey < todayKey ? "past" : dateKey === todayKey ? "today" : "upcoming"
      : "upcoming";
    days.push({
      day,
      dateKey,
      state,
      isToday: state === "today",
      isPast: state === "past",
      events: getEventsForDate(dateKey, { syncedEvents, brandFilter }),
    });
  }
  const trailingBlanks = (7 - ((leadingBlanks + daysInMonth) % 7)) % 7;
  return {
    year,
    monthIndex,
    monthKey: formatMonthKey(year, monthIndex),
    leadingBlanks,
    trailingBlanks,
    days,
  };
}

export function matchPublishedPostsForDate(posts, dateKey, timezone = "Australia/Brisbane") {
  if (!Array.isArray(posts) || !dateKey) return [];
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return posts.filter((post) => {
    if (!post?.published_at) return false;
    const parsed = new Date(post.published_at);
    if (Number.isNaN(parsed.getTime())) return false;
    return formatter.format(parsed) === dateKey;
  });
}
