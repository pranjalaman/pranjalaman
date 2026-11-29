import { readFileSync, unlinkSync } from "fs";
const a = readFileSync("assets/about.svg", "utf8");
console.log(
  [...a.matchAll(/>([^<]{4,90})</g)]
    .map((x) => x[1])
    .filter((t) => /Aspiring|ABOUT|Pranjal|COMMITS|followers/.test(t))
    .join("\n")
);
const p = readFileSync("assets/power-ups.svg", "utf8");
console.log(
  "langs:",
  [...p.matchAll(/fill="#ffffff">(Python|TypeScript|JavaScript|CSS|HTML)</g)].map((x) => x[1]).join(" → ")
);
const pr = readFileSync("assets/projects-list.svg", "utf8");
console.log(
  "projects:",
  [...pr.matchAll(/font-size="18"[^>]* font-weight="700"[^>]*>([^<]+)/g)].map((x) => x[1]).join(", ")
);
unlinkSync(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1").includes(":") ? "scripts/_check.mjs" : "scripts/_check.mjs");
