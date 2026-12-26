import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  CALENDAR_BRANDS,
  CALENDAR_DATED_EVENTS,
  CALENDAR_SLOTS,
  STATUS_LABELS,
  buildMonthGrid,
  getEventsForDate,
  getPlaceholderEventsForDate,
  matchPublishedPostsForDate,
  normalizeCalendarEvent,
  sanitizeExternalUrl,
  shiftMonth,
} from "../calendar.js";
import { niceAxisBounds } from "../charts.js";
import { DASHBOARD_CONFIG } from "../config.js";
import { reportingDate } from "../metrics.js";

test("placeholder weekly cadence matches the recurring TGT, PEG and Kajabi slots in chronological order", () => {
  // Monday (2026-12-07)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-07").map((event) => event.label),
    ["TGT Trial Reel", "PEG Grid 3pm", "PEG Story reshare"],
  );
  // Tuesday (2026-12-22)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-22").map((event) => event.label),
    ["TGT Grid 7am", "TGT Story reshare 7:05am", "LinkedIn post", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  // Wednesday (2026-12-02)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-02").map((event) => event.label),
    ["TGT Trial Reel", "PEG Grid 3pm", "PEG Story reshare"],
  );
  // Thursday (2026-12-03)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-03").map((event) => event.label),
    ["TGT Grid 7am", "TGT Story reshare 7:05am", "LinkedIn post", "Kajabi email 10am", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  // Friday (2026-12-04)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-04").map((event) => event.label),
    ["TGT Trial Reel", "PEG Grid 3pm", "PEG Story reshare"],
  );
  // Saturday (2026-12-05): TGT only
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-05").map((event) => event.label),
    ["TGT Grid 7am", "TGT Story reshare 7:05am", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  assert.ok(getPlaceholderEventsForDate("2026-12-05").every((event) => event.brand === "tgt"));
  // Sunday (2026-12-06): TGT daily trial reel only
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-06").map((event) => event.label),
    ["TGT Trial Reel"],
  );
  const tgtGridSlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "tgt-grid");
  assert.equal(tgtGridSlot.label, "TGT Grid 7am");
  assert.equal(tgtGridSlot.time, "7:00 am");
  assert.equal(tgtGridSlot.sort_minutes, 420);
  assert.deepEqual(tgtGridSlot.days_of_week, [2, 4, 6]);
  const tgtReshareSlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "tgt-morning-reshare");
  assert.equal(tgtReshareSlot.label, "TGT Story reshare 7:05am");
  assert.equal(tgtReshareSlot.time, "7:05 am");
  assert.equal(tgtReshareSlot.sort_minutes, 425);
  assert.deepEqual(tgtReshareSlot.days_of_week, [2, 4, 6]);
  const tgtPollSlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "tgt-poll");
  assert.equal(tgtPollSlot.time, "5:00 pm");
  assert.equal(tgtPollSlot.sort_minutes, 1020);
  assert.deepEqual(tgtPollSlot.days_of_week, [2, 4, 6]);
  const linkedinSlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "linkedin-post");
  assert.deepEqual(linkedinSlot.days_of_week, [2, 4]);
  const pegGridSlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "peg-grid");
  assert.equal(pegGridSlot.time, "3:00 pm");
  assert.equal(pegGridSlot.sort_minutes, 900);
  assert.deepEqual(pegGridSlot.days_of_week, [1, 3, 5]);
  const pegStorySlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "peg-story-reshare");
  assert.deepEqual(pegStorySlot.days_of_week, [1, 3, 5]);
  const trialReelSlot = CALENDAR_SLOTS.find((slot) => slot.slot_key === "tgt-trial-reel");
  assert.equal(trialReelSlot.brand, "tgt");
  assert.equal(trialReelSlot.label, "TGT Trial Reel");
  assert.deepEqual(trialReelSlot.days_of_week, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(trialReelSlot.time, "1:00 pm");
  assert.equal(trialReelSlot.sort_minutes, 780);
  assert.equal(
    trialReelSlot.notes,
    "Daily Instagram Trial Reel on @givingtablebylilianasanelli (Instagram only, Facebook share turned off).",
  );
});

test("December 2026 and January 2027 grids align Monday-first and mark past, today and upcoming dates", () => {
  const dec = buildMonthGrid(2026, 11, { todayKey: "2026-12-22" });
  assert.equal(dec.leadingBlanks, 1); // 1 Dec 2026 is Tuesday
  assert.equal(dec.days.length, 31);
  assert.equal(dec.days[20].state, "past");
  assert.equal(dec.days[21].state, "today");
  assert.equal(dec.days[21].isToday, true);
  assert.equal(dec.days[22].state, "upcoming");

  const next = shiftMonth(2026, 11, 1);
  assert.deepEqual(next, { year: 2027, monthIndex: 0 });
  const jan = buildMonthGrid(next.year, next.monthIndex, { todayKey: "2026-12-22" });
  assert.equal(jan.leadingBlanks, 4); // 1 Jan 2027 is Friday
  assert.equal(jan.days.length, 31);
  assert.ok(jan.days.every((day) => day.state === "upcoming"));
});

