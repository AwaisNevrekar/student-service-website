/**
 * Measures every colour pair in `styles/tokens.css` and exits 1 on a miss.
 *
 *   npm run contrast              print the table
 *   npm run contrast -- --write   also refresh the results inside docs/DESIGN_TOKENS.md
 *
 * WCAG 2.2 AA decides pass or fail: 4.5:1 for text, 3:1 for non-text. APCA (Lc) is printed next
 * to it as a second opinion. Text on glass is measured over the darkest and the lightest colour
 * that can pass behind it, and over the accent.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

type Rgba = { r: number; g: number; b: number; a: number };
type Tokens = Map<string, string>;
type Rule = { selector: string; media: string; tokens: Tokens };

const tokenFile = fileURLToPath(new URL("../styles/tokens.css", import.meta.url));
const docFile = fileURLToPath(new URL("../docs/DESIGN_TOKENS.md", import.meta.url));

function parseRules(source: string): Rule[] {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (text: string, media: string) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) return;
      let depth = 1;
      let close = open + 1;
      while (close < text.length && depth > 0) {
        if (text[close] === "{") depth += 1;
        if (text[close] === "}") depth -= 1;
        close += 1;
      }
      const prelude = text.slice(i, open).trim().replace(/\s+/g, " ");
      const body = text.slice(open + 1, close - 1);
      if (prelude.startsWith("@media")) {
        walk(body, prelude);
      } else {
        const tokens: Tokens = new Map();
        for (const declaration of body.split(";")) {
          const colon = declaration.indexOf(":");
          if (colon < 0) continue;
          const name = declaration.slice(0, colon).trim();
          if (name.startsWith("--")) tokens.set(name, declaration.slice(colon + 1).trim().replace(/\s+/g, " "));
        }
        rules.push({ selector: prelude, media, tokens });
      }
      i = close;
    }
  };
  walk(css, "");
  return rules;
}

function find(rules: Rule[], selector: string, media = ""): Tokens {
  const rule = rules.find((r) => r.selector === selector && r.media.includes(media) && (media !== "" || r.media === ""));
  if (!rule) throw new Error(`No rule "${selector}" ${media} in styles/tokens.css`);
  return rule.tokens;
}

/** Splits on commas that are not inside brackets. */
function splitArgs(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")") depth -= 1;
    else if (text[i] === "," && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

function resolve(value: string, tokens: Tokens): string {
  let out = value;
  for (let guard = 0; guard < 10 && out.includes("var("); guard += 1) {
    out = out.replace(/var\((--[\w-]+)\)/g, (_, name: string) => {
      const found = tokens.get(name);
      if (found === undefined) throw new Error(`Unknown token ${name}`);
      return found;
    });
  }
  return out;
}

function colour(value: string, tokens: Tokens): Rgba {
  const text = resolve(value, tokens).trim();
  if (text === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

  const hex = /^#([0-9a-f]{6})$/i.exec(text)?.[1];
  if (hex) {
    return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16), a: 1 };
  }

  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(text);
  if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: rgb[4] === undefined ? 1 : Number(rgb[4]) };

  const mixed = /^color-mix\(in srgb, (.+)\)$/.exec(text)?.[1];
  if (mixed) {
    const [first = "", second = ""] = splitArgs(mixed);
    const share = /^(.*\S)\s+([\d.]+)%$/.exec(first);
    const p = share ? Number(share[2]) / 100 : 0.5;
    const a = colour(share?.[1] ?? first, tokens);
    const b = colour(second, tokens);
    const alpha = a.a * p + b.a * (1 - p);
    const channel = (x: number, y: number) => (alpha === 0 ? 0 : (x * a.a * p + y * b.a * (1 - p)) / alpha);
    return { r: channel(a.r, b.r), g: channel(a.g, b.g), b: channel(a.b, b.b), a: alpha };
  }
  throw new Error(`Cannot read the colour "${text}"`);
}

function over(top: Rgba, base: Rgba): Rgba {
  const mix = (x: number, y: number) => x * top.a + y * (1 - top.a);
  return { r: mix(top.r, base.r), g: mix(top.g, base.g), b: mix(top.b, base.b), a: 1 };
}

