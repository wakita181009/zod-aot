import { assertNever } from "../assert-never.js";
import type { AnyCheckIR, SchemaIR, TupleAbsenceIR, TupleIR } from "../types.js";
import { lookupWellKnownRegex } from "./well-known-regex.js";

/** Codegen output mode. "inline" emits self-contained code (CLI .compiled.ts). "lean" emits references to imports from "virtual:zod-aot/runtime" (unplugin). */
export type CodegenMode = "inline" | "lean";

export interface CodeGenResult {
  code: string;
  functionDef: string;
  /** Number of fallback schemas referenced by __rf[N] in the generated code. 0 = no fallbacks. */
  refCount: number;
  /**
   * Helper names referenced by this schema in lean mode (e.g. "__zaTS", "__zaReEmail").
   * Used by the unplugin transform to construct the `import { ... } from "virtual:zod-aot/runtime"` line.
   * Always empty in inline mode.
   */
  usedHelpers: Set<string>;
}

/** A single entry in a file-level Set/RegExp constant pool. */
export interface PooledConstant {
  readonly name: string;
  readonly initExpr: string;
}

/**
 * File-level constant pool deduplicating `RegExp` and `Set` declarations across
 * all schemas and shared helpers in a compiled batch.
 * Supports O(k) snapshot/restore so failed fast-path attempts leave no dead entries.
 */
export class ConstantPool {
  private readonly _entries: {
    name: string;
    initExpr: string;
    kind: "regex" | "set";
    key: string;
  }[] = [];
  private readonly regexMap = new Map<string, string>();
  private readonly setMap = new Map<string, string>();

  get entries(): readonly PooledConstant[] {
    return this._entries;
  }

  getRegex(pattern: string, flags: string): string {
    const key = `${flags}/${pattern}`;
    const existing = this.regexMap.get(key);
    if (existing !== undefined) return existing;
    const name = `__re_${this.regexMap.size}`;
    const flagsArg = flags === "" ? "" : `,${escapeString(flags)}`;
    const initExpr = `new RegExp(${escapeString(pattern)}${flagsArg})`;
    this.regexMap.set(key, name);
    this._entries.push({ name, initExpr, kind: "regex", key });
    return name;
  }

