import { describe, expect, test } from "vitest";

import { toolInputSchemas } from "../src/contracts.js";

describe("tool contracts", () => {
  test("publish note requires at least one image source", () => {
    expect(() => toolInputSchemas.xhs_prepare_publish_note.parse({
      title: "标题",
      body: "正文",
    })).toThrowError();
  });

  test("research topic defaults to search and feed sources", () => {
    const parsed = toolInputSchemas.xhs_research_topic.parse({
      topic: "穿搭",
      limit: 5,
    });

    expect(parsed.sources).toEqual(["search", "feed"]);
  });

  test("engage note requires content for reply", () => {
    expect(() => toolInputSchemas.xhs_engage_note.parse({
      action: "reply",
      noteId: "abc123",
      confirm: false,
    })).toThrowError();
  });

  test("intent handler defaults autoCreatePreview to false", () => {
    const parsed = toolInputSchemas.xhs_handle_intent.parse({
      requestText: "拉取热门笔记",
    });

    expect(parsed.autoCreatePreview).toBe(false);
  });
});
