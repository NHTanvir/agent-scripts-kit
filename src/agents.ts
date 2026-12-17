export type Layout = "root-link" | "per-skill";

export interface AgentRow {
  id: string;
  /** Global rules file, relative to the home folder. */
  rulesPath: string;
  /** Global skills folder, relative to the home folder. */
  skillsDir: string;
  /** root-link: one link to the kit's skills folder. per-skill: one flat link per skill (the agent does not scan subfolders). */
  layout: Layout;
  docUrl: string;
}

export const AGENTS: AgentRow[] = [
  {
    id: "codex",
    rulesPath: ".codex/AGENTS.md",
    skillsDir: ".codex/skills",
    layout: "root-link",
    docUrl: "https://developers.openai.com/codex/guides/agents-md",
  },
  {
    id: "claude-code",
    rulesPath: ".claude/CLAUDE.md",
    skillsDir: ".claude/skills",
    layout: "per-skill",
    docUrl: "https://docs.claude.com/en/docs/claude-code/memory",
  },
  {
    id: "gemini-cli",
    rulesPath: ".gemini/GEMINI.md",
    skillsDir: ".gemini/skills",
    layout: "per-skill",
    docUrl: "https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/using-agent-skills.md",
  },
  {
    id: "opencode",
    rulesPath: ".config/opencode/AGENTS.md",
    skillsDir: ".config/opencode/skills",
    layout: "root-link",
    docUrl: "https://opencode.ai/docs/skills",
  },
];

export const agentIds = (): string[] => AGENTS.map((a) => a.id);
export const agentById = (id: string): AgentRow | undefined => AGENTS.find((a) => a.id === id);
