import { describe, expect, test } from "vitest";

import { resolveIntent } from "../src/services/intent-router.js";

describe("intent router", () => {
  test("routes publish requests with topic extraction", () => {
    const result = resolveIntent("帮我发一条通勤穿搭的笔记");
    expect(result.intent).toBe("publish");
    expect(result.topic).toBe("通勤穿搭");
  });

  test("routes learning requests with aspect extraction", () => {
    const result = resolveIntent("学习热门护肤配图方面的笔记");
    expect(result.intent).toBe("learn");
    expect(result.topic).toContain("护肤");
    expect(result.aspect).toBe("热门护肤配图");
  });

  test("routes hot-note requests without forcing a topic", () => {
    const result = resolveIntent("拉取热门笔记");
    expect(result.intent).toBe("fetch_hot");
    expect(result.topic).toBeUndefined();
  });
});