test("ClickUp synced events merge cleanly with placeholder cadence and sanitize links", () => {
  const synced = [
    {
      id: "cu-86a123",
      date: "2026-12-24",
      slot_key: "tgt-grid",
      title: "Christmas Eve community note",
      status: "approved",
      source: "clickup",
      clickup_url: "https://app.clickup.com/t/86a123",
      assets_url: "https://drive.google.com/drive/folders/abc123",
    },
    {
      id: "cu-bad",
      date: "2026-12-24",
      slot_key: "kajabi-email",
      title: "Thursday newsletter",
      status: "scheduled",
      source: "clickup",
      clickup_url: "javascript:alert(1)",
      assets_url: "ftp://example.com/assets",
    },
  ];
  const events = getEventsForDate("2026-12-24", { syncedEvents: synced });
  assert.equal(events.length, 6);
  const tgtGrid = events.find((event) => event.slot_key === "tgt-grid");
  assert.equal(tgtGrid.source, "clickup");
  assert.equal(tgtGrid.title, "Christmas Eve community note");
  assert.equal(tgtGrid.status_label, "Approved");
  assert.equal(tgtGrid.clickup_url, "https://app.clickup.com/t/86a123");
  assert.equal(tgtGrid.assets_url, "https://drive.google.com/drive/folders/abc123");

  const kajabi = events.find((event) => event.slot_key === "kajabi-email");
  assert.equal(kajabi.clickup_url, null);
  assert.equal(kajabi.assets_url, null);
  assert.equal(sanitizeExternalUrl("https://app.clickup.com/t/123"), "https://app.clickup.com/t/123");
  assert.equal(sanitizeExternalUrl("javascript:void(0)"), null);
  assert.equal(normalizeCalendarEvent(null), null);
});

test("calendar brand filter isolates brand schedules and uses Australia/Brisbane timezone by default", async () => {
  assert.equal(DASHBOARD_CONFIG.calendarTimezone, "Australia/Brisbane");
  assert.equal(
    reportingDate(DASHBOARD_CONFIG.calendarTimezone, new Date("2026-12-22T13:58:00Z")),
    "2026-12-22",
  );
  assert.equal(
    reportingDate("Australia/Melbourne", new Date("2026-12-22T13:58:00Z")),
    "2026-12-23",
  );
  assert.deepEqual(
    getEventsForDate("2026-12-28", { brandFilter: "peg" }).map((event) => event.label),
    ["PEG Grid: Approved", "PEG Story reshare"],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "peg" }),
    [],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-30", { brandFilter: "peg" }).map((event) => event.label),
    ["PEG Grid: Approved", "PEG Story reshare"],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "tgt" }).map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "TGT Trial Reel: Approved", "TGT Poll 5pm"],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "linkedin" }),
    [],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-27", { brandFilter: "linkedin" }),
    [],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "empowher" }),
    [],
  );
  const lateNightPost = [
    { post_id: "late", post_title: "Late night post", published_at: "2026-12-22T13:58:00Z" }, // 23:58 AEST / 00:58 AEDT
    { post_id: "1", post_title: "Morning post", published_at: "2026-12-21T23:00:00Z" }, // 09:00 AEST
    { post_id: "2", post_title: "Earlier post", published_at: "2026-12-20T05:00:00Z" },
  ];
  const matches = matchPublishedPostsForDate(lateNightPost, "2026-12-22");
  assert.deepEqual(matches.map((post) => post.post_id), ["late", "1"]);
  assert.deepEqual(matchPublishedPostsForDate(lateNightPost, "2026-12-23"), []);

  const calendarSource = await readFile(new URL("../calendar.js", import.meta.url), "utf8");
  assert.doesNotMatch(calendarSource, /Australia\/Melbourne/);
  const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.doesNotMatch(appSource, /Australia\/Melbourne/);
  assert.match(appSource, /byId\("calendarDayEyebrow"\)\.textContent = `\$\{dayState\} · \$\{DASHBOARD_CONFIG\.calendarTimezone\}`/);
});

test("niceAxisBounds produces clean integer ticks without fractional steps", () => {
  const bounds = niceAxisBounds([120, 794], true);
  assert.equal(bounds.min, 0);
  assert.equal(Number.isInteger(bounds.step), true);
  assert.equal(bounds.max >= 794, true);
  assert.equal((bounds.max - bounds.min) % 4, 0);
});

