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
 * File-level issue path prefixing helper (emitted when fallback or recursiveRef
 * schemas appear under a nested path). Recursively prefixes nested
 * `invalid_union.errors` (when `inclusive !== false`), `invalid_key.issues`,
 * and `invalid_element.issues` so every issue stays rooted at the top-level input.
 */
export const PFX_DECL =
  'function __pfx(iss,p){if(!p.length)return iss;var r=Object.assign({},iss,{path:p.concat(iss.path)});if(r.code==="invalid_union"&&r.inclusive!==false&&r.errors){r.errors=r.errors.map(function(b){return b.map(function(x){return __pfx(x,p);});});}else if((r.code==="invalid_key"||r.code==="invalid_element")&&r.issues){r.issues=r.issues.map(function(x){return __pfx(x,p);});}return r;}';

/**
 * File-level validator factory (must appear once per compiled file).
 * Wraps a safeParse function into the CompiledSchema interface.
 * schema=null produces a plain object; schema=ZodSchema uses Object.create.
 */
export const MK_VALIDATOR_DECL =
  "function __mkv(fn,schema){var w=schema?Object.create(schema):{};w.parse=function(input){var r=fn(input);if(r.success)return r.data;throw r.error;};w.safeParse=fn;w.safeParseAsync=function(input){return Promise.resolve(fn(input));};w.parseAsync=function(input){var r=fn(input);if(r.success)return Promise.resolve(r.data);return Promise.reject(r.error);};return w;}";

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
  options?: { zodCompat?: boolean | undefined },
): string {
  const { codegenResult, refEntries } = schema;
  const fnName = extractFunctionName(codegenResult.functionDef);
  const zodCompat = options?.zodCompat !== false;
  const schemaArg = zodCompat ? schemaExpr : "null";

  return [
    "/* @__PURE__ */ (() => {",
    ...(refEntries.length > 0
      ? [`var __rf=[${refEntries.map((fb) => `${schemaExpr}${fb.accessPath}`).join(",")}];`]
      : []),
    ...codegenResult.code
      .split("\n")
      .filter((l) => l.trim() !== "" && l.trim() !== "/* zod-aot */"),
    codegenResult.functionDef,
    `return __mkv(${fnName},${schemaArg});`,
    "})()",
  ].join("\n");
}
