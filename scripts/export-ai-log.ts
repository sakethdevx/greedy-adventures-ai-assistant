/**
 * Export every user prompt from this repo's Claude Code session transcripts to ai-log/prompts.md.
 *
 *   npm run ai-log            export; exits 1 on a problem (e.g. a secret in a prompt)
 *   npm run ai-log:hook       same, but always exits 0. Used by the Stop hook so it can never block a turn.
 *
 * Source: ~/.claude/projects/<cwd with non-alphanumerics replaced by "-">/*.jsonl
 * Output is chronological across ALL sessions, and prompt text is byte-for-byte verbatim.
 * We never edit, summarise or redact a prompt. If one contains a secret we refuse to write
 * and tell you to rotate the key and remove the entry, so the log stays honest.
 *
 * What counts as "a prompt" (the user's own words):
 *   prompt        a message the human typed or pasted (entry origin.kind === "human")
 *   answer        the user's picks/typed text in an AskUserQuestion dialog
 *   plan-feedback the user's reason when they rejected/redirected a plan in plan mode
 *   interrupt     the user pressing Esc ("[Request interrupted by user]")
 * Excluded: tool results, system reminders, hook output, sub-agent (sidechain) traffic,
 * and compaction summaries. Those are not the user's words.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const HOOK_MODE = process.argv.includes("--hook");

type Block = { type?: string; text?: string; id?: string; name?: string; tool_use_id?: string; content?: unknown; is_error?: boolean };
type Entry = {
  type?: string;
  uuid?: string;
  timestamp?: string;
  sessionId?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  isCompactSummary?: boolean;
  origin?: { kind?: string };
  message?: { content?: string | Block[] };
  toolUseResult?: unknown;
  turnPosition?: { promptIndex?: number };
};

type Kind = "prompt" | "answer" | "plan-feedback" | "interrupt";
type Item = {
  kind: Kind;
  timestamp: string;
  sessionId: string;
  order: number;
  text: string;
  context?: string; // Claude-authored question text shown for answers (not part of the user's words)
};

const SECRET_PATTERNS: [string, RegExp][] = [
  ["Groq API key", /\bgsk_[A-Za-z0-9]{20,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{30,}/],
  ["OpenAI-style secret key", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["Postgres URL with credentials", /postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@/],
  ["Private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Bearer token", /\bBearer\s+[A-Za-z0-9._~+/-]{30,}/],
];

function transcriptDir(): string {
  const override = process.env.AI_LOG_TRANSCRIPT_DIR;
  if (override) return override;
  const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  return join(configDir, "projects", projectDir.replace(/[^a-zA-Z0-9]/g, "-"));
}

function blocksOf(entry: Entry): Block[] {
  const content = entry.message?.content;
  if (typeof content === "string") return [{ type: "text", text: content }];
  return Array.isArray(content) ? content : [];
}

function toolResultText(block: Block): string {
  const c = block.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c.map((b) => (b && typeof b === "object" && "text" in b ? String((b as Block).text ?? "") : "")).join("");
  }
  return "";
}

const REJECTION_MARKER = "The user provided the following reason for the rejection:";

function extractItems(file: string, orderBase: number): Item[] {
  const items: Item[] = [];
  const toolNames = new Map<string, string>(); // tool_use id -> tool name
  const lines = readFileSync(file, "utf8").split("\n");
  const entries: Entry[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      entries.push(JSON.parse(line) as Entry);
    } catch {
      // A partially written last line while a turn is in flight. Skip it, the next run gets it.
    }
  }

  for (const e of entries) {
    if (e.type !== "assistant") continue;
    for (const b of blocksOf(e)) if (b.type === "tool_use" && b.id && b.name) toolNames.set(b.id, b.name);
  }

  let n = 0;
  for (const e of entries) {
    if (e.type !== "user" || e.isSidechain || e.isMeta || e.isCompactSummary) continue;
    const timestamp = e.timestamp ?? "";
    const sessionId = e.sessionId ?? "";
    const order = orderBase + n++;
    const blocks = blocksOf(e);

    const textBlocks = blocks.filter((b) => b.type === "text" && typeof b.text === "string");
    const toolResults = blocks.filter((b) => b.type === "tool_result");

    if (toolResults.length === 0 && textBlocks.length > 0) {
      const text = textBlocks.map((b) => b.text as string).join("\n");
      if (/^\[Request interrupted by user/.test(text)) {
        items.push({ kind: "interrupt", timestamp, sessionId, order, text });
      } else if (e.origin?.kind === "human") {
        items.push({ kind: "prompt", timestamp, sessionId, order, text });
      }
      continue;
    }

    for (const tr of toolResults) {
      const name = tr.tool_use_id ? toolNames.get(tr.tool_use_id) : undefined;

      if (name === "AskUserQuestion") {
        const result = e.toolUseResult as { answers?: Record<string, string>; annotations?: Record<string, { notes?: string }> } | undefined;
        const answers = result?.answers;
        if (!answers) continue; // user declined or dismissed the dialog: nothing written
        for (const [question, answer] of Object.entries(answers)) {
          const notes = result?.annotations?.[question]?.notes;
          items.push({
            kind: "answer",
            timestamp,
            sessionId,
            order: order + items.length / 1000,
            text: notes ? `${answer}\n\n[notes] ${notes}` : String(answer),
            context: question,
          });
        }
      } else if (name === "ExitPlanMode" && tr.is_error) {
        const raw = toolResultText(tr);
        const at = raw.indexOf(REJECTION_MARKER);
        if (at === -1) continue;
        const text = raw.slice(at + REJECTION_MARKER.length).replace(/^\s+/, "");
        if (text) items.push({ kind: "plan-feedback", timestamp, sessionId, order, text });
      }
    }
  }
  return items;
}

/** A fence longer than any backtick run inside the text, so verbatim content can never break out. */
function fenceFor(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((m) => m.length));
  return "`".repeat(Math.max(4, longest + 1));
}

