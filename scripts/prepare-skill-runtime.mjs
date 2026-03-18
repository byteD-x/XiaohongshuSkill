#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const skillRoot = path.join(repoRoot, "xiaohongshu-operator");
const runtimeRoot = path.join(skillRoot, "runtime");
const runtimeDist = path.join(runtimeRoot, "dist");
const repoPackageJsonPath = path.join(repoRoot, "package.json");
const repoPackageJson = JSON.parse(fs.readFileSync(repoPackageJsonPath, "utf8"));

function run(command, args, cwd = repoRoot) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

fs.rmSync(runtimeDist, { recursive: true, force: true });
fs.mkdirSync(runtimeRoot, { recursive: true });

run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build:runtime"]);

const runtimePackageJson = {
  name: "xiaohongshu-operator-runtime",
  version: repoPackageJson.version,
  private: true,
  type: "module",
  description: "Self-contained runtime for the Xiaohongshu operator skill.",
  engines: repoPackageJson.engines,
  dependencies: repoPackageJson.dependencies,
};

fs.writeFileSync(
  path.join(runtimeRoot, "package.json"),
  `${JSON.stringify(runtimePackageJson, null, 2)}\n`,
  "utf8",
);

const integrationManifest = {
  skillName: "xiaohongshu-operator",
  runtimeEntry: "./runtime/dist/cli.js",
  installExamples: {
    codex: "npx xhs-skill install codex",
    openclaw: "npx xhs-skill install openclaw",
    generic: "npx xhs-skill install generic",
  },
  naturalIntentExamples: [
    "帮我发一条通勤穿搭的笔记",
    "拉取热门笔记",
    "学习热门护肤方面的笔记",
  ],
  cliRunExample: [
    "node",
    "runtime/dist/cli.js",
    "run",
    "--tool",
    "xhs_search_notes",
    "--input-file",
    "./examples/research-topic.json",
  ],
  httpServeExample: [
    "node",
    "runtime/dist/cli.js",
    "serve",
    "--host",
    "127.0.0.1",
    "--port",
    "8787",
  ],
};

fs.writeFileSync(
  path.join(skillRoot, "agent-integration.json"),
  `${JSON.stringify(integrationManifest, null, 2)}\n`,
  "utf8",
);

console.log(JSON.stringify({
  ok: true,
  runtimeRoot,
  runtimeDist,
  manifest: path.join(skillRoot, "agent-integration.json"),
}, null, 2));
