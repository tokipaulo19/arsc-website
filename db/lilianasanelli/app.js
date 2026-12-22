import { loadCalendarFeed, loadCompetitorData, loadReportingPayload } from "./api.js?v=20261222-integrations1";
import { CONTENT_COLUMNS, DASHBOARD_CONFIG } from "./config.js?v=20261222-integrations1";
import { renderLineChart } from "./charts.js?v=20261222-integrations1";
import {
  CALENDAR_BRANDS,
  CALENDAR_SLOTS,
  buildMonthGrid,
  formatMonthKey,
  getEventsForDate,
  matchPublishedPostsForDate,
  parseMonthKey,
  shiftMonth,
} from "./calendar.js?v=20261222-integrations1";
import {
  addDays,
  aggregateManychatActivity,
  aggregatePosts,
  aggregateWebActivity,
  buildCsv,
  buildPostRows,
  getPeriodRange,
  groupRows,
  maturityEligible,
  median,
  parseDateKey,
  reportingDate,
  safeNumber,
  selectAccountWebRows,
  sumAvailable,
  sumRowsInRange,
  toDateKey,
  valueChange,
} from "./metrics.js?v=20261222-integrations1";

const numberFormat = new Intl.NumberFormat("en-AU");
const percentFormat = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fullDayFormat = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortWeekdayFormat = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const monthHeadingFormat = new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });
const dateTimeFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: DASHBOARD_CONFIG.reportingTimezone, timeZoneName: "short" });

const BASE_CONTENT_COLUMNS = CONTENT_COLUMNS.filter((column) => [
  "title", "published_at", "format", "views", "reach", "likes", "comments", "shares", "saves", "follows_attributed", "engagement_rate",
].includes(column.key));

const initialTodayKey = reportingDate(DASHBOARD_CONFIG.calendarTimezone);
const initialMonth = parseMonthKey(initialTodayKey.slice(0, 7)) ?? { year: 2026, monthIndex: 11 };

const state = {
  fullPayload: null,
  payload: null,
  competitor: null,
  calendarFeed: { source: "placeholder", status: "not_connected", synced_at: null, events: [] },
  selectedBrandHandle: DASHBOARD_CONFIG.targetHandle,
  activeTab: "overview",
  preset: "30",
  customStart: "",
  customEnd: "",
  filters: { platform: "all", format: "all" },
  includeYoungPosts: false,
  search: "",
  sort: { key: "reach", direction: "desc" },
  range: null,
  rows: [],
  previousRows: [],
  totals: null,
  previousTotals: null,
  calendar: {
    year: initialMonth.year,
    monthIndex: initialMonth.monthIndex,
    spanMonths: 2,
    brandFilter: "all",
    selectedDate: null,
  },
};

const byId = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatValue(value, style = "number") {
  const number = safeNumber(value);
  if (number === null) return "N/A";
  if (style === "percent") return `${percentFormat.format(number)}%`;
  if (style === "currency") return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(number);
  return numberFormat.format(Math.round(number));
}

function formatSigned(value, style = "number") {
  const number = safeNumber(value);
  if (number === null) return "N/A";
  const formatted = style === "percent" ? `${percentFormat.format(Math.abs(number))}%` : numberFormat.format(Math.abs(Math.round(number)));
  return `${number > 0 ? "+" : number < 0 ? "−" : ""}${formatted}`;
}

function dateLabel(value) {
  const date = parseDateKey(value);
  return date ? dateFormat.format(date) : "N/A";
}

function titleCase(value) {
  return String(value ?? "").replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function periodLabel(range) {
  return `${dateLabel(range.start)} to ${dateLabel(range.end)} · compared with ${dateLabel(range.previousStart)} to ${dateLabel(range.previousEnd)}`;
}

function selectedAccount() {
  return DASHBOARD_CONFIG.portfolioAccounts.find((account) => account.handle === state.selectedBrandHandle)
    ?? DASHBOARD_CONFIG.portfolioAccounts[0];
}

function selectedTrackerRow() {
  return state.competitor?.report.find((row) => row.handle === state.selectedBrandHandle) ?? null;
}

function hasDetailedReporting() {
  return state.payload?.mode !== "skeleton";
}

function applySelectedAccountPayload() {
  const source = state.fullPayload;
  if (!source) return;
  const accountPosts = source.posts.filter((post) => post.account_username === state.selectedBrandHandle);
  const postIds = new Set(accountPosts.map((post) => post.post_id));
  const detailed = accountPosts.length > 0;
  const filterPostRows = (rows) => rows.filter((row) => postIds.has(row.post_id));
  state.payload = {
    ...source,
    mode: detailed ? source.mode : "skeleton",
    sources: detailed ? source.sources : {
      meta: {
        label: "Meta / Instagram Insights",
        status: "not_connected",
        refresh: null,
        collected_at: null,
        source_period_start: null,
        source_period_end: null,
        data_freshness_hours: null,
        error_message: null,
      },
    },
    account_daily: detailed ? source.account_daily : [],
    posts: accountPosts,
    post_daily: filterPostRows(source.post_daily),
    manychat_daily: selectAccountWebRows(source.manychat_daily, source.posts, state.selectedBrandHandle, DASHBOARD_CONFIG.targetHandle),
    web_daily: selectAccountWebRows(source.web_daily, source.posts, state.selectedBrandHandle, DASHBOARD_CONFIG.targetHandle),
    ads_daily: selectAccountWebRows(source.ads_daily, source.posts, state.selectedBrandHandle, DASHBOARD_CONFIG.targetHandle),
    mentions_daily: detailed ? source.mentions_daily : [],
  };
}

function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  const supportedTabs = new Set(["overview", "content", "brands", "sources", "calendar"]);
  const supportedPresets = new Set(["14", "30", "mtd", "previous-month", "custom"]);
  if (supportedTabs.has(params.get("tab"))) state.activeTab = params.get("tab");
  if (supportedPresets.has(params.get("period"))) state.preset = params.get("period");
  if (DASHBOARD_CONFIG.portfolioAccounts.some((account) => account.handle === params.get("account"))) {
    state.selectedBrandHandle = params.get("account");
  }
  state.customStart = params.get("start") ?? "";
  state.customEnd = params.get("end") ?? "";
  ["platform", "format"].forEach((key) => {
    if (params.get(key)) state.filters[key] = params.get(key);
  });
  const monthParam = parseMonthKey(params.get("month"));
  if (monthParam) {
    state.calendar.year = monthParam.year;
    state.calendar.monthIndex = monthParam.monthIndex;
  }
  if (CALENDAR_BRANDS.some((brand) => brand.key === params.get("cal_brand"))) {
    state.calendar.brandFilter = params.get("cal_brand");
  }
}

function persistUrlState() {
  const params = new URLSearchParams();
  if (state.activeTab !== "overview") params.set("tab", state.activeTab);
  if (state.selectedBrandHandle !== DASHBOARD_CONFIG.targetHandle) params.set("account", state.selectedBrandHandle);
  if (state.preset !== "30") params.set("period", state.preset);
  if (state.preset === "custom") {
    params.set("start", state.customStart);
    params.set("end", state.customEnd);
  }
  Object.entries(state.filters).forEach(([key, value]) => {
    if (value !== "all") params.set(key, value);
  });
  if (state.activeTab === "calendar") {
    const activeMonthKey = formatMonthKey(state.calendar.year, state.calendar.monthIndex);
    if (activeMonthKey !== initialTodayKey.slice(0, 7)) params.set("month", activeMonthKey);
    if (state.calendar.brandFilter !== "all") params.set("cal_brand", state.calendar.brandFilter);
  }
  const query = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

function updateTabChromeVisibility() {
  const tab = state.activeTab;
  const detailed = Boolean(state.payload && hasDetailedReporting());
  const isCalendar = tab === "calendar";
  const showFilters = detailed && (tab === "overview" || tab === "content");
  byId("reportingControls").hidden = !showFilters;
  byId("dataTruthBanner").hidden = isCalendar;
  byId("sourceDetails").hidden = isCalendar || tab === "sources";
  const action = byId("dataTruthAction");
  const targetTab = detailed ? "content" : "brands";
  action.dataset.openTab = targetTab;
  action.textContent = detailed ? "View real post data" : "View live profile data";
  action.hidden = tab === targetTab;
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-button").forEach((button) => {
    const active = button.dataset.tab === tabName;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.hidden = panel.id !== `panel-${tabName}`;
  });
  updateTabChromeVisibility();
  persistUrlState();
  if (state.payload && tabName === "overview") window.requestAnimationFrame(renderOverviewChart);
  if (state.competitor && tabName === "brands") window.requestAnimationFrame(renderCompetitorChart);
  if (tabName === "calendar") renderCalendar();
}