function render(items: Item[]): string {
  const counts: Record<Kind, number> = { prompt: 0, answer: 0, "plan-feedback": 0, interrupt: 0 };
  for (const i of items) counts[i.kind]++;

  const out: string[] = [
    "# Prompt log",
    "",
    "Every message the user typed to Claude Code while building this repo, in chronological order, **unedited**.",
    "",
    "- Generated by `scripts/export-ai-log.ts` from Claude Code's local session transcripts (`~/.claude/projects/`). Do not edit by hand: it is regenerated on every Stop hook and by `npm run ai-log`.",
    "- Entry kinds: `prompt` (typed or pasted), `answer` (reply in a multiple-choice dialog), `plan-feedback` (reason given when redirecting a plan), `interrupt` (user pressed Esc).",
    "- For `answer` entries the question is Claude's, shown for context only. The fenced text is the user's.",
    `- ${items.length} entries: ${counts.prompt} prompt, ${counts.answer} answer, ${counts["plan-feedback"]} plan-feedback, ${counts.interrupt} interrupt.`,
    "",
  ];

  items.forEach((item, idx) => {
    const when = item.timestamp ? item.timestamp.replace("T", " ").replace(/\.\d+Z$/, "Z") : "unknown time";
    out.push("---", "", `## ${idx + 1} · ${item.kind} · ${when} · session ${item.sessionId.slice(0, 8)}`, "");
    if (item.context) out.push(`Question (from Claude): ${item.context}`, "");
    const fence = fenceFor(item.text);
    out.push(`${fence}text`, item.text, fence, "");
  });
  return out.join("\n");
}

function main(): void {
  const dir = transcriptDir();
  if (!existsSync(dir)) {
    throw new Error(`No Claude Code transcripts found at ${dir}. Run from the repo root, or set AI_LOG_TRANSCRIPT_DIR.`);
  }
  const files = readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort();

  const items: Item[] = [];
  files.forEach((f, i) => items.push(...extractItems(join(dir, f), i * 1_000_000)));
  items.sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.order - b.order);

  const leaks = items.flatMap((item, idx) =>
    SECRET_PATTERNS.filter(([, re]) => re.test(item.text)).map(([label]) => `entry #${idx + 1} (${item.kind}, ${item.timestamp}): looks like a ${label}`),
  );
  if (leaks.length > 0) {
    throw new Error(
      `Refusing to write ai-log/prompts.md. A prompt appears to contain a secret:\n  ${leaks.join("\n  ")}\n` +
        "Rotate that credential, then remove the entry's source transcript line or the session file. Prompts are never auto-redacted.",
    );
  }

  const target = join(process.env.CLAUDE_PROJECT_DIR || process.cwd(), "ai-log", "prompts.md");
  mkdirSync(dirname(target), { recursive: true });
  const body = render(items);
  writeFileSync(target, body.endsWith("\n") ? body : `${body}\n`);
  console.log(`ai-log: wrote ${items.length} entries from ${files.length} session(s) to ${target}`);
}

try {
  main();
} catch (error) {
  console.error(`ai-log: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(HOOK_MODE ? 0 : 1);
}
