import { describe, expect, test } from "vitest";

import { parseChineseCount, parseNoteCards, parseNoteDetail } from "../src/automation/parsers.js";

describe("parsers", () => {
  test("parseChineseCount supports 万 and 千 formats", () => {
    expect(parseChineseCount("1.2万")).toBe(12000);
    expect(parseChineseCount("3千")).toBe(3000);
    expect(parseChineseCount("88")).toBe(88);
  });

  test("parseNoteCards extracts title, tags, and metrics robustly", () => {
    const notes = parseNoteCards([{
      url: "https://www.xiaohongshu.com/explore/abc123",
      title: "",
      imageAlt: "早春通勤穿搭",
      author: "小红薯",
      excerpt: "早春通勤穿搭 #通勤穿搭 点赞 1.2万 评论 345 收藏 678",
      tags: ["通勤穿搭"],
      metricsText: "早春通勤穿搭 #通勤穿搭 点赞 1.2万 评论 345 收藏 678",
      imageCount: 6,
    }], "search");

    expect(notes).toHaveLength(1);
    expect(notes[0]?.title).toBe("早春通勤穿搭");
    expect(notes[0]?.likeCount).toBe(12000);
    expect(notes[0]?.commentCount).toBe(345);
    expect(notes[0]?.collectCount).toBe(678);
  });

  test("parseNoteDetail normalizes tags, images, and comments", () => {
    const detail = parseNoteDetail({
      url: "https://www.xiaohongshu.com/explore/xyz789",
      title: "春日穿搭模板",
      description: "一套适合通勤的穿搭 #春季穿搭 #通勤穿搭",
      visibleText: "一套适合通勤的穿搭 #春季穿搭 #通勤穿搭",
      author: "作者A",
      images: [
        { url: "https://img.example.com/1.jpg", width: 800, height: 1200 },
        { url: "data:image/png;base64,abc" },
      ],
      commentsPreview: [
        { commentId: "c1", author: "用户1", content: "很实用 收藏了" },
        { content: "x" },
      ],
    });

    expect(detail.tags).toEqual(["春季穿搭", "通勤穿搭"]);
    expect(detail.images).toHaveLength(1);
    expect(detail.commentsPreview).toHaveLength(1);
    expect(detail.imageCount).toBe(1);
  });
});