test("dashboard HTML keeps a single h1, unique IDs, and includes 05 Calendar", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const h1Matches = html.match(/<h1\b/g) ?? [];
  assert.equal(h1Matches.length, 1);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, "duplicate IDs found in index.html");
  assert.ok(ids.includes("tab-calendar"));
  assert.ok(ids.includes("panel-calendar"));
  assert.ok(ids.includes("calendarDayDialog"));
  assert.ok(ids.includes("calendarStatusLegend"));
  for (const label of ["Placeholder", "Held", "Approved / Ready", "Scheduled", "Live"]) {
    assert.ok(html.includes(label), `missing status legend label: ${label}`);
  }
  for (const cls of ["is-status-placeholder", "is-status-held", "is-status-approved", "is-status-scheduled", "is-status-posted"]) {
    assert.ok(html.includes(cls), `missing status legend swatch class: ${cls}`);
  }
  const appJs = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(appJs, /data-status=/);
  assert.match(appJs, /is-status-placeholder/);
  assert.match(appJs, /is-status-\$\{status\}/);
  const stylesCss = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(stylesCss, /\.is-status-placeholder[\s\S]*?dashed/);
  assert.match(stylesCss, /\.calendar-pill\.is-status-approved/);
  assert.match(stylesCss, /\.calendar-pill\.is-status-scheduled/);
  assert.match(stylesCss, /\.calendar-pill\.is-status-posted/);
});

