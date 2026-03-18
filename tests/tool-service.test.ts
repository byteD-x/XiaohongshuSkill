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
    searchNotes: async () => [],
    fetchHotFeed: async () => [],
    getNoteDetail: async () => ({
      noteId: "abc123",
      url: "https://www.xiaohongshu.com/explore/abc123",
      title: "详情",
      tags: [],
      images: [],
      commentsPreview: [],
      source: "detail" as const,
    }),
    commentOnNote: async () => ({ commented: true as const, url: "https://www.xiaohongshu.com/explore/abc123" }),
    setLikeState: async (_profileName: string, _locator: unknown, desiredState: "liked" | "unliked") => ({ applied: true as const, url: "https://www.xiaohongshu.com/explore/abc123", desiredState }),
    downloadRemoteImages: async () => [],
  };

  return {
    db,
    localImage,
    service: new ToolService(db, fakeClient as never),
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
});

