// Non-visual checks for the site. No packages: `node tools/check.js [other repo dirs...]`
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
let failed = 0;
const ok = (cond, msg) => { if (!cond) failed++; console.log((cond ? "ok   " : "FAIL ") + msg); };

/* 1. HTML: balanced tags, alt on every img, one h1, unique ids */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
for (const file of fs.readdirSync(root).filter((f) => f.endsWith(".html"))) {
  const html = fs.readFileSync(path.join(root, file), "utf8")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g, "");
  const stack = [];
  const errors = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g)) {
    const [, close, rawName] = m;
    const name = rawName.toLowerCase();
    if (VOID.has(name)) continue;
    if (!close) { stack.push(name); continue; }
    const top = stack.pop();
    if (top !== name) { errors.push(`</${name}> closes <${top}>`); break; }
  }
  if (stack.length) errors.push("unclosed: " + stack.join(", "));
  ok(errors.length === 0, `${file}: tags balanced ${errors.join("; ")}`);
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  const noAlt = imgs.filter((t) => !/\salt="/.test(t));
  ok(noAlt.length === 0, `${file}: all ${imgs.length} images have alt ${noAlt.join(" ")}`);
  const h1 = (html.match(/<h1\b/g) || []).length;
  ok(h1 === 1, `${file}: one h1 (found ${h1})`);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  ok(dup.length === 0, `${file}: unique ids ${dup.join(", ")}`);
  ok(/^<!doctype html>/i.test(html.trimStart()) && /<html lang="en">/.test(html), `${file}: doctype and lang`);
}

/* 2. Strings: same keys in every language, every key used in index.html exists */
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "strings.js"), "utf8"), sandbox);
const S = sandbox.window.STRINGS;
const langs = Object.keys(S);
const allKeys = new Set(langs.flatMap((l) => Object.keys(S[l])));
for (const l of langs) {
  const missing = [...allKeys].filter((k) => !(k in S[l]) || !String(S[l][k]).trim());
  ok(missing.length === 0, `strings ${l}: ${Object.keys(S[l]).length} keys ${missing.length ? "missing " + missing.join(", ") : ""}`);
}
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const used = new Set([...index.matchAll(/data-i18n(?:-alt|-aria)?="([^"]+)"/g)].map((m) => m[1]));
["meta.title", "meta.description", "badge.alt", "qr.alt"].forEach((k) => used.add(k));
const undef = [...used].filter((k) => !allKeys.has(k));
ok(undef.length === 0, `index.html: all ${used.size} keys defined ${undef.join(", ")}`);
const unused = [...allKeys].filter((k) => !used.has(k));
ok(unused.length === 0, `strings: no unused keys ${unused.join(", ")}`);

/* 3. No old domain or email left */
const OLD = /astraqu\.github\.io|astralworks@gmail\.com/;
function scan(dir) {
  const hits = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if ([".git", "node_modules", "build", "tools"].includes(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(html|css|js|md|txt|json|toml|swift|plist|sql|xml)$|^CNAME$/.test(e.name)) {
        fs.readFileSync(p, "utf8").split("\n").forEach((line, i) => {
          if (OLD.test(line)) hits.push(`${path.relative(dir, p)}:${i + 1}`);
        });
      }
    }
  };
  walk(dir);
  return hits;
}
for (const dir of [root, ...process.argv.slice(2)]) {
  const hits = scan(dir);
  ok(hits.length === 0, `${path.basename(dir)}: no astraqu.github.io / astralworks@gmail.com ${hits.join(" ")}`);
}

/* 4. Contrast (WCAG 2): every text color vs the background, flat and at the brightest glow spot */
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (fg, a, bg) => fg.map((v, i) => v * a + bg[i] * (1 - a));
const css = fs.readFileSync(path.join(root, "style.css"), "utf8");
const BG = hex("#0b0c0e");
// Brightest spot: the top-right glow core (lime 0.17) plus the grain (white, 0.07 x 0.55).
const GLOW = over([255, 255, 255], 0.07 * 0.55, over(hex("#c8f03c"), 0.17, BG));
const colors = new Map();
for (const m of css.matchAll(/--(text2?|accent):\s*(#[0-9a-fA-F]{6})/g)) colors.set("--" + m[1], m[2]);
for (const m of css.matchAll(/(?:^|[\s;{])color:\s*(#[0-9a-fA-F]{6})/g)) colors.set(m[1], m[1]);
for (const [name, c] of colors) {
  const flat = ratio(hex(c), BG);
  const glow = ratio(hex(c), GLOW);
  ok(flat >= 4.5 && glow >= 4.5, `contrast ${name} ${c}: ${flat.toFixed(2)}:1 on #0B0C0E, ${glow.toFixed(2)}:1 at glow peak`);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
