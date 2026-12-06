/**
 * Keep ai-log/system/ an exact mirror of the harness that drives Claude Code in this repo:
 *
 *   CLAUDE.md             -> ai-log/system/CLAUDE.md
 *   .claude/settings.json -> ai-log/system/settings.json
 *   .claude/skills/**     -> ai-log/system/skills/**
 *   .claude/agents/**     -> ai-log/system/agents/**
 *
 *   npm run ai-log:sync          copy sources over the mirror (and remove stale mirror files)
 *   npm run ai-log:sync:check    exit 1 if the mirror has drifted (used by `npm run check`)
 *   add --hook to always exit 0 (Stop hook)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const MIRROR = join(ROOT, "ai-log", "system");
const CHECK = process.argv.includes("--check");
const HOOK_MODE = process.argv.includes("--hook");

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** mirror-relative path -> absolute source path */
function sources(): Map<string, string> {
  const map = new Map<string, string>();
  const single = (from: string, to: string) => existsSync(join(ROOT, from)) && map.set(to, join(ROOT, from));
  single("CLAUDE.md", "CLAUDE.md");
  single(".claude/settings.json", "settings.json");
  for (const sub of ["skills", "agents"]) {
    const base = join(ROOT, ".claude", sub);
    for (const file of walk(base)) map.set(join(sub, relative(base, file)), file);
  }
  return map;
}

function main(): void {
  const src = sources();
  const mirrored = new Map(walk(MIRROR).map((f) => [relative(MIRROR, f), f] as const));
  const problems: string[] = [];

  for (const [rel, abs] of src) {
    const target = join(MIRROR, rel);
    const current = mirrored.get(rel);
    const same = current !== undefined && readFileSync(current).equals(readFileSync(abs));
    if (same) continue;
    problems.push(`${current === undefined ? "missing" : "stale"}: ai-log/system/${rel}`);
    if (!CHECK) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, readFileSync(abs));
    }
  }
  for (const [rel, abs] of mirrored) {
    if (src.has(rel)) continue;
    problems.push(`orphan: ai-log/system/${rel}`);
    if (!CHECK) rmSync(abs);
  }

  if (CHECK) {
    if (problems.length > 0) {
      console.error(`ai-log/system has drifted from the harness. Run \`npm run ai-log:sync\`.\n  ${problems.join("\n  ")}`);
      process.exit(HOOK_MODE ? 0 : 1);
    }
    console.log(`ai-log/system mirror OK (${src.size} files)`);
    return;
  }
  console.log(problems.length ? `ai-log:sync updated ${problems.length} file(s)` : `ai-log:sync already up to date (${src.size} files)`);
}

try {
  main();
} catch (error) {
  console.error(`ai-log:sync: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(HOOK_MODE ? 0 : 1);
}
