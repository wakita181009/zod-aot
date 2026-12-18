import type { SchemaIR } from "../types.js";
import type { CodeGenContext, CodeGenResult, CodegenMode, ConstantPool } from "./context.js";
import { createFastGen, generateFast } from "./fast-path.js";
import { createSlowGen, generateSlow } from "./slow-path.js";

export type { CodeGenResult } from "./context.js";

export interface GenerateValidatorOptions {
  refCount?: number;
  /** Codegen output mode. Defaults to "inline". */
  mode?: CodegenMode;
  /** Optional file-level Set/RegExp constant pool (used by batch dedupe). */
  pool?: ConstantPool;
  /** Optional fast-path resolver for shared SchemaRefIR helpers (used by batch dedupe). */
  sharedFast?: {
    canFast(id: string): boolean;
    onUsed(id: string): void;
  };
}

/**
 * Generate optimized validation code from SchemaIR.
 *
 * - `code`: preamble declarations (Sets, RegExps, etc.) — deterministic for the same IR
 * - `functionDef`: full function expression string referencing preamble vars via closure
 * - `usedHelpers`: helper names from "virtual:zod-aot/runtime" referenced (lean mode only)
 *
 * Usage: `new Function(code + "\nreturn " + functionDef + ";")()`
 */
export function generateValidator(
  ir: SchemaIR,
  name: string,
  options?: GenerateValidatorOptions,
): CodeGenResult {
  const fnName = `safeParse_${name}`;
  const mode: CodegenMode = options?.mode ?? "inline";
  const tentativeFastRefs = options?.sharedFast ? new Set<string>() : undefined;
  const ctx: CodeGenContext = {
    preamble: [],
    counter: 0,
    fnName,
    regexCache: new Map(),
    mode,
    usedHelpers: new Set(),
    ...(options?.pool ? { pool: options.pool } : {}),
    ...(options?.sharedFast && tentativeFastRefs
      ? {
          sharedFast: {
            canFast: options.sharedFast.canFast,
            recordRef: (id) => {
              tentativeFastRefs.add(id);
            },
          },
        }
      : {}),
  };

  // Fast Path: generate a boolean expression for eligible schemas.
  // Snapshot preamble/pool so a rejected fast path leaves no dead helper declarations.
  const savedPreambleLen = ctx.preamble.length;
  const savedPoolLen = ctx.pool?.snapshot();
  const fg = createFastGen("input", ctx);
  const fastExpr = generateFast(ir, fg);
  if (fastExpr === null) {
    ctx.preamble.length = savedPreambleLen;
    ctx.regexCache.clear();
    ctx.usedHelpers.clear();
    if (ctx.pool && savedPoolLen !== undefined) {
      ctx.pool.restore(savedPoolLen);
    }
  } else if (fastExpr !== "true" && tentativeFastRefs && options?.sharedFast) {
    for (const id of tentativeFastRefs) {
      options.sharedFast.onUsed(id);
    }
  }

  const sg = createSlowGen("_d", "_d", "[]", "_e", ctx);
  const slowCode = generateSlow(ir, sg);

  const code = ["/* zod-aot */", ...ctx.preamble].join("\n");

  const functionDefParts = [`function ${fnName}(input){`];

  // Prepend fast path guard if eligible
  if (fastExpr !== null && fastExpr !== "true") {
    functionDefParts.push(`if(${fastExpr}){return{success:true,data:input};}`);
  } else if (fastExpr === "true") {
    // Schema always succeeds (any/unknown) — skip slow path entirely
    functionDefParts.push(`return{success:true,data:input};`);
    functionDefParts.push(`}`);
    return {
      code,
      functionDef: functionDefParts.join("\n"),
      refCount: options?.refCount ?? 0,
      usedHelpers: ctx.usedHelpers,
    };
  }

  functionDefParts.push(`var _e=[];`, `var _d=input;`, slowCode, `return __fin(_e,_d);`, `}`);

  const functionDef = functionDefParts.join("\n");

  return {
    code,
    functionDef,
    refCount: options?.refCount ?? 0,
    usedHelpers: ctx.usedHelpers,
  };
}

/**
 * Generate a shared path-aware slow validator helper: `function __v_<id>(input,_p,_e){...}`.
 * All nested issues are rooted directly at caller-supplied `_p` and pushed into `_e`.
 */
export function generateSharedSlowHelper(
  id: string,
  ir: SchemaIR,
  mutates: boolean,
  ctx: CodeGenContext,
): string {
  if (mutates) {
    const sg = createSlowGen("_d", "_d", "_p", "_e", ctx);
    const slowCode = generateSlow(ir, sg);
    return `function __v_${id}(input,_p,_e){\nvar _d=input;\n${slowCode}return _d;\n}`;
  }
  const sg = createSlowGen("input", "input", "_p", "_e", ctx);
  const slowCode = generateSlow(ir, sg);
  return `function __v_${id}(input,_p,_e){\n${slowCode}}`;
}

/**
 * Generate a shared fast-path predicate helper: `function __f_<id>(x){return ...;}`.
 * Returns null if the helper is not eligible for fast checking.
 */
export function generateSharedFastHelper(
  id: string,
  ir: SchemaIR,
  ctx: CodeGenContext,
): string | null {
  const savedPreambleLen = ctx.preamble.length;
  const savedPoolLen = ctx.pool?.snapshot();
  const fg = createFastGen("x", ctx);
  const fastExpr = generateFast(ir, fg);
  if (fastExpr === null) {
    ctx.preamble.length = savedPreambleLen;
    if (ctx.pool && savedPoolLen !== undefined) {
      ctx.pool.restore(savedPoolLen);
    }
    return null;
  }
  return `function __f_${id}(x){return ${fastExpr};}`;
}