function addOptions(select, values, formatter = titleCase) {
  const current = select.value;
  select.querySelectorAll("option:not(:first-child)").forEach((option) => option.remove());
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = formatter(value);
    select.appendChild(option);
  });
  if ([...select.options].some((option) => option.value === current)) select.value = current;
}

function populateFilters() {
  const posts = state.payload.posts;
  const platforms = [...new Set(posts.map((post) => post.platform).filter(Boolean))].sort();
  const formats = [...new Set(posts.map((post) => post.format).filter(Boolean))].sort();
  addOptions(byId("platformFilter"), platforms);
  addOptions(byId("formatFilter"), formats);
  byId("platformFilterField").hidden = platforms.length <= 1;
  if (platforms.length <= 1) state.filters.platform = "all";
  Object.entries(state.filters).forEach(([key, value]) => {
    const select = byId(`${key}Filter`);
    if ([...select.options].some((option) => option.value === value)) select.value = value;
    else state.filters[key] = "all";
  });
}

function populateAccountSwitcher() {
  const select = byId("accountSelect");
  select.replaceChildren(...DASHBOARD_CONFIG.portfolioAccounts.map((account) => {
    const option = document.createElement("option");
    option.value = account.handle;
    option.textContent = account.name;
    return option;
  }));
  select.value = state.selectedBrandHandle;
}

function isClickupCalendarSynced() {
  return state.calendarFeed.source === "clickup"
    && state.calendarFeed.status === "ok"
    && Array.isArray(state.calendarFeed.events)
    && state.calendarFeed.events.length > 0;
}

function isMetaAdsPermissionIssue(source) {
  return source?.status === "error" && /ads_read|permission/i.test(String(source?.error_message ?? ""));
}

function updateAccountChrome() {
  const account = selectedAccount();
  const detailed = hasDetailedReporting();
  byId("accountSelect").value = account.handle;
  byId("brandMark").textContent = account.mark;
  byId("accountEyebrow").textContent = account.name;
  byId("dashboardTitle").textContent = `${account.name} reporting dashboard`;
  byId("heroIntro").textContent = detailed
    ? "Live post performance and profile totals from verified sources."
    : "Live public profile totals are available. Detailed Meta insights are not connected for this account yet.";
  byId("contentHeading").textContent = `${account.name} post performance`;
  byId("contentEyebrow").textContent = detailed ? "Verified Meta connection" : "Meta insights not connected";
  byId("contentDescription").textContent = detailed
    ? "Each post title opens its individual Instagram post. Metrics are lifetime values captured in the latest automatic refresh."
    : `No post-level Meta insights are connected for ${account.name}. Nothing from another account is shown here.`;
  byId("selectedBrandName").textContent = account.name;
  byId("accountAvailabilityNote").innerHTML = detailed
    ? `<strong>What is live?</strong> Daily Meta post insights and weekly public profile totals for ${escapeHtml(account.name)}.`
    : `<strong>What is live?</strong> Weekly public profile totals for ${escapeHtml(account.name)}. Detailed insights remain N/A.`;
  byId("dataTruthDescription").textContent = detailed
    ? `Post performance for ${account.name} comes directly from Meta. Unsupported metrics remain N/A.`
    : `${account.name} currently has verified public profile totals only. Detailed metrics remain N/A instead of showing another brand's data.`;

  const metaSource = state.payload.sources.meta;
  const metaHealthy = detailed && ["ok", "partial"].includes(metaSource?.status);
  const metaFailed = detailed && metaSource?.status === "error";
  byId("metaSourceCard").classList.toggle("is-live", metaHealthy);
  byId("metaSourceState").classList.toggle("is-connected", metaHealthy);
  byId("metaSourceState").textContent = metaFailed ? "Refresh failed" : detailed ? "Connected" : "Not connected";
  byId("metaSourceDescription").textContent = metaFailed
    ? `The last verified ${account.name} snapshot is still shown, but the automatic Meta refresh needs attention.`
    : detailed
      ? `Post-level views, reach, likes, comments, shares and saves for ${account.name} come directly from the Meta API.`
      : `${account.name} is not connected to the Meta Insights API, so no post-level metrics are displayed.`;
  byId("metaSourcePath").textContent = detailed
    ? "Meta Graph API → Cloudflare Worker → this dashboard · automatic daily refresh"
    : `Needed: Meta Insights access for @${account.handle}`;

  const kajabiSource = state.payload.sources.kajabi;
  const manychatSource = state.payload.sources.manychat;
  const manychatLive = manychatSource?.status === "ok";
  byId("manychatSourceState").textContent = manychatLive ? "Tracking active" : manychatSource?.status === "ready" ? "Receiver ready" : "Not connected";
  byId("manychatSourceDescription").textContent = manychatLive
    ? "Custom flow actions record unique link-message recipients and button clickers per automation per day. Native ManyChat delivery and CTR statistics remain separate."
    : manychatSource?.status === "ready"
      ? "The reporting receiver is configured. Custom automation tracking is awaiting activation and real events."
      : `No automatic ManyChat reporting is connected for ${account.name}.`;

  const kajabiLive = kajabiSource?.status === "ok";
  const kajabiReady = kajabiSource?.status === "ready";
  byId("kajabiSourceCard").classList.toggle("is-live", kajabiLive);
  byId("kajabiSourceState").classList.toggle("is-connected", kajabiLive);
  byId("kajabiSourceState").textContent = kajabiLive ? "Connected" : kajabiReady ? "Ready" : "Not connected";
  byId("kajabiSourceDescription").textContent = kajabiLive
    ? `${formatValue(kajabiSource.referral_sessions)} UTM-tagged Kajabi referral sessions have been received automatically (all-time).`
    : kajabiReady
      ? "The private receiver is ready and waiting for the first UTM-tagged Kajabi visit."
      : `Kajabi referral tracking is not connected for ${account.name}.`;
  byId("kajabiSourcePath").textContent = kajabiReady || kajabiLive
    ? "UTM-tagged social link → Kajabi tracking tag → private dashboard aggregate"
    : "No Kajabi source is assigned to this account";

  const clickupSynced = isClickupCalendarSynced();
  const clickupErrored = state.calendarFeed.source === "clickup" && state.calendarFeed.status === "error";
  byId("clickupSourceCard").classList.toggle("is-live", clickupSynced);
  byId("clickupSourceState").classList.toggle("is-connected", clickupSynced);
  byId("clickupSourceState").textContent = clickupSynced ? "Connected" : clickupErrored ? "Sync error" : "Placeholder";
  byId("clickupSourceDescription").textContent = clickupSynced
    ? "05 Calendar is synced with ClickUp, showing live task status, ClickUp links, and asset folders."
    : clickupErrored
      ? "ClickUp sync could not load right now. Verified dated posts and the recurring placeholder cadence remain displayed."
      : "05 Calendar currently displays the recurring weekly placeholder cadence. Once ClickUp sync is connected, each scheduled post will load live status, a ClickUp task link, and an assets folder link.";

  const metaAdsSource = state.payload.sources.meta_ads;
  const metaAdsLive = metaAdsSource?.status === "ok";
  const metaAdsReady = metaAdsSource?.status === "ready";
  const metaAdsPermissionNeeded = isMetaAdsPermissionIssue(metaAdsSource);
  const metaAdsFailed = metaAdsSource?.status === "error" && !metaAdsPermissionNeeded;
  const metaAdsAccountId = metaAdsSource?.ad_account_id ? `ad account ${metaAdsSource.ad_account_id}` : "the configured ad account";
  byId("metaAdsSourceCard").classList.toggle("is-live", metaAdsLive);
  byId("metaAdsSourceState").classList.toggle("is-connected", metaAdsLive);
  byId("metaAdsSourceState").textContent = metaAdsLive
    ? "Connected"
    : metaAdsPermissionNeeded
      ? "Permission needed"
      : metaAdsFailed
        ? "Refresh failed"
        : metaAdsReady
          ? "Ready"
          : "Not connected";
  byId("metaAdsSourceDescription").textContent = metaAdsLive
    ? `Daily account-level spend, reach, impressions and link clicks for ${metaAdsAccountId} load from the Meta Marketing API.`
    : metaAdsPermissionNeeded
      ? metaAdsSource.error_message
      : metaAdsFailed
        ? `Meta Ads reporting needs attention for ${metaAdsAccountId}: ${metaAdsSource.error_message || "unexpected refresh error."}`
        : metaAdsReady
          ? `Meta Ads collector is configured for ${metaAdsAccountId} and awaiting its first scheduled daily snapshot.`
          : "No ad account is connected. Paid reporting stays empty until a real reporting connection is added.";
  byId("metaAdsSourcePath").textContent = metaAdsLive || metaAdsReady
    ? "Meta Marketing API → Cloudflare Worker → this dashboard · automatic daily refresh"
    : metaAdsPermissionNeeded
      ? "Needed: grant ads_read permission on the Meta token for this ad account"
      : "Needed: ad account ID and reporting access token";

  byId("lastUpdated").textContent = detailed
    ? `Updated ${dateTimeFormat.format(new Date(state.payload.generated_at))}`
    : "Weekly public profile tracker only";

  byId("exportContentCsv").disabled = !detailed;
  byId("postSearch").disabled = !detailed;
  byId("includeYoungPosts").disabled = !detailed;
  document.title = `${account.name} Reporting Dashboard | ARSC`;
  updateTabChromeVisibility();
}

