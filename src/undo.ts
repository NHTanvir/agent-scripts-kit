import { hashPath, probe, remove } from "./link.ts";
import { clear, load } from "./receipt.ts";

/** Remove exactly the paths the receipt lists, and only while they still look like what was written. */
export function undo(dryRun: boolean): { removed: string[]; kept: string[] } {
  const r = load();
  const res = { removed: [] as string[], kept: [] as string[] };
  if (!r) return res;
  for (const e of r.entries) {
    const p = probe(e.path);
    if (!p.exists) continue;
    const isOurs =
      e.kind === "copy"
        ? (() => {
            try {
              return hashPath(e.path) === e.hash;
            } catch {
              return false;
            }
          })()
        : p.isSymlink;
    if (!isOurs) {
      res.kept.push(`${e.path} (changed since it was written)`);
      continue;
    }
    if (!dryRun) remove(e.path);
    res.removed.push(e.path);
  }
  if (!dryRun) clear();
  return res;
}