test("twenty-two verified dated entries replace matching slots cleanly with source clickup and no duplicates", () => {
  assert.equal(CALENDAR_DATED_EVENTS.length, 22);

  const slotPairs = CALENDAR_DATED_EVENTS.map((event) => `${event.date}:${event.slot_key}`);
  assert.equal(new Set(slotPairs).size, 22, "duplicate (date, slot_key) in CALENDAR_DATED_EVENTS");
  assert.ok(
    CALENDAR_DATED_EVENTS.every((event) => event.source === "clickup"),
    "all dated entries must set source to clickup",
  );
  assert.ok(
    CALENDAR_DATED_EVENTS.every((event) => !/jess\s*-\s*for review/i.test(JSON.stringify(event))),
    "no Jess - For Review items may be included",
  );
  assert.ok(
    CALENDAR_DATED_EVENTS.every((event) => !/14z97xgp2hq|it's giving tuesday/i.test(JSON.stringify(event))),
    "excluded tasks must not be included",
  );

  // Verify no duplicate slot_keys across every day of December 2026 and January 2027
  for (const grid of [buildMonthGrid(2026, 11), buildMonthGrid(2027, 0)]) {
    for (const day of grid.days) {
      const slots = day.events.map((event) => event.slot_key);
      assert.equal(slots.length, new Set(slots).size, `duplicate slot_key found on ${day.dateKey}`);
    }
  }

  // 1, 2. Sun 20 Dec 2026: historical tgt-grid posted, tgt-poll approved retroactively preserved
  const dec20 = getEventsForDate("2026-12-20");
  assert.deepEqual(
    dec20.map((event) => event.label),
    ["TGT Trial Reel", "TGT Grid: Live", "TGT Poll: Approved"],
  );
  const dec20Live = dec20.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec20Live.title, "Why Women Still Under-Refer Other Women");
  assert.equal(dec20Live.time, "3:58 pm");
  assert.equal(dec20Live.status, "posted");
  assert.equal(dec20Live.source, "clickup");
  assert.equal(dec20Live.clickup_url, "https://app.clickup.com/t/14z97xgkrdy");
  assert.equal(dec20Live.post_permalink, "https://www.instagram.com/reel/DhKNLZOjU4X/");
  assert.equal(dec20Live.notes, "Live Reel on @givingtablebylilianasanelli (3:58 pm Brisbane / 1:58 pm Manila).");

  const dec20Poll = dec20.find((event) => event.slot_key === "tgt-poll");
  assert.equal(dec20Poll.id, "2026-12-20:tgt-poll");
  assert.equal(dec20Poll.title, "TGT Evening Poll (Why Women Still Under-Refer Other Women)");
  assert.equal(dec20Poll.time, "5:00 pm");
  assert.equal(dec20Poll.sort_minutes, 1020);
  assert.equal(dec20Poll.status, "approved");
  assert.equal(dec20Poll.status_label, "Ready to publish");
  assert.equal(dec20Poll.source, "clickup");
  assert.equal(dec20Poll.clickup_url, "https://app.clickup.com/t/14z97xgphfd");
  assert.equal(dec20Poll.notes, "Approved evening poll cleared by Nico to post retroactively alongside the 20 Dec live Reel.");

  // 3, 4, 5. Tue 22 Dec 2026: tgt-grid posted, tgt-poll approved, peg-grid scheduled
  const dec22 = getEventsForDate("2026-12-22");
  assert.deepEqual(
    dec22.map((event) => event.label),
    ["TGT Story reshare 7:05am", "LinkedIn post", "TGT Trial Reel", "PEG Grid: Jess", "TGT Grid: Live", "TGT Poll: Approved"],
  );
  const dec22Tgt = dec22.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec22Tgt.title, "Networking to Give vs Networking to Get Carousel");
  assert.equal(dec22Tgt.time, "3:33 pm");
  assert.equal(dec22Tgt.status, "posted");
  assert.equal(dec22Tgt.source, "clickup");
  assert.equal(dec22Tgt.clickup_url, "https://app.clickup.com/t/14z97xgkrdx");
  assert.equal(dec22Tgt.post_permalink, "https://www.instagram.com/p/DhPT6LzmCXJ/");
  assert.equal(dec22Tgt.notes, "Live 5-slide Carousel on @givingtablebylilianasanelli (3:33 pm Brisbane / 1:33 pm Manila). ManyChat keyword NETWORK live.");

  const dec22Poll = dec22.find((event) => event.slot_key === "tgt-poll");
  assert.equal(dec22Poll.title, "TGT Evening Poll (Networking to Give vs Networking to Get)");
  assert.equal(dec22Poll.time, "5:00 pm");
  assert.equal(dec22Poll.status, "approved");
  assert.equal(dec22Poll.status_label, "Ready to publish");
  assert.equal(dec22Poll.source, "clickup");
  assert.equal(dec22Poll.clickup_url, "https://app.clickup.com/t/14z97xgph7d");
  assert.equal(dec22Poll.assets_url, "https://drive.google.com/file/d/1Xn5AcRetPEsz5vIguxur6eNCZ1ivQYTV/view");
  assert.equal(dec22Poll.notes, "Ready to publish. New portrait frame is ready. Cleared from hold; confirm whether to post retroactively or drop.");

  const dec22Peg = dec22.find((event) => event.slot_key === "peg-grid");
  assert.equal(dec22Peg.brand, "peg");
  assert.equal(dec22Peg.title, "Liliana Reel on Perfect Events Group (Jess)");
  assert.equal(dec22Peg.time, "3:00 pm");
  assert.equal(dec22Peg.status, "scheduled");
  assert.equal(dec22Peg.source, "clickup");
  assert.equal(dec22Peg.notes, "Handled and posted by Jess on @perfecteventsoz today.");

  assert.deepEqual(
    getEventsForDate("2026-12-22", { brandFilter: "peg" }).map((event) => event.title),
    ["Liliana Reel on Perfect Events Group (Jess)"],
  );

  // 5, 6. Wed 23 Dec 2026: tgt-trial-reel approved (creative fixed), peg-grid held
  const dec23 = getEventsForDate("2026-12-23");
  assert.deepEqual(
    dec23.map((event) => event.label),
    ["TGT Trial Reel: Approved", "PEG Grid: Held", "PEG Story reshare"],
  );
  const dec23Trial = dec23.find((event) => event.slot_key === "tgt-trial-reel");
  assert.equal(dec23Trial.title, "Setting a table for women who give (Trial Reel, Hook A)");
  assert.equal(dec23Trial.time, "1:00 pm");
  assert.equal(dec23Trial.sort_minutes, 780);
  assert.equal(dec23Trial.status, "approved");
  assert.equal(dec23Trial.status_label, "Ready to publish");
  assert.equal(dec23Trial.source, "clickup");
  assert.equal(dec23Trial.clickup_url, "https://app.clickup.com/t/14z97xgp2ha");
  assert.equal(
    dec23Trial.notes,
    "Ready to publish. Both hooks now have TGT logo end cards and Hook B uses TABLE. Confirm posting history before reposting if run retroactively.",
  );
  const dec23Peg = dec23.find((event) => event.slot_key === "peg-grid");
  assert.equal(dec23Peg.title, "The outcome behind the event");
  assert.equal(dec23Peg.time, "3:00 pm");
  assert.equal(dec23Peg.status, "held");
  assert.equal(dec23Peg.source, "clickup");
  assert.equal(dec23Peg.clickup_url, "https://app.clickup.com/t/14z97xgma5v");
  assert.equal(dec23Peg.assets_url, "https://drive.google.com/drive/folders/1VSD35V1USe48c02F4o8urU143MJi7tjC");
  assert.equal(dec23Peg.notes, "Slides 1 to 4 creative fixed. Still held pending PEG @perfecteventsoz ManyChat congratulations setup and confirming the 3 Dec approval still stands.");

  // 7, 8. Thu 24 Dec 2026: tgt-trial-reel approved (creative fixed), tgt-grid scheduled
  const dec24 = getEventsForDate("2026-12-24");
  assert.deepEqual(
    dec24.map((event) => event.label),
    ["TGT Story reshare 7:05am", "LinkedIn post", "Kajabi email 10am", "TGT Trial Reel: Approved", "TGT Grid: Scheduled", "TGT Poll 5pm"],
  );
  const dec24Trial = dec24.find((event) => event.slot_key === "tgt-trial-reel");
  assert.equal(dec24Trial.title, "Women changing the world rarely do it alone (Trial Reel)");
  assert.equal(dec24Trial.time, "1:00 pm");
  assert.equal(dec24Trial.sort_minutes, 780);
  assert.equal(dec24Trial.status, "approved");
  assert.equal(dec24Trial.status_label, "Ready to publish");
  assert.equal(dec24Trial.source, "clickup");
  assert.equal(dec24Trial.clickup_url, "https://app.clickup.com/t/14z97xgp2jf");
  assert.equal(
    dec24Trial.notes,
    "Ready to publish for the Thu 24 Dec trial reel slot. Both hooks now have TGT logo end cards and fixed audio.",
  );
  const dec24Tgt = dec24.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec24Tgt.title, "Early Bird Ends Tomorrow (Liliana Reel)");
  assert.equal(dec24Tgt.time, "3:00 pm");
  assert.equal(dec24Tgt.status, "scheduled");
  assert.equal(dec24Tgt.source, "clickup");
  assert.equal(dec24Tgt.notes, "Christmas Eve Reel. Scheduled by Jess.");

  // 9, 10. Fri 25 Dec 2026: peg-grid scheduled, tgt-grid scheduled
  const dec25 = getEventsForDate("2026-12-25");
  assert.deepEqual(
    dec25.map((event) => event.label),
    ["TGT Trial Reel", "PEG Grid: Scheduled", "TGT Grid: Scheduled", "PEG Story reshare"],
  );
  const dec25Peg = dec25.find((event) => event.slot_key === "peg-grid");
  assert.equal(dec25Peg.title, "Perfect Events Group Christmas Day Post");
  assert.equal(dec25Peg.time, "3:00 pm");
  assert.equal(dec25Peg.status, "scheduled");
  assert.equal(dec25Peg.source, "clickup");
  assert.equal(dec25Peg.notes, "Christmas Day post scheduled by Jess.");

  const dec25Tgt = dec25.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec25Tgt.title, "The Giving Table Christmas Day Post");
  assert.equal(dec25Tgt.time, "3:00 pm");
  assert.equal(dec25Tgt.status, "scheduled");
  assert.equal(dec25Tgt.source, "clickup");
  assert.equal(dec25Tgt.notes, "Christmas Day post scheduled by Jess.");

  // 11, 12. Sat 26 Dec 2026: TGT only (tgt-grid approved, tgt-trial-reel Hook A approved)
  const dec26 = getEventsForDate("2026-12-26");
  assert.deepEqual(
    dec26.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "TGT Trial Reel: Approved", "TGT Poll 5pm"],
  );
  assert.ok(dec26.every((event) => event.brand === "tgt"));
  const dec26Trial = dec26.find((event) => event.slot_key === "tgt-trial-reel");
  assert.equal(dec26Trial.title, "3 Ways to Give (Trial Reel, Hook A)");
  assert.equal(dec26Trial.time, "1:00 pm");
  assert.equal(dec26Trial.sort_minutes, 780);
  assert.equal(dec26Trial.status, "approved");
  assert.equal(dec26Trial.status_label, "Ready to publish");
  assert.equal(dec26Trial.source, "clickup");
  assert.equal(dec26Trial.clickup_url, null);
  assert.equal(dec26Trial.assets_url, "https://drive.google.com/drive/folders/1yRWLJi-h1RJlFwNh4pxlk_D4zY5Fyl-N");
  assert.match(dec26Trial.notes, /Instagram only, Facebook share turned off/);

  const dec26Tgt = dec26.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec26Tgt.title, "20% of Every Membership Goes to EmpowHer Fund Carousel");
  assert.equal(dec26Tgt.time, "7:00 am");
  assert.equal(dec26Tgt.sort_minutes, 420);
  assert.equal(dec26Tgt.status, "approved");
  assert.equal(dec26Tgt.status_label, "Ready to publish");
  assert.equal(dec26Tgt.source, "clickup");
  assert.equal(dec26Tgt.clickup_url, "https://app.clickup.com/t/14z97xgkrea");
  assert.equal(dec26Tgt.assets_url, "https://drive.google.com/drive/folders/1fPhmNzt507xxXC2DY8efEiKwlx-SiI3S");
  assert.equal(dec26Tgt.notes, "Ready to publish. Cleared by Nico. GIVE and caption fixed. Do not reuse EmpowHer poll 14z97xgph7c, already posted on 19 Dec.");

  // 13. Sun 27 Dec 2026: TGT daily trial reel (Hook B) only
  const dec27 = getEventsForDate("2026-12-27");
  assert.deepEqual(
    dec27.map((event) => event.label),
    ["TGT Trial Reel: Approved"],
  );
  const dec27Trial = dec27.find((event) => event.slot_key === "tgt-trial-reel");
  assert.equal(dec27Trial.title, "3 Ways to Give (Trial Reel, Hook B)");
  assert.equal(dec27Trial.time, "1:00 pm");
  assert.equal(dec27Trial.sort_minutes, 780);
  assert.equal(dec27Trial.status, "approved");
  assert.equal(dec27Trial.status_label, "Ready to publish");
  assert.equal(dec27Trial.source, "clickup");
  assert.equal(dec27Trial.clickup_url, null);
  assert.equal(dec27Trial.assets_url, "https://drive.google.com/drive/folders/1yRWLJi-h1RJlFwNh4pxlk_D4zY5Fyl-N");
  assert.match(dec27Trial.notes, /Instagram only, Facebook share turned off/);

  // 14. Mon 28 Dec 2026: peg-grid approved (moved from Sat 26 Dec)
  const dec28 = getEventsForDate("2026-12-28");
  assert.deepEqual(
    dec28.map((event) => event.label),
    ["TGT Trial Reel", "PEG Grid: Approved", "PEG Story reshare"],
  );
  const dec28Peg = dec28.find((event) => event.slot_key === "peg-grid");
  assert.equal(dec28Peg.id, "2026-12-28:peg-grid");
  assert.equal(dec28Peg.title, "What nobody tells you about event week");
  assert.equal(dec28Peg.time, "3:00 pm");
  assert.equal(dec28Peg.status, "approved");
  assert.equal(dec28Peg.source, "clickup");
  assert.equal(dec28Peg.clickup_url, "https://app.clickup.com/t/14z97xgmveg");
  assert.equal(dec28Peg.assets_url, "https://drive.google.com/drive/folders/1xeJ6NZ9ixHS0T_axHMnCXylOFe8vHkfg");
  assert.match(dec28Peg.notes, /Moved from Sat 26 Dec to Mon 28 Dec/);

  // 15. Tue 29 Dec 2026: tgt-grid approved
  const dec29 = getEventsForDate("2026-12-29");
  assert.deepEqual(
    dec29.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "LinkedIn post", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  const dec29Tgt = dec29.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec29Tgt.title, "Sometimes We Need to Receive Too Reel");
  assert.equal(dec29Tgt.time, "7:00 am");
  assert.equal(dec29Tgt.sort_minutes, 420);
  assert.equal(dec29Tgt.status, "approved");
  assert.equal(dec29Tgt.source, "clickup");
  assert.equal(dec29Tgt.clickup_url, "https://app.clickup.com/t/14z97xgpm27");
  assert.equal(dec29Tgt.assets_url, "https://drive.google.com/drive/folders/158oyXQhc3M96PH_LfrRc22OeXITmjXAl");
  assert.equal(dec29Tgt.notes, "Ready to publish. Jess approved the general Giving Table reel on 22 Dec. Separate from the LOOP static post. Comment GIVE to get more details. Original ClickUp date: 10 Jan 2027.");

  // 16. Wed 30 Dec 2026: peg-grid approved (shifted from Mon 28 Dec)
  const dec30 = getEventsForDate("2026-12-30");
  assert.deepEqual(
    dec30.map((event) => event.label),
    ["TGT Trial Reel", "PEG Grid: Approved", "PEG Story reshare"],
  );
  const dec30Peg = dec30.find((event) => event.slot_key === "peg-grid");
  assert.equal(dec30Peg.id, "2026-12-30:peg-grid");
  assert.equal(dec30Peg.title, "Things I wish I knew before I became an event producer");
  assert.equal(dec30Peg.time, "3:00 pm");
  assert.equal(dec30Peg.status, "approved");
  assert.equal(dec30Peg.status_label, "Ready to publish");
  assert.equal(dec30Peg.source, "clickup");
  assert.equal(dec30Peg.clickup_url, "https://app.clickup.com/t/14z97xgmvem");
  assert.equal(dec30Peg.assets_url, "https://drive.google.com/drive/folders/1J1yJ2r5BxnpKKnZIrN7O-za3fPCuDl86");
  assert.match(dec30Peg.notes, /Shifted from Mon 28 Dec to Wed 30 Dec/);

  // 16. Thu 31 Dec 2026: tgt-grid approved (creative fixed + LEADER verified live)
  const dec31 = getEventsForDate("2026-12-31");
  assert.deepEqual(
    dec31.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "LinkedIn post", "Kajabi email 10am", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  const dec31Tgt = dec31.find((event) => event.slot_key === "tgt-grid");
  assert.equal(dec31Tgt.title, "LOOP: Is This Room for You Carousel");
  assert.equal(dec31Tgt.time, "7:00 am");
  assert.equal(dec31Tgt.sort_minutes, 420);
  assert.equal(dec31Tgt.status, "approved");
  assert.equal(dec31Tgt.status_label, "Ready to publish");
  assert.equal(dec31Tgt.source, "clickup");
  assert.equal(dec31Tgt.clickup_url, "https://app.clickup.com/t/14z97xgpm2a");
  assert.equal(dec31Tgt.assets_url, "https://drive.google.com/drive/folders/1Gs_jmN3aiaBt2QUdgUPWTXSunzJ4Bt2s");
  assert.equal(dec31Tgt.notes, "Ready to publish. Slide 1 replaced. Standard post-Early Bird price is $295, matching the live LOOP page. ManyChat LEADER automation is verified live. Original ClickUp date: 19 Jan 2027.");

  // 18. Sat 2 Jan 2027: TGT only (tgt-grid approved, ROOMS verified live)
  const jan02 = getEventsForDate("2027-01-02");
  assert.deepEqual(
    jan02.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  assert.ok(jan02.every((event) => event.brand === "tgt"));
  const jan02Tgt = jan02.find((event) => event.slot_key === "tgt-grid");
  assert.equal(jan02Tgt.title, "LOOP: Save the Date Post");
  assert.equal(jan02Tgt.time, "7:00 am");
  assert.equal(jan02Tgt.sort_minutes, 420);
  assert.equal(jan02Tgt.status, "approved");
  assert.equal(jan02Tgt.status_label, "Ready to publish");
  assert.equal(jan02Tgt.source, "clickup");
  assert.equal(jan02Tgt.clickup_url, "https://app.clickup.com/t/14z97xgpm29");
  assert.equal(jan02Tgt.assets_url, "https://drive.google.com/drive/folders/1-A_ZJXsaefdWOUgYJfbll7euEAQQsrTo");
  assert.equal(jan02Tgt.notes, "Ready to publish. Standard post-Early Bird price is $295. ManyChat ROOMS and LEADER ticket link -> https://www.thegivingtable.com.au/leaders-of-our-pack-2027 are verified live. Original ClickUp date: 16 Jan 2027.");

  // Verify Christmas Day (25 Dec) and Mon 28 Dec 2026 through Tue 12 Jan 2027 keep daily TGT Trial Reel placeholders at 1:00 pm
  for (const dateKey of [
    "2026-12-25",
    ...Array.from({ length: 16 }, (_, idx) => {
      const day = new Date(Date.UTC(2026, 11, 28 + idx));
      return day.toISOString().slice(0, 10);
    }),
  ]) {
    const trialEvents = getEventsForDate(dateKey).filter((event) => event.slot_key === "tgt-trial-reel");
    assert.equal(trialEvents.length, 1, `expected exactly one tgt-trial-reel on ${dateKey}`);
    assert.equal(trialEvents[0].source, "placeholder", `expected placeholder tgt-trial-reel on ${dateKey}`);
    assert.equal(trialEvents[0].status, "placeholder", `expected placeholder status on ${dateKey}`);
    assert.equal(trialEvents[0].label, "TGT Trial Reel");
    assert.equal(trialEvents[0].time, "1:00 pm");
    assert.equal(trialEvents[0].sort_minutes, 780);
  }

  // 19. Tue 5 Jan 2027: tgt-grid approved (spaced after 2 Jan LOOP post)
  const jan05 = getEventsForDate("2027-01-05");
  assert.deepEqual(
    jan05.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "LinkedIn post", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  const jan05Tgt = jan05.find((event) => event.slot_key === "tgt-grid");
  assert.equal(jan05Tgt.id, "2027-01-05:tgt-grid");
  assert.equal(jan05Tgt.title, "What to do in the 48 hours after an event");
  assert.equal(jan05Tgt.channel, "Instagram Carousel");
  assert.equal(jan05Tgt.time, "7:00 am");
  assert.equal(jan05Tgt.sort_minutes, 420);
  assert.equal(jan05Tgt.status, "approved");
  assert.equal(jan05Tgt.status_label, "Ready to publish");
  assert.equal(jan05Tgt.source, "clickup");
  assert.equal(jan05Tgt.clickup_url, "https://app.clickup.com/t/14z97xgp2h3");
  assert.equal(jan05Tgt.assets_url, "https://drive.google.com/drive/folders/1ZCBHTXjlto2irC_9QfosntUMdDvwOo9H");
  assert.match(jan05Tgt.notes, /8 verified slides/);
  assert.match(jan05Tgt.notes, /IG Comment - FOLLOW UP/);
  assert.doesNotMatch(jan05Tgt.notes, /email template/i);

  // Sun 3 Jan 2027: TGT daily trial reel only
  const jan03 = getEventsForDate("2027-01-03");
  assert.deepEqual(
    jan03.map((event) => event.label),
    ["TGT Trial Reel"],
  );
  assert.equal(jan03[0].source, "placeholder");

  // 21. Thu 7 Jan 2027: tgt-grid approved (Your 2027 Intention, moved from Sun 27 Dec)
  const jan07 = getEventsForDate("2027-01-07");
  assert.deepEqual(
    jan07.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "LinkedIn post", "Kajabi email 10am", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  const jan07Tgt = jan07.find((event) => event.slot_key === "tgt-grid");
  assert.equal(jan07Tgt.id, "2027-01-07:tgt-grid");
  assert.equal(jan07Tgt.title, "LOOP: Your 2027 Intention Carousel");
  assert.equal(jan07Tgt.time, "7:00 am");
  assert.equal(jan07Tgt.sort_minutes, 420);
  assert.equal(jan07Tgt.status, "approved");
  assert.equal(jan07Tgt.status_label, "Ready to publish");
  assert.equal(jan07Tgt.source, "clickup");
  assert.equal(jan07Tgt.clickup_url, "https://app.clickup.com/t/14z97xgpm25");
  assert.equal(jan07Tgt.assets_url, "https://drive.google.com/drive/folders/1o-QTXzPrV6YewDYQvNWGf9NLCeUQTpkT");
  assert.match(jan07Tgt.notes, /Moved from Sun 27 Dec to Thu 7 Jan/);
  assert.match(jan07Tgt.notes, /Original ClickUp date: 2 Jan 2027\./);

  // 22. Sat 9 Jan 2027: TGT only (They Sit at Your Table, moved from Sun 3 Jan)
  const jan09 = getEventsForDate("2027-01-09");
  assert.deepEqual(
    jan09.map((event) => event.label),
    ["TGT Grid: Approved", "TGT Story reshare 7:05am", "TGT Trial Reel", "TGT Poll 5pm"],
  );
  assert.ok(jan09.every((event) => event.brand === "tgt"));
  const jan09Tgt = jan09.find((event) => event.slot_key === "tgt-grid");
  assert.equal(jan09Tgt.id, "2027-01-09:tgt-grid");
  assert.equal(jan09Tgt.title, "LOOP: They Sit at Your Table Carousel");
  assert.equal(jan09Tgt.channel, "Instagram Carousel");
  assert.equal(jan09Tgt.time, "7:00 am");
  assert.equal(jan09Tgt.sort_minutes, 420);
  assert.equal(jan09Tgt.status, "approved");
  assert.equal(jan09Tgt.status_label, "Ready to publish");
  assert.equal(jan09Tgt.source, "clickup");
  assert.equal(jan09Tgt.clickup_url, "https://app.clickup.com/t/14z97xgpm1z");
  assert.equal(jan09Tgt.assets_url, "https://drive.google.com/drive/folders/1viTwacAmfByymRFxyOb8w9CDTxG2F4ui");
  assert.match(jan09Tgt.notes, /\$295 standard \/ \$5,000 VIP/);
  assert.match(jan09Tgt.notes, /4 verified slides/);
  assert.match(jan09Tgt.notes, /Moved from Sun 3 Jan to Sat 9 Jan/);

  // Sun 10 Jan 2027: TGT daily trial reel only
  assert.deepEqual(
    getEventsForDate("2027-01-10").map((event) => event.label),
    ["TGT Trial Reel"],
  );

  // Verify every future Saturday (26 Dec onwards in Dec/Jan) is TGT only and every future Sunday is TGT Trial Reel only
  for (const grid of [buildMonthGrid(2026, 11), buildMonthGrid(2027, 0)]) {
    for (const day of grid.days) {
      if (day.dateKey < "2026-12-26") continue;
      const dow = new Date(`${day.dateKey}T00:00:00Z`).getUTCDay();
      if (dow === 6) {
        assert.ok(day.events.every((event) => event.brand === "tgt"), `Saturday ${day.dateKey} must be TGT only`);
      }
      if (dow === 0) {
        assert.deepEqual(day.events.map((event) => event.slot_key), ["tgt-trial-reel"], `Sunday ${day.dateKey} must be tgt-trial-reel only`);
      }
    }
  }

  // Future non-listed date remains untouched recurring placeholders
  const jan04 = getEventsForDate("2027-01-04");
  assert.ok(jan04.every((event) => event.source === "placeholder" && event.status === "placeholder"));
});

test("calendar data, output and touched files contain no em dashes or en dashes", async () => {
  const forbidden = /[\u2013\u2014]/;
  const serialized = JSON.stringify({
    CALENDAR_BRANDS,
    CALENDAR_SLOTS,
    CALENDAR_DATED_EVENTS,
    STATUS_LABELS,
    dec2026: buildMonthGrid(2026, 11, { todayKey: "2026-12-22" }),
    jan2027: buildMonthGrid(2027, 0, { todayKey: "2026-12-22" }),
  });
  assert.doesNotMatch(serialized, forbidden, "found em dash or en dash in calendar data/output");

  for (const relPath of [
    "../calendar.js",
    "./calendar.test.js",
    "../index.html",
    "../api.js",
    "../app.js",
    "../styles.css",
  ]) {
    const content = await readFile(new URL(relPath, import.meta.url), "utf8");
    assert.doesNotMatch(content, forbidden, `found em dash or en dash in ${relPath}`);
  }
});

test("holiday holds stay visible even when the task is approved", () => {
  const held = CALENDAR_DATED_EVENTS.filter(event => event.status === "held");
  assert.equal(held.length, 1);
  assert.equal(held[0].id, "2026-12-23:peg-grid");
  assert.equal(CALENDAR_DATED_EVENTS.filter(event => event.status === "approved").length, 15);
  for (const event of held) {
    const syncedEvents = [{ ...event, status: "approved", status_label: "Approved", notes: "Ready to publish" }];
    const matches = getEventsForDate(event.date, { syncedEvents }).filter(item => item.slot_key === event.slot_key);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].status_label, "Held");
    assert.doesNotMatch(matches[0].notes, /ready to publish/i);
    assert.equal(matches[0].notes, event.notes);
  }
});