function renderSourceStatus() {
  const sources = [
    ["brand_tracker", { label: "Instagram profile totals", status: selectedTrackerRow() ? "ok" : "not_connected", refresh: "weekly_automated" }],
    ...Object.entries(state.payload.sources),
  ];
  byId("sourceStatus").innerHTML = sources.map(([key, source]) => {
    const connected = source.status === "ok";
    const detail = source.status === "error"
      ? isMetaAdsPermissionIssue(source)
        ? "permission needed · grant ads_read"
        : "refresh failed · last good data retained"
      : source.status === "partial"
        ? "connected · some metrics unavailable"
        : source.status === "ready"
          ? "ready · awaiting first event"
          : connected
            ? source.refresh === "weekly_automated" ? "automated weekly" : source.refresh === "daily_automated" ? "automated daily" : source.refresh === "live_automated" ? "automated live" : "connected"
            : "not connected · no data shown";
    return `<span class="source-chip" data-status="${connected ? "ok" : ["ready", "partial", "error"].includes(source.status) ? "stale" : "inactive"}"><strong>${escapeHtml(source.label ?? titleCase(key))}</strong> ${detail}</span>`;
  }).join("");
  const degraded = sources.filter(([, source]) => ["partial", "error"].includes(source.status));
  const warning = byId("partialWarning");
  if (!degraded.length) {
    warning.hidden = true;
    return;
  }
  warning.hidden = false;
  warning.innerHTML = `<strong>Partial-data notice.</strong> ${degraded.map(([, source]) => `${escapeHtml(source.label)} is ${escapeHtml(source.status)}`).join("; ")}. Healthy sources remain visible and affected values use the last known good aggregate or N/A.`;
}

function comparisonMarkup(current, previous, style = "number") {
  const change = valueChange(current, previous);
  if (change.absolute === null) return '<span class="trend-value trend-na">N/A</span><span>previous period unavailable</span>';
  const trend = change.absolute > 0 ? "up" : change.absolute < 0 ? "down" : "flat";
  const percent = change.percent === null ? "" : ` · ${formatSigned(change.percent, "percent")}`;
  return `<span class="trend-value trend-${trend}">${formatSigned(change.absolute, style)}${percent}</span><span>vs previous period</span>`;
}

function kpiCard(label, value, current, previous, options = {}) {
  return `<article class="kpi-card${options.featured ? " is-featured" : ""}">
    <span class="kpi-label">${escapeHtml(label)}</span>
    <strong class="kpi-value">${formatValue(value, options.style)}</strong>
    <div class="kpi-comparison">${options.comparison ?? comparisonMarkup(current, previous, options.style)}</div>
  </article>`;
}

function buildReportInsights() {
  const mature = state.rows.filter((row) => maturityEligible(row, DASHBOARD_CONFIG.insights.minimumMaturePostAgeHours));
  const topReach = [...mature]
    .filter((row) => safeNumber(row.reach) !== null)
    .sort((a, b) => b.reach - a.reach)[0];
  const lowest = [...mature]
    .filter((row) => safeNumber(row.engagement_rate) !== null)
    .sort((a, b) => a.engagement_rate - b.engagement_rate)[0];
  const formatGroups = [...groupRows(mature, (row) => titleCase(row.format)).entries()]
    .map(([format, rows]) => ({ format, rows, medianRate: median(rows.map((row) => row.engagement_rate)) }))
    .filter((item) => item.rows.length >= 2 && item.medianRate !== null)
    .sort((a, b) => b.medianRate - a.medianRate);
  return { mature, topReach, lowest, strongestFormat: formatGroups[0] };
}

