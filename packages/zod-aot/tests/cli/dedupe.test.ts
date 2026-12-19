import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { generateCompiledFileContent } from "#src/cli/emitter.js";
import { compileSchemas } from "#src/core/pipeline.js";
import type { DiscoveredSchema, SafeParseResult } from "#src/core/types.js";
import { loadSourceFile } from "#src/loader.js";

// Inside the package so generated files resolve zod.
const tmpRoot = fs.mkdtempSync(path.join(import.meta.dirname, ".tmp-dedupe-"));

afterAll(async () => {
  await fs.promises.rm(tmpRoot, { recursive: true, force: true });
});

interface ValidatorLike {
  parse(input: unknown): unknown;
  safeParse(input: unknown): SafeParseResult<unknown>;
  parseAsync(input: unknown): Promise<unknown>;
  safeParseAsync(input: unknown): Promise<SafeParseResult<unknown>>;
}

/**
 * Compile a batch of plain Zod schemas with `dedupe: true`, emit a real ESM file
 * via `generateCompiledFileContent`, load it via jiti, and return both the source
 * text and the live exported validators.
 */
async function buildAndLoad<T extends Record<string, z.ZodType>>(
  schemaDefs: T,
  options?: { dedupe?: boolean; zodCompat?: boolean },
): Promise<{ content: string; validators: Record<keyof T, ValidatorLike> }> {
  const dir = fs.mkdtempSync(path.join(tmpRoot, "case-"));
  const sourcePath = path.join(dir, "schemas.ts");
  const compiledPath = path.join(dir, "schemas.compiled.ts");

  // Store live schemas on a global registry keyed by dir so the generated file imports
  // the exact Zod schema objects created in this test.
  const regKey = `__zodAotTestSchemas_${path.basename(dir)}`;
  (globalThis as Record<string, unknown>)[regKey] = schemaDefs;

  const exportLines = Object.keys(schemaDefs).map(
    (name) =>
      `export const ${name} = (globalThis as any)[${JSON.stringify(regKey)}][${JSON.stringify(name)}];`,
  );
  fs.writeFileSync(sourcePath, `${exportLines.join("\n")}\n`);

  const discovered: DiscoveredSchema[] = Object.entries(schemaDefs).map(([exportName, schema]) => ({
    exportName,
    schema,
    exportKind: "plain",
  }));

  const compiled = compileSchemas(discovered, {
    mode: "inline",
    dedupe: options?.dedupe ?? true,
  });
  const content = generateCompiledFileContent(compiled, "./schemas.ts", {
    zodCompat: options?.zodCompat ?? false,
  });
  fs.writeFileSync(compiledPath, content);

  const mod = await loadSourceFile(compiledPath, { cacheBust: true });
  delete (globalThis as Record<string, unknown>)[regKey];

  const validators = {} as Record<keyof T, ValidatorLike>;
  for (const name of Object.keys(schemaDefs) as (keyof T)[]) {
    validators[name] = mod[String(name)] as ValidatorLike;
  }
  return { content, validators };
}

function expectZodParity(schema: z.ZodType, validator: ValidatorLike, inputs: unknown[]): void {
  for (const input of inputs) {
    const expected = schema.safeParse(input);
    const actual = validator.safeParse(input);
    expect({ input, success: actual.success }).toEqual({ input, success: expected.success });
    if (expected.success && actual.success) {
      expect(actual.data).toEqual(expected.data);
      // Verify exact own-property keys (catches spurious `{ opt: undefined }` bugs!)
      if (
        typeof expected.data === "object" &&
        expected.data !== null &&
        !Array.isArray(expected.data) &&
        typeof actual.data === "object" &&
        actual.data !== null &&
        !Array.isArray(actual.data)
      ) {
        expect(Object.keys(actual.data as Record<string, unknown>).sort()).toEqual(
          Object.keys(expected.data as Record<string, unknown>).sort(),
        );
      }
    }
    if (!expected.success && !actual.success) {
      expect(actual.error.issues.map((i) => ({ code: i.code, path: i.path }))).toEqual(
        expected.error.issues.map((i) => ({ code: i.code, path: i.path })),
      );
    }
  }
}

