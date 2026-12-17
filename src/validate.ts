import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { KitConfig } from "./config.ts";
import { get, parse } from "./frontmatter.ts";

export interface Finding {
  file: string;
  message: string;
}

const LINK = /\]\((?!https?:|mailto:|#|<)([^)\s]+?)(?:#[^)]*)?\)/g;

function mdFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    if (n.name.startsWith(".") || n.name === "node_modules") continue;
    const p = join(dir, n.name);
    if (n.isDirectory()) mdFiles(p, out);
    else if (n.name.endsWith(".md")) out.push(p);
  }
  return out;
}

export function validate(kit: string, cfg: KitConfig): Finding[] {
  const out: Finding[] = [];
  const rel = (p: string): string => relative(kit, p) || p;
  const skillsRoot = join(kit, cfg.skills);
  if (existsSync(skillsRoot)) {
    for (const p of mdFiles(skillsRoot).filter((f) => f.endsWith("SKILL.md"))) {
      const parts = relative(skillsRoot, p).split(/[\\/]/);
      if (parts.length > 2)
        out.push({
          file: rel(p),
          message:
            "nested skill folder: Claude Code does not scan subfolders, so this skill would be invisible; move it to skills/<name>/SKILL.md",
        });
      const fm = parse(readFileSync(p, "utf8"));
      if (!fm.has) out.push({ file: rel(p), message: "missing frontmatter (--- name, description ---)" });
      else if (fm.error) out.push({ file: `${rel(p)}:${fm.error.line}`, message: fm.error.message });
      else {
        const name = get(fm, "name");
        const desc = get(fm, "description");
        if (!name) out.push({ file: rel(p), message: "frontmatter needs `name`" });
        else if (parts.length === 2 && name.value !== parts[0])
          out.push({
            file: `${rel(p)}:${name.line}`,
            message: `name "${name.value}" must match the folder "${parts[0]}"`,
          });
        if (!desc?.value) out.push({ file: rel(p), message: "frontmatter needs `description`" });
        else if (!desc.quoted)
          out.push({
            file: `${rel(p)}:${desc.line}`,
            message: "description must be quoted (an unquoted colon breaks YAML parsers)",
          });
      }
    }
  }
  const docs = join(kit, "docs");
  for (const p of mdFiles(docs)) {
    const fm = parse(readFileSync(p, "utf8"));
    for (const key of ["summary", "read_when"])
      if (!fm.has || !get(fm, key)) out.push({ file: rel(p), message: `docs frontmatter needs \`${key}\`` });
  }
  for (const p of [join(kit, cfg.rules), ...mdFiles(skillsRoot), ...mdFiles(docs)]) {
    if (!existsSync(p)) continue;
    let inFence = false;
    readFileSync(p, "utf8")
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
        if (inFence) return;
        for (const m of line.matchAll(LINK)) {
          const target = decodeURIComponent(m[1] as string);
          if (!existsSync(join(dirname(p), target)))
            out.push({ file: `${rel(p)}:${i + 1}`, message: `dangling link: ${target}` });
        }
      });
  }
  return out;
}