function renderOverview() {
  const kpiContainer = byId("primaryKpis");
  if (state.payload.mode === "skeleton") {
    const account = selectedAccount();
    const target = selectedTrackerRow();
    const has = (value) => value !== null && value !== undefined && String(value).trim() !== "";
    kpiContainer.classList.add("is-three-up");
    if (target) {
      const cards = [
        ["Followers", target.current_followers, "Latest verified public profile count"],
        ["Published posts", target.current_total_posts, "Latest verified public profile total"],
        ["New posts", has(target.posts_since_previous_snapshot) ? Number(target.posts_since_previous_snapshot) : null, target.previous_post_snapshot_date ? `Since ${dateLabel(target.previous_post_snapshot_date)}` : "Previous snapshot unavailable"],
      ];
      kpiContainer.innerHTML = cards.map(([label, value, note], index) => kpiCard(label, value, value, null, {
        featured: index === 0,
        comparison: `<span>${escapeHtml(note)}</span>`,
      })).join("");
      byId("simpleStory").innerHTML = `
        <article><span class="story-number">1</span><div><h3>Account</h3><p><strong>${escapeHtml(account.name)}</strong> has ${formatValue(target.current_followers)} followers and ${formatValue(target.current_total_posts)} published posts.</p></div></article>
        <article><span class="story-number">2</span><div><h3>Activity</h3><p>${has(target.posts_since_previous_snapshot) ? `${formatValue(target.posts_since_previous_snapshot)} new posts since the previous weekly snapshot.` : "A previous posting comparison is not available yet."}</p></div></article>
        <article><span class="story-number">3</span><div><h3>Detail</h3><p>Post-level Meta insights are not connected for this account, so those values remain N/A.</p></div></article>`;
    } else {
      kpiContainer.innerHTML = `<article class="empty-state verified-empty-state"><div class="empty-state-mark" aria-hidden="true">✓</div><h3>${escapeHtml(account.name)} is not connected yet.</h3><p>No figures from another account are being substituted.</p></article>`;
      byId("simpleStory").replaceChildren();
    }
    byId("overviewInsights").hidden = true;
    byId("overviewDetails").hidden = true;
    return;
  }

  kpiContainer.classList.remove("is-three-up");
  byId("overviewInsights").hidden = false;
  byId("overviewDetails").hidden = false;

  const primary = [
    kpiCard("Published posts", state.totals.posts, state.totals.posts, state.previousTotals.posts, { featured: true }),
    kpiCard("People reached", state.totals.reach, state.totals.reach, state.previousTotals.reach),
    kpiCard("Post views", state.totals.views, state.totals.views, state.previousTotals.views),
    kpiCard("Engagement rate", state.totals.engagement_rate, state.totals.engagement_rate, state.previousTotals.engagement_rate, { style: "percent" }),
  ];
  kpiContainer.innerHTML = primary.join("");

  const insights = buildReportInsights();
  const tracker = selectedTrackerRow();
  const reachChange = valueChange(state.totals.reach, state.previousTotals.reach);
  const reachDirection = (reachChange.percent ?? reachChange.absolute ?? 0) > 0 ? "up" : (reachChange.percent ?? reachChange.absolute ?? 0) < 0 ? "down" : "steady";
  const followerSnippet = tracker?.current_followers
    ? ` Profile sits at <strong>${formatValue(tracker.current_followers)} followers</strong>${tracker.growth_percent_30d_plus ? ` (${formatSigned(tracker.growth_percent_30d_plus, "percent")} over ${escapeHtml(tracker.comparison_days)} days)` : ""}.`
    : "";
  const reachStory = reachChange.absolute === null
    ? `Previous-period reach is unavailable in the current window.${followerSnippet}`
    : `Reach is <strong>${reachDirection}</strong> ${reachChange.percent === null ? "from the previous period" : `by ${formatValue(Math.abs(reachChange.percent), "percent")}`}.${followerSnippet}`;

  const topPostText = insights.topReach
    ? `<strong>Best post:</strong> “${escapeHtml(insights.topReach.title)}” reached ${formatValue(insights.topReach.reach)} people.`
    : "<strong>Best post:</strong> Not enough mature posts to compare yet.";

  const actionParts = [];
  if (safeNumber(state.totals.follows_attributed) !== null) {
    actionParts.push(`<strong>${formatValue(state.totals.follows_attributed)} attributed follows</strong>`);
  }
  if (safeNumber(state.totals.shares) !== null) {
    actionParts.push(`<strong>${formatValue(state.totals.shares)} shares</strong>`);
  }
  if (safeNumber(state.totals.saves) !== null) {
    actionParts.push(`<strong>${formatValue(state.totals.saves)} saves</strong>`);
  }
  if (safeNumber(state.totals.comments) !== null && actionParts.length < 3) {
    actionParts.push(`<strong>${formatValue(state.totals.comments)} comments</strong>`);
  }
  const actionStory = actionParts.length
    ? `These posts generated ${actionParts.join(", ")}.`
    : "Engagement action breakdown is unavailable for this period.";

  byId("simpleStory").innerHTML = `
    <article><span class="story-number">1</span><div><h3>Audience</h3><p>${reachStory}</p></div></article>
    <article><span class="story-number">2</span><div><h3>Content</h3><p>${topPostText}</p></div></article>
    <article><span class="story-number">3</span><div><h3>Action</h3><p>${actionStory}</p></div></article>`;

  const action = insights.topReach
    ? `Create one follow-up based on <strong>“${escapeHtml(insights.topReach.title)}”</strong>. Keep the topic, but test a new opening or call to action.`
    : "Publish at least three comparable posts before making a content decision.";
  byId("nextAction").innerHTML = `<p class="action-copy">${action}</p><p class="context-note">Based on verified Meta Insights. Treat this as a content test, not proof of causation.</p>`;

  const kajabiSource = state.payload.sources.kajabi;
  const kajabiConnected = kajabiSource?.status === "ok";
  const kajabiSessionsInPeriod = kajabiConnected ? (safeNumber(state.totals.sessions) ?? 0) : safeNumber(state.totals.sessions);
  const kajabiAllTime = kajabiConnected ? safeNumber(kajabiSource.referral_sessions) : null;

  const currentMentions = sumRowsInRange(state.payload.mentions_daily, "date", "mention_count", state.range);
  const previousMentions = sumRowsInRange(state.payload.mentions_daily, "date", "mention_count", { start: state.range.previousStart, end: state.range.previousEnd });
  const secondary = [
    ["Likes", state.totals.likes, "number"],
    ["Comments", state.totals.comments, "number"],
    ["Shares / reposts", sumAvailable([state.totals.shares, state.totals.reposts]), "number"],
    ["Saves", state.totals.saves, "number"],
    ["Views", state.totals.views, "number"],
    ["Kajabi referrals (period)", kajabiSessionsInPeriod, "number", kajabiAllTime !== null ? `${formatValue(kajabiAllTime)} all-time tracked` : null],
    ["Attributed follows", state.totals.follows_attributed, "number"],
    ["Video views", state.totals.video_views, "number"],
    ["DM interactions", state.totals.dm_interactions, "number"],
    ["ManyChat CTR", state.totals.manychat_ctr, "percent"],
    ["Tracked link recipients", state.totals.tracked_link_recipients, "number"],
    ["Tracked link clickers", state.totals.tracked_link_clickers, "number"],
    ["Tracked link response rate", state.totals.tracked_link_response_rate, "percent"],
    ["Mentions", currentMentions, "number"],
    ["Video completion", state.totals.completion_rate, "percent"],
  ];
  byId("secondaryMetrics").innerHTML = secondary.map(([label, value, style, note]) => (
    `<div class="secondary-metric"><span>${escapeHtml(label)}</span><strong>${formatValue(value, style)}</strong>${note ? `<small>${escapeHtml(note)}</small>` : ""}</div>`
  )).join("");
  const mentionChange = valueChange(currentMentions, previousMentions);
  if (mentionChange.absolute !== null) {
    byId("secondaryMetrics").lastElementChild.insertAdjacentHTML("afterend", `<div class="secondary-metric"><span>Mention change</span><strong>${formatSigned(mentionChange.percent ?? mentionChange.absolute, mentionChange.percent === null ? "number" : "percent")}</strong></div>`);
  }

  const funnel = [
    ["Reach", state.totals.reach],
    ["Engagement", state.totals.engagements],
    ["DM interaction", state.totals.dm_interactions],
    ["Link click", state.totals.link_clicks],
    ["Kajabi referral session", kajabiSessionsInPeriod],
    ["Conversion", state.totals.conversions],
  ];
  const max = Math.max(...funnel.map(([, value]) => safeNumber(value) ?? 0), 1);
  byId("funnel").innerHTML = funnel.map(([label, value]) => {
    const numeric = safeNumber(value);
    const hasBar = numeric !== null && numeric > 0;
    const width = hasBar ? Math.max(1.5, (numeric / max) * 100) : 0;
    return `<div class="funnel-row"><span>${escapeHtml(label)}</span><div class="funnel-track"><div class="funnel-fill ${hasBar ? "is-positive" : "is-empty"}" style="width:${width}%"></div></div><strong class="funnel-value${numeric === null ? " is-na" : ""}">${formatValue(value)}</strong></div>`;
  }).join("");
  byId("funnelContextNote").textContent = kajabiConnected && kajabiSessionsInPeriod === 0 && kajabiAllTime
    ? `Aggregate stages only; this does not imply user-level attribution. Kajabi tracking is connected (${formatValue(kajabiAllTime)} UTM sessions all-time, 0 inside this date range).`
    : "Aggregate stages only; this does not imply user-level attribution.";

  renderOverviewChart();
}

function renderOverviewChart() {
  const canvas = byId("overviewTrendChart");
  if (!canvas || canvas.closest(".tab-panel").hidden) return;
  const byDay = new Map();
  [...state.rows]
    .sort((a, b) => a.published_at.localeCompare(b.published_at))
    .forEach((row) => {
      const date = row.published_at.slice(0, 10);
      if (!byDay.has(date)) byDay.set(date, { date, reach: 0, engagements: 0, count: 0, titles: [] });
      const bucket = byDay.get(date);
      bucket.reach += safeNumber(row.reach) ?? 0;
      bucket.engagements += safeNumber(row.engagements) ?? 0;
      bucket.count += 1;
      if (row.title) bucket.titles.push(row.title);
    });
  const daily = [...byDay.values()];
  renderLineChart(canvas, [
    {
      name: "Reach",
      colour: "#d61d24",
      axis: "left",
      points: daily.map((day) => ({
        date: day.date,
        value: day.reach,
        note: day.count === 1 ? day.titles[0] : `${day.count} posts published`,
      })),
    },
    {
      name: "Engagements",
      colour: "#171315",
      axis: "right",
      points: daily.map((day) => ({
        date: day.date,
        value: day.engagements,
        note: day.count === 1 ? day.titles[0] : `${day.count} posts published`,
      })),
    },
  ]);
  byId("overviewTrendSummary").textContent = state.rows.length
    ? `${state.rows.length} posts across ${daily.length} publishing day(s). Total reach ${formatValue(state.totals.reach)}; total engagements ${formatValue(state.totals.engagements)}.`
    : "No posts match the current period and filters.";
}

