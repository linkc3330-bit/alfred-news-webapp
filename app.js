const tg = window.Telegram?.WebApp;

const state = {
  activeTab: "business_tech",
  topicFilter: "",
  morningFilter: "",
  digest: { items: [] },
  historyDates: [],
  selectedDate: null,
  saved: new Set(JSON.parse(localStorage.getItem("alfred_saved_codes") || "[]")),
};

const cardsEl = document.querySelector("#cards");
const emptyEl = document.querySelector("#emptyState");
const countEl = document.querySelector("#storyCount");
const selectedCountEl = document.querySelector("#selectedCount");
const statusTimeEl = document.querySelector("#statusTime");
const heroGreetingEl = document.querySelector("#heroGreeting");
const heroWeekdayEl = document.querySelector("#heroWeekday");
const heroTimeEl = document.querySelector("#heroTime");
const heroDateEl = document.querySelector("#heroDate");
const identityEl = document.querySelector(".identity");
const historyDatesEl = document.querySelector("#historyDates");
const historyStatusEl = document.querySelector("#historyStatus");

function applyTelegramPlatformLayout() {
  const platform = String(tg?.platform || "browser").toLowerCase();
  const isDesktopPlatform = ["tdesktop", "macos", "weba", "webk", "web"].includes(platform);
  const isWideViewport = window.matchMedia("(min-width: 900px)").matches;
  const layout = isDesktopPlatform || isWideViewport ? "desktop" : "mobile";
  const stableHeight = Math.round(tg?.viewportStableHeight || window.innerHeight || 0);

  document.body.dataset.platform = platform;
  document.body.classList.toggle("tg-desktop", layout === "desktop");
  document.body.classList.toggle("tg-mobile", layout === "mobile");
  document.documentElement.style.setProperty("--tg-stable-height", `${stableHeight}px`);
  applyCompactHeaderState();
}

function applyCompactHeaderState() {
  if (!document.body.classList.contains("tg-mobile")) {
    document.body.classList.remove("is-compact-header");
    return;
  }

  const threshold = identityEl
    ? Math.max(72, identityEl.offsetTop + identityEl.offsetHeight - 62)
    : 120;
  document.body.classList.toggle("is-compact-header", window.scrollY > threshold);
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16).replace("T", " ");
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function displayTitle(item) {
  return item.title_zh_hant || item.title || "Untitled story";
}

function updateClock() {
  const clock = window.AlfredTime.formatHeroClock(new Date());
  statusTimeEl.textContent = clock.statusTime;
  heroGreetingEl.textContent = clock.greeting;
  heroWeekdayEl.textContent = clock.weekday;
  heroDateEl.textContent = clock.date;
  heroTimeEl.textContent = clock.time;
}

function orderedItems() {
  return state.digest.items || [];
}

function filteredItems() {
  const items = orderedItems();
  if (state.activeTab === "saved") {
    return items.filter((item) => state.saved.has(item.code));
  }
  return items.filter((item) => item.category_key === state.activeTab);
}

function persistSaved() {
  localStorage.setItem("alfred_saved_codes", JSON.stringify([...state.saved]));
  selectedCountEl.textContent = `Open selected news (${state.saved.size})`;
}

function sendPreferenceAction(action, code) {
  if (tg?.sendData) {
    tg.sendData(JSON.stringify({ action, code }));
  }
}

function toggleSavedCode(code, shouldNotify = true) {
  const wasSaved = state.saved.has(code);
  if (wasSaved) {
    state.saved.delete(code);
  } else {
    state.saved.add(code);
  }
  persistSaved();
  if (shouldNotify) {
    sendPreferenceAction(wasSaved ? "unsave_interest" : "save_interest", code);
  }
  render();
}

const morningCategories = ["國際", "財經", "科技", "產業", "政治", "社會"];
const publishers = new Map([
  ["www.bbc.com", "BBC"], ["www.bbc.co.uk", "BBC"], ["www.cnbc.com", "CNBC"],
  ["techcrunch.com", "TechCrunch"], ["www.theverge.com", "The Verge"],
]);

