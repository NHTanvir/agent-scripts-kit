export interface Entry {
  key: string;
  raw: string;
  value: string;
  quoted: boolean;
  line: number;
}

export interface Parsed {
  entries: Entry[];
  has: boolean;
  error?: { line: number; message: string };
}

/** Minimal YAML subset: top-level `key: value` lines; remembers whether a value was quoted. */
export function parse(text: string): Parsed {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return { entries: [], has: false };
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  if (end === -1)
    return { entries: [], has: true, error: { line: 1, message: "frontmatter never closes with ---" } };
  const entries: Entry[] = [];
  for (let i = 1; i < end; i++) {
    const l = lines[i] as string;
    if (!l.trim() || l.trim().startsWith("#")) continue;
    if (/^\s/.test(l)) continue;
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(l);
    if (!m)
      return {
        entries,
        has: true,
        error: { line: i + 1, message: `expected "key: value", got "${l.trim()}"` },
      };
    const raw = (m[2] as string).trim();
    const quoted = /^(".*"|'.*')$/.test(raw);
    entries.push({ key: m[1] as string, raw, value: quoted ? raw.slice(1, -1) : raw, quoted, line: i + 1 });
  }
  return { entries, has: true };
}

export const get = (p: Parsed, key: string): Entry | undefined => p.entries.find((e) => e.key === key);
