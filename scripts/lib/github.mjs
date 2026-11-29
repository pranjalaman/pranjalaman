import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const USER = process.env.GITHUB_USERNAME || "pranjalaman";
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ASSETS = join(ROOT, "assets");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

/** Shared palette — matches the ABOUT card (GitHub dark + green accent). */
export const THEME = {
  bg: "#0d1117",
  bgElevated: "#161b22",
  border: "#30363d",
  text: "#ffffff",
  textMuted: "#8b949e",
  accent: "#3fb950",
  accentDim: "#238636",
  gold: "#e3b341",
  track: "#21262d",
  ship: "#3fb950",
  shipGlow: "#56d364",
};

export const LANG_COLORS = {
  Python: "#3572A5",
  Jupyter: "#DA5B0B",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  CSS: "#563d7c",
  HTML: "#e34c26",
  Go: "#00ADD8",
  Rust: "#dea584",
  Java: "#b07219",
  Ruby: "#701516",
  Shell: "#89e051",
  C: "#555555",
  "C++": "#f34b7d",
  PHP: "#4F5D95",
  Swift: "#F05138",
  Kotlin: "#A97BFF",
  Dart: "#00B4AB",
  Vue: "#41b883",
  SCSS: "#c6538c",
  Markdown: "#083fa1",
};

/** Fixed profile copy — override empty GitHub bio. */
export const PROFILE_BIO =
  process.env.PROFILE_BIO ||
  "Aspiring ML engineer. Learning in public — Python first.";

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "signal-run-readme",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function truncate(s, n) {
  const t = String(s ?? "");
  if (t.length <= n) return t;
  return t.slice(0, n - 1) + "…";
}

export async function gh(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`${path} → ${res.status} ${await res.text()}`);
  return res.json();
}

export async function gql(query, variables = {}) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`graphql → ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  return json.data;
}

export function relativeTime(iso) {
  const then = new Date(iso).getTime();
  const sec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  for (const [label, size] of [
    ["y", 31536000],
    ["mo", 2592000],
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
  ]) {
    const n = Math.floor(sec / size);
    if (n >= 1) return `updated ${n}${label} ago`;
  }
  return "updated just now";
}

function parseContribHtml(html) {
  const countsById = {};
  const tipRe =
    /<tool-tip[^>]*\sfor="([^"]+)"[^>]*>(.*?)<\/tool-tip>|<tool-tip[^>]*>(.*?)<\/tool-tip>/gs;
  let m;
  while ((m = tipRe.exec(html))) {
    const id = m[1] || "";
    const text = (m[2] || m[3] || "").trim();
    const cm = text.match(/(\d+)\s+contributions?/i);
    const count = /no contributions/i.test(text) ? 0 : cm ? Number(cm[1]) : null;
    if (id && count !== null) countsById[id] = count;
  }

  const cells = [];
  const dayRe =
    /<td[^>]*\sid="([^"]+)"[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*data-level="(\d+)"|<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*\sid="([^"]+)"[^>]*data-level="(\d+)"|<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*data-level="(\d+)"/g;
  while ((m = dayRe.exec(html))) {
    const id = m[1] || m[5] || "";
    const date = m[2] || m[4] || m[7];
    const level = Number(m[3] || m[6] || m[8] || 0);
    let count = id && countsById[id] != null ? countsById[id] : null;
    if (count == null) {
      // Fallback: find nearest tool-tip after this day
      count = level === 0 ? 0 : [0, 1, 3, 6, 10][level] || level;
    }
    cells.push({ date, level, count });
  }

  if (cells.length) return cells;

  const re2 = /data-date="(\d{4}-\d{2}-\d{2})"[^>]*data-count="(\d+)"/g;
  while ((m = re2.exec(html))) {
    const count = Number(m[2]);
    const level = count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4;
    cells.push({ date: m[1], level, count });
  }
  return cells;
}

async function contributionsFromGraphql() {
  if (!TOKEN) return null;
  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);
  const data = await gql(
    `query($login:String!,$from:DateTime!,$to:DateTime!){
      user(login:$login){
        contributionsCollection(from:$from,to:$to){
          totalCommitContributions
          totalPullRequestContributions
          totalPullRequestReviewContributions
          contributionCalendar{
            totalContributions
            weeks{ contributionDays{ date contributionCount color } }
          }
        }
      }
    }`,
    { login: USER, from: from.toISOString(), to: new Date().toISOString() }
  );
  const col = data.user.contributionsCollection;
  const cal = col.contributionCalendar;
  const cells = [];
  for (const w of cal.weeks) {
    for (const d of w.contributionDays) {
      const count = d.contributionCount;
      const level = count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4;
      cells.push({ date: d.date, level, count });
    }
  }
  return {
    cells,
    total: cal.totalContributions,
    commits: col.totalCommitContributions,
    pullRequests: col.totalPullRequestContributions,
  };
}

async function contributionsFromHtml() {
  const year = new Date().getFullYear();
  const url = `https://github.com/users/${USER}/contributions?to=${year}-12-31`;
  const res = await fetch(url, { headers: { "User-Agent": "signal-run-readme" } });
  if (!res.ok) throw new Error(`contrib html → ${res.status}`);
  const html = await res.text();
  const cells = parseContribHtml(html);
  const total = cells.reduce((a, c) => a + (c.count || (c.level > 0 ? 1 : 0)), 0);
  // If counts are only levels, estimate from level
  const estimated = cells.reduce((a, c) => {
    if (typeof c.count === "number" && c.count > 0) return a + c.count;
    return a + ([0, 1, 3, 6, 10][c.level] || 0);
  }, 0);
  return { cells, total: estimated || total };
}

