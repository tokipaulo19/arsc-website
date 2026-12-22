import assert from "node:assert/strict";
import test from "node:test";
import { aggregateManychatEvents, getManychatDefaultFlowId, handleManychatEvent } from "../../../lib/manychat.js";

function setup(extraEnv = {}) {
  const values = new Map();
  return {
    values,
    env: {
      MANYCHAT_WEBHOOK_SECRET: "test-secret",
      KAJABI_EVENTS: {
        async get(key, options) {
          const value = values.get(key);
          return value && options?.type === "json" ? JSON.parse(value) : value ?? null;
        },
        async put(key, value) {
          values.set(key, value);
        },
      },
      ...extraEnv,
    },
  };
}

const flow_id = getManychatDefaultFlowId();
const req = (body, token = "test-secret") => new Request("https://example.com/api/manychat/events", {
  method: "POST",
  headers: { authorization: `Bearer ${token}` },
  body: JSON.stringify({ flow_id, ...body }),
});

test("ManyChat receiver authenticates before storing and rejects personal data", async () => {
  const { env, values } = setup();
  assert.equal((await handleManychatEvent(req({ event: "link_message", contact_id: "1234" }, "wrong"), env)).status, 404);
  assert.equal((await handleManychatEvent(req({ event: "link_message", contact_id: "1234", email: "private@example.com" }), env)).status, 400);
  assert.equal(values.size, 0);
});

test("ManyChat events deduplicate per recipient/day and attribute later clicks to the message cohort", async () => {
  const { env, values } = setup();
  const options = { now: "2026-10-19T01:00:00Z" };
  const first = await (await handleManychatEvent(req({ event: "link_message", contact_id: "123456789012345" }), env, options)).json();
  const repeat = await (await handleManychatEvent(req({ event: "link_message", contact_id: "123456789012345" }), env, options)).json();
  assert.equal(first.tracking_id, repeat.tracking_id);
  assert.match(first.tracking_id, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify([...values]), /123456789012345/);
  for (let i = 0; i < 2; i += 1) {
    await handleManychatEvent(req({ event: "link_click", tracking_id: first.tracking_id }), env, { now: "2026-10-20T01:00:00Z" });
  }
  const sent = [...values].filter(([key]) => key.startsWith("manychat:sent:")).map(([, value]) => JSON.parse(value));
  const clicks = [...values].filter(([key]) => key.startsWith("manychat:click:")).map(([, value]) => JSON.parse(value));
  const [row] = aggregateManychatEvents(sent, clicks);
  assert.equal(row.snapshot_date, "2026-10-19");
  assert.equal(row.tracked_link_recipients, 1);
  assert.equal(row.tracked_link_clickers, 1);
  assert.equal(row.automation_sends, null);
  assert.equal(row.link_clicks, null);
  assert.equal(sent.length, 1);
  assert.equal(clicks.length, 1);
});

test("unknown ManyChat clicks never invent message or click totals", async () => {
  const { env, values } = setup();
  const result = await (await handleManychatEvent(req({ event: "link_click", tracking_id: "a".repeat(64) }), env)).json();
  assert.equal(result.recorded, false);
  assert.equal(values.size, 0);
});

test("button actions resolve the latest opaque cohort without storing contact IDs", async () => {
  const { env, values } = setup();
  await handleManychatEvent(req({ event: "link_click", contact_id: "123456789012345" }), env);
  assert.equal(values.size, 0);
  await handleManychatEvent(req({ event: "link_message", contact_id: "123456789012345" }), env, { now: "2026-10-19T01:00:00Z" });
  const response = await (await handleManychatEvent(req({ event: "link_click", contact_id: "123456789012345" }), env, { now: "2026-10-20T01:00:00Z" })).json();
  assert.equal(response.recorded, true);
  assert.doesNotMatch(JSON.stringify([...values]), /123456789012345/);
  const click = [...values].find(([key]) => key.startsWith("manychat:click:"));
  assert.equal(JSON.parse(click[1]).snapshot_date, "2026-10-19");
});

test("ManyChat accepts safe flow IDs for keyword flows and honours optional allowlist", async () => {
  const { env } = setup();
  for (const id of ["NETWORK", "GIVE", "ROOMS", "TABLE", "content20261222_001"]) {
    const res = await handleManychatEvent(
      new Request("https://example.com/api/manychat/events", {
        method: "POST",
        headers: { authorization: "Bearer test-secret" },
        body: JSON.stringify({ flow_id: id, event: "link_message", contact_id: "555" }),
      }),
      env,
      { now: "2026-12-22T02:00:00Z" },
    );
    assert.equal(res.status, 200, `expected flow_id ${id} to be accepted`);
  }

  const bad = await handleManychatEvent(
    new Request("https://example.com/api/manychat/events", {
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
      body: JSON.stringify({ flow_id: "bad flow/id", event: "link_message", contact_id: "555" }),
    }),
    env,
  );
  assert.equal(bad.status, 400);

  const restricted = setup({ MANYCHAT_ALLOWED_FLOW_IDS: "NETWORK,GIVE" });
  const denied = await handleManychatEvent(
    new Request("https://example.com/api/manychat/events", {
      method: "POST",
      headers: { authorization: "Bearer test-secret" },
      body: JSON.stringify({ flow_id: "TABLE", event: "link_message", contact_id: "555" }),
    }),
    restricted.env,
  );
  assert.equal(denied.status, 400);
});
