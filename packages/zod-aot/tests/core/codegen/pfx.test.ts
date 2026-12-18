import { describe, expect, it } from "vitest";
import { z } from "zod";
import { extractSchema, type RefEntry } from "#src/core/extract/index.js";
import type { ObjectIR } from "#src/core/types.js";
import { compileIR } from "./helpers.js";

describe("recursive fallback issue-path prefixing (__pfx)", () => {
  it("recursively prefixes nested invalid_union.errors paths from fallback schemas", () => {
    // Capture an external variable so the union sub-schema becomes a partial fallback
    const guard = true;
    const fallbackUnion = z
      .union([
        z.object({ kind: z.literal("a"), value: z.string() }),
        z.object({ kind: z.literal("b"), count: z.number() }),
      ])
      .refine(() => guard);

    const schema = z.object({
      payload: z.object({
        item: fallbackUnion,
      }),
    });

    const refs: RefEntry[] = [];
    const ir = extractSchema(schema, refs);
    const safeParse = compileIR(
      ir,
      "fallbackUnion",
      refs.map((r) => r.schema),
    );

    const result = safeParse({ payload: { item: { kind: "a", value: 123 } } });
    expect(result.success).toBe(false);
    const issue = result.error?.issues[0] as {
      code: string;
      path: (string | number)[];
      errors: { path: (string | number)[] }[][];
    };
    expect(issue.code).toBe("invalid_union");
    expect(issue.path).toEqual(["payload", "item"]);
    expect(issue.errors[0]?.[0]?.path).toEqual(["payload", "item", "value"]);
    expect(issue.errors[1]?.[0]?.path).toEqual(["payload", "item", "kind"]);
    expect(issue.errors[1]?.[1]?.path).toEqual(["payload", "item", "count"]);
  });

  it("prefixes invalid_union with inclusive: false without recursing into errors", () => {
    const schema = z.object({
      wrapper: z.xor([z.object({ a: z.string() }), z.object({ b: z.number() })]),
    });

    const refs: RefEntry[] = [];
    const ir = extractSchema(schema, refs);
    const safeParse = compileIR(
      ir,
      "fallbackXor",
      refs.map((r) => r.schema),
    );

    // Both branches match -> exclusive union fails with inclusive: false
    const result = safeParse({ wrapper: { a: "ok", b: 1 } });
    expect(result.success).toBe(false);
    const issue = result.error?.issues[0] as {
      code: string;
      inclusive?: boolean;
      path: (string | number)[];
      errors: unknown[][];
    };
    expect(issue.code).toBe("invalid_union");
    expect(issue.inclusive).toBe(false);
    expect(issue.path).toEqual(["wrapper"]);
    expect(issue.errors).toEqual([]);
  });

  it("recursively prefixes nested invalid_key.issues paths from fallback record schemas", () => {
    const minLen = 3;
    const fallbackRecord = z.record(
      z.string().refine((k) => k.length >= minLen),
      z.number(),
    );
    const schema = z.object({
      meta: fallbackRecord,
    });

    const refs: RefEntry[] = [];
    const ir = extractSchema(schema, refs);
    const safeParse = compileIR(
      ir,
      "fallbackRecordKey",
      refs.map((r) => r.schema),
    );

    const result = safeParse({ meta: { ab: 1 } });
    expect(result.success).toBe(false);
    const issue = result.error?.issues[0] as {
      code: string;
      path: (string | number)[];
      issues: { path: (string | number)[] }[];
    };
    expect(issue.code).toBe("invalid_key");
    expect(issue.path).toEqual(["meta", "ab"]);
    expect(issue.issues[0]?.path).toEqual(["meta"]);
  });

  it("recursively prefixes nested invalid_element.issues paths from fallback schemas", () => {
    // Custom fallback returning a Zod-shaped invalid_element issue with nested issues
    const fakeSchema = {
      safeParse: () => ({
        success: false,
        error: {
          issues: [
            {
              code: "invalid_element",
              origin: "set",
              path: [0],
              message: "Invalid element",
              issues: [
                { code: "invalid_type", expected: "string", path: ["inner"], message: "bad" },
              ],
            },
          ],
        },
      }),
    };
    const ir: ObjectIR = {
      type: "object",
      properties: {
        box: { type: "fallback", reason: "custom", refIndex: 0 },
      },
    };
    const safeParse = compileIR(ir, "fallbackElement", [fakeSchema]);
    const result = safeParse({ box: "anything" });
    expect(result.success).toBe(false);
    const issue = result.error?.issues[0] as {
      code: string;
      path: (string | number)[];
      issues: { path: (string | number)[] }[];
    };
    expect(issue.code).toBe("invalid_element");
    expect(issue.path).toEqual(["box", 0]);
    expect(issue.issues[0]?.path).toEqual(["box", "inner"]);
  });

  it("recursively prefixes nested invalid_union.errors across recursiveRef boundaries", () => {
    const ir: ObjectIR = {
      type: "object",
      properties: {
        value: {
          type: "union",
          options: [
            { type: "string", checks: [] },
            { type: "number", checks: [] },
          ],
        },
        children: {
          type: "array",
          element: { type: "recursiveRef" },
          checks: [],
        },
      },
    };

    const safeParse = compileIR(ir, "recUnion");
    const result = safeParse({
      value: "root",
      children: [{ value: true, children: [] }],
    });
    expect(result.success).toBe(false);
    const issue = result.error?.issues[0] as {
      code: string;
      path: (string | number)[];
      errors: { path: (string | number)[] }[][];
    };
    expect(issue.code).toBe("invalid_union");
    expect(issue.path).toEqual(["children", 0, "value"]);
    expect(issue.errors[0]?.[0]?.path).toEqual(["children", 0, "value"]);
    expect(issue.errors[1]?.[0]?.path).toEqual(["children", 0, "value"]);
  });
});