function visibleContentColumns(rows) {
  if (!rows.length) return BASE_CONTENT_COLUMNS.filter((column) => column.key !== "follows_attributed");
  return BASE_CONTENT_COLUMNS.filter((column) => {
    if (column.key === "title" || column.key === "published_at" || column.key === "format") return true;
    return rows.some((row) => safeNumber(row[column.key]) !== null);
  });
}

function contentRowsForDisplay() {
  const query = state.search.trim().toLowerCase();
  const rows = state.rows.filter((row) => {
    if (!state.includeYoungPosts && !maturityEligible(row, DASHBOARD_CONFIG.insights.minimumMaturePostAgeHours)) return false;
    if (!query) return true;
    return [row.title, row.campaign_slug, row.cta_keyword, row.primary_pillar, row.platform, row.format]
      .some((value) => String(value ?? "").toLowerCase().includes(query));
  });
  const direction = state.sort.direction === "asc" ? 1 : -1;
  return rows.sort((a, b) => {
    const left = state.sort.key === "maturity" ? a.maturity.label : a[state.sort.key];
    const right = state.sort.key === "maturity" ? b.maturity.label : b[state.sort.key];
    if (left === null || left === undefined) return 1;
    if (right === null || right === undefined) return -1;
    if (typeof left === "number" && typeof right === "number") return (left - right) * direction;
    return String(left).localeCompare(String(right)) * direction;
  });
}

function formatTableCell(row, column) {
  const value = row[column.key];
  if (column.key === "title") {
    const title = escapeHtml(row.title);
    const isDemoPost = state.payload?.mode === "mock" || String(row.platform_post_id ?? "").startsWith("mock-");
    const meta = escapeHtml(isDemoPost ? "Example record · not a live post" : row.post_slug);
    return row.permalink && !isDemoPost
      ? `<a class="post-link" href="${escapeHtml(row.permalink)}" target="_blank" rel="noopener noreferrer">${title}</a><span class="post-meta">${meta}</span>`
      : `<span class="post-link">${title}</span><span class="post-meta">${meta}</span>`;
  }
  if (column.key === "published_at") return escapeHtml(dateLabel(value));
  if (column.type === "percent") return safeNumber(value) === null ? '<span class="unavailable">N/A</span>' : escapeHtml(formatValue(value, "percent"));
  if (column.type === "number") return safeNumber(value) === null ? '<span class="unavailable">N/A</span>' : escapeHtml(formatValue(value));
  if (value === null || value === undefined || value === "") return '<span class="unavailable">N/A</span>';
  if (["primary_pillar", "format", "platform"].includes(column.key)) return `<span class="pill">${escapeHtml(titleCase(value))}</span>`;
  return escapeHtml(titleCase(value));
}

function renderContent() {
  const rows = contentRowsForDisplay();
  const columns = visibleContentColumns(state.rows);
  byId("contentTableHead").innerHTML = columns.map((column) => {
    const active = state.sort.key === column.key;
    const indicator = active ? (state.sort.direction === "asc" ? " ↑" : " ↓") : "";
    return `<th scope="col"><button class="sort-button" type="button" data-sort="${column.key}" aria-label="Sort by ${escapeHtml(column.label)}">${escapeHtml(column.label)}${indicator}</button></th>`;
  }).join("");

  byId("contentTableBody").innerHTML = rows.length
    ? rows.map((row) => `<tr>${columns.map((column) => `<td>${formatTableCell(row, column)}</td>`).join("")}</tr>`).join("")
    : `<tr class="empty-row"><td colspan="${columns.length}">${hasDetailedReporting() ? "No posts match these filters. Try including newer posts or broadening the date range." : `Post-level Meta insights are not connected for ${escapeHtml(selectedAccount().name)}. No other account's posts are shown.`}</td></tr>`;

  const hiddenYoung = state.rows.filter((row) => !maturityEligible(row, DASHBOARD_CONFIG.insights.minimumMaturePostAgeHours)).length;
  byId("contentTableCount").textContent = `${rows.length} of ${state.rows.length} posts shown${!state.includeYoungPosts && hiddenYoung ? ` · ${hiddenYoung} post(s) under 72 hours excluded` : ""}.`;

  const mature = state.rows.filter((row) => maturityEligible(row, 72));
  const topBy = (key) => [...mature]
    .filter((row) => safeNumber(row[key]) !== null)
    .sort((a, b) => safeNumber(b[key]) - safeNumber(a[key]))[0];

  const rankedCandidates = [
    ["Highest reach", topBy("reach")],
    ["Highest views", topBy("views")],
    ["Highest engagement rate", topBy("engagement_rate")],
    ["Highest share rate", topBy("share_rate")],
    ["Most attributed follows", topBy("follows_attributed")],
  ].filter(([, row]) => Boolean(row)).slice(0, 4);

  byId("contentSummary").innerHTML = rankedCandidates.length
    ? rankedCandidates.map(([label, row]) => `<span class="compact-stat"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(row.title)}</span>`).join("")
    : '<span class="compact-stat"><strong>Highlights:</strong> Available once mature posts are connected.</span>';
}

