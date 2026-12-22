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

test("placeholder weekly cadence matches the recurring TGT, PEG and Kajabi slots in chronological order", () => {
  // Monday (2026-12-07)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-07").map((event) => event.label),
    ["TGT Trial reel", "PEG Grid 3pm", "PEG Story reshare"],
  );
  // Tuesday (2026-12-22)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-22").map((event) => event.label),
    ["TGT Morning reshare", "LinkedIn post", "TGT Trial reel", "TGT Grid 3pm", "TGT Poll 5pm"],
  );
  // Wednesday (2026-12-02)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-02").map((event) => event.label),
    ["TGT Trial reel", "PEG Grid 3pm", "PEG Story reshare"],
  );
  // Thursday (2026-12-03)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-03").map((event) => event.label),
    ["TGT Morning reshare", "LinkedIn post", "Kajabi email 10am", "TGT Trial reel", "TGT Grid 3pm", "TGT Poll 5pm"],
  );
  // Friday (2026-12-04)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-04").map((event) => event.label),
    ["TGT Trial reel", "PEG Grid 3pm", "PEG Story reshare"],
  );
  // Saturday (2026-12-05)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-05").map((event) => event.label),
    ["TGT Morning reshare", "LinkedIn post", "TGT Trial reel", "PEG Grid 3pm", "TGT Grid 3pm", "PEG Story reshare", "TGT Poll 5pm"],
  );
  // Sunday (2026-12-06)
  assert.deepEqual(
    getPlaceholderEventsForDate("2026-12-06").map((event) => event.label),
    ["TGT Morning reshare", "TGT Trial reel", "TGT Grid 3pm", "TGT Poll 5pm"],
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

test("calendar brand filter isolates brand schedules and matches published posts by Melbourne date", () => {
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "peg" }).map((event) => event.label),
    ["PEG Grid 3pm", "PEG Story reshare"],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "linkedin" }).map((event) => event.label),
    ["LinkedIn post"],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-27", { brandFilter: "linkedin" }),
    [],
  );
  assert.deepEqual(
    getEventsForDate("2026-12-26", { brandFilter: "empowher" }),
    [],
  );
  const matches = matchPublishedPostsForDate(
    [
      { post_id: "1", post_title: "Morning post", published_at: "2026-12-21T23:00:00Z" }, // 2026-12-22 10:00 AEDT
      { post_id: "2", post_title: "Earlier post", published_at: "2026-12-20T05:00:00Z" },
    ],
    "2026-12-22",
    "Australia/Melbourne",
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].post_id, "1");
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
});

