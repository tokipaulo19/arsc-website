const DEFAULT_AD_ACCOUNT_ID = "1047246224419003";
const PRIMARY_ACCOUNT_USERNAME = "givingtablebylilianasanelli";
const ADS_LOOKBACK_DAYS = 60;
const ADS_KV_KEY = "meta:ads:current";
const MAX_ADS_PAGES = 3;
const AD_ACCOUNT_PATTERN = /^\d{5,30}$/;

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function daysBefore(date, days) {
  return new Date(date.getTime() - (days * 86400000));
}

function scrubSecret(message, secret) {
  let text = String(message ?? "").trim();
  if (secret) text = text.split(secret).join("[redacted]");
  return text.replace(/[\u2013\u2014]/g, "-").slice(0, 240);
}

export function normalizeAdAccountId(rawValue) {
  const value = rawValue === undefined || rawValue === null
    ? DEFAULT_AD_ACCOUNT_ID
    : String(rawValue).trim();
  if (!value) return null;
  const numeric = value.replace(/^act_/i, "");
  return AD_ACCOUNT_PATTERN.test(numeric) ? numeric : null;
}

function actionValue(actions, acceptedTypes) {
  if (!Array.isArray(actions)) return null;
  let total = 0;
  let found = false;
  for (const entry of actions) {
    if (!entry || !acceptedTypes.has(String(entry.action_type ?? ""))) continue;
    const value = numberOrNull(entry.value);
    if (value !== null) {
      total += value;
      found = true;
    }
  }
  return found ? total : null;
}

function classifyMetaAdsError(errorPayload, statusCode, adAccountId, token) {
  const code = numberOrNull(errorPayload?.code);
  const rawMessage = scrubSecret(errorPayload?.message || `Meta Ads API returned HTTP ${statusCode}.`, token);
  const mentionsAdsPermission = /ads_read|permission|not authorized|ad account/i.test(rawMessage);
  if (code === 190) {
    return {
      code,
      message: "Meta access token expired or invalid. Refresh the token to restore Meta Ads reporting.",
    };
  }
  if (code === 200 || code === 10 || mentionsAdsPermission) {
    return {
      code,
      message: `Meta Ads permission needed: grant ads_read access for ad account ${adAccountId}.`,
    };
  }
  return {
    code,
    message: rawMessage || `Meta Ads API returned HTTP ${statusCode}.`,
  };
}

function normalizeAdsRow(row, adAccountId) {
  if (!row || !row.date_start) return null;
  return {
    date: String(row.date_start).slice(0, 10),
    account_id: adAccountId,
    account_username: PRIMARY_ACCOUNT_USERNAME,
    post_id: null,
    spend: numberOrNull(row.spend),
    reach: numberOrNull(row.reach),
    impressions: numberOrNull(row.impressions),
    link_clicks: numberOrNull(row.inline_link_clicks),
    landing_page_views: actionValue(row.actions, new Set(["landing_page_view"])),
    conversions: actionValue(
      row.actions,
      new Set(["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"]),
    ),
    currency: typeof row.account_currency === "string" && row.account_currency.trim()
      ? row.account_currency.trim().toUpperCase()
      : null,
  };
}

function buildInsightsUrl(version, adAccountId, since, until) {
  const url = new URL(`https://graph.facebook.com/${version}/act_${adAccountId}/insights`);
  url.searchParams.set("level", "account");
  url.searchParams.set("time_increment", "1");
  url.searchParams.set("time_range", JSON.stringify({ since, until }));
  url.searchParams.set("fields", "date_start,spend,reach,impressions,inline_link_clicks,actions,account_currency");
  url.searchParams.set("limit", "100");
  return url;
}

