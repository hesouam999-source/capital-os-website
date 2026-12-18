const repository = "hesouam999-source/capital-os-updates";
const endpoint = "https://api.github.com/repos/" + repository + "/releases";
export const archive = "https://github.com/" + repository + "/releases";
const preview = /(?:^|[^\p{L}\d])(?:test(?:ing)?|preview|nightly|canary|alpha|beta|dev|sandbox|rc\d*|pre-?release|тест\p{L}*)(?![\p{L}\d])/iu;

function validInstaller(tag, version, url) {
  const base = archive + "/download/" + tag + "/";
  if (typeof url !== "string" || !url.startsWith(base)) return false;
  const match = /^Capital(?:[._-]|%20)?OS_(\d+\.\d+\.\d+)_x64-setup\.exe$/i.exec(url.slice(base.length));
  return match?.[1] === version;
}

export function validCachedRow(row) {
  return /^v?\d+\.\d+\.\d+$/.test(row.tag) && row.tag.replace(/^v/, "") === row.version &&
    validInstaller(row.tag, row.version, row.url) && Number.isFinite(Date.parse(row.date)) &&
    typeof row.notes === "string" && Number.isSafeInteger(row.size) && row.size > 0;
}

export function stableRelease(row) {
  if (!row || row.draft !== false || row.prerelease !== false || !row.published_at ||
      !Number.isFinite(Date.parse(row.published_at)) || !/^v?\d+\.\d+\.\d+$/.test(row.tag_name) ||
      preview.test(row.name) || !Array.isArray(row.assets)) return null;
  const version = row.tag_name.replace(/^v/, "");
  const installer = row.assets.find(asset => {
    return asset?.state === "uploaded" && Number.isSafeInteger(asset.size) && asset.size > 0 &&
      validInstaller(row.tag_name, version, asset.browser_download_url) &&
      asset.browser_download_url.endsWith("/" + encodeURIComponent(asset.name));
  });
  if (!installer) return null;
  return {
    tag: row.tag_name, version, date: row.published_at,
    notes: typeof row.body === "string" ? row.body.trim() : "",
    size: installer.size, url: installer.browser_download_url
  };
}

async function request(url, fetcher) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetcher(url, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal, cache: "no-cache", credentials: "omit"
    });
    if (!response.ok) throw Error("GitHub releases unavailable");
    return await response.json();
  } finally { clearTimeout(timeout); }
}

export async function loadCatalog(fetcher = fetch) {
  const rows = [];
  for (let page = 1; ; page++) {
    const batch = await request(endpoint + "?per_page=100&page=" + page, fetcher);
    if (!Array.isArray(batch)) throw Error("Invalid release page");
    for (const row of batch) {
      const release = stableRelease(row);
      if (release) rows.push(release);
    }
    if (batch.length < 100) break;
  }
  rows.sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  const unique = rows.filter((row,i) => rows.findIndex(other => other.version === row.version) === i);
  const latest = unique.length ? await request(endpoint + "/latest", fetcher).catch(() => null) : null;
  return { rows: unique, latest: latest?.tag_name || null, saved: Date.now() };
}

// The old public releases used a boilerplate body. These summaries describe
// their tagged versions only. A published description always takes precedence.
const summaries = {
  "0.0.74": ["Global settings and improved navigation and translations.", "Общие настройки приложения, обновлённая навигация и переводы."],
  "0.0.73": ["Automatic daily backups and the Capital OS Modern interface.", "Ежедневные автоматические резервные копии и интерфейс Capital OS Modern."],
  "0.0.72": ["Data refreshes without restarting the app. Editable values are easier to spot.", "Данные обновляются без перезапуска. Редактируемые суммы выделены в таблице."],
  "0.0.71": ["Improved daily snapshots and preservation of linked objects.", "Исправлено создание ежедневных снимков и сохранение связей между объектами."],
  "0.0.70": ["Improved startup after a database update.", "Улучшен запуск после обновления базы данных."],
  "0.0.69": ["Updated demo data and fixes for historical analytics.", "Обновлены демонстрационные данные и исправлена историческая аналитика."],
  "0.0.67": ["Manual update checks in settings with status messages.", "В настройках можно проверить обновления и увидеть результат проверки."],
  "0.0.66": ["Updated the signing key for automatic updates.", "Обновлён ключ подписи автоматических обновлений."]
};

export function description(row, language) {
  const ru = language === "ru";
  if (!row.notes || /^Capital OS [\d.]+ See the release notes for details\.$/i.test(row.notes)) {
    return summaries[row.version]?.[ru ? 1 : 0] ||
      (ru ? "Описание изменений не опубликовано." : "No release notes were published.");
  }
  // Preserve single-language notes, even when there is no translation.
  const lines = row.notes.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const both = lines.some(line => /^RU:/i.test(line)) && lines.some(line => /^EN:/i.test(line));
  return lines.filter(line => !both || (/^RU:/i.test(line) ? ru : /^EN:/i.test(line) ? !ru : /[а-яё]/i.test(line) === ru))
    .map(line => line.replace(/^(EN|RU):\s*/i, "").replace(/^#+\s*/, "").replaceAll("**", ""))
    .join("\n");
}
