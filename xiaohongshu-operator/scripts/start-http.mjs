#!/usr/bin/env node

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, "..");
const cliPath = path.join(skillRoot, "runtime", "dist", "cli.js");

if (!fs.existsSync(cliPath)) {
  console.error(
    [
      "Unable to locate the bundled Xiaohongshu operator runtime.",
      `Checked CLI path: ${cliPath}`,
      "Run the installer first: npx xhs-skill install generic",
    ].join("\n"),
  );
  process.exit(1);
}

const child = spawn(
  process.execPath,
  [cliPath, "serve", "--host", "127.0.0.1", "--port", "8787"],
  {
    cwd: skillRoot,
    stdio: "inherit",
  },
);

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
