/**
 * Deterministic brand guard. Mirrors the "banned" section of
 * .claude/skills/brand-guardrail/references/design-tokens.md. Run by:
 *   - `npm run check:brand` / `npm run check`
 *   - the PostToolUse hook after Edit/Write under src/
 *   - the design-auditor subagent
 *
 * Scans src/**\/*.{ts,tsx,css,mdx} (not src/data). Prints `file:line  rule  message`, exits 1 on any hit.
 * Escape hatch for the two rules that have real exceptions: a `brand-allow-gradient` marker
 * (same or previous line) for a documented site gradient, nothing for the rest.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const SRC = join(ROOT, "src");

/** Hosts we are allowed to reference as absolute URLs: the real site's own origins and its CDNs. */
const ALLOWED_HOSTS = new Set([
  "greedyadventures.com",
  "www.greedyadventures.com",
  "v2studio.greedyadventures.com",
  "images.unsplash.com",
  "cdn.jsdelivr.net",
  "www.w3.org", // SVG xmlns
]);

/**
 * Signatures of the gradients the real site actually uses: hero shade, place scrim, finale sky
 * (all blue or dark) and the neutral black reel scrim. Keep in sync with design-tokens.md.
 */
const SITE_GRADIENT_SIGNATURES = ["#06183c", "#060a12", "#4d94e2", "#000000b8"];

/** Flat tint pairs the real site uses for Why-cards. Allowed as flat fills, never as gradients. */
const TOKEN_HEX = new Set(["#7c5cf0", "#ece5ff", "#f26b2d", "#ffeadc"]);

type Hit = { file: string; line: number; rule: string; message: string };
const hits: Hit[] = [];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === "data" && dir === SRC ? [] : walk(full);
    return /\.(tsx?|css|mdx)$/.test(name) ? [full] : [];
  });
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const n = parseInt(hex.slice(1, 7), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const BANNED_HUES = "purple|violet|indigo|fuchsia|pink|orange";
const RULES: { rule: string; test: (line: string, prev: string) => string | null }[] = [
  {
    rule: "banned-gradient-hue",
    test: (line) =>
      new RegExp(`\\b(?:from|via|to)-(?:${BANNED_HUES})(?:-\\d+)?\\b`).test(line)
        ? "purple/violet/indigo/fuchsia/pink/orange gradient stop"
        : null,
  },
  {
    rule: "tailwind-gradient",
    test: (line, prev) =>
      /\bbg-(?:gradient-to-|linear-|radial|conic)/.test(line) && !/brand-allow-gradient/.test(line + prev)
        ? "Tailwind gradient utility. Only the site's 3 documented gradients are allowed, written in CSS"
        : null,
  },
  {
    rule: "unapproved-gradient",
    test: (line, prev) => {
      if (!/(?:linear|radial|conic)-gradient\(/.test(line)) return null;
      if (/brand-allow-gradient/.test(line + prev)) return null;
      const lower = line.toLowerCase();
      return SITE_GRADIENT_SIGNATURES.some((s) => lower.includes(s)) ? null : "gradient that is not one of the site's documented gradients";
    },
  },
  {
    rule: "sparkle-icon",
    test: (line) => (/\b(?:Sparkle|Sparkles|WandSparkles|Wand2|MagicWand|AutoAwesome|Stars)\b|✨|⭐|🪄/.test(line) ? "sparkle/magic icon" : null),
  },
  {
    rule: "emoji-in-ui",
    test: (line) => (/\p{Extended_Pictographic}/u.test(line.replace(/[©®™]/g, "")) ? "emoji in source, UI uses text and the site's own icons" : null),
  },
  {
    rule: "saas-chat-cliche",
    test: (line) => (/how can i help you today|powered by ai|ai assistant|ask me anything/i.test(line) ? "generic SaaS chat copy" : null),
  },
  {
    rule: "off-token-purple-orange",
    test: (line) => {
      for (const m of line.matchAll(/#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b/g)) {
        const hex = m[0].slice(0, 7).toLowerCase();
        if (TOKEN_HEX.has(hex)) continue;
        const { h, s, l } = hexToHsl(hex);
        const purple = h >= 255 && h <= 335 && s >= 0.3 && l > 0.1 && l < 0.95;
        const orange = h >= 12 && h <= 40 && s >= 0.6 && l > 0.3 && l < 0.85;
        if (purple || orange) return `${m[0]} is a purple/orange that is not a site token`;
      }
      return null;
    },
  },
  {
    rule: "ungrounded-url",
    test: (line) => {
      for (const m of line.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
        if (!ALLOWED_HOSTS.has(m[1].toLowerCase())) return `URL host ${m[1]} is not a site origin or CDN`;
      }
      return null;
    },
  },
];

for (const file of walk(SRC)) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const { rule, test } of RULES) {
      const message = test(line, i > 0 ? lines[i - 1] : "");
      if (message) hits.push({ file: relative(ROOT, file), line: i + 1, rule, message });
    }
  });
}

if (hits.length > 0) {
  for (const h of hits) console.error(`${h.file}:${h.line}  ${h.rule}  ${h.message}`);
  console.error(`\nbrand check: ${hits.length} problem(s). See .claude/skills/brand-guardrail/references/design-tokens.md`);
  process.exit(1);
}
console.log("brand check: OK");
