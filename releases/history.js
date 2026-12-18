import { archive, description, loadCatalog, validCachedRow } from "./catalog.js";

const languageKey = "capital-os-website-language";
const cacheKey = "capital-os.release-history.v1";
const ttl = 5 * 60 * 1000;
const status = document.querySelector("#status");
const list = document.querySelector("#releases");
const buttons = document.querySelectorAll("[data-language]");
const copy = [...document.querySelectorAll("[data-copy]")].map(node => [node, node.textContent]);
const russian = {
  home: "Главная", blog: "Блог", title: "История версий",
  backup: "Перед установкой предыдущей версии создайте полную резервную копию.",
  risk: "Старая версия может не открыть базу данных, обновлённую в более новой версии.",
  github: "Версии на GitHub ↗"
};

function readCache() {
  try {
    const data = JSON.parse(localStorage.getItem(cacheKey));
    if (!Number.isFinite(data?.saved) || data.saved > Date.now() || !data.rows?.length) return null;
    return data.rows.every(validCachedRow) ? data : null;
  } catch { return null; }
}

let language = navigator.language.startsWith("ru") ? "ru" : "en";
try {
  const saved = localStorage.getItem(languageKey);
  if (["en", "ru"].includes(saved)) language = saved;
} catch { /* Storage is optional. */ }
let catalog = readCache();
let loading = false;
let failed = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function render() {
  const ru = language === "ru";
  const locale = ru ? "ru-RU" : "en-US";
  document.documentElement.lang = language;
  for (const [node, english] of copy) node.textContent = ru ? russian[node.dataset.copy] : english;
  document.title = document.querySelector("h1").textContent + " — Capital OS";
  for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.language === language);
  status.replaceChildren();
  if (failed) {
    status.textContent = ru ? "GitHub временно недоступен. " : "GitHub is temporarily unavailable. ";
    if (catalog) status.append((ru ? "Список сохранён " : "List saved on ") +
      new Date(catalog.saved).toLocaleString(locale) + ". ");
    const retry = element("button", ru ? "Повторить" : "Retry");
    retry.onclick = refresh;
    status.append(retry);
  } else if (loading && !catalog) {
    status.textContent = ru ? "Загрузка версий…" : "Loading releases…";
  } else if (catalog && !catalog.rows.length) {
    status.textContent = ru ? "Стабильных версий пока нет." : "No stable releases yet.";
  }
  list.replaceChildren();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const size = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  for (const row of catalog?.rows || []) {
    const latest = row.tag === catalog.latest;
    const card = element("article", "", latest ? "latest" : "");
    const details = element("div");
    const meta = element("div", "", "meta");
    const heading = element("h2");
    const link = element("a", "v" + row.version);
    link.href = archive + "/tag/" + row.tag;
    heading.append(link);
    const time = element("time", date.format(new Date(row.date)));
    time.dateTime = row.date;
    meta.append(heading, time);
    if (latest) meta.append(element("span", ru ? "Актуальная версия" : "Latest Release", "badge"));
    details.append(meta, element("p", description(row, language)));
    const installer = element("div", "", "installer");
    const download = element("a", ru ? "Скачать" : "Download", latest ? "button button-primary" : "button previous");
    download.href = row.url;
    download.setAttribute("aria-label", download.textContent + " Capital OS " + row.version);
    installer.append(download, element("small", "Windows x64 · " + size.format(row.size / 1e6) + (ru ? " МБ" : " MB")));
    card.append(details, installer);
    list.append(card);
  }
}

async function refresh() {
  if (loading) return;
  loading = true;
  failed = false;
  render();
  try {
    const next = await loadCatalog();
    if (!next.rows.length && catalog?.rows.length) throw Error("Empty response");
    catalog = next;
    try { localStorage.setItem(cacheKey, JSON.stringify(catalog)); } catch { /* Storage is optional. */ }
  } catch { failed = true; }
  loading = false;
  render();
}

for (const button of buttons) button.onclick = () => {
  language = button.dataset.language;
  try { localStorage.setItem(languageKey, language); } catch { /* Storage is optional. */ }
  render();
};
function refreshIfDue() {
  if (!document.hidden && (!catalog || Date.now() - catalog.saved >= ttl)) refresh();
}
render();
refreshIfDue();
setInterval(refreshIfDue, ttl);
document.addEventListener("visibilitychange", refreshIfDue);
