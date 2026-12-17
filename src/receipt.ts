import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { home } from "./config.ts";
import type { Kind } from "./link.ts";

export interface Entry {
  path: string;
  kind: Kind;
  source: string;
  hash?: string;
  agent: string;
}

export interface Receipt {
  version: 1;
  kit: string;
  entries: Entry[];
}

export const receiptPath = (): string => join(home(), ".agent-scripts-kit", "receipt.json");

export function load(): Receipt | null {
  if (!existsSync(receiptPath())) return null;
  return JSON.parse(readFileSync(receiptPath(), "utf8")) as Receipt;
}

export function save(r: Receipt): void {
  mkdirSync(join(home(), ".agent-scripts-kit"), { recursive: true });
  const tmp = `${receiptPath()}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(r, null, 2)}\n`);
  renameSync(tmp, receiptPath());
}

export const clear = (): void => rmSync(receiptPath(), { force: true });
