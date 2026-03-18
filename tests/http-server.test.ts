import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { startHttpServer } from "../src/http/server.js";

const previousEnv = {
  XHS_DATA_DIR: process.env.XHS_DATA_DIR,
  XHS_DB_PATH: process.env.XHS_DB_PATH,
  XHS_TEMP_DIR: process.env.XHS_TEMP_DIR,
  XHS_PROFILES_DIR: process.env.XHS_PROFILES_DIR,
};

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "xhs-http-"));
  process.env.XHS_DATA_DIR = path.join(tempDir, ".data");
  process.env.XHS_DB_PATH = path.join(tempDir, ".data", "xiaohongshu.db");
  process.env.XHS_TEMP_DIR = path.join(tempDir, ".temp");
  process.env.XHS_PROFILES_DIR = path.join(tempDir, ".data", "profiles");
});

afterEach(() => {
  process.env.XHS_DATA_DIR = previousEnv.XHS_DATA_DIR;
  process.env.XHS_DB_PATH = previousEnv.XHS_DB_PATH;
  process.env.XHS_TEMP_DIR = previousEnv.XHS_TEMP_DIR;
  process.env.XHS_PROFILES_DIR = previousEnv.XHS_PROFILES_DIR;
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("http server", () => {
  test("serves tool metadata and can run a preview-only tool", async () => {
    const imagePath = path.join(tempDir, "demo.jpg");
    fs.writeFileSync(imagePath, "demo-image");

    const server = startHttpServer({ host: "127.0.0.1", port: 0 });
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Failed to resolve test server address");
    }

    try {
      const toolsResponse = await fetch(`http://127.0.0.1:${address.port}/tools`);
      const toolsPayload = await toolsResponse.json() as { ok: boolean; tools: Array<{ name: string }> };
      expect(toolsPayload.ok).toBe(true);
      expect(toolsPayload.tools.some((tool) => tool.name === "xhs_publish_graphic_note")).toBe(true);

      const runResponse = await fetch(`http://127.0.0.1:${address.port}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tool: "xhs_publish_graphic_note",
          input: {
            profileName: "default",
            title: "HTTP 预览测试",
            body: "用于验证本地 HTTP 包装。",
            imagePaths: [imagePath],
            confirm: false,
          },
        }),
      });
      const runPayload = await runResponse.json() as { ok: boolean; data: { mode: string; previewId: string } };
      expect(runResponse.status).toBe(200);
      expect(runPayload.ok).toBe(true);
      expect(runPayload.data.mode).toBe("preview");
      expect(runPayload.data.previewId).toBeTruthy();
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});