function renderCompetitor() {
  const { report } = state.competitor;
  const accountConfig = DASHBOARD_CONFIG.portfolioAccounts.find((account) => account.handle === state.selectedBrandHandle) ?? DASHBOARD_CONFIG.portfolioAccounts[0];
  const target = report.find((row) => row.handle === accountConfig.handle);
  const has = (value) => value !== null && value !== undefined && String(value).trim() !== "";
  byId("selectedBrandName").textContent = accountConfig.name;
  const connectionState = byId("brandConnectionState");
  connectionState.textContent = target ? "Live public tracker" : "Not connected";
  connectionState.classList.toggle("is-connected", Boolean(target));

  const cards = [
    ["Followers", target?.current_followers, target ? "Latest public profile count" : "Account not in tracker"],
    ["Published posts", target?.current_total_posts, target ? "Latest public profile total" : "Account not in tracker"],
    ["New posts", target && has(target.posts_since_previous_snapshot) ? Number(target.posts_since_previous_snapshot) : null, target?.previous_post_snapshot_date ? `Since ${dateLabel(target.previous_post_snapshot_date)}` : "Previous snapshot unavailable"],
    ["30-day growth", target && has(target.growth_percent_30d_plus) ? Number(target.growth_percent_30d_plus) : null, target && has(target.comparison_days) ? `${target.comparison_days}-day comparison window` : "Collecting enough history", "percent"],
  ];
  byId("competitorKpis").innerHTML = cards.map(([label, value, note, style], index) => `<article class="kpi-card${index === 0 ? " is-featured" : ""}"><span class="kpi-label">${escapeHtml(label)}</span><strong class="kpi-value">${formatValue(value, style)}</strong><div class="kpi-comparison"><span>${escapeHtml(note)}</span></div></article>`).join("");

  byId("competitorRows").replaceChildren();
  DASHBOARD_CONFIG.portfolioAccounts.forEach((configuredAccount) => {
    const account = report.find((row) => row.handle === configuredAccount.handle);
    const isSelected = configuredAccount.handle === state.selectedBrandHandle;
    const row = document.createElement("tr");
    row.className = `brand-row-clickable${isSelected ? " is-selected" : ""}`;
    row.dataset.switchHandle = configuredAccount.handle;

    const values = [
      null,
      account ? "Live" : "Not connected",
      formatValue(account?.current_followers),
      formatValue(account?.current_total_posts),
      account && has(account.posts_since_previous_snapshot) ? formatValue(account.posts_since_previous_snapshot) : "N/A",
      account && has(account.growth_percent_30d_plus) ? formatValue(account.growth_percent_30d_plus, "percent") : "N/A",
      null,
    ];
    values.forEach((value, index) => {
      const cell = document.createElement("td");
      if (index === 0) {
        const link = document.createElement("a");
        link.className = "post-link";
        link.href = `https://www.instagram.com/${encodeURIComponent(configuredAccount.handle)}/`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = configuredAccount.name;
        const name = document.createElement("span");
        name.className = "post-meta";
        name.textContent = `@${configuredAccount.handle}`;
        cell.append(link, name);
      } else if (index === 1) {
        cell.innerHTML = `<span class="connection-label${account ? " is-connected" : ""}">${escapeHtml(value)}</span>`;
      } else if (index === 6) {
        cell.innerHTML = isSelected
          ? '<span class="brand-viewing-pill">Viewing</span>'
          : `<button class="brand-switch-button" type="button" data-switch-handle="${escapeHtml(configuredAccount.handle)}">Switch</button>`;
      } else {
        cell.textContent = value;
        if (value === "N/A") cell.className = "unavailable";
      }
      row.appendChild(cell);
    });
    byId("competitorRows").appendChild(row);
  });

  const connectedCount = DASHBOARD_CONFIG.portfolioAccounts.filter((account) => report.some((row) => row.handle === account.handle)).length;
  byId("competitorCount").textContent = `${connectedCount} of ${DASHBOARD_CONFIG.portfolioAccounts.length} brands connected`;
  if (!target) {
    byId("competitorGrowth").innerHTML = `<p><strong>${escapeHtml(accountConfig.name)} is not connected yet.</strong></p><p>Add @${escapeHtml(accountConfig.handle)} to the automated Instagram collection workflow, then run a fresh snapshot.</p>`;
  } else if (has(target.growth_percent_30d_plus)) {
    byId("competitorGrowth").innerHTML = `<strong>${formatValue(target.growth_percent_30d_plus, "percent")}</strong><span>${escapeHtml(accountConfig.name)} follower growth across the available ${escapeHtml(target.comparison_days)}-day window.</span>`;
  } else {
    byId("competitorGrowth").innerHTML = "<p>The live tracker is connected. A 30-day growth figure will appear after enough exact history has been collected.</p>";
  }
  if (state.competitor.issues.length) {
    byId("competitorIssues").hidden = false;
    byId("competitorIssues").textContent = `${state.competitor.issues.map((issue) => `@${issue.handle}`).join(", ")} could not be fully collected in the latest run. Verified account data remains available.`;
  }
  byId("competitorStatus").hidden = true;
  byId("competitorDashboard").hidden = false;
  renderCompetitorChart();
}

function renderCompetitorChart() {
  const canvas = byId("competitorTrendChart");
  if (!state.competitor || !canvas || canvas.closest(".tab-panel").hidden) return;
  const seriesFor = (handle) => state.competitor.history
    .filter((point) => point.handle === handle)
    .map((point) => ({ date: point.date, value: point.followers }));
  const account = DASHBOARD_CONFIG.portfolioAccounts.find((item) => item.handle === state.selectedBrandHandle) ?? DASHBOARD_CONFIG.portfolioAccounts[0];
  const series = [
    { name: account.name, colour: "#d61d24", points: seriesFor(account.handle) },
  ];
  byId("brandChartTitle").textContent = `${account.name} follower history`;
  renderLineChart(canvas, series, { startAtZero: false });
  byId("competitorChartSummary").textContent = series.map((item) => {
    const latest = item.points.at(-1);
    return latest ? `${item.name}: ${formatValue(latest.value)} followers` : `${item.name}: no history available`;
  }).join(". ");
}

/* 05 Calendar */
function renderCalendarControls() {
  const filtersEl = byId("calendarBrandFilters");
  filtersEl.innerHTML = CALENDAR_BRANDS.map((brand) => (
    `<button class="calendar-chip${state.calendar.brandFilter === brand.key ? " is-active" : ""}" type="button" data-calendar-brand="${escapeHtml(brand.key)}">${escapeHtml(brand.shortLabel)}</button>`
  )).join("");

  document.querySelectorAll("[data-calendar-span]").forEach((button) => {
    button.classList.toggle("is-active", Number(button.dataset.calendarSpan) === state.calendar.spanMonths);
  });

  const visibleSlots = state.calendar.brandFilter === "all"
    ? CALENDAR_SLOTS
    : CALENDAR_SLOTS.filter((slot) => slot.brand === state.calendar.brandFilter);

  byId("calendarLegend").innerHTML = visibleSlots.map((slot) => (
    `<span class="calendar-legend-item"><span class="calendar-legend-swatch slot-${escapeHtml(slot.slot_key)}"></span>${escapeHtml(slot.label)}</span>`
  )).join("");
}

function renderCalendarPillIcon(status) {
  if (status === "posted" || status === "approved") {
    return '<span class="calendar-pill-icon" aria-hidden="true">✓</span>';
  }
  if (status === "scheduled") {
    return '<span class="calendar-pill-icon calendar-pill-dot" aria-hidden="true"></span>';
  }
  return "";
}

function calendarPillStatusClass(status) {
  return ["posted", "approved", "scheduled"].includes(status)
    ? `is-status-${status}`
    : "is-status-placeholder";
}

function renderMonthCard(year, monthIndex, todayKey) {
  const grid = buildMonthGrid(year, monthIndex, {
    todayKey,
    syncedEvents: state.calendarFeed.events,
    brandFilter: state.calendar.brandFilter,
  });
  const monthDate = new Date(Date.UTC(year, monthIndex, 1));
  const heading = monthHeadingFormat.format(monthDate);
  const totalScheduled = grid.days.reduce((sum, day) => sum + day.events.length, 0);
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const blanksBefore = Array.from({ length: grid.leadingBlanks }, () => '<div class="calendar-blank" aria-hidden="true"></div>').join("");
  const blanksAfter = Array.from({ length: grid.trailingBlanks }, () => '<div class="calendar-blank" aria-hidden="true"></div>').join("");

  const dayCells = grid.days.map((cell) => {
    const weekdayLabel = shortWeekdayFormat.format(new Date(`${cell.dateKey}T00:00:00Z`));
    const pills = cell.events.length
      ? cell.events.map((event) => {
        const statusClass = calendarPillStatusClass(event.status);
        const iconMarkup = renderCalendarPillIcon(event.status);
        const pillTitle = `${event.time} · ${event.status_label} · ${event.title}`;
        return `<span class="calendar-pill slot-${escapeHtml(event.slot_key)} ${statusClass}" data-status="${escapeHtml(event.status)}" title="${escapeHtml(pillTitle)}">${iconMarkup}<span class="calendar-pill-label">${escapeHtml(event.label)}</span><span class="sr-only"> (${escapeHtml(event.status_label)})</span></span>`;
      }).join("")
      : '<span class="calendar-empty-day">No scheduled slots</span>';
    return `<button class="calendar-day is-${cell.state}" type="button" data-calendar-date="${cell.dateKey}" aria-label="${escapeHtml(`${weekdayLabel} ${cell.day} ${heading}, ${cell.events.length} scheduled item${cell.events.length === 1 ? "" : "s"}`)}">
      <div class="calendar-day-head">
        <span class="calendar-day-num">${cell.day} <span class="calendar-day-weekday">${escapeHtml(weekdayLabel)}</span></span>
        ${cell.isToday ? '<span class="calendar-today-badge">Today</span>' : ""}
      </div>
      <div class="calendar-day-events">${pills}</div>
    </button>`;
  }).join("");

  return `<article class="calendar-month-card">
    <div class="calendar-month-header">
      <h3>${escapeHtml(heading)}</h3>
      <span class="calendar-month-meta">${totalScheduled} scheduled item${totalScheduled === 1 ? "" : "s"}</span>
    </div>
    <div class="calendar-weekdays" aria-hidden="true">${weekdays.map((day) => `<span>${day}</span>`).join("")}</div>
    <div class="calendar-grid">${blanksBefore}${dayCells}${blanksAfter}</div>
  </article>`;
}