export function computeStreaks(cells) {
  const sorted = [...cells].sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let cur = 0;
  let run = 0;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  for (const day of sorted) {
    if ((day.count ?? day.level) > 0) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }

  // current streak: count back from today/yesterday
  const byDate = Object.fromEntries(sorted.map((d) => [d.date, d]));
  let cursor = byDate[today]?.count || byDate[today]?.level ? today : yesterday;
  cur = 0;
  while (byDate[cursor] && (byDate[cursor].count > 0 || byDate[cursor].level > 0)) {
    cur += 1;
    const dt = new Date(cursor + "T12:00:00Z");
    dt.setUTCDate(dt.getUTCDate() - 1);
    cursor = dt.toISOString().slice(0, 10);
  }
  return { current: cur, best };
}

export async function fetchLanguageBytes(repos) {
  const totals = {};
  for (const repo of repos.slice(0, 40)) {
    try {
      const langs = await gh(`/repos/${USER}/${repo.name}/languages`);
      for (const [k, v] of Object.entries(langs)) totals[k] = (totals[k] || 0) + v;
    } catch {
      /* skip */
    }
  }
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(totals)
    .map(([name, bytes]) => ({
      name,
      bytes,
      pct: Math.round((bytes / sum) * 100),
      color: LANG_COLORS[name] || "#8b949e",
    }))
    .sort((a, b) => b.bytes - a.bytes);
}

export async function fetchAvatarDataUri(avatarUrl) {
  try {
    const res = await fetch(avatarUrl, { headers: { "User-Agent": "signal-run-readme" } });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const ctype = res.headers.get("content-type") || "image/png";
    return `data:${ctype};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function loadProfileBundle() {
  const user = await gh(`/users/${USER}`);
  const repos = await gh(`/users/${USER}/repos?per_page=100&sort=updated`);
  const owned = repos.filter((r) => !r.fork);
  const stars = repos.reduce((a, r) => a + (r.stargazers_count || 0), 0);
  const avatarDataUri = await fetchAvatarDataUri(user.avatar_url);

  let contrib;
  let fromGraphql = false;
  try {
    const g = await contributionsFromGraphql();
    if (g) {
      contrib = g;
      fromGraphql = true;
    } else {
      contrib = await contributionsFromHtml();
    }
  } catch {
    contrib = await contributionsFromHtml();
  }

  const streaks = computeStreaks(contrib.cells);
  const languages = await fetchLanguageBytes(owned.length ? owned : repos);

  // Prefer GraphQL rolling-year total (matches “score this year” widgets).
  // HTML scrape falls back to summing calendar-year day counts.
  let yearScore = contrib.total;
  if (!fromGraphql) {
    const year = String(new Date().getFullYear());
    yearScore = contrib.cells
      .filter((c) => c.date.startsWith(year))
      .reduce((a, c) => a + (typeof c.count === "number" ? c.count : [0, 1, 3, 6, 10][c.level] || 0), 0);
  }

  return {
    user,
    repos,
    owned,
    stars,
    languages,
    cells: contrib.cells,
    totalContributions: contrib.total,
    yearScore: yearScore || contrib.total,
    streaks,
    avatarDataUri,
    commits: contrib.commits ?? yearScore ?? contrib.total,
    pullRequests: contrib.pullRequests ?? 0,
  };
}

export function writeAsset(name, contents) {
  mkdirSync(ASSETS, { recursive: true });
  const path = join(ASSETS, name);
  writeFileSync(path, contents, "utf8");
  console.log(`Wrote ${path}`);
  return path;
}

export function panelShell({ width, height, title }) {
  const t = THEME;
  return {
    open: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <defs>
    <radialGradient id="glowL" cx="18%" cy="25%" r="50%">
      <stop offset="0%" stop-color="${t.accentDim}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${t.bg}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowR" cx="88%" cy="80%" r="45%">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="${t.bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" rx="12" fill="${t.bg}"/>
  <rect width="${width}" height="${height}" rx="12" fill="url(#glowL)"/>
  <rect width="${width}" height="${height}" rx="12" fill="url(#glowR)"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="11" fill="none" stroke="${t.border}" stroke-width="1"/>`,
    close: `</svg>\n`,
  };
}
