import { chmodSync } from "node:fs";
import { build } from "esbuild";

await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/agent-scripts-kit.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: { js: "#!/usr/bin/env node" },
  legalComments: "none",
  loader: { ".md": "text", ".sh": "text", ".tpl": "text" },
});
chmodSync("dist/agent-scripts-kit.mjs", 0o755);
