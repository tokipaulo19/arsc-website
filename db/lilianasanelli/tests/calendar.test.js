import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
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