function renderCalendar() {
  renderCalendarControls();
  const todayKey = reportingDate(DASHBOARD_CONFIG.calendarTimezone);
  const synced = isClickupCalendarSynced();
  const clickupErrored = state.calendarFeed.source === "clickup" && state.calendarFeed.status === "error";
  byId("calendarSyncBadge").textContent = synced ? "ClickUp synced" : clickupErrored ? "ClickUp fallback · verified cadence shown" : "Placeholder cadence · ClickUp sync ready";
  byId("calendarSyncTitle").textContent = synced
    ? "Live publishing calendar synced from ClickUp."
    : clickupErrored
      ? "ClickUp sync is temporarily unavailable. Showing verified posts and weekly placeholders."
      : "Showing placeholder weekly slots until ClickUp is connected.";
  byId("calendarSyncPill").textContent = synced ? "Connected" : clickupErrored ? "Sync error" : "Placeholder";
  byId("calendarSyncPill").classList.toggle("is-connected", synced);
  byId("calendarSyncBanner").classList.toggle("is-verified", synced);

  const monthsToRender = [];
  for (let offset = 0; offset < state.calendar.spanMonths; offset += 1) {
    const shifted = shiftMonth(state.calendar.year, state.calendar.monthIndex, offset);
    monthsToRender.push(renderMonthCard(shifted.year, shifted.monthIndex, todayKey));
  }
  byId("calendarContainer").innerHTML = monthsToRender.join("");
}

