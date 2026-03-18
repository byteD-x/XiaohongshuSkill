import { describe, expect, test } from "vitest";

import { toolInputSchemas } from "../src/contracts.js";
import { toolRegistry } from "../src/tool-registry.js";

describe("tool registry", () => {
  test("covers every declared tool schema", () => {
    expect(Object.keys(toolRegistry).sort()).toEqual(Object.keys(toolInputSchemas).sort());
  });

  test("example inputs satisfy the tool schemas", () => {
    for (const [toolName, metadata] of Object.entries(toolRegistry)) {
      const schema = toolInputSchemas[toolName as keyof typeof toolInputSchemas];
      expect(() => schema.parse(metadata.exampleInput)).not.toThrow();
    }
  });
});