test("six confirmed 22 Dec 2026 dated entries appear accurately while preserving recurring slots", () => {
  assert.equal(CALENDAR_DATED_EVENTS.length, 6);

  // Sun 20 Dec 2026: TGT live Reel replaces tgt-grid while keeping other Sunday slots
  const dec20 = getEventsForDate("2026-12-20");
  assert.deepEqual(
    dec20.map((event) => event.label),
    ["TGT Morning reshare", "TGT Trial reel", "TGT Grid: Live", "TGT Poll 5pm"],
  );
  const dec20Live = dec20.find((event) => event.id === "2026-12-20:tgt-grid");
  assert.equal(dec20Live.title, "Why Women Still Under-Refer Other Women");
  assert.equal(dec20Live.channel, "Instagram Reel");
  assert.equal(dec20Live.time, "3:58 pm AEST");
  assert.equal(dec20Live.status, "posted");
  assert.equal(dec20Live.status_label, "Live");
  assert.equal(dec20Live.post_permalink, "https://www.instagram.com/reel/DhKNLZOjU4X/");
  assert.equal(dec20Live.clickup_url, null);
  assert.equal(dec20Live.assets_url, null);
  assert.equal(dec20Live.source, "placeholder");
  assert.match(dec20Live.notes, /3:58 pm Brisbane/);

  // Tue 22 Dec 2026: TGT live Carousel replaces tgt-grid and PEG reel adds alongside Tuesday slots
  const dec22 = getEventsForDate("2026-12-22");
  assert.deepEqual(
    dec22.map((event) => event.label),
    ["TGT Morning reshare", "LinkedIn post", "TGT Trial reel", "PEG: Jess posting reel", "TGT Grid: Live", "TGT Poll 5pm"],
  );
  const dec22Tgt = dec22.find((event) => event.id === "2026-12-22:tgt-grid");
  assert.equal(dec22Tgt.title, "Networking to Give vs Networking to Get Carousel");
  assert.equal(dec22Tgt.channel, "Instagram Carousel");
  assert.equal(dec22Tgt.time, "3:33 pm AEST");
  assert.equal(dec22Tgt.status, "posted");
  assert.equal(dec22Tgt.status_label, "Live");
  assert.equal(dec22Tgt.post_permalink, "https://www.instagram.com/p/DhPT6LzmCXJ/");
  assert.match(dec22Tgt.notes, /3:33 pm Brisbane/);
  assert.match(dec22Tgt.notes, /1:33 pm Manila/);
  assert.match(dec22Tgt.notes, /ManyChat NETWORK/);

  const dec22Peg = dec22.find((event) => event.id === "2026-12-22:peg-jess-reel");
  assert.equal(dec22Peg.brand, "peg");
  assert.equal(dec22Peg.title, "Jess is posting a reel of Liliana on Perfect Events Group today");
  assert.equal(dec22Peg.channel, "Instagram Reel");
  assert.equal(dec22Peg.time, "Time TBC");
  assert.equal(dec22Peg.status, "scheduled");
  assert.equal(dec22Peg.status_label, "Handled by Jess");
  assert.match(dec22Peg.notes, /No ARSC PEG post needed today/);

  // Brand filter includes the Tue PEG dated entry cleanly
  assert.deepEqual(
    getEventsForDate("2026-12-22", { brandFilter: "peg" }).map((event) => event.label),
    ["PEG: Jess posting reel"],
  );

  // Thu 24 Dec 2026 (Christmas Eve): Early Bird Ends Tomorrow switched to Reel
  const dec24 = getEventsForDate("2026-12-24");
  assert.deepEqual(
    dec24.map((event) => event.label),
    ["TGT Morning reshare", "LinkedIn post", "Kajabi email 10am", "TGT Trial reel", "TGT Grid: Reel", "TGT Poll 5pm"],
  );
  const dec24Reel = dec24.find((event) => event.id === "2026-12-24:tgt-grid");
  assert.equal(dec24Reel.title, "Early Bird Ends Tomorrow (Reel: Liliana talking-head video with captions)");
  assert.equal(dec24Reel.channel, "Instagram Reel");
  assert.equal(dec24Reel.status, "placeholder");
  assert.equal(dec24Reel.status_label, "Reel (was static post)");
  assert.match(dec24Reel.notes, /Christmas Eve/);
  assert.match(dec24Reel.notes, /talking-head video with captions/);

  // Fri 25 Dec 2026 (Christmas Day): PEG and TGT scheduled by Jess alongside recurring Fri slots
  const dec25 = getEventsForDate("2026-12-25");
  assert.deepEqual(
    dec25.map((event) => event.label),
    ["TGT Trial reel", "PEG Grid: Jess", "TGT Grid: Jess", "PEG Story reshare"],
  );
  const dec25Peg = dec25.find((event) => event.id === "2026-12-25:peg-grid");
  assert.equal(dec25Peg.brand, "peg");
  assert.equal(dec25Peg.title, "Perfect Events Group Christmas Day post, scheduled by Jess");
  assert.equal(dec25Peg.time, "Time TBC");
  assert.equal(dec25Peg.status, "scheduled");
  assert.equal(dec25Peg.status_label, "Scheduled / Handled by Jess");

  const dec25Tgt = dec25.find((event) => event.id === "2026-12-25:tgt-grid");
  assert.equal(dec25Tgt.brand, "tgt");
  assert.equal(dec25Tgt.title, "The Giving Table Christmas Day post, scheduled by Jess");
  assert.equal(dec25Tgt.time, "Time TBC");
  assert.equal(dec25Tgt.status, "scheduled");
  assert.equal(dec25Tgt.status_label, "Scheduled / Handled by Jess");
  assert.match(dec25Tgt.notes, /TGT socials/);

  assert.deepEqual(
    getEventsForDate("2026-12-25", { brandFilter: "tgt" }).map((event) => event.label),
    ["TGT Trial reel", "TGT Grid: Jess"],
  );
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
