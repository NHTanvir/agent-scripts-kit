import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { home } from "./config.ts";

const MARK = "<!-- agent-kit-pointer -->";
const IMPORT = "@AGENTS.md";

const display = (kit: string): string =>
  kit.startsWith(home()) ? `~${kit.slice(home().length).replace(/\\/g, "/")}` : kit.replace(/\\/g, "/");
export const pointerLine = (kit: string): string =>
  `${MARK}\nRead \`${display(kit)}/AGENTS.md\` first; the rules below add to it.\n${MARK}`;

export interface Change {
  file: string;
  action: "create" | "insert" | "none";
}

/** Put the pointer on top of the repo's AGENTS.md (local rules stay below) and `@AGENTS.md` into CLAUDE.md. Idempotent. */
export function adopt(repo: string, kit: string, dryRun: boolean): Change[] {
  const changes: Change[] = [];
  const agents = join(repo, "AGENTS.md");
  const a = existsSync(agents) ? readFileSync(agents, "utf8") : null;
  const block = pointerLine(kit);
  if (a === null) {
    changes.push({ file: agents, action: "create" });
    if (!dryRun) writeFileSync(agents, `${block}\n`);
  } else if (!a.includes(MARK)) {
    changes.push({ file: agents, action: "insert" });
    if (!dryRun) writeFileSync(agents, `${block}\n\n${a}`);
  } else changes.push({ file: agents, action: "none" });
  const claude = join(repo, "CLAUDE.md");
  const c = existsSync(claude) ? readFileSync(claude, "utf8") : null;
  if (c === null) {
    changes.push({ file: claude, action: "create" });
    if (!dryRun) writeFileSync(claude, `${IMPORT}\n`);
  } else if (!c.split(/\r?\n/).some((l) => l.trim() === IMPORT)) {
    changes.push({ file: claude, action: "insert" });
    if (!dryRun) writeFileSync(claude, `${IMPORT}\n\n${c}`);
  } else changes.push({ file: claude, action: "none" });
  return changes;
}

export function missing(repo: string): string[] {
  const out: string[] = [];
  const a = join(repo, "AGENTS.md");
  if (!existsSync(a) || !readFileSync(a, "utf8").includes(MARK)) out.push("AGENTS.md pointer");
  const c = join(repo, "CLAUDE.md");
  if (
    !existsSync(c) ||
    !readFileSync(c, "utf8")
      .split(/\r?\n/)
      .some((l) => l.trim() === IMPORT)
  )
    out.push("CLAUDE.md @AGENTS.md");
  return out;
}
