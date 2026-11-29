#!/usr/bin/env node
/**
 * Generate all profile README SVGs from live GitHub data.
 * Usage: node scripts/generate-all.mjs
 */
import {
  USER,
  THEME as T,
  LANG_COLORS,
  PROFILE_BIO,
  esc,
  truncate,
  gh,
  loadProfileBundle,
  relativeTime,
  writeAsset,
  panelShell,
} from "./lib/github.mjs";

const LEVEL_COLORS = ["#21262d", "#0e4429", "#006d32", "#26a641", "#3fb950"];
const MONO = "'Courier New',Courier,ui-monospace,monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

function weeksFromCells(cells, weekCount) {
  const byDate = Object.fromEntries(cells.map((c) => [c.date, c]));
  const today = new Date();
  today.setUTCHours(12, 0, 0, 0);
  // Align to Sunday start like GitHub
  const end = new Date(today);
  const day = end.getUTCDay();
  // Build weekCount weeks ending this week
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - day - (weekCount - 1) * 7);

  const weeks = [];
  for (let w = 0; w < weekCount; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setUTCDate(start.getUTCDate() + w * 7 + d);
      const key = dt.toISOString().slice(0, 10);
      const cell = byDate[key] || { date: key, level: 0, count: 0 };
      days.push(cell);
    }
    weeks.push(days);
  }
  return weeks;
}

function orderedLanguages(langs) {
  // Prefer Python first in chips — primary language for this profile
  const copy = [...langs];
  copy.sort((a, b) => {
    if (a.name === "Python") return -1;
    if (b.name === "Python") return 1;
    return b.bytes - a.bytes;
  });
  return copy;
}

