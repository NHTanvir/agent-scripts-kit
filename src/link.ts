import { createHash } from "node:crypto";
import {
  cpSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

export interface Probe {
  exists: boolean;
  isSymlink: boolean;
  /** Absolute target of a symlink or junction. */
  target: string | null;
  isDir: boolean;
}

export function probe(path: string): Probe {
  try {
    const st = lstatSync(path);
    if (st.isSymbolicLink()) {
      const raw = readlinkSync(path);
      return {
        exists: true,
        isSymlink: true,
        target: isAbsolute(raw) ? raw : resolve(dirname(path), raw),
        isDir: false,
      };
    }
    return { exists: true, isSymlink: false, target: null, isDir: st.isDirectory() };
  } catch {
    return { exists: false, isSymlink: false, target: null, isDir: false };
  }
}

export const isDirectory = (p: string): boolean => {
  try {
    return lstatSync(p).isDirectory() || probe(p).isSymlink;
  } catch {
    return false;
  }
};

/** sha256 of a file, or of a folder's sorted relative paths and file hashes. */
export function hashPath(p: string): string {
  const h = createHash("sha256");
  const walk = (dir: string, rel: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const st = lstatSync(full);
      if (st.isDirectory()) walk(full, `${rel}${name}/`);
      else h.update(`${rel}${name}\0${createHash("sha256").update(readFileSync(full)).digest("hex")}\0`);
    }
  };
  if (lstatSync(p).isDirectory()) walk(p, "");
  else h.update(readFileSync(p));
  return h.digest("hex");
}

export type Kind = "link" | "junction" | "copy";

/** Create `dest` pointing at `source`. A link that cannot be made falls back to a copy. Returns what was actually made. */
export function make(kind: Kind, source: string, dest: string, dir: boolean): Kind {
  mkdirSync(dirname(dest), { recursive: true });
  if (kind !== "copy") {
    try {
      symlinkSync(source, dest, dir ? (kind === "junction" ? "junction" : "dir") : "file");
      return kind;
    } catch {
      // no permission to link: fall through to a copy
    }
  }
  cpSync(source, dest, { recursive: true });
  return "copy";
}

export const remove = (p: string): void => rmSync(p, { recursive: true, force: true });
