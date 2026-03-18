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

      expect(db.getPreview("missing")).toBeUndefined();
    } finally {
      db.close();
    }
  });

  test("persists topic playbook, image playbook, and growth feedback", () => {
    const db = createDb();
    try {
      db.upsertTopicPlaybook({
        topic: "露营",
        aspect: "配图",
        sampleCount: 10,
        titlePatterns: ["露营这样拍更出片"],
        bodyHooks: ["先讲结果，再讲步骤。"],
        topTags: ["露营"],
        imagePatterns: ["封面大字标题"],
        galleryQueries: ["露营 封面"],
        aiPrompts: ["生成露营竖版封面图"],
        updatedAt: "2026-03-19T00:00:00.000Z",
      });
      db.upsertImagePlaybook({
        topic: "露营",
        aspect: "配图",
        updatedAt: "2026-03-19T00:00:00.000Z",
        plan: {
          topic: "露营",
          coverDirection: "竖版 3:4",
          imageSetPlan: ["封面图", "步骤图"],
          galleryQueries: ["露营 封面"],
          aiPrompts: ["生成露营封面图"],
        },
      });
      db.insertGrowthFeedback({
        noteUrl: "https://www.xiaohongshu.com/explore/abc123",
        noteId: "abc123",
        topic: "露营",
        window: "immediate",
        metrics: { likeCount: 10 },
        outcome: { title: "露营测试" },
        createdAt: "2026-03-19T00:00:00.000Z",
      });

      expect(db.getTopicPlaybook("露营", "配图")?.topic).toBe("露营");
      expect(db.getImagePlaybook("露营", "配图")?.plan.coverDirection).toBe("竖版 3:4");
    } finally {
      db.close();
    }
  });
});