function renderSignalRun(data) {
  const W = 880;
  const H = 220;
  const { open, close } = panelShell({ width: W, height: H, title: `SIGNAL RUN · @${USER}` });
  const weeks = weeksFromCells(data.cells, 53);
  const cell = 10;
  const gap = 3;
  const gridW = weeks.length * (cell + gap) - gap;
  const gridH = 7 * (cell + gap) - gap;
  const gx = Math.max(28, (W - gridW) / 2);
  const gy = 62;
  const dur = 16; // seconds for one full fly-through
  const avatar = data.avatarDataUri || data.user.avatar_url;

  // Base contribution cells
  let rects = "";
  weeks.forEach((week, wi) => {
    week.forEach((day, di) => {
      const x = gx + wi * (cell + gap);
      const y = gy + di * (cell + gap);
      const fill = LEVEL_COLORS[Math.min(4, day.level || 0)];
      rects += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="2" fill="${fill}"/>`;
    });
  });

  // Column “eat / light-up” overlays — flash bright as the pilot passes each week
  let columnFx = "";
  weeks.forEach((week, wi) => {
    const x = gx + wi * (cell + gap);
    const busyBoost = week.some((d) => (d.level || 0) >= 2);
    const begin = ((wi / weeks.length) * dur).toFixed(3);
    const flash = (dur / weeks.length).toFixed(3);
    week.forEach((day, di) => {
      if ((day.level || 0) === 0) return;
      const y = gy + di * (cell + gap);
      const bright = busyBoost ? "#56d364" : "#3fb950";
      columnFx += `
      <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="2" fill="${bright}" opacity="0">
        <animate attributeName="opacity" values="0;1;0.85;0" keyTimes="0;0.15;0.55;1" dur="${flash}s" begin="${begin}s" repeatCount="indefinite"/>
      </rect>`;
    });
    // Vertical scan beam under the ship
    columnFx += `
    <rect x="${(x - 1).toFixed(1)}" y="${gy - 2}" width="${cell + 2}" height="${gridH + 4}" rx="3" fill="${T.accent}" opacity="0">
      <animate attributeName="opacity" values="0;0.22;0" keyTimes="0;0.4;1" dur="${flash}s" begin="${begin}s" repeatCount="indefinite"/>
    </rect>`;
  });

  const pilotY = gy + gridH / 2;
  const pilotStartX = gx - 4;
  const pilotTravel = gridW + 8;
  const trail = `
    <g opacity="0.9">
      <rect x="-38" y="-2" width="28" height="2.2" rx="1" fill="${T.accent}">
        <animate attributeName="opacity" values="0.2;0.9;0.2" dur="0.45s" repeatCount="indefinite"/>
      </rect>
      <rect x="-34" y="5" width="22" height="2" rx="1" fill="${T.shipGlow}" opacity="0.75">
        <animate attributeName="opacity" values="0.15;0.8;0.15" dur="0.5s" begin="0.1s" repeatCount="indefinite"/>
      </rect>
      <rect x="-30" y="-9" width="18" height="1.8" rx="1" fill="${T.accent}" opacity="0.55">
        <animate attributeName="opacity" values="0.1;0.7;0.1" dur="0.55s" begin="0.2s" repeatCount="indefinite"/>
      </rect>
    </g>`;

  const pilotEndX = pilotStartX + pilotTravel;
  const pilot = `
  <g>
    <animateTransform attributeName="transform" type="translate"
      values="${pilotStartX} ${pilotY};${pilotEndX} ${pilotY}"
      dur="${dur}s" repeatCount="indefinite"/>
    ${trail}
    <!-- ship hull around your avatar (the pilot) -->
    <polygon points="18,-14 28,0 18,14 -2,10 -2,-10" fill="${T.bgElevated}" stroke="${T.accent}" stroke-width="1.6" opacity="0.95"/>
    <circle cx="6" cy="0" r="13" fill="${T.bg}" stroke="${T.accent}" stroke-width="2"/>
    <clipPath id="pilotClip"><circle cx="6" cy="0" r="11.5"/></clipPath>
    <image href="${esc(avatar)}" xlink:href="${esc(avatar)}" x="-5.5" y="-11.5" width="23" height="23" clip-path="url(#pilotClip)" preserveAspectRatio="xMidYMid slice"/>
  </g>`;

  const caption = "THE SHIP FLIES MY REAL CONTRIBUTION GRID AND EATS EVERY BUSY DAY.";

  return `${open}
  <text x="28" y="32" font-family="${MONO}" font-size="16" font-weight="700" fill="${T.accent}" letter-spacing="0.8">SIGNAL RUN · @${esc(USER.toUpperCase())}</text>
  <text x="${W - 28}" y="32" text-anchor="end" font-family="${MONO}" font-size="15" font-weight="700" fill="${T.gold}">HI-SCORE ${data.yearScore}</text>
  <line x1="28" y1="44" x2="${W - 28}" y2="44" stroke="${T.border}"/>
  <rect x="${gx - 10}" y="${gy - 10}" width="${gridW + 20}" height="${gridH + 20}" rx="10" fill="${T.bg}" stroke="${T.border}"/>
  ${rects}
  ${columnFx}
  ${pilot}
  <text x="${W / 2}" y="${H - 18}" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${T.textMuted}" letter-spacing="0.4">${esc(caption)}</text>
${close}`;
}

function renderAbout(data) {
  const W = 860;
  const H = 340;
  const name = data.user.name || USER;
  const bio = PROFILE_BIO;
  const loc = data.user.location || "Earth";
  const meta = `${loc} · ${data.user.followers} followers · ${data.user.public_repos} repositories · ★ ${data.stars} stars`;
  const avatar = data.avatarDataUri || data.user.avatar_url;

  const stats = [
    { value: String(data.commits ?? 0), label: "COMMITS" },
    { value: String(data.pullRequests ?? 0), label: "PULL REQS" },
    { value: String(data.stars ?? 0), label: "STARS" },
    { value: String(data.streaks.best ?? 0), label: "BEST STREAK" },
  ];
  const gap = 14;
  const panelX = 0;
  const topH = 200;
  const botY = topH + gap;
  const botH = H - botY;
  const colW = W / 4;

  const statCols = stats
    .map((s, i) => {
      const cx = colW * i + colW / 2;
      return `
      <text x="${cx}" y="${botY + 58}" text-anchor="middle" font-family="${MONO}" font-size="36" font-weight="700" fill="${T.text}" letter-spacing="1">${esc(s.value)}</text>
      <text x="${cx}" y="${botY + 92}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${T.textMuted}" letter-spacing="1.5">${esc(s.label)}</text>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="ABOUT ${esc(name)}">
  <defs>
    <clipPath id="avSq"><rect x="${W - 168}" y="36" width="128" height="128" rx="4"/></clipPath>
  </defs>
  <rect x="${panelX}" y="0" width="${W}" height="${topH}" rx="12" fill="${T.bg}" stroke="${T.border}" stroke-width="1"/>
  <text x="28" y="42" font-family="${MONO}" font-size="16" font-weight="700" fill="${T.accent}">&gt; ABOUT</text>
  <text x="28" y="88" font-family="${SANS}" font-size="34" font-weight="700" fill="${T.text}">${esc(name)}</text>
  <text x="28" y="122" font-family="${SANS}" font-size="16" fill="${T.textMuted}">${esc(truncate(bio, 68))}</text>
  <text x="28" y="168" font-family="${MONO}" font-size="12" fill="${T.textMuted}">${esc(meta)}</text>
  <rect x="${W - 172}" y="32" width="136" height="136" rx="6" fill="${T.bgElevated}" stroke="${T.text}" stroke-width="3"/>
  <image href="${esc(avatar)}" xlink:href="${esc(avatar)}" x="${W - 168}" y="36" width="128" height="128" clip-path="url(#avSq)" preserveAspectRatio="xMidYMid slice"/>
  <rect x="${panelX}" y="${botY}" width="${W}" height="${botH}" rx="12" fill="${T.bg}" stroke="${T.border}" stroke-width="1"/>
  ${statCols}
</svg>
`;
}

function renderPowerUps(data) {
  const W = 880;
  const H = 288;
  const { open, close } = panelShell({ width: W, height: H, title: "POWER-UPS" });
  const langs = orderedLanguages(data.languages).slice(0, 5);
  const maxPct = Math.max(...langs.map((l) => l.pct), 1);
  const rows = langs
    .map((l, i) => {
      const y = 78 + i * 38;
      const barW = Math.max(8, (l.pct / maxPct) * 620);
      return `
      <text x="36" y="${y + 14}" font-family="${MONO}" font-size="14" fill="${T.text}">${esc(l.name)}</text>
      <rect x="180" y="${y}" width="620" height="18" rx="9" fill="${T.track}"/>
      <rect x="180" y="${y}" width="${barW}" height="18" rx="9" fill="${l.color}"/>
      <text x="${W - 36}" y="${y + 14}" text-anchor="end" font-family="${MONO}" font-size="14" font-weight="700" fill="${T.text}">${l.pct}%</text>`;
    })
    .join("");

  return `${open}
  <text x="36" y="42" font-family="${MONO}" font-size="16" font-weight="700" fill="${T.accent}" letter-spacing="1.5">POWER-UPS</text>
  <line x1="36" y1="56" x2="${W - 36}" y2="56" stroke="${T.border}"/>
  ${rows}
${close}`;
}

function renderFlightLog(data) {
  const W = 880;
  const H = 264;
  const { open, close } = panelShell({
    width: W,
    height: H,
    title: `FLIGHT LOG · ${data.streaks.current}-day streak`,
  });
  const weeks = weeksFromCells(data.cells, 26);
  const cell = 12;
  const gap = 3;
  const gx = 36;
  const gy = 70;
  let rects = "";
  weeks.forEach((week, wi) => {
    week.forEach((day, di) => {
      const x = gx + wi * (cell + gap);
      const y = gy + di * (cell + gap);
      rects += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${LEVEL_COLORS[Math.min(4, day.level || 0)]}"/>`;
    });
  });
  const gridW = 26 * (cell + gap);
  const sideX = gx + gridW + 36;

  return `${open}
  <text x="36" y="40" font-family="${MONO}" font-size="15" font-weight="700" fill="${T.accent}" letter-spacing="1">FLIGHT LOG · 26 WEEKS</text>
  <line x1="36" y1="54" x2="${W - 36}" y2="54" stroke="${T.border}"/>
  ${rects}
  <g>
    <text x="${sideX}" y="90" font-family="${MONO}" font-size="11" fill="${T.textMuted}" letter-spacing="1">CURRENT RUN</text>
    <text x="${sideX}" y="114" font-family="${MONO}" font-size="22" font-weight="700" fill="${T.text}">${data.streaks.current} days</text>
    <text x="${sideX}" y="152" font-family="${MONO}" font-size="11" fill="${T.textMuted}" letter-spacing="1">BEST RUN</text>
    <text x="${sideX}" y="176" font-family="${MONO}" font-size="22" font-weight="700" fill="${T.text}">${data.streaks.best} days</text>
    <text x="${sideX}" y="214" font-family="${MONO}" font-size="11" fill="${T.textMuted}" letter-spacing="1">SCORE THIS YEAR</text>
    <text x="${sideX}" y="238" font-family="${MONO}" font-size="22" font-weight="700" fill="${T.gold}">${data.yearScore}</text>
  </g>
${close}`;
}