function articleURL(value, source, morning = false) {
  if (typeof value !== "string" || !source?.trim?.() ||
      !/^https:\/\/[^/?#@]+\/[^?#]+/i.test(value) || /[\s\\<>"\x00-\x1f\x7f]/.test(value)) return "";
  try {
    const url = new URL(value);
    const path = decodeURIComponent(value.split(/[?#]/)[0].split("/").slice(3).join("/"));
    if (!path.replaceAll("/", "").trim() || /[\x00-\x1f\\\x7f]/.test(path) ||
        path.split("/").some(p => p === "." || p === "..") ||
        url.port || url.username || url.password) return "";
    if (morning && (publishers.get(url.hostname) !== source ||
        !value.startsWith("https://" + url.hostname + "/"))) return "";
    return value;
  } catch { return ""; }
}

function renderMorning() {
  cardsEl.replaceChildren();
  const stories = state.digest.morning;
  const filters = topicNode(cardsEl, "div", "morning-filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "晨報分類");
  for (const category of ["", ...morningCategories]) {
    const button = topicNode(filters, "button", "morning-filter", category || "全部");
    button.type = "button";
    button.dataset.category = category;
    button.disabled = !!category && !stories.some(s => s.category === category);
    button.setAttribute("aria-pressed", String(state.morningFilter === category));
    button.onclick = () => {
      state.morningFilter = category;
      renderMorning();
      cardsEl.scrollTop = 0;
      cardsEl.querySelector('.morning-filter[aria-pressed="true"]').focus({ preventScroll: true });
    };
  }
  const selected = state.morningFilter;
  const count = stories.filter(s => !selected || s.category === selected).length;
  countEl.textContent = (selected || "每日晨報") + " · " + count + " 則";
  emptyEl.hidden = true;
  persistSaved();
  stories.forEach((story, index) => {
    if (selected && selected !== story.category) return;
    const card = document.createElement("article");
    card.className = "card";
    const copy = document.createElement("div");
    card.append(copy);
    function line(tag, className, text) {
      const node = document.createElement(tag);
      node.className = className;
      node.textContent = text;
      copy.append(node);
      return node;
    }
    if (!selected && (index === 0 || index === 3)) {
      const heading = document.createElement("h2");
      heading.className = "title";
      heading.style.gridColumn = "1 / -1";
      heading.textContent = index ? "更多要聞" : "今日三大重點";
      cardsEl.append(heading);
    }
    if (!selected && !index) card.style.gridColumn = "1 / -1";
    line("div", "card-meta", `${index + 1} · ${story.category} · ${formatDateTime(String(story.published || ""))}`);
    line("h3", "title", story.title);
    line("p", "summary", "事件｜" + story.event);
    line("p", "summary", "影響分析｜" + story.impact);
    const href = articleURL(story.url, story.source, true);
    if (href) {
      renderAnalysis(copy, state.digest.trending?.morning_analysis?.[href]);
      topicLink(card, "原始來源 · " + story.source, href, "action");
    } else {
      topicNode(card, "span", "source-missing", "原始來源暫缺");
    }
    cardsEl.append(card);
  });
}

const topicLinks = {
  "Google Trends TW": /^https:\/\/trends\.google\.com\/trending\?geo=TW&hl=zh-TW$/,
  "Google Trends US": /^https:\/\/trends\.google\.com\/trending\?geo=US&hl=zh-TW$/,
  "Hacker News": /^https:\/\/news\.ycombinator\.com\/item\?id=\d+$/,
  GitHub: /^https:\/\/github\.com\/[\w-]+\/(?!\.{1,2}$)[\w.-]+$/,
  Reddit: /^https:\/\/(?:www\.)?reddit\.com\/r\/\w+\/comments\/[a-zA-Z0-9]+(?:\/[\w-]*)*\/?$/,
};

const topicLabels = {
  "": "跨平台綜合排名",
  "Google Trends TW": "Google Trends",
  "Google Trends US": "Google Trends",
  "Hacker News": "科技社群討論",
  GitHub: "開源專案",
  Reddit: "社群熱門討論",
};

const regionNames = { "Google Trends TW": "台灣熱搜", "Google Trends US": "美國熱搜" };
const profiles = { "tech-news": "科技", "finance-news": "財經", "tech-blog": "工程", general: "時事" };

function topicNode(parent, tag, className, text = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

function topicLink(parent, label, href, className = "") {
  let url;
  try { url = new URL(href); } catch { return; }
  if (url.protocol !== "https:" || url.username || url.password) return;
  const el = topicNode(parent, "a", className, label);
  el.href = href;
  el.target = "_blank";
  el.rel = "noopener noreferrer";
}

function renderAnalysis(copy, data) {
  if (!data || !Number.isFinite(data.importance)) return;
  const details = topicNode(copy, "details", "analysis");
  const summary = topicNode(details, "summary", "", "深度分析");
  const label = profiles[data.profile] || "時事";
  topicNode(summary, "span", "", label + " · 重要性 " + data.importance + "/10");
  const previous = data.previous;
  const sections = [
    ["事件背景", data.background], ["評分理由", data.basis],
    ["部分社群觀點", data.discussion], ["前情與進展", previous?.change],
    [data.profile === "tech-blog" ? "解法與限制" : "後續觀察", data.focus],
  ];
  for (const [title, text] of sections) {
    if (!text) continue;
    topicNode(details, "h4", "", title);
    topicNode(details, "p", "", text);
  }
  if (previous) topicLink(details, previous.date + " 收錄 · " + previous.title, previous.url);
  for (const item of data.coverage || []) {
    topicLink(details, "同一事件 · " + item.source + "｜" + item.title, item.url);
  }
}

function topicMetrics(row) {
  const fields = [regionNames[row.source] || row.source];
  const number = value => value.toLocaleString("zh-TW");
  if (Number.isInteger(row.traffic)) fields.push(row.keyword, "約 " + number(row.traffic) + "+ 次搜尋");
  if (Number.isInteger(row.stars)) fields.push(`今日 +${number(row.stars)} 星`);
  if (Number.isInteger(row.points)) fields.push(`${number(row.points)} 分`);
  if (Number.isInteger(row.comments)) fields.push(`${number(row.comments)} 則留言`);
  return fields.join(" · ");
}

function renderTrending() {
  cardsEl.replaceChildren();
  emptyEl.hidden = true;
  persistSaved();
  const snapshot = state.digest.trending;
  const topics = (snapshot?.topics || []).map(topic => ({
    ...topic,
    sources: (topic.sources || []).filter(s => topicLinks[s.source]?.test?.(s.url)),
  })).filter(topic => topic.sources.length);
  const tools = topicNode(cardsEl, "div", "topic-tools");
  if (!topics.length) {
    countEl.textContent = "熱門話題";
    tools.textContent = state.selectedDate ? "這天沒有保存熱門話題。" : "本期尚無可驗證的熱門話題。";
    return;
  }
  historyStatusEl.textContent = formatDateTime(snapshot.checked_at) + " 更新";
  const byPlatform = new Map([["", topics]]);
  for (const platform of Object.keys(topicLinks)) {
    const rank = topic => topic.sources.find(s => s.source === platform)?.rank;
    const matches = topics.filter(rank).sort((a, b) => rank(a) - rank(b));
    byPlatform.set(platform, matches);
  }
  if (!byPlatform.get(state.topicFilter)?.length) state.topicFilter = "";
  const filters = topicNode(tools, "div", "topic-filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "熱門話題來源");
  for (const [key, list] of byPlatform) {
    const name = regionNames[key] || key || "全部話題";
    const button = topicNode(filters, "button", "topic-filter");
    button.type = "button";
    button.disabled = !list.length;
    button.dataset.platform = key;
    const subtitle = snapshot.unavailable?.includes(key) ? "暫無資料" : "本期未入選";
    topicNode(button, "span", "filter-name", name);
    topicNode(button, "span", "filter-count", list.length ? list.length : "–");
    topicNode(button, "span", "filter-description", list.length ? topicLabels[key] : subtitle);
    button.setAttribute("aria-label", name + (list.length ? `，${list.length} 則` : "，" + subtitle));
  }
  const options = topicNode(tools, "div", "topic-options");
  const sort = topicNode(options, "select", "topic-sort");
  sort.setAttribute("aria-label", "話題排序");
  const details = topicNode(options, "details", "");
  topicNode(details, "summary", "", "排名依據");
  details.append("台美熱搜按 Google 估計搜尋量排列，僅收錄近 24 小時內有相關報導的詞。社群按積分加留言數、GitHub 按今日新增星數排名。同一事件只列一次，綜合熱度為各平台名次倒數相加，兩區同時上榜只採較高名次。重要性另依事件影響和證據評分，與人氣分開。");
  if (snapshot.unavailable?.includes("Reddit")) {
    options.append(document.querySelector("#redditFallback").content.cloneNode(true));
  }
  const activeSource = topic => topic.sources.find(s => s.source === state.topicFilter);
  function showList() {
    const selected = [...byPlatform.get(state.topicFilter)];
    if (sort.value === "importance") {
      selected.sort((a, b) => (b.analysis?.importance ?? -1) - (a.analysis?.importance ?? -1));
    } else if (sort.value === "platforms") {
      selected.sort((a, b) => b.platforms - a.platforms);
    } else if (sort.value !== "rank") {
      const metric = topic => activeSource(topic)[sort.value] ?? -1;
      selected.sort((a, b) => metric(b) - metric(a));
    }
    countEl.textContent = `${regionNames[state.topicFilter] || state.topicFilter || "熱門話題"} · ${selected.length} 則`;
    cardsEl.querySelectorAll(".topic").forEach(card => card.remove());
    cardsEl.append(...selected.map(topicCard));
    cardsEl.scrollTop = 0;
  }
  function selectPlatform(key) {
    state.topicFilter = key;
    for (const button of filters.children) {
      button.setAttribute("aria-pressed", String(button.dataset.platform === key));
    }
    const rankLabel = regionNames[key] ? "搜尋量最高" : key === "GitHub" ? "新增星數" : "綜合熱度";
    sort.replaceChildren(new Option(rankLabel, "rank"));
    if (byPlatform.get(key).some(t => t.analysis)) sort.add(new Option("重要性最高", "importance"));
    if (!key && topics.some(t => t.platforms > 1)) sort.add(new Option("跨平台優先", "platforms"));
    for (const [field, label] of [["comments", "留言最多"], ["points", "積分最高"]]) {
      if (byPlatform.get(key).some(t => Number.isInteger(activeSource(t)?.[field]))) {
        sort.add(new Option(label, field));
      }
    }
    sort.hidden = sort.length === 1;
    showList();
  }
  filters.onclick = event => {
    const button = event.target.closest("button");
    if (button && !button.disabled && state.topicFilter !== button.dataset.platform) {
      selectPlatform(button.dataset.platform);
    }
  };
  sort.onchange = showList;
  selectPlatform(state.topicFilter);
}

function topicCard(topic, index) {
  const card = document.createElement("article");
  card.className = "card topic";
  const copy = topicNode(card, "div", "");
  const meta = topicNode(copy, "div", "card-meta");
  topicNode(meta, "span", "topic-position", `#${index + 1}`);
  if (topic.platforms > 1) topicNode(meta, "span", "topic-overlap", topic.platforms + " 個平台");
  else if (topic.sources.length > 1) topicNode(meta, "span", "topic-overlap", "台美同榜");
  for (const source of topic.sources) topicNode(meta, "span", "", topicMetrics(source));
  topicNode(copy, "h2", "title", topic.title);
  topicNode(copy, "p", "summary", topic.event);
  for (const [label, body] of [["熱議原因", topic.reason], ["可能影響", topic.impact]]) {
    const line = topicNode(copy, "p", "summary");
    topicNode(line, "strong", "", label);
    line.append(body);
  }
  renderAnalysis(copy, topic.analysis);
  const links = topicNode(card, "div", "topic-links");
  const linked = new Set();
  for (const row of topic.sources) {
    if (row.article && !linked.has(row.article)) {
      topicLink(links, "原始報導", row.article, "action");
      linked.add(row.article);
    }
    if (regionNames[row.source]) {
      topicLink(links, regionNames[row.source] + " · 即時榜", row.url, "action");
      continue;
    }
    const action = row.source === "GitHub" ? "原始專案" : "原始討論";
    topicLink(links, row.source + " · " + action, row.url, "action");
  }
  return card;
}

function render() {
  historyStatusEl.textContent = state.selectedDate ? `Snapshot ${state.selectedDate}` : "Latest first";
  if (state.activeTab === "trending") return renderTrending();
  if (state.activeTab === "morning") return renderMorning();
  const items = filteredItems();
  cardsEl.innerHTML = "";
  countEl.textContent = `${items.length} ${items.length === 1 ? "story" : "stories"}`;
  emptyEl.hidden = items.length !== 0;
  persistSaved();

  for (const item of items) {
    const saved = state.saved.has(item.code);
    const card = document.createElement("article");
    card.className = "card";
    const copy = topicNode(card, "div", "card-copy");
    const meta = topicNode(copy, "div", "card-meta");
    topicNode(meta, "span", "", item.source || "來源暫缺");
    topicNode(meta, "span", "", formatDateTime(String(item.published_at || "")));
    const title = topicNode(copy, "h2", "title");
    const href = articleURL(item.link, item.source);
    if (href) topicLink(title, displayTitle(item), href);
    else title.textContent = displayTitle(item);
    topicNode(copy, "p", "summary", item.summary || "");
    const actions = topicNode(card, "div", "actions");
    if (href) topicLink(actions, "閱讀原文", href, "action");
    else topicNode(actions, "span", "source-missing", "原始來源暫缺");
    const save = topicNode(actions, "button", "action primary" + (saved ? " is-saved" : ""),
      saved ? "已收藏" : "收藏");
    save.type = "button";
    save.dataset.code = item.code;
    cardsEl.appendChild(card);
  }

  document.querySelectorAll("[data-code]").forEach((button) => {
    button.addEventListener("click", () => toggleSavedCode(button.dataset.code));
  });
}

function formatHistoryDate(date) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric" })
    .format(parsed)
    .toUpperCase();
}

function renderHistoryDates() {
  if (!historyDatesEl) return;
  historyDatesEl.innerHTML = "";
  const dates = state.historyDates.slice(0, 90);
  for (const date of dates) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `history-date${state.selectedDate === date ? " is-active" : ""}`;
    button.textContent = formatHistoryDate(date);
    button.setAttribute("aria-pressed", String(state.selectedDate === date));
    button.addEventListener("click", () => {
      loadDigestForDate(date).catch(() => {});
    });
    historyDatesEl.appendChild(button);
  }
}

async function fetchDigest(path) {
  const response = await fetch(`${path}?ts=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Failed to load digest: ${response.status}`);
  return response.json();
}

async function loadHistoryIndex() {
  try {
    const index = await fetchDigest("./history/index.json");
    state.historyDates = Array.isArray(index.dates) ? index.dates : [];
  } catch {
    state.historyDates = [];
  }
  renderHistoryDates();
}

async function loadDigestForDate(date = null) {
  const path = date ? `./history/${date}.json` : "./latest_digest.json";
  try {
    const digest = await fetchDigest(path);
    const tabs = document.querySelector(".tabs");
    const first = !state.digest.generated_at;
    state.morningFilter = "";
    const enabled = Array.isArray(digest.morning) && digest.morning.length === 12 &&
      digest.morning.every(s => ["title", "category", "event", "impact"].every(
        key => typeof s?.[key] === "string" && s[key].trim()));
    let morning = tabs.querySelector('[data-tab="morning"]');
    if (enabled && !morning) {
      morning = document.createElement("button");
      morning.className = "tab";
      morning.dataset.tab = "morning";
      morning.textContent = "晨報";
      morning.onclick = () => {
        state.activeTab = "morning";
        cardsEl.scrollTop = 0;
        tabs.querySelectorAll(".tab").forEach(t => t.classList.toggle("is-active", t === morning));
        render();
      };
      tabs.prepend(morning);
    }
    if (!enabled) morning?.remove();
    if (first && location.hash === "#trending") state.activeTab = "trending";
    else if (first && enabled) state.activeTab = "morning";
    if (!enabled && state.activeTab === "morning") state.activeTab = "business_tech";
    tabs.querySelectorAll(".tab").forEach(t => t.classList.toggle("is-active", t.dataset.tab === state.activeTab));
    state.digest = digest;
    state.selectedDate = date;
    cardsEl.scrollTop = 0;
    renderHistoryDates();
    render();
    if (first && state.activeTab === "trending" && document.body.classList.contains("tg-mobile")) {
      tabs.scrollIntoView({ block: "start" });
    }
  } catch (error) {
    if (date) {
      historyStatusEl.textContent = `Snapshot ${date} unavailable`;
      renderHistoryDates();
    }
    throw error;
  }
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    state.activeTab = tab.dataset.tab;
    cardsEl.scrollTop = 0;
    document.querySelectorAll(".tab").forEach((item) => item.classList.remove("is-active"));
    tab.classList.add("is-active");
    render();
  });
});

document.querySelector("#refreshButton").addEventListener("click", () => {
  loadDigestForDate(null).catch(() => {
    countEl.textContent = "Refresh failed";
  });
});

document.querySelector("#sendSelectedButton").addEventListener("click", () => {
  if (!tg?.sendData) return;
  for (const code of state.saved) {
    tg.sendData(JSON.stringify({ action: "save_interest", code }));
  }
});

tg?.ready?.();
tg?.expand?.();

applyTelegramPlatformLayout();
tg?.onEvent?.("viewportChanged", applyTelegramPlatformLayout);
window.addEventListener("resize", applyTelegramPlatformLayout);
window.addEventListener("scroll", applyCompactHeaderState, { passive: true });

updateClock();
setInterval(updateClock, 30000);

Promise.all([loadHistoryIndex(), loadDigestForDate(null)]).catch(() => {
  render();
  historyStatusEl.textContent = "Current dashboard unavailable";
  countEl.textContent = "Data not ready";
});
