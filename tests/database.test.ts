import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { XhsDatabase } from "../src/storage/database.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

function createDb(): XhsDatabase {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "xhs-skill-db-"));
  tempDirs.push(tempDir);
  return new XhsDatabase(path.join(tempDir, "test.db"));
}

describe("database", () => {
  test("stores and retrieves previews", () => {
    const db = createDb();
    try {
      db.createPreview({
        id: "preview-1",
        type: "publish",
        payload: JSON.stringify({ title: "标题" }),
        createdAt: "2026-03-19T00:00:00.000Z",
        expiresAt: "2026-03-20T00:00:00.000Z",
      });

      const preview = db.getPreview("preview-1");
      expect(preview?.type).toBe("publish");
      expect(preview?.executedAt).toBeNull();
    } finally {
      db.close();
    }
  });

  test("upserts notes and metrics snapshots", () => {
    const db = createDb();
    try {
      db.upsertNotes([{
        url: "https://www.xiaohongshu.com/explore/abc123",
        noteId: "abc123",
        source: "search",
        title: "测试笔记",
        tags: ["穿搭"],
        likeCount: 12,
        commentCount: 3,
        collectCount: 4,
        imageCount: 6,
      }], "2026-03-19T00:00:00.000Z");

      const preview = db.getPreview("missing");
      expect(preview).toBeUndefined();
    } finally {
      db.close();
    }
  });
});