function safeNextPageUrl(nextValue) {
  if (typeof nextValue !== "string" || !nextValue.trim()) return null;
  try {
    const parsed = new URL(nextValue);
    if (parsed.protocol !== "https:" || parsed.hostname !== "graph.facebook.com") return null;
    parsed.searchParams.delete("access_token");
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchMetaAdsSnapshot(env, fetchImpl = fetch, options = {}) {
  const token = String(env?.META_ACCESS_TOKEN ?? "").trim();
  const adAccountId = normalizeAdAccountId(env?.META_AD_ACCOUNT_ID);
  if (!token || !adAccountId) {
    return {
      sourceMeta: {
        label: "Meta Ads",
        status: "not_connected",
        refresh: null,
        collected_at: null,
        ad_account_id: adAccountId,
        source_period_start: null,
        source_period_end: null,
        data_freshness_hours: null,
        spend_60d: null,
        error_message: null,
      },
      adsDaily: [],
    };
  }

  const version = String(env?.META_GRAPH_VERSION || "v26.0").trim();
  const now = options.now ? new Date(options.now) : new Date();
  const until = isoDate(now);
  const since = isoDate(daysBefore(now, ADS_LOOKBACK_DAYS - 1));
  const attemptedAt = now.toISOString();
  const collectedRows = [];

  try {
    let nextUrl = buildInsightsUrl(version, adAccountId, since, until);
    for (let page = 0; page < MAX_ADS_PAGES && nextUrl; page += 1) {
      const response = await fetchImpl(nextUrl, {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
        },
      });
      const payload = await response.json();
      if (!response.ok || payload?.error) {
        const classified = classifyMetaAdsError(payload?.error, response.status, adAccountId, token);
        return {
          sourceMeta: {
            label: "Meta Ads",
            status: "error",
            refresh: "daily_automated",
            collected_at: null,
            last_attempt_at: attemptedAt,
            last_success_at: null,
            ad_account_id: adAccountId,
            source_period_start: null,
            source_period_end: null,
            data_freshness_hours: null,
            spend_60d: null,
            error_code: classified.code,
            error_message: classified.message,
          },
          adsDaily: [],
        };
      }

      const data = Array.isArray(payload?.data) ? payload.data : [];
      for (const row of data) {
        const normalized = normalizeAdsRow(row, adAccountId);
        if (normalized) collectedRows.push(normalized);
      }
      nextUrl = safeNextPageUrl(payload?.paging?.next);
    }

    const adsDaily = collectedRows.sort((left, right) => left.date.localeCompare(right.date));
    const spendValues = adsDaily.map((row) => row.spend).filter((value) => value !== null);
    const spend60d = spendValues.length
      ? Math.round(spendValues.reduce((sum, value) => sum + value, 0) * 100) / 100
      : 0;

    return {
      sourceMeta: {
        label: "Meta Ads",
        status: "ok",
        refresh: "daily_automated",
        collected_at: attemptedAt,
        last_attempt_at: attemptedAt,
        last_success_at: attemptedAt,
        ad_account_id: adAccountId,
        source_period_start: adsDaily[0]?.date ?? since,
        source_period_end: adsDaily.at(-1)?.date ?? until,
        data_freshness_hours: 0,
        spend_60d: spend60d,
        error_code: null,
        error_message: null,
      },
      adsDaily,
    };
  } catch (error) {
    return {
      sourceMeta: {
        label: "Meta Ads",
        status: "error",
        refresh: "daily_automated",
        collected_at: null,
        last_attempt_at: attemptedAt,
        last_success_at: null,
        ad_account_id: adAccountId,
        source_period_start: null,
        source_period_end: null,
        data_freshness_hours: null,
        spend_60d: null,
        error_code: null,
        error_message: scrubSecret(error?.message || "Meta Ads insights request failed.", token),
      },
      adsDaily: [],
    };
  }
}

export async function refreshMetaAdsReporting(env, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const previous = await env?.META_REPORTING?.get(ADS_KV_KEY, { type: "json" }).catch(() => null);
  const snapshot = await fetchMetaAdsSnapshot(env, fetchImpl, options);

  const stored = snapshot.sourceMeta.status === "error" && previous?.sourceMeta?.last_success_at
    ? {
      sourceMeta: {
        ...snapshot.sourceMeta,
        collected_at: previous.sourceMeta.collected_at ?? null,
        last_success_at: previous.sourceMeta.last_success_at,
        source_period_start: previous.sourceMeta.source_period_start ?? null,
        source_period_end: previous.sourceMeta.source_period_end ?? null,
        spend_60d: previous.sourceMeta.spend_60d ?? null,
      },
      adsDaily: Array.isArray(previous.adsDaily) ? previous.adsDaily : [],
    }
    : snapshot;

  if (env?.META_REPORTING) {
    try {
      await env.META_REPORTING.put(ADS_KV_KEY, JSON.stringify(stored));
    } catch {
      // Storage failures must not disrupt organic Meta reporting.
    }
  }
  return stored;
}

export async function getCachedMetaAds(env) {
  const adAccountId = normalizeAdAccountId(env?.META_AD_ACCOUNT_ID);
  const configured = Boolean(String(env?.META_ACCESS_TOKEN ?? "").trim() && adAccountId);
  if (!configured) {
    return {
      sourceMeta: {
        label: "Meta Ads",
        status: "not_connected",
        refresh: null,
        collected_at: null,
        ad_account_id: adAccountId,
        source_period_start: null,
        source_period_end: null,
        data_freshness_hours: null,
        spend_60d: null,
        error_message: null,
      },
      adsDaily: [],
    };
  }

  const cached = await env?.META_REPORTING?.get(ADS_KV_KEY, { type: "json" });
  if (!cached || !cached.sourceMeta) {
    return {
      sourceMeta: {
        label: "Meta Ads",
        status: "ready",
        refresh: "daily_automated",
        collected_at: null,
        last_attempt_at: null,
        last_success_at: null,
        ad_account_id: adAccountId,
        source_period_start: null,
        source_period_end: null,
        data_freshness_hours: null,
        spend_60d: null,
        error_code: null,
        error_message: "Awaiting first scheduled Meta Ads snapshot.",
      },
      adsDaily: [],
    };
  }

  const collectedAt = cached.sourceMeta.last_success_at ?? cached.sourceMeta.collected_at ?? null;
  const freshness = collectedAt
    ? Math.max(0, (Date.now() - new Date(collectedAt).getTime()) / 3_600_000)
    : null;
  return {
    sourceMeta: {
      ...cached.sourceMeta,
      label: "Meta Ads",
      ad_account_id: cached.sourceMeta.ad_account_id ?? adAccountId,
      data_freshness_hours: freshness,
    },
    adsDaily: Array.isArray(cached.adsDaily) ? cached.adsDaily : [],
  };
}