describe("batch sub-schema deduplication (dedupe: true)", () => {
  it("hoists shared sub-schemas across exports into a single __v_N helper", async () => {
    const Address = z.object({
      street: z.string().min(1),
      city: z.string().min(1),
      state: z.string(),
      zip: z.string(),
      country: z.string(),
    });
    const UserA = z.object({ id: z.string(), address: Address });
    const UserB = z.object({ name: z.string(), home: Address });

    const { content, validators } = await buildAndLoad({ UserA, UserB });

    expect(content).toContain("function __v_0(input,_p,_e)");
    expect(content).toContain("function __f_0(x)");
    // Address fields live inside the shared helper, never duplicated into safeParse_UserA / safeParse_UserB
    const fnA = content.slice(
      content.indexOf("function safeParse_UserA("),
      content.indexOf("export const UserB"),
    );
    const fnB = content.slice(content.indexOf("function safeParse_UserB("));
    expect(fnA).toContain("__v_0(");
    expect(fnA).toContain("__f_0(");
    expect(fnA).not.toContain('"street"');
    expect(fnB).toContain("__v_0(");
    expect(fnB).toContain("__f_0(");
    expect(fnB).not.toContain('"street"');

    const validAddr = { street: "1 Main", city: "NYC", state: "NY", zip: "10001", country: "US" };
    expectZodParity(UserA, validators.UserA, [
      { id: "1", address: validAddr },
      { id: "1", address: { ...validAddr, street: "" } },
      { id: "1", address: "bad" },
    ]);
    expectZodParity(UserB, validators.UserB, [
      { name: "Mo", home: validAddr },
      { name: "Mo", home: { ...validAddr, city: 42 } },
    ]);
  });

  it("hoists shared sub-schemas reused across branches within a single export", async () => {
    const SharedPayload = z.object({
      a: z.string(),
      b: z.number(),
      c: z.boolean(),
      d: z.string(),
      e: z.number(),
    });
    const Single = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("create"), payload: SharedPayload }),
      z.object({ kind: z.literal("update"), payload: SharedPayload }),
    ]);

    const { content, validators } = await buildAndLoad({ Single });
    expect(content).toContain("function __v_0(input,_p,_e)");

    const payload = { a: "x", b: 1, c: true, d: "y", e: 2 };
    expectZodParity(Single, validators.Single, [
      { kind: "create", payload },
      { kind: "update", payload },
      { kind: "update", payload: { ...payload, b: "wrong" } },
      { kind: "unknown", payload },
    ]);
  });

  it("omits __f_N fast helpers when no fast-path-eligible caller uses them (zero dead code)", async () => {
    const SharedObj = z.object({
      a: z.string(),
      b: z.number(),
      c: z.boolean(),
      d: z.string(),
      e: z.number(),
    });
    const min = 1;
    // Both callers have a captured refine -> both fall off fast path
    const ExportA = z.object({
      sub: SharedObj,
      x: z.number().refine((v) => v >= min),
    });
    const ExportB = z.object({
      sub: SharedObj,
      y: z.number().refine((v) => v >= min),
    });

    const { content, validators } = await buildAndLoad({ ExportA, ExportB });

    expect(content).toContain("function __v_0(input,_p,_e)");
    expect(content).not.toContain("function __f_0(");

    const sub = { a: "1", b: 2, c: true, d: "4", e: 5 };
    expectZodParity(ExportA, validators.ExportA, [
      { sub, x: 2 },
      { sub, x: 0 },
      { sub: { ...sub, a: 9 }, x: 2 },
    ]);
  });

  it("does not spuriously hoist thin wrappers around already-hoisted sub-schemas", async () => {
    const BigObj = z.object({
      a: z.string(),
      b: z.string(),
      c: z.string(),
      d: z.string(),
      e: z.string(),
    });
    const OptBigObj = BigObj.optional();
    const ExportA = z.object({ x: OptBigObj, y: BigObj });
    const ExportB = z.object({ x: OptBigObj });

    const { content, validators } = await buildAndLoad({ ExportA, ExportB });

    // Only BigObj (__v_0) should be hoisted; OptBigObj has effective size 2 (< 5)
    expect(content).toContain("function __v_0(");
    expect(content).not.toContain("function __v_1(");

    const big = { a: "1", b: "2", c: "3", d: "4", e: "5" };
    expectZodParity(ExportA, validators.ExportA, [{ y: big }, { x: big, y: big }]);
    expectZodParity(ExportB, validators.ExportB, [{}, { x: big }, { x: { ...big, c: 1 } }]);
  });

  it("pools duplicate Set and RegExp constants at file level across exports", async () => {
    const StatusEnum = z.enum(["pending", "running", "completed", "failed", "canceled"]);
    const EmailStr = z.email();
    const A = z.object({ status: StatusEnum, email: EmailStr });
    const B = z.object({
      state: z.enum(["canceled", "completed", "failed", "pending", "running"]),
      contact: z.email(),
    });

    const { content, validators } = await buildAndLoad({ A, B });

    // Both enums share the exact same Set (even with different key order) and both emails share 1 RegExp
    expect(content.match(/new Set\(/g)?.length).toBe(1);
    expect(content.match(/new RegExp\(/g)?.length).toBe(1);

    expectZodParity(A, validators.A, [
      { status: "running", email: "a@b.co" },
      { status: "bad", email: "nope" },
    ]);
    expectZodParity(B, validators.B, [
      { state: "failed", contact: "x@y.io" },
      { state: "bad", contact: "nope" },
    ]);
  });

  it("compiles nested z.lazy self-recursion calling its own helper with exact nested paths", async () => {
    interface TreeNode {
      value: string;
      children: TreeNode[];
    }
    const TreeNodeSchema: z.ZodType<TreeNode> = z.object({
      value: z.string().min(1),
      children: z.array(z.lazy(() => TreeNodeSchema)),
    });
    const DocumentSchema = z.object({
      title: z.string(),
      root: TreeNodeSchema,
    });

    const { content, validators } = await buildAndLoad({ DocumentSchema });
    // TreeNodeSchema is hoisted as a cycle target; no root-bound safeParse_DocumentSchema recursion
    expect(content).toContain("function __v_0(input,_p,_e)");
    expect(content.match(/safeParse_DocumentSchema\(/g)?.length).toBe(1);

    expectZodParity(DocumentSchema, validators.DocumentSchema, [
      { title: "doc", root: { value: "a", children: [] } },
      {
        title: "doc",
        root: {
          value: "a",
          children: [{ value: "b", children: [{ value: "c", children: [] }] }],
        },
      },
      {
        title: "doc",
        root: {
          value: "a",
          children: [{ value: "b", children: [{ value: 123, children: [] }] }],
        },
      },
      {
        title: "doc",
        root: { value: "a", children: [{ value: "", children: [] }] },
      },
    ]);
  });

  it("compiles z.lazy(() => z.object(...)) self-recursion and mutual recursion", async () => {
    interface Expr {
      kind: "lit" | "group";
      value?: number;
      inner?: Term;
    }
    interface Term {
      negated: boolean;
      expr: Expr;
    }
    const ExprSchema: z.ZodType<Expr> = z.lazy(() =>
      z.union([
        z.object({ kind: z.literal("lit"), value: z.number() }),
        z.object({ kind: z.literal("group"), inner: TermSchema }),
      ]),
    );
    const TermSchema: z.ZodType<Term> = z.object({
      negated: z.boolean(),
      expr: ExprSchema,
    });
    const Program = z.object({ body: TermSchema });

    const { validators } = await buildAndLoad({ Program });

    expectZodParity(Program, validators.Program, [
      { body: { negated: false, expr: { kind: "lit", value: 42 } } },
      {
        body: {
          negated: true,
          expr: {
            kind: "group",
            inner: { negated: false, expr: { kind: "lit", value: 7 } },
          },
        },
      },
      {
        body: {
          negated: true,
          expr: {
            kind: "group",
            inner: { negated: "bad", expr: { kind: "lit", value: 7 } },
          },
        },
      },
    ]);
  });

  it("propagates .default() through shared helpers using only the first anchor export import", async () => {
    let seq = 0;
    const Capabilities = z.object({
      streaming: z.boolean(),
      tools: z.boolean(),
      reasoning: z.boolean(),
      mcp: z.boolean(),
      rewind: z.boolean().default(false),
      seq: z.number().default(() => ++seq),
    });
    const MsgA = z.object({ kind: z.literal("a"), caps: Capabilities });
    const MsgB = z.object({ kind: z.literal("b"), caps: Capabilities });
    const MsgC = z.object({ kind: z.literal("c"), caps: Capabilities });

    const { content, validators } = await buildAndLoad({ MsgA, MsgB, MsgC }, { zodCompat: false });

    // Only MsgA (the first anchor) should be value-imported; MsgB and MsgC are type-only imports!
    expect(content).toContain('import { MsgA as __src_MsgA } from "./schemas";');
    expect(content).toContain(
      'import type { MsgB as __src_MsgB, MsgC as __src_MsgC } from "./schemas";',
    );
    expect(content).toContain("var __srf=");

    const base = { streaming: true, tools: false, reasoning: true, mcp: false };
    const rA = validators.MsgA.safeParse({ kind: "a", caps: base });
    const rB = validators.MsgB.safeParse({ kind: "b", caps: base });
    expect(rA.success).toBe(true);
    expect(rB.success).toBe(true);
    if (rA.success && rB.success) {
      expect((rA.data as { caps: { rewind: boolean; seq: number } }).caps.rewind).toBe(false);
      expect((rB.data as { caps: { rewind: boolean; seq: number } }).caps.rewind).toBe(false);
      // Factory default invokes per call
      expect((rB.data as { caps: { seq: number } }).caps.seq).toBeGreaterThan(
        (rA.data as { caps: { seq: number } }).caps.seq,
      );
    }
  });

  it("does not create spurious undefined properties on absent optional keys for both mutates: false and mutates: true shared helpers", async () => {
    // Non-mutating shared union (mutates === false, size >= 5)
    const PureUnion = z.union([
      z.string().min(2),
      z.number().int(),
      z.boolean(),
      z.literal("special"),
      z.enum(["x", "y", "z", "w"]),
    ]);
    // Mutating shared object (mutates === true, size >= 5)
    const MutObj = z.object({
      a: z.string(),
      b: z.number(),
      c: z.boolean(),
      d: z.string(),
    });
    const OptPureUnion = PureUnion.optional();
    const OptMutObj = MutObj.optional();

    const Schema1 = z.object({
      req: z.string(),
      pure: PureUnion.optional(),
      pureWrapped: OptPureUnion,
      mut: MutObj.optional(),
      mutWrapped: OptMutObj,
    });
    const Schema2 = z.object({
      req: z.string(),
      pure: PureUnion.optional(),
      pureWrapped: OptPureUnion,
      mut: MutObj.optional(),
      mutWrapped: OptMutObj,
    });

    const { content, validators } = await buildAndLoad({ Schema1, Schema2 });
    // Verify non-mutating helper omits `_d` cloning/return and call sites do not assign `_o["pure"]=`
    const helper0 = content.slice(
      content.indexOf("function __v_0("),
      content.indexOf("function __v_1("),
    );
    expect(helper0).not.toContain("var _d=input;");
    expect(helper0).not.toContain("return _d;");
    expect(content).not.toContain("]=__v_0(");

    expectZodParity(Schema1, validators.Schema1, [
      { req: "ok" },
      { req: "ok", pure: undefined, mut: undefined },
      { req: "ok", pure: "hello", mut: { a: "1", b: 2, c: true, d: "4" } },
      { req: "ok", pure: [] },
      { req: "ok", mut: { a: 1, b: 2, c: true, d: "4" } },
    ]);
  });

  it("does not mutate caller input when shared mutating helper runs inside an array or object", async () => {
    const TrimmedItem = z.object({
      a: z.string().trim(),
      b: z.string(),
      c: z.number(),
      d: z.boolean(),
    });
    const ListA = z.object({ items: z.array(TrimmedItem) });
    const ListB = z.object({ entries: z.array(TrimmedItem) });

    const { validators } = await buildAndLoad({ ListA, ListB });
    const item = { a: "  hi  ", b: "ok", c: 1, d: true, extra: "drop" };
    const input = { items: [item] };
    const result = validators.ListA.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ items: [{ a: "hi", b: "ok", c: 1, d: true }] });
    }
    // Caller input must remain untouched
    expect(input.items[0]).toBe(item);
    expect(item.a).toBe("  hi  ");
    expect(item.extra).toBe("drop");
  });

  it("handles intersections and optional(default(...)) with shared sub-schemas cleanly", async () => {
    const Base = z.object({
      a: z.string(),
      b: z.number(),
      c: z.boolean(),
      d: z.string(),
    });
    const Extra = z.object({
      e: z.string(),
      f: z.number(),
      g: z.boolean(),
      h: z.string(),
    });
    const Combined = z.intersection(Base, Extra);
    const WithBase = z.object({ base: Base, extra: Extra });

    const SharedDefault = z
      .object({
        k1: z.string(),
        k2: z.string(),
        k3: z.string(),
        k4: z.string(),
      })
      .default({ k1: "a", k2: "b", k3: "c", k4: "d" });
    const OptDefA = z.object({ cfg: SharedDefault.optional() });
    const OptDefB = z.object({ cfg: SharedDefault });

    const { validators } = await buildAndLoad({ Combined, WithBase, OptDefA, OptDefB });

    const baseVal = { a: "1", b: 2, c: true, d: "4" };
    const extraVal = { e: "5", f: 6, g: false, h: "8" };
    expectZodParity(Combined, validators.Combined, [
      { ...baseVal, ...extraVal },
      { ...baseVal, ...extraVal, extraKey: 99 },
      { ...baseVal, e: 123 },
    ]);
    expectZodParity(OptDefA, validators.OptDefA, [
      {},
      { cfg: undefined },
      { cfg: { k1: "1", k2: "2", k3: "3", k4: "4" } },
    ]);
  });

  it("handles shared fallback schemas inside hoisted helpers via __srf", async () => {
    const threshold = 5;
    const FallbackNum = z.number().refine((v) => v >= threshold);

    const Container = z.object({
      a: z.string(),
      b: z.number(),
      c: z.boolean(),
      d: z.string(),
      target: FallbackNum,
    });
    const Wrap1 = z.object({ inner: Container });
    const Wrap2 = z.object({ nested: Container });

    const { content, validators } = await buildAndLoad({ Wrap1, Wrap2 });
    expect(content).toContain("__srf[");

    expectZodParity(Wrap1, validators.Wrap1, [
      { inner: { a: "1", b: 2, c: true, d: "4", target: 10 } },
      { inner: { a: "1", b: 2, c: true, d: "4", target: 1 } },
    ]);
    expectZodParity(Wrap2, validators.Wrap2, [
      { nested: { a: "1", b: 2, c: true, d: "4", target: 10 } },
      { nested: { a: "1", b: 2, c: true, d: "4", target: 1 } },
    ]);
  });

  it("continues on broken schemas when onError is provided in dedupe mode", () => {
    const Shared = z.object({ a: z.string(), b: z.string(), c: z.string(), d: z.string() });
    const errors: string[] = [];
    const results = compileSchemas(
      [
        { exportName: "Bad", schema: null, exportKind: "plain" },
        { exportName: "Good1", schema: z.object({ s: Shared }), exportKind: "plain" },
        { exportName: "Good2", schema: z.object({ s: Shared }), exportKind: "plain" },
      ],
      {
        mode: "inline",
        dedupe: true,
        onError(name) {
          errors.push(name);
        },
      },
    );

    expect(errors).toEqual(["Bad"]);
    expect(results.map((r) => r.exportName)).toEqual(["Good1", "Good2"]);
    expect(results.shared?.slowHelpers.length).toBe(1);
  });
});
