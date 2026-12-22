import assert from "node:assert/strict";
import test from "node:test";
import {
  extractDriveFolderUrl,
  fetchClickupCalendar,
  isExcludedClickupStatus,
  mapClickupStatus,
  mapClickupTaskToEvent,
  resolveClickupSlotKey,
  toBrisbaneDateParts,
} from "../../../lib/clickup.js";
import { handleClickupCalendar } from "../../../src/worker.js";

test("missing ClickUp token or list IDs return not_connected with HTTP 200", async () => {
  const emptyRes = await handleClickupCalendar(
    new Request("https://example.com/api/clickup/calendar"),
    {},
  );
  assert.equal(emptyRes.status, 200);
  assert.equal(emptyRes.headers.get("cache-control"), "public, max-age=300");
  assert.deepEqual(await emptyRes.json(), {
    source: "clickup",
    status: "not_connected",
    synced_at: null,
    events: [],
    error_message: null,
  });

  const missingLists = await fetchClickupCalendar({ CLICKUP_API_TOKEN: "pk_test_123" });
  assert.equal(missingLists.status, "not_connected");
  assert.deepEqual(missingLists.events, []);
});

test("ClickUp mapping excludes Jess - For Review, converts dates in Australia/Brisbane, extracts Drive links, and maps statuses/slots", async () => {
  assert.equal(isExcludedClickupStatus("Jess - For Review"), true);
  assert.equal(isExcludedClickupStatus("for review"), true);
  assert.equal(isExcludedClickupStatus("Approved"), false);

  assert.deepEqual(mapClickupStatus("Live"), { status: "posted", status_label: "Live" });
  assert.deepEqual(mapClickupStatus("posted"), { status: "posted", status_label: "Live" });
  assert.deepEqual(mapClickupStatus("Approved"), { status: "approved", status_label: "Approved" });
  assert.deepEqual(mapClickupStatus("Scheduled"), { status: "scheduled", status_label: "Scheduled" });

  // 2026-12-22T13:58:00Z is 23:58 on 22 Dec 2026 in Australia/Brisbane (AEST, UTC+10)
  // whereas it is already 23 Dec 2026 in Melbourne (AEDT, UTC+11).
  const brisbane = toBrisbaneDateParts(String(Date.parse("2026-12-22T13:58:00Z")));
  assert.equal(brisbane.date, "2026-12-22");
  assert.equal(brisbane.time, "11:58 pm");
  assert.equal(brisbane.sort_minutes, 1438);

  assert.equal(resolveClickupSlotKey({ name: "Setting a table (Trial Reel)" }), "tgt-trial-reel");
  assert.equal(resolveClickupSlotKey({ name: "TGT Evening Poll" }), "tgt-poll");
  assert.equal(resolveClickupSlotKey({ name: "Perfect Events Group carousel" }), "peg-grid");
  assert.equal(resolveClickupSlotKey({ name: "Tuesday LinkedIn post" }), "linkedin-post");
  assert.equal(resolveClickupSlotKey({ name: "Thursday Kajabi newsletter" }), "kajabi-email");
  assert.equal(resolveClickupSlotKey({ name: "20% of Every Membership Carousel" }), "tgt-grid");

  assert.equal(
    extractDriveFolderUrl({
      custom_fields: [{ name: "Assets Folder", value: "https://drive.google.com/drive/folders/abc123XYZ" }],
      description: "Fallback https://drive.google.com/drive/folders/otherFolder",
    }),
    "https://drive.google.com/drive/folders/abc123XYZ",
  );
  assert.equal(
    extractDriveFolderUrl({
      attachments: [{ url: "https://drive.google.com/drive/folders/attFolder999" }],
    }),
    "https://drive.google.com/drive/folders/attFolder999",
  );

  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), authorization: options.headers.authorization });
    return Response.json({
      tasks: [
        {
          id: "rev1",
          name: "Draft awaiting Jess",
          status: { status: "Jess - For Review" },
          due_date: String(Date.parse("2026-12-23T03:00:00Z")),
          url: "https://app.clickup.com/t/rev1",
        },
        {
          id: "peg1",
          name: "The outcome behind the event",
          status: { status: "approved" },
          due_date: String(Date.parse("2026-12-23T05:00:00Z")),
          url: "https://app.clickup.com/t/peg1",
          list: { name: "Perfect Events Group" },
          description: "Assets here: https://drive.google.com/drive/folders/1VSD35V1USe48c02F4o8urU143MJi7tjC",
        },
        {
          id: "tgt1",
          name: "Networking carousel",
          status: { status: "live" },
          due_date: String(Date.parse("2026-12-22T05:33:00Z")),
          url: "https://app.clickup.com/t/tgt1",
          custom_fields: [{ name: "Instagram URL", value: "https://www.instagram.com/p/DhPT6LzmCXJ/" }],
        },
        {
          id: "badurl",
          name: "Trial Reel hook A",
          status: { status: "scheduled" },
          due_date: String(Date.parse("2026-12-24T03:00:00Z")),
          url: "javascript:alert(1)",
        },
      ],
      last_page: true,
    });
  };

  const result = await fetchClickupCalendar(
    { CLICKUP_API_TOKEN: "pk_secret_value", CLICKUP_CALENDAR_LIST_IDS: "901234, bad id" },
    fetchImpl,
    { now: "2026-12-22T14:40:00Z" },
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].authorization, "pk_secret_value");
  assert.equal(result.source, "clickup");
  assert.equal(result.status, "ok");
  assert.equal(result.synced_at, "2026-12-22T14:40:00.000Z");
  assert.equal(result.events.length, 3);
  assert.equal(result.events.some((event) => event.id === "clickup:rev1"), false);

  const liveEvent = result.events[0];
  assert.equal(liveEvent.date, "2026-12-22");
  assert.equal(liveEvent.time, "3:33 pm");
  assert.equal(liveEvent.status, "posted");
  assert.equal(liveEvent.slot_key, "tgt-grid");
  assert.equal(liveEvent.post_permalink, "https://www.instagram.com/p/DhPT6LzmCXJ/");

  const pegEvent = result.events[1];
  assert.equal(pegEvent.slot_key, "peg-grid");
  assert.equal(pegEvent.status, "approved");
  assert.equal(pegEvent.assets_url, "https://drive.google.com/drive/folders/1VSD35V1USe48c02F4o8urU143MJi7tjC");

  const trialEvent = result.events[2];
  assert.equal(trialEvent.slot_key, "tgt-trial-reel");
  assert.equal(trialEvent.status, "scheduled");
  assert.equal(trialEvent.clickup_url, null);

  assert.equal(mapClickupTaskToEvent({ id: "no-date", status: { status: "approved" } }), null);
});

test("ClickUp API errors return safe error status without leaking token", async () => {
  const secret = "pk_super_secret_token_999";
  const result = await fetchClickupCalendar(
    { CLICKUP_API_TOKEN: secret, CLICKUP_CALENDAR_LIST_IDS: "123456" },
    async () => new Response(`Unauthorized ${secret}`, { status: 401 }),
  );
  assert.equal(result.source, "clickup");
  assert.equal(result.status, "error");
  assert.deepEqual(result.events, []);
  assert.doesNotMatch(JSON.stringify(result), /pk_super_secret_token_999/);

  const thrown = await fetchClickupCalendar(
    { CLICKUP_API_TOKEN: secret, CLICKUP_CALENDAR_LIST_IDS: "123456" },
    async () => {
      throw new Error(`Network failed with ${secret}`);
    },
  );
  assert.equal(thrown.status, "error");
  assert.match(thrown.error_message, /\[redacted\]/);
  assert.doesNotMatch(thrown.error_message, /pk_super_secret_token_999/);
});