async function renderProjects(data) {
  // Keep projects generation inline for one-command refresh
  // Showcase Python / learning projects first (primary stack)
  const preferred = ["YT-Downloader", "TalkNotTyping", "DukaanWriter", "BIS-Setu-Prototype"];
  const byName = Object.fromEntries(data.repos.map((r) => [r.name, r]));
  const owned = data.owned;
  const pythonFirst = owned
    .filter((r) => r.language === "Python")
    .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))
    .map((r) => r.name);
  const fill = [...pythonFirst, ...owned.map((r) => r.name)].filter(
    (n, i, arr) => !preferred.includes(n) && arr.indexOf(n) === i
  );
  const names = [...preferred.filter((n) => byName[n]), ...fill].slice(0, 4);

  const projects = [];
  for (const name of names) {
    const meta = byName[name];
    let langs = {};
    try {
      langs = await gh(`/repos/${USER}/${name}/languages`);
    } catch {
      if (meta.language) langs = { [meta.language]: 1 };
    }
    projects.push({
      name: meta.name,
      description: meta.description,
      language: meta.language,
      stars: meta.stargazers_count,
      pushed: meta.pushed_at,
      langs,
    });
  }

  const W = 860;
  const H = 452;
  const { open, close } = panelShell({ width: W, height: H, title: "PROJECTS.LIST" });
  const gap = 16;
  const headerH = 52;
  const cardW = (W - 48 - gap) / 2;
  const cardH = (H - headerH - 40 - gap) / 2;

  function donut(langs, cx, cy) {
    const entries = Object.entries(langs)
      .map(([name, bytes]) => ({ name, bytes, color: LANG_COLORS[name] || "#8b949e" }))
      .sort((a, b) => b.bytes - a.bytes);
    const total = entries.reduce((a, b) => a + b.bytes, 0) || 1;
    const r = 34;
    const C = 2 * Math.PI * r;
    let offset = 0;
    const arcs = entries
      .map((e) => {
        const len = Math.max(0.5, (e.bytes / total) * C);
        const arc = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${e.color}" stroke-width="10" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
        offset += len;
        return arc;
      })
      .join("");
    const topPct = Math.round(((entries[0]?.bytes || 0) / total) * 100);
    return { arcs, topPct, primary: entries[0]?.name || "Code" };
  }

  function wrapDesc(s, maxChars, maxLines) {
    const text = s?.trim() ? s.trim() : "No description provided.";
    const words = text.split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (next.length > maxChars) {
        if (cur) lines.push(cur);
        cur = w;
        if (lines.length >= maxLines) break;
      } else cur = next;
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    return lines.slice(0, maxLines);
  }

  const cards = projects
    .map((repo, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 24 + col * (cardW + gap);
      const y = headerH + 8 + row * (cardH + gap);
      const pad = 14;
      const { arcs, topPct, primary } = donut(repo.langs, x + cardW - 58, y + 108);
      const tag = repo.language || primary;
      const tagW = Math.max(52, tag.length * 7.2 + 18);
      const desc = wrapDesc(repo.description, 28, 2)
        .map(
          (line, li) =>
            `<text x="${x + pad}" y="${y + 92 + li * 16}" font-family="${MONO}" font-size="11.5" fill="${T.textMuted}">${esc(line)}</text>`
        )
        .join("");
      return `
  <g>
    <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="12" fill="${T.bgElevated}" stroke="${T.border}"/>
    <circle cx="${x + 18}" cy="${y + 20}" r="3.2" fill="${T.accent}"/>
    <text x="${x + 28}" y="${y + 24}" font-family="${MONO}" font-size="11" fill="${T.textMuted}">${esc(truncate(repo.name, 26))}</text>
    <circle cx="${x + cardW - 18}" cy="${y + 20}" r="5" fill="none" stroke="${T.border}" stroke-width="1.4"/>
    <line x1="${x + 12}" y1="${y + 36}" x2="${x + cardW - 12}" y2="${y + 36}" stroke="${T.border}"/>
    <text x="${x + pad}" y="${y + 64}" font-family="${MONO}" font-size="18" font-weight="700" fill="${T.text}">${esc(truncate(repo.name, 22))}<tspan fill="${T.accent}">_</tspan></text>
    ${desc}
    <circle cx="${x + cardW - 58}" cy="${y + 108}" r="34" fill="none" stroke="${T.track}" stroke-width="10"/>
    ${arcs}
    <text x="${x + cardW - 58}" y="${y + 113}" text-anchor="middle" font-family="${MONO}" font-size="13" font-weight="700" fill="${T.text}">${topPct}%</text>
    <rect x="${x + pad}" y="${y + cardH - 54}" width="${tagW}" height="22" rx="11" fill="${T.bg}" stroke="${T.border}"/>
    <text x="${x + pad + tagW / 2}" y="${y + cardH - 39}" text-anchor="middle" font-family="${MONO}" font-size="11" fill="${T.accent}">${esc(tag)}</text>
    <text x="${x + pad}" y="${y + cardH - 16}" font-family="${MONO}" font-size="11" fill="${T.textMuted}">★ ${repo.stars}  ·  ${esc(relativeTime(repo.pushed))}</text>
  </g>`;
    })
    .join("");

  return `${open}
  <text x="24" y="34" font-family="${MONO}" font-size="15" font-weight="700" fill="${T.accent}" letter-spacing="0.6">PROJECTS.LIST</text>
  <text x="156" y="34" font-family="${MONO}" font-size="13" fill="${T.textMuted}">./projects.sh --all</text>
  <text x="${W - 24}" y="34" text-anchor="end" font-family="${MONO}" font-size="12" fill="${T.textMuted}">${projects.length} projects</text>
  <line x1="24" y1="48" x2="${W - 24}" y2="48" stroke="${T.border}"/>
  ${cards}
${close}`;
}

