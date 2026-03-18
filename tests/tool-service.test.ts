import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { XhsDatabase } from "../src/storage/database.js";
import { ToolService } from "../src/services/tool-service.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

function createService() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "xhs-skill-service-"));
  tempDirs.push(tempDir);
  const db = new XhsDatabase(path.join(tempDir, "service.db"));
  const localImage = path.join(tempDir, "image.jpg");
  fs.writeFileSync(localImage, "demo-image");

  const fakeClient = {
    openAuthSession: async () => ({ profileName: "default", profileDir: tempDir, startUrl: "https://www.xiaohongshu.com/explore", keepOpenMs: 1_000 }),
    checkAuthStatus: async () => ({ profileName: "default", loggedIn: true, cookieCount: 1, currentUrl: "https://www.xiaohongshu.com/explore" }),
    publishNote: async (_profileName: string, input: { title: string; body: string; imageFiles: string[] }) => ({
      published: true as const,
      url: `https://www.xiaohongshu.com/explore/${input.title}`,
      noteId: input.title,
    }),
    searchNotes: async (_profileName: string, query: string) => [{
      noteId: "hot-1",
      url: `https://www.xiaohongshu.com/explore/${encodeURIComponent(query)}-1`,
      title: `${query} 爆款标题`,
      excerpt: `这是 ${query} 的第一种写法。`,
      tags: [query, "方法"],
      likeCount: 88,
      commentCount: 16,
      collectCount: 20,
      imageCount: 6,
      source: "search" as const,
    }],
    fetchHotFeed: async () => [{
      noteId: "feed-1",
      url: "https://www.xiaohongshu.com/explore/feed-1",
      title: "发现流热门模板",
      excerpt: "先给结论，再给步骤。",
      tags: ["热门", "模板"],
      likeCount: 120,
      commentCount: 18,
      collectCount: 26,
      imageCount: 4,
      source: "feed" as const,
    }],
    getNoteDetail: async () => ({
      noteId: "abc123",
      url: "https://www.xiaohongshu.com/explore/abc123",
      title: "详情",
      tags: ["热门"],
      images: [{ url: "https://example.com/a.jpg" }],
      commentsPreview: [],
      likeCount: 15,
      commentCount: 3,
      collectCount: 8,
      imageCount: 1,
      source: "detail" as const,
    }),
    commentOnNote: async () => ({ commented: true as const, url: "https://www.xiaohongshu.com/explore/abc123" }),
    setLikeState: async (_profileName: string, _locator: unknown, desiredState: "liked" | "unliked") => ({ applied: true as const, url: "https://www.xiaohongshu.com/explore/abc123", desiredState }),
    downloadRemoteImages: async () => [],
  };

  return {
    db,
    localImage,
    service: new ToolService(db, fakeClient as never, { tempDir }),
  };
}

describe("tool service", () => {
  test("prepare and confirm publish uses preview token", async () => {
    const { db, localImage, service } = createService();

    try {
      const preview = await service.execute("xhs_prepare_publish_note", {
        title: "hello-note",
        body: "正文内容",
        imagePaths: [localImage],
      }) as { previewId: string };

      expect(preview.previewId).toBeTruthy();

      const confirmed = await service.execute("xhs_confirm_publish_note", {
        previewId: preview.previewId,
      }) as { previewId: string; published: boolean };

      expect(confirmed.previewId).toBe(preview.previewId);
      expect(confirmed.published).toBe(true);
      expect(db.getPreview(preview.previewId)?.executedAt).toBeTruthy();
    } finally {
      db.close();
    }
  });

  test("workflow publish returns preview when confirm is false", async () => {
    const { db, localImage, service } = createService();

    try {
      const result = await service.execute("xhs_publish_graphic_note", {
        title: "preview-only",
        body: "正文内容",
        imagePaths: [localImage],
        confirm: false,
      }) as { mode: string; previewId: string };

      expect(result.mode).toBe("preview");
      expect(result.previewId).toBeTruthy();
    } finally {
      db.close();
    }
  });

  test("publish topic note learns first and returns a strategy by default", async () => {
    const { db, service } = createService();

    try {
      const result = await service.execute("xhs_publish_topic_note", {
        topic: "通勤穿搭",
        aspect: "春季",
        limit: 6,
        confirmImageAcquisition: false,
        autoCreatePreview: false,
      }) as {
        mode: string;
        draft: { title: string };
        learning: { playbook: { topic: string } };
      };

      expect(result.mode).toBe("strategy");
      expect(result.draft.title).toContain("通勤穿搭");
      expect(result.learning.playbook.topic).toBe("通勤穿搭");
      expect(db.getTopicPlaybook("通勤穿搭", "春季")?.topic).toBe("通勤穿搭");
    } finally {
      db.close();
    }
  });

  test("natural intent routes publish request into high-level workflow", async () => {
    const { db, service } = createService();

    try {
      const result = await service.execute("xhs_handle_intent", {
        requestText: "帮我发一条通勤穿搭的笔记",
        autoCreatePreview: false,
      }) as {
        resolution: { intent: string; topic?: string };
        result: { mode: string };
      };

      expect(result.resolution.intent).toBe("publish");
      expect(result.resolution.topic).toBe("通勤穿搭");
      expect(result.result.mode).toBe("strategy");
    } finally {
      db.close();
    }
  });
});
