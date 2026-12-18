/**
 * Shared CompiledSchema<T> IIFE generation.
 * Used by both CLI emitter and unplugin transform.
 */

import type { CompiledSchemaInfo } from "./pipeline.js";

/** Import statement required by generateIIFE output (references __zodAotConfig). */
export const ZOD_CONFIG_IMPORT =
  'import { config as __zodAotConfig, ZodRealError as __ZodError } from "zod";';

/** File-level __msg declaration (must appear once after ZOD_CONFIG_IMPORT). */
export const ZOD_MSG_DECLARATION = "var __msg=__zodAotConfig().localeError;";

/**
 * File-level finalization helper (must appear once per compiled file).
 * Processes issues (adds messages, strips input) and returns SafeParseResult.
 * Each generated safeParse function calls __fin(_e, _d) instead of inlining this logic.
 */
export const FIN_DECL =
  'function __fin(e,d){for(var i=0;i<e.length;i++){if(typeof __msg==="function")e[i].message=__msg(e[i]);e[i].input=undefined;}return e.length?{success:false,error:new __ZodError(e)}:{success:true,data:d};}';

/**
 * File-level validator factory (must appear once per compiled file).
 * Wraps a safeParse function into the CompiledSchema interface.
 * schema=null produces a plain object; schema=ZodSchema uses Object.create.
 */
export const MK_VALIDATOR_DECL =
  "function __mkv(fn,schema){var w=schema?Object.create(schema):{};w.parse=function(input){var r=fn(input);if(r.success)return r.data;throw r.error;};w.safeParse=fn;w.safeParseAsync=function(input){return Promise.resolve(fn(input));};w.parseAsync=function(input){var r=fn(input);if(r.success)return Promise.resolve(r.data);return Promise.reject(r.error);};return w;}";

/**
 * Lazy file-level validator factory (emitted when `lazy: true`).
 * Defers executing `init()` (and any per-validator `__rf` / preamble setup)
 * until the first parse call, then caches the validator directly on `w.safeParse`.
 */
export const MK_VALIDATOR_LAZY_DECL =
  "function __mkvLazy(init,schema){var f,w=schema?Object.create(schema):{};function g(){return f||(f=init(),w.safeParse=f);}w.parse=function(input){var r=g()(input);if(r.success)return r.data;throw r.error;};w.safeParse=function(input){return g()(input);};w.safeParseAsync=function(input){return Promise.resolve(g()(input));};w.parseAsync=function(input){var r=g()(input);if(r.success)return Promise.resolve(r.data);return Promise.reject(r.error);};return w;}";

function extractFunctionName(functionDef: string): string {
  const match = /^function\s+(\w+)\s*\(/.exec(functionDef);
  if (!match?.[1]) {
    throw new Error("Cannot extract function name from generated code");
  }
  return match[1];
}

/**
 * Generate a `/* @__PURE__ * /` IIFE wrapping a compiled validator.
 *
 * @param schemaExpr - Expression resolving to the original Zod schema
 *   (e.g. `"UserSchema"` in unplugin; in CLI, `"(__src_X as any).schema"` for
 *   a compile() export and `"__src_X"` for a plain Zod export)
 * @param schema
 * @param options
 */
export function generateIIFE(
  schemaExpr: string,
  schema: CompiledSchemaInfo,
  options?: { zodCompat?: boolean | undefined; lazy?: boolean | undefined },
): string {
  const { codegenResult, refEntries } = schema;
  const fnName = extractFunctionName(codegenResult.functionDef);
  const zodCompat = options?.zodCompat !== false;
  const schemaArg = zodCompat ? schemaExpr : "null";
  const preambleLines = codegenResult.code
    .split("\n")
    .filter((l) => l.trim() !== "" && l.trim() !== "/* zod-aot */");

  if (options?.lazy) {
    return [
      "/* @__PURE__ */ __mkvLazy(() => {",
      ...(refEntries.length > 0
        ? [`var __rf=[${refEntries.map((fb) => `${schemaExpr}${fb.accessPath}`).join(",")}];`]
        : []),
      ...preambleLines,
      codegenResult.functionDef,
      `return ${fnName};`,
      `}, ${schemaArg})`,
    ].join("\n");
  }

  return [
    "/* @__PURE__ */ (() => {",
    ...(refEntries.length > 0
      ? [`var __rf=[${refEntries.map((fb) => `${schemaExpr}${fb.accessPath}`).join(",")}];`]
      : []),
    ...preambleLines,
    codegenResult.functionDef,
    `return __mkv(${fnName},${schemaArg});`,
    "})()",
  ].join("\n");
}