function renderSocialBadge(data) {
  const W = 860;
  const H = 126;
  const handle = `@${USER}`;
  const ghIcon = `
    <circle cx="0" cy="0" r="18" fill="${T.track}"/>
    <path fill="${T.text}" transform="translate(-10,-10) scale(0.83)" d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.2 11.39.6.11.82-.26.82-.58 0-.28-.01-1.02-.02-2-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.21.08 1.85 1.24 1.85 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23.96-.27 1.98-.4 3-.4s2.04.13 3 .4c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22 0 1.61-.01 2.91-.01 3.3 0 .32.22.7.83.58C20.56 21.8 24 17.3 24 12 24 5.37 18.63 0 12 0z"/>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub ${esc(handle)}">
  <defs>
    <radialGradient id="bgL" cx="15%" cy="25%" r="50%">
      <stop offset="0%" stop-color="${T.accentDim}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${T.bg}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="bgR" cx="90%" cy="80%" r="45%">
      <stop offset="0%" stop-color="${T.accent}" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="${T.bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" rx="12" fill="${T.bg}"/>
  <rect width="${W}" height="${H}" rx="12" fill="url(#bgL)"/>
  <rect width="${W}" height="${H}" rx="12" fill="url(#bgR)"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="11" fill="none" stroke="${T.border}" stroke-width="1"/>
  <rect x="${(W - 260) / 2}" y="36" width="260" height="54" rx="27" fill="${T.bgElevated}" stroke="${T.border}" stroke-width="1.2"/>
  <g transform="translate(${(W - 260) / 2 + 36}, ${H / 2})">${ghIcon}</g>
  <text x="${(W - 260) / 2 + 68}" y="58" font-family="${SANS}" font-size="11" font-weight="600" fill="${T.textMuted}" letter-spacing="1.4">GITHUB</text>
  <text x="${(W - 260) / 2 + 68}" y="78" font-family="${SANS}" font-size="18" font-weight="700" fill="${T.text}">${esc(handle)}</text>
</svg>
`;
}

async function main() {
  console.log(`Fetching live GitHub data for @${USER}…`);
  const data = await loadProfileBundle();
  console.log(
    `HI-SCORE ${data.yearScore} · streak ${data.streaks.current}/${data.streaks.best} · langs ${data.languages
      .slice(0, 3)
      .map((l) => l.name)
      .join(", ")}`
  );

  writeAsset("signal-run.svg", renderSignalRun(data));
  writeAsset("about.svg", renderAbout(data));
  writeAsset("projects-list.svg", await renderProjects(data));
  writeAsset("power-ups.svg", renderPowerUps(data));
  writeAsset("flight-log.svg", renderFlightLog(data));
  writeAsset("social-badge.svg", renderSocialBadge(data));
  console.log("All cards generated (no third-party embeds).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
