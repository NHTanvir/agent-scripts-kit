# agent-scripts-kit: dotfiles for coding agents, one AGENTS.md and skills repo for every agent

```
npx agent-scripts-kit init ~/agent-kit        # your own kit repo: AGENTS.md, skills/, scripts/, hooks/, agent-kit.json
cd ~/agent-kit
npx agent-scripts-kit sync --dry-run          # print the plan; nothing is written
npx agent-scripts-kit sync --agents codex,claude-code
npx agent-scripts-kit adopt ~/code/my-app     # pointer line in AGENTS.md + "@AGENTS.md" in CLAUDE.md
npx agent-scripts-kit check ~/code/*          # repos missing the pointer
npx agent-scripts-kit undo                    # remove exactly what the receipt lists
npx agent-scripts-kit validate                # also installable as a pre-commit hook (hooks/pre-commit)
```

- **Four agents, table-driven** (`src/agents.ts`): Codex (`~/.codex/AGENTS.md`, `~/.codex/skills`), Claude Code (`~/.claude/CLAUDE.md`, flat per-skill links in `~/.claude/skills` because it does not scan subfolders), Gemini CLI (`~/.gemini/GEMINI.md`, `~/.gemini/skills`), OpenCode (`~/.config/opencode/AGENTS.md`, `~/.config/opencode/skills`). Codex and OpenCode get one link to the kit's `skills/` folder.
- **A plan before every write.** `sync` builds a pure list of `link | junction | copy | relink | update-copy | noop | skip-conflict` operations; `--dry-run` prints it. The receipt (`~/.agent-scripts-kit/receipt.json`) records each managed path; real files that are not in it are never overwritten, only reported.
- **Windows:** directory junctions (no admin needed); files fall back to a copy with a sha256 recorded, so a locally edited copy is left alone.
- **No link loops by construction:** only receipt paths are ever replaced or removed.
- `agent-kit.json`: `agents`, `rules`, `skills`, `extraSkillRoots` (other folders whose skills should reach per-skill agents too), `collision` (`["kit","extra"]`: the kit wins a name clash). Every path is expanded from `~` or `%USERPROFILE%`; nothing is hard-wired.
- `validate`: skill `name` matches its folder, `description` is quoted, no nested skill folders, docs have `summary` and `read_when`, no dangling relative links.

Exit codes: 0 ok, 1 findings or conflicts, 2 usage or config. `AGENT_KIT_HOME` overrides the home folder (useful for trying it out).

## Limits

- An existing real `~/.claude/CLAUDE.md` is reported as a conflict; add `@<kit>/AGENTS.md` to it yourself.
- Gemini CLI and OpenCode paths come from their docs and were not tried against the real agents.
- No remote skill installs, no watch daemon, no signing or self-update.

MIT licensed.
