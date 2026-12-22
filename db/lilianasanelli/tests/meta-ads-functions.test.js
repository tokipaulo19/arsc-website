import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchMetaAdsSnapshot,
  getCachedMetaAds,
  normalizeAdAccountId,
  refreshMetaAdsReporting,
} from "../../../lib/meta-ads.js";

function makeKv(initial = []) {
  const values = new Map(initial);
  return {
    values,
    kv: {
      async get(key, options) {
        const value = values.get(key) ?? null;
        return options?.type === "json" && value ? JSON.parse(value) : value;
      },
      async put(key, value) {
        values.set(key, value);
      },
    },
  };
}

test("missing Meta token or empty ad account returns not_connected", async () => {
  assert.equal(normalizeAdAccountId(undefined), "1047246224419003");
  assert.equal(normalizeAdAccountId("act_1047246224419003"), "1047246224419003");
  assert.equal(normalizeAdAccountId(""), null);

  const noToken = await fetchMetaAdsSnapshot({});
  assert.equal(noToken.sourceMeta.status, "not_connected");
  assert.deepEqual(noToken.adsDaily, []);

  const emptyAccount = await fetchMetaAdsSnapshot({
    META_ACCESS_TOKEN: "tok",
    META_AD_ACCOUNT_ID: "",
  });
  assert.equal(emptyAccount.sourceMeta.status, "not_connected");
  assert.deepEqual(emptyAccount.adsDaily, []);
});

test("successful Meta Ads Graph API response maps daily account insights with act_ prefix and Bearer header", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), authorization: options.headers.authorization });
    return Response.json({
      data: [
        {
          date_start: "2026-12-20",
          spend: "42.50",
          reach: "1800",
          impressions: "2400",
          inline_link_clicks: "65",
          account_currency: "aud",
          actions: [
            { action_type: "landing_page_view", value: "48" },
            { action_type: "purchase", value: "2" },
          ],
        },
        {
          date_start: "2026-12-21",
          spend: "17.25",
          reach: "900",
          impressions: "1200",
          inline_link_clicks: "20",
        },
      ],
    });
  };

  const result = await fetchMetaAdsSnapshot(
    { META_ACCESS_TOKEN: "secret-meta-token", META_GRAPH_VERSION: "v26.0" },
    fetchImpl,
    { now: "2026-12-22T14:00:00Z" },
  );

  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/v26\.0\/act_1047246224419003\/insights\?/);
  assert.equal(calls[0].authorization, "Bearer secret-meta-token");
  assert.doesNotMatch(calls[0].url, /secret-meta-token/);

  assert.equal(result.sourceMeta.status, "ok");
  assert.equal(result.sourceMeta.ad_account_id, "1047246224419003");
  assert.equal(result.sourceMeta.spend_60d, 59.75);
  assert.equal(result.adsDaily.length, 2);
  assert.deepEqual(result.adsDaily[0], {
    date: "2026-12-20",
    account_id: "1047246224419003",
    account_username: "givingtablebylilianasanelli",
    post_id: null,
    spend: 42.5,
    reach: 1800,
    impressions: 2400,
    link_clicks: 65,
    landing_page_views: 48,
    conversions: 2,
    currency: "AUD",
  });
  assert.equal(result.adsDaily[1].landing_page_views, null);
  assert.equal(result.adsDaily[1].conversions, null);
});

test("Meta Ads permission denial (code 200 / ads_read) returns graceful error without throwing or leaking token", async () => {
  const token = "EAA_FAKE_PRIVATE_TOKEN_12345";
  const result = await fetchMetaAdsSnapshot(
    { META_ACCESS_TOKEN: token, META_AD_ACCOUNT_ID: "1047246224419003" },
    async () => Response.json(
      {
        error: {
          message: `(#200) Requires ads_read permission (${token})`,
          code: 200,
        },
      },
      { status: 403 },
    ),
    { now: "2026-12-22T14:00:00Z" },
  );

  assert.equal(result.sourceMeta.status, "error");
  assert.equal(result.sourceMeta.error_code, 200);
  assert.match(result.sourceMeta.error_message, /ads_read/);
  assert.doesNotMatch(JSON.stringify(result), /EAA_FAKE_PRIVATE_TOKEN_12345/);
  assert.deepEqual(result.adsDaily, []);

  const expired = await fetchMetaAdsSnapshot(
    { META_ACCESS_TOKEN: token },
    async () => Response.json({ error: { message: "Expired", code: 190 } }, { status: 401 }),
  );
  assert.equal(expired.sourceMeta.status, "error");
  assert.equal(expired.sourceMeta.error_code, 190);
  assert.match(expired.sourceMeta.error_message, /expired/i);
  assert.doesNotMatch(JSON.stringify(expired), /EAA_FAKE_PRIVATE_TOKEN_12345/);
});

test("refreshMetaAdsReporting caches snapshot in KV and preserves prior data on error", async () => {
  const { kv, values } = makeKv();
  const env = { META_ACCESS_TOKEN: "tok-1", META_REPORTING: kv };

  const ready = await getCachedMetaAds(env);
  assert.equal(ready.sourceMeta.status, "ready");
  assert.deepEqual(ready.adsDaily, []);

  const first = await refreshMetaAdsReporting(env, {
    now: "2026-12-22T14:00:00Z",
    fetchImpl: async () => Response.json({
      data: [{ date_start: "2026-12-22", spend: "10.00", reach: "100", impressions: "150", inline_link_clicks: "5" }],
    }),
  });
  assert.equal(first.sourceMeta.status, "ok");
  assert.ok(values.has("meta:ads:current"));

  const failed = await refreshMetaAdsReporting(env, {
    now: "2026-12-23T14:00:00Z",
    fetchImpl: async () => Response.json({ error: { message: "ads_read missing", code: 200 } }, { status: 403 }),
  });
  assert.equal(failed.sourceMeta.status, "error");
  assert.equal(failed.sourceMeta.last_success_at, "2026-12-22T14:00:00.000Z");
  assert.equal(failed.adsDaily.length, 1);

  const cached = await getCachedMetaAds(env);
  assert.equal(cached.sourceMeta.status, "error");
  assert.equal(cached.adsDaily.length, 1);
});
