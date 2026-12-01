(() => {
  const endpoint = "https://api.github.com/repos/hesouam999-source/capital-os-updates/releases?per_page=30";
  const releaseUrl = "https://github.com/hesouam999-source/capital-os-updates/releases";
  const preview = document.getElementById("updates-preview-list");
  const archive = document.getElementById("updates-archive-list");
  if (!preview && !archive) return;
  const lang = () => localStorage.getItem("capital-os-website-language") === "ru" ? "ru" : "en";
  const phrase = (en, ru) => lang() === "ru" ? ru : en;
  const date = (iso) => new Intl.DateTimeFormat(lang() === "ru" ? "ru-RU" : "en-US", {year:"numeric",month:"short",day:"numeric"}).format(new Date(iso));
  function item(r) {
    const card = document.createElement("article");
    card.className = "release-row";
    const meta = document.createElement("p");
    meta.className = "release-meta";
    const version = document.createElement("strong");
    version.textContent = r.tag_name || r.name || "Capital OS";
    const time = document.createElement("time");
    time.dateTime = r.published_at;
    time.textContent = date(r.published_at);
    meta.append(version, document.createTextNode(" · "), time);
    const title = document.createElement("a");
    title.className = "release-title";
    title.href = r.html_url && r.html_url.startsWith("https://github.com/") ? r.html_url : releaseUrl;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.textContent = phrase("Capital OS update", "Обновление Capital OS");
    card.append(meta, title);
    const body = (r.body || "").trim();
    if (body && !/^Capital OS \d+\.\d+\.\d+\. See the release notes for details\.$/i.test(body)) {
      const summary = document.createElement("p");
      summary.textContent = body.replace(/[#*_`]/g, "").slice(0, 220);
      card.append(summary);
    }
    return card;
  }
  let releases = [];
  function render() {
    for (const [el, count] of [[preview,3],[archive,30]]) {
      if (!el) continue;
      el.replaceChildren();
      if (!releases.length) { el.textContent = phrase("Release history is temporarily unavailable.", "История выпусков временно недоступна."); continue; }
      releases.slice(0,count).forEach(r => el.appendChild(item(r)));
    }
    document.querySelectorAll("[data-updates-en]").forEach(el => { el.textContent = el.dataset[lang() === "ru" ? "updatesRu" : "updatesEn"]; });
    if (archive) document.documentElement.lang = lang();
  }
  fetch(endpoint, {headers:{"Accept":"application/vnd.github+json"}})
    .then(r => {if (!r.ok) throw Error("GitHub releases unavailable"); return r.json();})
    .then(all => {releases = all.filter(r => !r.draft && !r.prerelease && r.published_at).sort((a,b) => Date.parse(b.published_at)-Date.parse(a.published_at));render();})
    .catch(() => render());
  window.addEventListener("storage", render);
  document.querySelectorAll("[data-language]").forEach(el => el.addEventListener("click", () => setTimeout(render,0)));
})();