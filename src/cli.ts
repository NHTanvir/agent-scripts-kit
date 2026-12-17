import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import agentsMd from "../templates/kit/AGENTS.md";
import kitJson from "../templates/kit/agent-kit.tpl";
import preCommit from "../templates/kit/hooks/pre-commit.sh";
import scriptsReadme from "../templates/kit/scripts/README.md";
import exampleSkill from "../templates/kit/skills/example/SKILL.md";
import { adopt, missing } from "./adopt.ts";
import { agentIds } from "./agents.ts";
import { apply } from "./apply.ts";
import { ConfigError, expand, loadConfig } from "./config.ts";
import { probe } from "./link.ts";
import { describeOp, plan } from "./plan.ts";
import { load as loadReceipt } from "./receipt.ts";
import { undo } from "./undo.ts";
import { validate } from "./validate.ts";

export interface Io {
  out(text: string): void;
  err(text: string): void;
  cwd: string;
}

const OPTIONS = {
  "dry-run": { type: "boolean" },
  agents: { type: "string" },
  kit: { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

export const COMMANDS: [string, string][] = [
  ["init DIR", "Scaffold your own kit repo (AGENTS.md, skills/, scripts/, hooks/, agent-kit.json)"],
  [
    "sync [--dry-run] [--agents a,b]",
    "Link/copy the rules and skills into each agent; --dry-run prints the plan and writes nothing",
  ],
  ["status", "What the receipt manages and whether it is still intact"],
  ["undo [--dry-run]", "Remove exactly what the receipt lists"],
  ["adopt REPO [--dry-run]", "Pointer line on top of REPO/AGENTS.md and @AGENTS.md in CLAUDE.md"],
  ["check DIR...", "List repos missing the pointer (exit 1 if any)"],
  ["validate", "Skill frontmatter, docs summary/read_when, dangling links, nested skill folders"],
];

export const help = (): string =>
  [
    "Usage: agent-scripts-kit <command> [--kit DIR]",
    "",
    ...COMMANDS.map(([u, d]) => `  ${u.padEnd(36)} ${d}`),
    "",
    `Agents: ${agentIds().join(", ")}. Exit codes: 0 ok, 1 findings or conflicts, 2 usage or config`,
  ].join("\n");

function kitDir(values: { kit?: string }, cwd: string): string {
  const dir = values.kit
    ? resolve(cwd, expand(values.kit))
    : existsSync(join(cwd, "agent-kit.json"))
      ? cwd
      : process.env.AGENT_KIT_DIR
        ? expand(process.env.AGENT_KIT_DIR)
        : null;
  if (!dir)
    throw new ConfigError("no kit found: run inside your kit repo, pass --kit DIR, or set AGENT_KIT_DIR");
  return dir;
}

export async function main(argv: string[], io: Io): Promise<number> {
  let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (error) {
    io.err(`error: ${(error as Error).message}`);
    return 2;
  }
  const { values, positionals } = parsed;
  const [command, ...rest] = positionals;
  if (values.help || !command) {
    io.out(help());
    return command || values.help ? 0 : 2;
  }
  try {
    if (command === "init") {
      const dir = resolve(io.cwd, expand(rest[0] ?? "agent-kit"));
      const files: [string, string][] = [
        ["AGENTS.md", agentsMd],
        ["skills/example/SKILL.md", exampleSkill],
        ["scripts/README.md", scriptsReadme],
        ["hooks/pre-commit", preCommit],
        ["agent-kit.json", kitJson],
      ];
      for (const [name, text] of files) {
        const dest = join(dir, name);
        if (existsSync(dest)) {
          io.out(`kept   ${name}`);
          continue;
        }
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, text);
        if (name.startsWith("hooks/")) chmodSync(dest, 0o755);
        io.out(`wrote  ${name}`);
      }
      io.out(`kit ready in ${dir}. Next: cd there, run agent-scripts-kit sync --dry-run`);
      return 0;
    }
    if (command === "adopt" || command === "check") {
      const repos = command === "adopt" ? rest.slice(0, 1) : rest;
      if (repos.length === 0)
        throw new ConfigError(
          `usage: agent-scripts-kit ${command} <repo>${command === "check" ? "..." : ""}`,
        );
      const kit = kitDir(values, io.cwd);
      let bad = 0;
      for (const r of repos) {
        const repo = resolve(io.cwd, expand(r));
        if (command === "adopt")
          for (const c of adopt(repo, kit, values["dry-run"] ?? false))
            io.out(`${values["dry-run"] ? "would " : ""}${c.action.padEnd(6)} ${c.file}`);
        else {
          const m = missing(repo);
          io.out(m.length ? `MISSING ${repo}: ${m.join(", ")}` : `ok      ${repo}`);
          if (m.length) bad++;
        }
      }
      return bad ? 1 : 0;
    }
    if (command === "undo") {
      const r = undo(values["dry-run"] ?? false);
      for (const p of r.removed) io.out(`${values["dry-run"] ? "would remove" : "removed"} ${p}`);
      for (const p of r.kept) io.out(`kept ${p}`);
      if (!r.removed.length && !r.kept.length) io.out("nothing to undo");
      return 0;
    }
    if (command === "status") {
      const r = loadReceipt();
      if (!r) {
        io.out("no receipt: nothing has been synced");
        return 0;
      }
      for (const e of r.entries)
        io.out(
          `${probe(e.path).exists ? "ok     " : "MISSING"} ${e.kind.padEnd(8)} ${e.agent.padEnd(12)} ${e.path}`,
        );
      return 0;
    }
    const kit = kitDir(values, io.cwd);
    const cfg = loadConfig(kit);
    if (command === "validate") {
      const findings = validate(kit, cfg);
      for (const f of findings) io.out(`${f.file}: ${f.message}`);
      io.out(findings.length ? `${findings.length} problem(s)` : "ok");
      return findings.length ? 1 : 0;
    }
    if (command === "sync") {
      const agents = values.agents ? values.agents.split(",").map((s) => s.trim()) : cfg.agents;
      for (const a of agents)
        if (!agentIds().includes(a)) throw new ConfigError(`unknown agent "${a}" (${agentIds().join(", ")})`);
      const ops = plan(kit, cfg, agents, loadReceipt());
      for (const o of ops) io.out(describeOp(o));
      const conflicts = ops.filter((o) => o.op === "skip-conflict").length;
      if (values["dry-run"]) {
        io.out(
          `dry run: nothing written (${ops.filter((o) => o.op !== "noop" && o.op !== "skip-conflict").length} change(s), ${conflicts} conflict(s))`,
        );
        return 0;
      }
      const r = apply(kit, ops);
      io.out(
        `done: ${r.done} written, ${r.skipped} skipped${r.fellBackToCopy.length ? `, ${r.fellBackToCopy.length} copied because linking was not allowed` : ""}`,
      );
      return conflicts ? 1 : 0;
    }
    io.err(`error: unknown command "${command}". Run agent-scripts-kit --help`);
    return 2;
  } catch (error) {
    io.err(`error: ${(error as Error).message}`);
    return 2;
  }
}