  getSet(values: readonly unknown[]): string {
    const unique = [...new Set(values)];
    const sorted = [...unique].sort((a, b) => {
      const ta = typeof a;
      const tb = typeof b;
      if (ta !== tb) return ta < tb ? -1 : 1;
      const sa = String(a);
      const sb = String(b);
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
    const key = JSON.stringify(sorted);
    const existing = this.setMap.get(key);
    if (existing !== undefined) return existing;
    const name = `__set_${this.setMap.size}`;
    const initExpr = `new Set(${JSON.stringify(unique)})`;
    this.setMap.set(key, name);
    this._entries.push({ name, initExpr, kind: "set", key });
    return name;
  }

  snapshot(): number {
    return this._entries.length;
  }

  restore(savedLength: number): void {
    while (this._entries.length > savedLength) {
      const removed = this._entries.pop();
      if (!removed) break;
      if (removed.kind === "regex") {
        this.regexMap.delete(removed.key);
      } else {
        this.setMap.delete(removed.key);
      }
    }
  }
}

/** Fast-path resolver for shared `SchemaRefIR` helpers in deduplicated batches. */
export interface SharedFastResolver {
  /** Whether shared helper `id` is eligible for fast-path checking. */
  canFast(id: string): boolean;
  /** Record a tentative reference to shared helper `id` during fast-path generation. */
  recordRef(id: string): void;
}

/** Shared mutable state for code generation. Fast and slow paths share the same instance. */
export interface CodeGenContext {
  preamble: string[];
  counter: number;
  fnName: string;
  /** Deduplicates regex patterns: same pattern string → same preamble variable name. */
  regexCache: Map<string, string>;
  /** Codegen output mode. */
  mode: CodegenMode;
  /** Names of helpers from "virtual:zod-aot/runtime" referenced in this schema (lean mode only). */
  usedHelpers: Set<string>;
  /** Variable name of the runtime fallback/default schema refs array (defaults to "__rf"). */
  refVarName?: string;
  /** Optional file-level constant pool for deduplicating Set/RegExp across a batch. */
  pool?: ConstantPool;
  /** Optional resolver for shared SchemaRefIR fast helpers. */
  sharedFast?: SharedFastResolver;
}

// ─── Slow Path context ────────────────────────────────────────────────────────

/** Context object for slow-path (error-collecting) generator functions. */
export interface SlowGen {
  readonly input: string;
  readonly output: string;
  readonly path: string;
  readonly issues: string;
  readonly ctx: CodeGenContext;

  /**
   * Recursively generate validation for a child IR node.
   * All fields are inherited from parent unless overridden.
   * Union generators use `{ issues }` to redirect child errors to temporary arrays.
   * Container generators use `{ input, output, path }` for element traversal.
   */
  visit(
    ir: SchemaIR,
    overrides?: { input?: string; output?: string; path?: string; issues?: string },
  ): string;

  /** Generate a unique temp variable name: `__${prefix}_${counter++}` */
  temp(prefix: string): string;

  /** Add a regex to preamble and return the variable name. */
  regex(prefix: string, pattern: string, flags?: string): string;

  /** Add a Set to preamble and return the variable name. */
  set(prefix: string, values: readonly unknown[]): string;
}

/** Slow-path generator function signature — registered in slowRegistry. */
export type SlowGenerator<T extends SchemaIR = SchemaIR> = (ir: T, g: SlowGen) => string;

// ─── Fast Path context ────────────────────────────────────────────────────────

/** Context object for fast-path (boolean expression) generator functions. */
export interface FastGen {
  readonly input: string;
  readonly ctx: CodeGenContext;

  /**
   * Recursively generate fast-check expression for a child IR node.
   * Returns null if any child is ineligible for fast path.
   */
  visit(ir: SchemaIR, overrides?: { input?: string }): string | null;

  /** Generate a unique temp variable name. */
  temp(prefix: string): string;

  /** Add a regex to preamble and return the variable name. */
  regex(prefix: string, pattern: string, flags?: string): string;
}

/** Fast-path generator function signature — registered in fastRegistry. */
export type FastGenerator<T extends SchemaIR = SchemaIR> = (ir: T, g: FastGen) => string | null;

// ─── Shared emit helpers (used by both slow-path and fast-path factories) ────

/** Allocate a fresh `__${prefix}_${n}` identifier and bump the shared counter. */
export function emitTemp(ctx: CodeGenContext, prefix: string): string {
  return `__${prefix}_${ctx.counter++}`;
}

/**
 * Resolve a regex pattern to a runtime variable name.
 * Lean mode short-circuits well-known patterns to virtual-module names so the
 * bundler can dedup across files; everything else is cached + declared in the
 * per-IIFE preamble exactly once per pattern.
 */
export function emitRegex(
  ctx: CodeGenContext,
  prefix: string,
  pattern: string,
  flags = "",
): string {
  if (ctx.mode === "lean" && flags === "") {
    const wellKnown = lookupWellKnownRegex(pattern);
    if (wellKnown !== null) {
      ctx.usedHelpers.add(wellKnown);
      return wellKnown;
    }
  }
  if (ctx.pool) {
    return ctx.pool.getRegex(pattern, flags);
  }
  // Flags never contain "/", so this key is injective across (flags, pattern).
  const key = `${flags}/${pattern}`;
  const cached = ctx.regexCache.get(key);
  if (cached) return cached;
  const name = `__re_${prefix}_${ctx.counter++}`;
  const flagsArg = flags === "" ? "" : `,${escapeString(flags)}`;
  ctx.preamble.push(`var ${name}=new RegExp(${escapeString(pattern)}${flagsArg});`);
  ctx.regexCache.set(key, name);
  return name;
}

/** Declare a `new Set([...])` in the preamble (or shared pool) and return its variable name. */
export function emitSet(ctx: CodeGenContext, prefix: string, values: readonly unknown[]): string {
  if (ctx.pool) {
    return ctx.pool.getSet(values);
  }
  const name = `__set_${prefix}_${ctx.counter++}`;
  ctx.preamble.push(`var ${name}=new Set(${JSON.stringify([...values])});`);
  return name;
}

/** Enum values at or below this count use inline === checks instead of Set.has(). */
export const ENUM_INLINE_THRESHOLD = 3;

const CHECK_PRIORITY: Record<string, number> = {
  // Cheapest: length/size comparisons (O(1))
  min_length: 10,
  max_length: 11,
  length_equals: 12,
  min_size: 13,
  max_size: 14,
  // Number format checks (comparison + bitwise)
  number_format: 15,
  // Range comparisons
  greater_than: 20,
  less_than: 21,
  bigint_greater_than: 20,
  bigint_less_than: 21,
  date_greater_than: 22,
  date_less_than: 23,
  // Modulo
  multiple_of: 30,
  bigint_multiple_of: 30,
  // String prefix/suffix (O(prefix/suffix length))
  starts_with: 40,
  ends_with: 41,
  // String search (O(n·m) worst case)
  includes: 42,
  // Regex (most expensive)
  string_format: 50,
};

export function escapeString(s: string): string {
  return JSON.stringify(s);
}

/**
 * Extend a path expression with a static string key.
 * Avoids [].concat("key") at root level; falls back to .concat() for nested paths.
 */
export function extendStaticPath(parentPath: string, key: string): string {
  if (parentPath === "[]") return `[${escapeString(key)}]`;
  return `${parentPath}.concat(${escapeString(key)})`;
}

/**
 * Extend a path expression with a numeric index.
 * Avoids [].concat(0) at root level; falls back to .concat() for nested paths.
 */
export function extendStaticPathIndex(parentPath: string, index: number): string {
  if (parentPath === "[]") return `[${index}]`;
  return `${parentPath}.concat(${index})`;
}

/**
 * Whether a schema may succeed on `undefined`. Unsure cases answer true, so
 * callers only ever do extra work, never skip needed work.
 */
export function mayAcceptUndefined(ir: SchemaIR): boolean {
  switch (ir.type) {
    case "string":
    case "number":
    case "boolean":
    case "bigint":
    case "date":
      return ir.coerce === true;
    case "undefined":
    case "void":
    case "any":
    case "unknown":
    case "optional":
    case "default":
    case "catch":
    case "fallback":
    case "recursiveRef":
      return true;
    case "ref":
      return ir.acceptsUndefined ?? true;
    case "nullable":
    case "readonly":
    case "effect":
      return mayAcceptUndefined(ir.inner);
    case "pipe":
      return mayAcceptUndefined(ir.in);
    case "literal":
      // LiteralIR's type omits undefined, but z.literal(undefined) passes it through.
      return (ir.values as unknown[]).includes(undefined);
    case "union":
      return ir.options.some(mayAcceptUndefined);
    case "intersection":
      return mayAcceptUndefined(ir.left) && mayAcceptUndefined(ir.right);
    case "symbol":
    case "null":
    case "nan":
    case "never":
    case "enum":
    case "templateLiteral":
    case "stringBool":
    case "object":
    case "array":
    case "tuple":
    case "record":
    case "set":
    case "map":
    case "file":
    case "discriminatedUnion":
      return false;
    default:
      return assertNever(ir);
  }
}

/** A tuple's absence rules; without any, every item is required (Zod >= 4.4). */
export function tupleAbsence(ir: TupleIR): TupleAbsenceIR {
  if (ir.absence) return ir.absence;
  const n = ir.items.length;
  const none = ir.items.map(() => false);
  return { mode: "current", optinStart: n, optoutStart: n, skipAbsent: none, trimUndefined: none };
}

/**
 * Item indices a short input may leave absent while Zod still runs the item on
 * undefined and keeps a result, so the output gains a slot the input lacks.
 */
export function tupleFilledIndices(ir: TupleIR): number[] {
  const a = tupleAbsence(ir);
  const n = ir.items.length;
  const indices: number[] = [];
  if (a.mode === "current") {
    for (let i = ir.rest ? 0 : a.optinStart; i < n; i++) {
      if (!(i >= a.optoutStart && a.skipAbsent[i])) indices.push(i);
    }
  } else {
    for (let i = ir.rest ? 0 : Math.max(0, a.optStart - 1); i < Math.min(a.optStart, n); i++) {
      indices.push(i);
    }
  }
  return indices.filter((i) => mayAcceptUndefined(ir.items[i] as SchemaIR));
}

/**
 * Check if a SchemaIR tree contains any value-mutating operations
 * (coerce, default, catch, transforms, value-rewriting checks, fallbacks) that
 * would write back to the input expression. Container generators use it to
 * decide whether to shallow-clone, so a missing case means mutated user input:
 * the switch is exhaustive on purpose.
 */
export function hasMutation(ir: SchemaIR): boolean {
  switch (ir.type) {
    case "string":
      return ir.coerce === true || ir.checks.some(isValueRewritingCheck);
    case "number":
    case "boolean":
    case "bigint":
    case "date":
      return ir.coerce === true;
    case "default":
    case "catch":
    case "effect":
    case "fallback":
    case "stringBool":
    // The ref writes the recursive call's output back into its slot.
    case "recursiveRef":
    // Objects always write a freshly built output (unknown keys are dropped or
    // validated), never the input itself.
    case "object":
      return true;
    case "ref":
      return ir.mutates;
    case "array":
      return hasMutation(ir.element);
    case "tuple":
      return (
        ir.items.some(hasMutation) ||
        (ir.rest !== null && hasMutation(ir.rest)) ||
        tupleFilledIndices(ir).length > 0
      );
    case "record":
      return hasMutation(ir.valueType);
    case "optional":
    case "nullable":
    case "readonly":
      return hasMutation(ir.inner);
    case "union":
    case "discriminatedUnion":
      return ir.options.some(hasMutation);
    case "intersection":
      return hasMutation(ir.left) || hasMutation(ir.right);
    case "pipe":
      return hasMutation(ir.in) || hasMutation(ir.out);
    case "set":
      return hasMutation(ir.valueType);
    case "map":
      return hasMutation(ir.keyType) || hasMutation(ir.valueType);
    case "file":
    case "symbol":
    case "null":
    case "undefined":
    case "void":
    case "nan":
    case "never":
    case "any":
    case "unknown":
    case "literal":
    case "enum":
    case "templateLiteral":
      return false;
    default:
      return assertNever(ir);
  }
}

/**
 * Sort comparator for checks: cheapest/most-discriminating first.
 * Used by fast-path generators; effects have no priority and sort last.
 */
export function checkPriority(a: AnyCheckIR, b: AnyCheckIR): number {
  return (CHECK_PRIORITY[a.kind] ?? 99) - (CHECK_PRIORITY[b.kind] ?? 99);
}

/**
 * Sort compilable checks by cost (cheapest first) while preserving
 * the original position of refine_effect entries.
 *
 * Zod preserves insertion order for checks. Compilable checks (typeof, length,
 * regex) are reordered for performance, but refine_effect entries stay at their
 * original index to maintain semantic parity with Zod. Value-rewriting checks
 * and number formats are hard barriers: no check moves across one, because the
 * checks after a rewrite validate a different value and the checks after a
 * failed number format may be aborted by Zod.
 */
export function sortChecksPreservingEffects<T extends AnyCheckIR>(checks: T[]): T[] {
  const result: T[] = [];
  let segment: T[] = [];
  for (const check of checks) {
    if (isOrderingBarrier(check)) {
      result.push(...sortSegment(segment), check);
      segment = [];
    } else {
      segment.push(check);
    }
  }
  result.push(...sortSegment(segment));
  return result;
}

function sortSegment<T extends AnyCheckIR>(checks: T[]): T[] {
  const result: T[] = new Array(checks.length);
  const compilable: { check: T; originalIndex: number }[] = [];

  // First pass: place refine_effects at their original positions
  for (let i = 0; i < checks.length; i++) {
    const check = checks[i] as T;
    if (check.kind === "refine_effect") {
      result[i] = check;
    } else {
      compilable.push({ check, originalIndex: i });
    }
  }

  // Sort compilable checks by priority (cheapest first)
  compilable.sort(
    (a, b) => (CHECK_PRIORITY[a.check.kind] ?? 99) - (CHECK_PRIORITY[b.check.kind] ?? 99),
  );

  // Fill remaining slots with sorted compilable checks
  let ci = 0;
  for (let i = 0; i < result.length; i++) {
    if (result[i] === undefined) {
      const entry = compilable[ci++] as (typeof compilable)[number];
      result[i] = entry.check;
    }
  }

  return result;
}

/**
 * Checks that replace the value seen by later checks and returned as output
 * (overwrite effects such as `.trim()`, and `url`, which trims on success).
 */
export function isValueRewritingCheck(check: AnyCheckIR): boolean {
  return (
    check.kind === "overwrite_effect" || (check.kind === "string_format" && check.format === "url")
  );
}

/** Checks that no other check may be reordered across (see sortChecksPreservingEffects). */
function isOrderingBarrier(check: AnyCheckIR): boolean {
  // Number formats can abort the checks after them (see numberFormatCheck).
  return isValueRewritingCheck(check) || check.kind === "number_format";
}
