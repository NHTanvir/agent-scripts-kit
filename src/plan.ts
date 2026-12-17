import { existsSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { type AgentRow, agentById } from "./agents.ts";
import { expand, home, type KitConfig } from "./config.ts";
import { hashPath, type Kind, type Probe, probe } from "./link.ts";
import type { Entry, Receipt } from "./receipt.ts";

export type OpKind = "link" | "junction" | "copy" | "relink" | "update-copy" | "noop" | "skip-conflict";

export interface Op {
  op: OpKind;
  agent: string;
  dest: string;
  source: string;
  dir: boolean;
  note?: string;
}

export interface Env {
  platform: NodeJS.Platform;
  probe: (p: string) => Probe;
  hash: (p: string) => string;
}

export const realEnv = (): Env => ({ platform: process.platform, probe, hash: hashPath });

export function skillNames(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort())
    if (existsSync(join(dir, name, "SKILL.md"))) out.set(name, join(dir, name));
  return out;
}

/** Merge the kit's skills with the extra roots; the first source in `collision` order wins a name. */
export function mergedSkills(kit: string, cfg: KitConfig): Map<string, string> {
  const sources: Record<"kit" | "extra", Map<string, string>> = {
    kit: skillNames(resolve(kit, cfg.skills)),
    extra: new Map(),
  };
  for (const root of cfg.extraSkillRoots)
    for (const [n, p] of skillNames(expand(root))) if (!sources.extra.has(n)) sources.extra.set(n, p);
  const out = new Map<string, string>();
  for (const which of cfg.collision) for (const [n, p] of sources[which]) if (!out.has(n)) out.set(n, p);
  return out;
}

interface Want {
  dest: string;
  source: string;
  dir: boolean;
}

export function desired(kit: string, cfg: KitConfig, agent: AgentRow): Want[] {
  const h = home();
  const wants: Want[] = [{ dest: join(h, agent.rulesPath), source: resolve(kit, cfg.rules), dir: false }];
  const skillsRoot = join(h, agent.skillsDir);
  if (agent.layout === "root-link")
    wants.push({
      dest: join(skillsRoot, basename(resolve(kit))),
      source: resolve(kit, cfg.skills),
      dir: true,
    });
  else
    for (const [name, src] of mergedSkills(kit, cfg))
      wants.push({ dest: join(skillsRoot, name), source: src, dir: true });
  return wants;
}

/** Pure: desired state -> operations. Nothing is written. Real files that the receipt does not list are never touched. */
export function plan(
  kit: string,
  cfg: KitConfig,
  agents: string[],
  receipt: Receipt | null,
  env: Env = realEnv(),
): Op[] {
  const managed = new Map<string, Entry>((receipt?.entries ?? []).map((e) => [e.path, e]));
  const ops: Op[] = [];
  for (const id of agents) {
    const agent = agentById(id);
    if (!agent) continue;
    for (const w of desired(kit, cfg, agent)) {
      const base = { agent: id, dest: w.dest, source: w.source, dir: w.dir };
      const p = env.probe(w.dest);
      const m = managed.get(w.dest);
      const kind: Kind = env.platform === "win32" ? (w.dir ? "junction" : "copy") : "link";
      if (!p.exists) {
        ops.push({ ...base, op: kind });
      } else if (m && (m.kind === "link" || m.kind === "junction")) {
        ops.push(
          p.isSymlink && p.target !== null && resolve(p.target) === resolve(w.source)
            ? { ...base, op: "noop" }
            : p.isSymlink
              ? { ...base, op: "relink", note: "managed link pointed elsewhere" }
              : {
                  ...base,
                  op: "skip-conflict",
                  note: "a managed link was replaced by a real file or folder",
                },
        );
      } else if (m && m.kind === "copy") {
        ops.push(
          env.hash(w.dest) === env.hash(w.source)
            ? { ...base, op: "noop" }
            : env.hash(w.dest) === m.hash
              ? { ...base, op: "update-copy", note: "source changed" }
              : { ...base, op: "skip-conflict", note: "the copy was edited locally" },
        );
      } else if (p.isSymlink && p.target !== null && resolve(p.target) === resolve(w.source)) {
        ops.push({ ...base, op: "noop", note: "already linked (not in receipt)" });
      } else {
        ops.push({
          ...base,
          op: "skip-conflict",
          note: w.dir
            ? "a real folder or foreign link is there"
            : "a real file is there; add an @import of the kit rules to it yourself",
        });
      }
    }
  }
  return ops;
}

export const describeOp = (o: Op): string =>
  `${o.op.padEnd(13)} ${o.agent.padEnd(12)} ${o.dest}${o.op === "noop" || o.op === "skip-conflict" ? "" : ` -> ${o.source}`}${o.note ? `  (${o.note})` : ""}`;
