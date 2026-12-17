import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { agentIds } from "./agents.ts";

export interface KitConfig {
  version: 1;
  agents: string[];
  rules: string;
  skills: string;
  extraSkillRoots: string[];
  collision: ("kit" | "extra")[];
}

export class ConfigError extends Error {}

export const home = (): string => process.env.AGENT_KIT_HOME ?? homedir();

export function expand(p: string): string {
  const h = home();
  const out = p
    .replace(/^~(?=$|[\\/])/, h)
    .replace(/%USERPROFILE%/gi, h)
    .replace(/\$HOME\b/g, h);
  return resolve(out);
}

export function loadConfig(kit: string): KitConfig {
  const file = join(kit, "agent-kit.json");
  if (!existsSync(file)) throw new ConfigError(`${file} not found. Run: agent-scripts-kit init <dir>`);
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch (error) {
    throw new ConfigError(`${file} is not valid JSON (${(error as Error).message})`);
  }
  const known = ["version", "agents", "rules", "skills", "extraSkillRoots", "collision"];
  for (const k of Object.keys(raw))
    if (!known.includes(k)) throw new ConfigError(`${file}: unknown key "${k}"`);
  const list = (k: string, dflt: string[]): string[] => {
    const v = raw[k] ?? dflt;
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string"))
      throw new ConfigError(`${file}: "${k}" must be a list of strings`);
    return v as string[];
  };
  const agents = list("agents", agentIds());
  for (const a of agents)
    if (!agentIds().includes(a))
      throw new ConfigError(`${file}: unknown agent "${a}" (known: ${agentIds().join(", ")})`);
  const collision = list("collision", ["kit", "extra"]);
  if (!collision.every((c) => c === "kit" || c === "extra"))
    throw new ConfigError(`${file}: "collision" may only contain "kit" and "extra"`);
  const str = (k: string, d: string): string => {
    const v = raw[k] ?? d;
    if (typeof v !== "string" || !v) throw new ConfigError(`${file}: "${k}" must be a non-empty string`);
    return v;
  };
  return {
    version: 1,
    agents,
    rules: str("rules", "AGENTS.md"),
    skills: str("skills", "skills"),
    extraSkillRoots: list("extraSkillRoots", []),
    collision: collision as ("kit" | "extra")[],
  };
}