function luminance({ r, g, b }: Rgba): number {
  const linear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function ratio(a: Rgba, b: Rgba): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** APCA 0.1.9 (W3 variant), as an absolute Lc value. */
function apca(text: Rgba, background: Rgba): number {
  const y = ({ r, g, b }: Rgba) => {
    const sum = 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4;
    return sum < 0.022 ? sum + (0.022 - sum) ** 1.414 : sum;
  };
  const t = y(text);
  const s = y(background);
  if (Math.abs(s - t) < 0.0005) return 0;
  const contrast = s > t ? (s ** 0.56 - t ** 0.57) * 1.14 : (s ** 0.65 - t ** 0.62) * 1.14;
  if (Math.abs(contrast) < 0.1) return 0;
  return Math.abs(contrast > 0 ? contrast - 0.027 : contrast + 0.027) * 100;
}

function hue({ r, g, b }: Rgba): number {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const sector = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (sector * 60 + 360) % 360;
}

type Result = { theme: string; use: string; front: string; back: string; ratio: number; lc: number; min: number };

function measure(theme: string, tokens: Tokens): Result[] {
  const results: Result[] = [];
  const get = (name: string) => colour(`var(${name})`, tokens);
  const add = (use: string, front: string, back: string, backColour: Rgba, min: number) => {
    const frontColour = over(get(front), backColour);
    results.push({ theme, use, front, back, ratio: ratio(frontColour, backColour), lc: apca(frontColour, backColour), min });
  };

  const inks = ["--ink", "--ink-soft", "--ink-muted"];
  const surfaces = ["--bg", "--bg-elevated", "--bg-sunken"];
  for (const ink of inks) for (const surface of surfaces) add("text", ink, surface, get(surface), 4.5);

  for (const ink of inks) add("text on a hovered surface", ink, "--bg-hover", get("--bg-hover"), 4.5);
  add("button label", "--solid-ink", "--solid", get("--solid"), 4.5);
  add("button label, hover", "--solid-ink", "--solid-hover", get("--solid-hover"), 4.5);
  add("accent label", "--accent-ink", "--accent", get("--accent"), 4.5);
  add("accent label, hover", "--accent-ink", "--accent-hover", get("--accent-hover"), 4.5);

  // What can scroll behind glass: the extremes of either theme, because cloth panels carry the
  // dark set on a light page, and the accent.
  const behind: [string, Rgba][] = [
    ["darkest", colour("#190617", tokens)],
    ["lightest", colour("#ffffff", tokens)],
    ["accent", get("--accent")],
  ];
  for (const [name, below] of behind) {
    const glass = over(get("--glass-bg"), below);
    for (const ink of inks) add("text on glass", ink, `--glass-bg over ${name}`, glass, 4.5);
    add("focus ring on glass", "--focus", `--glass-bg over ${name}`, glass, 3);
  }

  for (const surface of surfaces) {
    add("focus ring", "--focus", surface, get(surface), 3);
    add("control border", "--line-control", surface, get(surface), 3);
    add("solid shape", "--solid", surface, get(surface), 3);
  }
  add("mark on accent", "--accent-ink", "--accent", get("--accent"), 3);
  return results;
}

const rules = parseRules(readFileSync(tokenFile, "utf8"));
const shared = new Map([...find(rules, ":root, [data-theme]")]);
const light = new Map([...find(rules, ':root, [data-theme="light"]'), ...shared]);
const darkChoice = find(rules, '[data-theme="dark"]');
const darkSystem = find(rules, ":root:not([data-theme])", "prefers-color-scheme: dark");
const dark = new Map([...darkChoice, ...shared]);

const problems: string[] = [];
for (const name of new Set([...darkChoice.keys(), ...darkSystem.keys()])) {
  if (darkChoice.get(name) !== darkSystem.get(name)) problems.push(`The two dark sets differ at ${name}`);
}
for (const name of find(rules, ':root, [data-theme="light"]').keys()) {
  if (!darkChoice.has(name)) problems.push(`${name} has no dark value`);
}

const accent = colour("var(--accent)", light);
if (light.get("--accent") !== dark.get("--accent")) problems.push("The accent differs between the themes");
const turn = Math.abs(hue(colour("var(--ink)", light)) - hue(accent));
const hueDistance = Math.min(turn, 360 - turn);
if (hueDistance < 120) problems.push(`The accent is only ${hueDistance.toFixed(0)} degrees from the plum`);

const results = [...measure("light", light), ...measure("dark", dark)];
for (const r of results) {
  if (r.ratio < r.min) problems.push(`${r.theme}: ${r.front} on ${r.back} is ${r.ratio.toFixed(2)}, needs ${r.min}`);
}

const lines = [
  "| Theme | Use | Front | Behind | Ratio | Needs | APCA Lc | Result |",
  "|---|---|---|---|---|---|---|---|",
  // Rounded down, so a printed 4.50 is never really 4.49.
  ...results.map(
    (r) =>
      `| ${r.theme} | ${r.use} | \`${r.front}\` | \`${r.back}\` | ${(Math.floor(r.ratio * 100) / 100).toFixed(2)} | ${r.min} | ${r.lc.toFixed(0)} | ${r.ratio >= r.min ? "pass" : "FAIL"} |`,
  ),
];
const lowest = (min: number) => results.filter((r) => r.min === min).reduce((a, b) => (b.ratio < a.ratio ? b : a));
const text = lowest(4.5);
const shape = lowest(3);
const summary = [
  `Pairs checked: ${results.length}. Failures: ${problems.length}.`,
  `Lowest text pair: ${text.ratio.toFixed(2)} (${text.theme}, \`${text.front}\` on \`${text.back}\`).`,
  `Lowest non-text pair: ${shape.ratio.toFixed(2)} (${shape.theme}, \`${shape.front}\` on \`${shape.back}\`).`,
  `Accent and plum are ${hueDistance.toFixed(0)} degrees apart.`,
];

console.log([...lines, "", ...summary].join("\n"));

if (process.argv.includes("--write")) {
  const start = "<!-- contrast:start -->";
  const end = "<!-- contrast:end -->";
  const doc = readFileSync(docFile, "utf8");
  const from = doc.indexOf(start);
  const to = doc.indexOf(end);
  if (from < 0 || to < 0) throw new Error("docs/DESIGN_TOKENS.md has no contrast markers");
  const body = [start, "", ...summary.map((s) => `- ${s}`), "", ...lines, "", end].join("\n");
  writeFileSync(docFile, doc.slice(0, from) + body + doc.slice(to + end.length));
  console.log("\nUpdated docs/DESIGN_TOKENS.md");
}

if (problems.length > 0) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
