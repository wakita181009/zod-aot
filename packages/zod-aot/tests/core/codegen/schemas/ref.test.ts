import { describe, expect, it } from "vitest";
import type { CodeGenContext } from "#src/core/codegen/context.js";
import { ConstantPool, mayAcceptUndefined } from "#src/core/codegen/context.js";
import { createFastGen } from "#src/core/codegen/fast-path.js";
import { fastRef, slowRef } from "#src/core/codegen/schemas/ref.js";
import { createSlowGen } from "#src/core/codegen/slow-path.js";
import type { SchemaRefIR } from "#src/core/types.js";

function makeCtx(overrides?: Partial<CodeGenContext>): CodeGenContext {
  return {
    preamble: [],
    counter: 0,
    fnName: "safeParse_test",
    regexCache: new Map(),
    mode: "inline",
    usedHelpers: new Set(),
    ...overrides,
  };
}

describe("SchemaRefIR codegen (ref)", () => {
  it("slowRef assigns output when mutates is true", () => {
    const ir: SchemaRefIR = { type: "ref", id: "3", mutates: true };
    const g = createSlowGen("_o.x", "_o.x", '["x"]', "_e", makeCtx());
    expect(slowRef(ir, g)).toBe('_o.x=__v_3(_o.x,["x"],_e);\n');
  });

  it("slowRef skips assignment when mutates is false (preserves absent optional keys)", () => {
    const ir: SchemaRefIR = { type: "ref", id: "3", mutates: false };
    const g = createSlowGen("_o.x", "_o.x", '["x"]', "_e", makeCtx());
    expect(slowRef(ir, g)).toBe('__v_3(_o.x,["x"],_e);\n');
  });

  it("fastRef calls __f_N and records ref when eligible, returns null otherwise", () => {
    const recorded: string[] = [];
    const ctx = makeCtx({
      sharedFast: {
        canFast: (id) => id === "0",
        recordRef: (id) => recorded.push(id),
      },
    });
    const fg = createFastGen("x.foo", ctx);
    expect(fastRef({ type: "ref", id: "0", mutates: false }, fg)).toBe("__f_0(x.foo)");
    expect(recorded).toEqual(["0"]);
    expect(fastRef({ type: "ref", id: "1", mutates: false }, fg)).toBeNull();
    expect(recorded).toEqual(["0"]);
  });

  it("mayAcceptUndefined respects acceptsUndefined and defaults conservatively to true", () => {
    expect(
      mayAcceptUndefined({ type: "ref", id: "0", mutates: false, acceptsUndefined: false }),
    ).toBe(false);
    expect(
      mayAcceptUndefined({ type: "ref", id: "0", mutates: false, acceptsUndefined: true }),
    ).toBe(true);
    expect(mayAcceptUndefined({ type: "ref", id: "0", mutates: false })).toBe(true);
  });
});

describe("ConstantPool", () => {
  it("deduplicates RegExp and Set entries and supports snapshot/restore rollback", () => {
    const pool = new ConstantPool();
    expect(pool.getRegex("^[a-z]+$", "")).toBe("__re_0");
    expect(pool.getRegex("^[a-z]+$", "")).toBe("__re_0");
    expect(pool.getRegex("^[a-z]+$", "i")).toBe("__re_1");
    expect(pool.getSet(["b", "a", "c"])).toBe("__set_0");
    expect(pool.getSet(["c", "a", "b"])).toBe("__set_0");
    expect(pool.entries).toHaveLength(3);

    const snap = pool.snapshot();
    expect(pool.getSet(["x", "y"])).toBe("__set_1");
    expect(pool.getRegex("^\\d+$", "")).toBe("__re_2");
    expect(pool.entries).toHaveLength(5);

    pool.restore(snap);
    expect(pool.entries).toHaveLength(3);
    // Re-allocating after restore reuses the freed names cleanly
    expect(pool.getSet(["x", "y"])).toBe("__set_1");
    expect(pool.getRegex("^\\d+$", "")).toBe("__re_2");
  });
});