function renderCalendarDayDialog(dateKey) {
  state.calendar.selectedDate = dateKey;
  const todayKey = reportingDate(DASHBOARD_CONFIG.calendarTimezone);
  const events = getEventsForDate(dateKey, {
    syncedEvents: state.calendarFeed.events,
    brandFilter: state.calendar.brandFilter,
  });
  const parsedDate = parseDateKey(dateKey);
  const dayState = dateKey < todayKey ? "Past date" : dateKey === todayKey ? "Today" : "Upcoming";
  byId("calendarDayEyebrow").textContent = `${dayState} · ${DASHBOARD_CONFIG.calendarTimezone}`;
  byId("calendarDayTitle").textContent = parsedDate ? fullDayFormat.format(parsedDate) : dateKey;

  const publishedMatches = matchPublishedPostsForDate(state.fullPayload?.posts ?? [], dateKey, DASHBOARD_CONFIG.calendarTimezone);

  const itemsHtml = events.length
    ? `<div class="rundown-list">${events.map((event) => {
      const clickupAction = event.clickup_url
        ? `<a class="rundown-link-btn" href="${escapeHtml(event.clickup_url)}" target="_blank" rel="noopener noreferrer">Open ClickUp task ↗</a>`
        : '<span class="rundown-link-pending">ClickUp task link · pending sync</span>';
      const assetsAction = event.assets_url
        ? `<a class="rundown-link-btn" href="${escapeHtml(event.assets_url)}" target="_blank" rel="noopener noreferrer">Open assets folder ↗</a>`
        : '<span class="rundown-link-pending">Assets folder · pending sync</span>';
      const liveAction = event.post_permalink
        ? `<a class="rundown-link-btn" href="${escapeHtml(event.post_permalink)}" target="_blank" rel="noopener noreferrer">View published post ↗</a>`
        : "";
      const statusClass = calendarPillStatusClass(event.status);
      const iconMarkup = renderCalendarPillIcon(event.status);
      return `<article class="rundown-card" data-status="${escapeHtml(event.status)}">
        <div class="rundown-card-top">
          <div class="rundown-time-group">
            <span class="rundown-time">${escapeHtml(event.time)}</span>
            <span class="rundown-slot-pill slot-${escapeHtml(event.slot_key)} ${statusClass}" data-status="${escapeHtml(event.status)}">${iconMarkup}<span>${escapeHtml(event.label)}</span></span>
          </div>
          <span class="rundown-status${event.source === "clickup" ? " is-synced" : ""}">${escapeHtml(event.status_label)}</span>
        </div>
        <h3>${escapeHtml(event.title)}</h3>
        <p class="rundown-subline"><strong>${escapeHtml(event.brand_label)}</strong> · ${escapeHtml(event.channel)}</p>
        ${event.notes ? `<p class="rundown-subline">${escapeHtml(event.notes)}</p>` : ""}
        <div class="rundown-links">${clickupAction}${assetsAction}${liveAction}</div>
      </article>`;
    }).join("")}</div>`
    : '<p class="context-note">No items scheduled for the active brand filter on this date.</p>';

  const publishedHtml = publishedMatches.length
    ? `<div class="rundown-published">
      <h4>Verified Instagram posts published on this date (${publishedMatches.length})</h4>
      ${publishedMatches.map((post) => (
        post.permalink
          ? `<a href="${escapeHtml(post.permalink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.post_title || post.post_slug)} ↗</a>`
          : `<span>${escapeHtml(post.post_title || post.post_slug)}</span>`
      )).join("")}
    </div>`
    : "";

  byId("calendarDayBody").innerHTML = `
    <div class="rundown-meta-strip">
      <span><strong>${events.length}</strong> scheduled item${events.length === 1 ? "" : "s"} in chronological order</span>
      ${state.calendar.brandFilter !== "all" ? `<span>· Filtered to <strong>${escapeHtml(CALENDAR_BRANDS.find((b) => b.key === state.calendar.brandFilter)?.label ?? state.calendar.brandFilter)}</strong></span>` : ""}
    </div>
    ${itemsHtml}
    ${publishedHtml}
  `;

  const dialog = byId("calendarDayDialog");
  if (!dialog.open) dialog.showModal();
}

function updateDashboard() {
  try {
    state.range = getPeriodRange(state.preset, reportingDate(DASHBOARD_CONFIG.reportingTimezone), state.customStart, state.customEnd);
  } catch (error) {
    byId("globalError").hidden = false;
    byId("globalError").textContent = error.message;
    return;
  }
  byId("globalError").hidden = true;
  state.rows = buildPostRows(state.payload, state.range, state.filters);
  state.previousRows = buildPostRows(state.payload, { start: state.range.previousStart, end: state.range.previousEnd }, state.filters);
  state.totals = aggregatePosts(state.rows);
  state.previousTotals = aggregatePosts(state.previousRows);
  const metaSource = state.payload.sources.meta;
  const previousPeriodCovered = metaSource?.source_period_start <= state.range.previousStart
    && metaSource?.source_period_end >= state.range.previousEnd;
  if (!previousPeriodCovered) {
    state.previousTotals = Object.fromEntries(Object.keys(state.previousTotals).map((key) => [key, null]));
  }
  Object.assign(state.totals, aggregateWebActivity(state.payload.web_daily, state.range, state.filters, new Set(state.rows.map((row) => row.post_id))));
  Object.assign(state.previousTotals, aggregateWebActivity(state.payload.web_daily, {
    start: state.range.previousStart, end: state.range.previousEnd,
  }, state.filters, new Set(state.previousRows.map((row) => row.post_id))));
  Object.assign(state.totals, aggregateManychatActivity(state.payload.manychat_daily, state.range, state.filters, new Set(state.rows.map((row) => row.post_id))));
  Object.assign(state.previousTotals, aggregateManychatActivity(state.payload.manychat_daily, {
    start: state.range.previousStart, end: state.range.previousEnd,
  }, state.filters, new Set(state.previousRows.map((row) => row.post_id))));
  byId("periodSummary").textContent = periodLabel(state.range);
  byId("filterSummary").textContent = periodLabel(state.range).split(" · ")[0];
  byId("customStart").value = state.customStart || state.range.start;
  byId("customEnd").value = state.customEnd || state.range.end;
  if (state.payload.mode === "skeleton") {
    byId("periodSummary").textContent = "Public Instagram brand totals are live. Detailed reporting is not connected.";
    renderOverview();
    renderContent();
    persistUrlState();
    return;
  }
  renderOverview();
  renderContent();
  persistUrlState();
}

function switchAccount(handle) {
  state.selectedBrandHandle = handle;
  state.filters = { platform: "all", format: "all" };
  state.search = "";
  state.includeYoungPosts = false;
  byId("postSearch").value = "";
  byId("includeYoungPosts").checked = false;
  applySelectedAccountPayload();
  populateFilters();
  updateAccountChrome();
  renderSourceStatus();
  updateDashboard();
  if (state.competitor) renderCompetitor();
}

function exportContentCsv() {
  const columns = CONTENT_COLUMNS.filter((column) => column.key !== "maturity");
  const blob = new Blob([buildCsv(contentRowsForDisplay(), columns)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${state.selectedBrandHandle}-posts-${state.range.start}-to-${state.range.end}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function resetFilters() {
  state.preset = "30";
  state.filters = { platform: "all", format: "all" };
  state.includeYoungPosts = false;
  state.search = "";
  byId("periodPreset").value = "30";
  ["platform", "format"].forEach((key) => { byId(`${key}Filter`).value = "all"; });
  if (byId("includeYoungPosts")) byId("includeYoungPosts").checked = false;
  if (byId("postSearch")) byId("postSearch").value = "";
  byId("customRange").hidden = true;
  updateDashboard();
}

function bindEvents() {
  document.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", () => setActiveTab(button.dataset.tab));
  });
  document.querySelectorAll("[data-open-tab]").forEach((button) => {
    button.addEventListener("click", () => setActiveTab(button.dataset.openTab));
  });
  byId("periodPreset").addEventListener("change", (event) => {
    state.preset = event.target.value;
    byId("customRange").hidden = state.preset !== "custom";
    if (state.preset !== "custom") updateDashboard();
  });
  ["platform", "format"].forEach((key) => {
    byId(`${key}Filter`).addEventListener("change", (event) => {
      state.filters[key] = event.target.value;
      updateDashboard();
    });
  });
  byId("applyCustomRange").addEventListener("click", () => {
    state.customStart = byId("customStart").value;
    state.customEnd = byId("customEnd").value;
    updateDashboard();
  });
  byId("resetFilters").addEventListener("click", resetFilters);
  byId("includeYoungPosts")?.addEventListener("change", (event) => {
    state.includeYoungPosts = event.target.checked;
    renderContent();
  });
  byId("postSearch")?.addEventListener("input", (event) => {
    state.search = event.target.value;
    renderContent();
  });
  byId("contentTableHead")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sort]");
    if (!button) return;
    const key = button.dataset.sort;
    state.sort = state.sort.key === key
      ? { key, direction: state.sort.direction === "asc" ? "desc" : "asc" }
      : { key, direction: ["title", "platform", "published_at", "maturity", "primary_pillar", "format", "campaign_slug", "cta_keyword"].includes(key) ? "asc" : "desc" };
    renderContent();
  });
  byId("exportContentCsv")?.addEventListener("click", exportContentCsv);
  byId("accountSelect").addEventListener("change", (event) => switchAccount(event.target.value));

  byId("competitorRows").addEventListener("click", (event) => {
    if (event.target.closest("a")) return;
    const trigger = event.target.closest("[data-switch-handle]");
    if (!trigger) return;
    const handle = trigger.dataset.switchHandle;
    if (handle && handle !== state.selectedBrandHandle) switchAccount(handle);
  });

  const definitionsDialog = byId("definitionsDialog");
  byId("definitionsButton").addEventListener("click", () => definitionsDialog.showModal());
  byId("closeDefinitions").addEventListener("click", () => definitionsDialog.close());
  definitionsDialog.addEventListener("click", (event) => {
    if (event.target === definitionsDialog) definitionsDialog.close();
  });

  // Calendar events
  byId("calendarPrevMonth").addEventListener("click", () => {
    const next = shiftMonth(state.calendar.year, state.calendar.monthIndex, -1);
    state.calendar.year = next.year;
    state.calendar.monthIndex = next.monthIndex;
    renderCalendar();
    persistUrlState();
  });
  byId("calendarNextMonth").addEventListener("click", () => {
    const next = shiftMonth(state.calendar.year, state.calendar.monthIndex, 1);
    state.calendar.year = next.year;
    state.calendar.monthIndex = next.monthIndex;
    renderCalendar();
    persistUrlState();
  });
  byId("calendarTodayBtn").addEventListener("click", () => {
    const today = parseMonthKey(reportingDate(DASHBOARD_CONFIG.calendarTimezone).slice(0, 7));
    if (today) {
      state.calendar.year = today.year;
      state.calendar.monthIndex = today.monthIndex;
    }
    renderCalendar();
    persistUrlState();
  });
  document.querySelectorAll("[data-calendar-span]").forEach((button) => {
    button.addEventListener("click", () => {
      state.calendar.spanMonths = Number(button.dataset.calendarSpan);
      renderCalendar();
    });
  });
  byId("calendarBrandFilters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-calendar-brand]");
    if (!button) return;
    state.calendar.brandFilter = button.dataset.calendarBrand;
    renderCalendar();
    persistUrlState();
  });
  byId("calendarContainer").addEventListener("click", (event) => {
    const dayButton = event.target.closest("[data-calendar-date]");
    if (!dayButton) return;
    renderCalendarDayDialog(dayButton.dataset.calendarDate);
  });

  const dayDialog = byId("calendarDayDialog");
  byId("closeCalendarDay").addEventListener("click", () => dayDialog.close());
  dayDialog.addEventListener("click", (event) => {
    if (event.target === dayDialog) dayDialog.close();
  });
  byId("calendarPrevDay").addEventListener("click", () => {
    if (!state.calendar.selectedDate) return;
    const prev = toDateKey(addDays(parseDateKey(state.calendar.selectedDate), -1));
    renderCalendarDayDialog(prev);
  });
  byId("calendarNextDay").addEventListener("click", () => {
    if (!state.calendar.selectedDate) return;
    const next = toDateKey(addDays(parseDateKey(state.calendar.selectedDate), 1));
    renderCalendarDayDialog(next);
  });

  byId("tab-overview").closest('[role="tablist"]').addEventListener("keydown", (event) => {
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...document.querySelectorAll(".tab-button")];
    const current = tabs.indexOf(document.activeElement);
    let next = current;
    if (["ArrowDown", "ArrowRight"].includes(event.key)) next = (current + 1) % tabs.length;
    if (["ArrowUp", "ArrowLeft"].includes(event.key)) next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    tabs[next].focus();
    setActiveTab(tabs[next].dataset.tab);
  });

  let resizeFrame;
  window.addEventListener("resize", () => {
    window.cancelAnimationFrame(resizeFrame);
    resizeFrame = window.requestAnimationFrame(() => {
      if (state.activeTab === "overview") renderOverviewChart();
      if (state.activeTab === "brands") renderCompetitorChart();
    });
  });
}

async function loadCompetitors() {
  try {
    state.competitor = await loadCompetitorData();
    renderCompetitor();
    if (state.payload) {
      updateAccountChrome();
      renderSourceStatus();
      updateDashboard();
    }
  } catch (error) {
    byId("competitorStatus").classList.add("notice-error");
    byId("competitorStatus").textContent = "The public brand account tracker could not be loaded. Other reporting sections remain available.";
    console.error("Brand tracker data failed:", error);
  }
}

async function loadCalendar() {
  try {
    state.calendarFeed = await loadCalendarFeed();
  } catch (error) {
    console.error("Calendar feed failed, falling back to placeholder cadence:", error);
  }
  if (state.activeTab === "calendar") renderCalendar();
  if (state.payload) updateAccountChrome();
}

async function initialise() {
  readUrlState();
  populateAccountSwitcher();
  bindEvents();
  setActiveTab(state.activeTab);
  byId("periodPreset").value = state.preset;
  byId("customRange").hidden = state.preset !== "custom";
  loadCalendar();
  try {
    state.fullPayload = await loadReportingPayload();
    applySelectedAccountPayload();
    populateFilters();
    updateAccountChrome();
    renderSourceStatus();
    byId("loadingState").hidden = true;
    updateDashboard();
  } catch (error) {
    byId("loadingState").hidden = true;
    byId("globalError").hidden = false;
    byId("globalError").textContent = "The reporting payload could not be loaded. No values have been substituted. Check the console for the explicit error.";
    console.error("Reporting payload failed:", error);
  }
  loadCompetitors();
}

initialise();
