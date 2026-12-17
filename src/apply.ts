import { hashPath, make, remove } from "./link.ts";
import type { Op } from "./plan.ts";
import { type Entry, load, type Receipt, save } from "./receipt.ts";

export interface Applied {
  done: number;
  skipped: number;
  fellBackToCopy: string[];
}

/** Run the plan. Only noop and skip-conflict entries are left alone; the receipt lists everything this tool manages. */
export function apply(kit: string, ops: Op[]): Applied {
  const prev = load();
  const entries = new Map<string, Entry>((prev?.entries ?? []).map((e) => [e.path, e]));
  const res: Applied = { done: 0, skipped: 0, fellBackToCopy: [] };
  for (const o of ops) {
    if (o.op === "skip-conflict") {
      res.skipped++;
      continue;
    }
    if (o.op === "noop") {
      if (!entries.has(o.dest))
        entries.set(o.dest, { path: o.dest, kind: "link", source: o.source, agent: o.agent });
      continue;
    }
    if (o.op === "relink" || o.op === "update-copy") remove(o.dest);
    const want = o.op === "relink" || o.op === "update-copy" ? (entries.get(o.dest)?.kind ?? "link") : o.op;
    const made = make(want, o.source, o.dest, o.dir);
    if (made === "copy" && want !== "copy") res.fellBackToCopy.push(o.dest);
    entries.set(o.dest, {
      path: o.dest,
      kind: made,
      source: o.source,
      agent: o.agent,
      ...(made === "copy" ? { hash: hashPath(o.dest) } : {}),
    });
    res.done++;
  }
  const receipt: Receipt = { version: 1, kit, entries: [...entries.values()] };
  save(receipt);
  return res;
}
