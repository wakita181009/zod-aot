import { parseExpressionAt } from "acorn";
import picomatch from "picomatch";
import type { CodegenMode } from "#src/core/codegen/context.js";
import {
  FIN_DECL,
  generateIIFE,
  MK_VALIDATOR_DECL,
  PFX_DECL,
  ZOD_CONFIG_IMPORT,
  ZOD_MSG_DECLARATION,
} from "#src/core/iife.js";
import {
  aggregateUsedHelpers,
  type CompiledSchemaInfo,
  compileSchemas,
} from "#src/core/pipeline.js";
import type { DiscoveredSchema } from "#src/core/types.js";
import { discoverSchemas } from "#src/discovery.js";
import type { TransformOptions, ZodAotPluginOptions } from "./types.js";
import { VIRTUAL_RUNTIME_ID } from "./virtual.js";

/** Matches a runtime (non-type-only) import from "zod". */
const HAS_RUNTIME_ZOD_IMPORT = /import\s+(?!type\s)[^;]*from\s+["']zod["']/;

/**
 * Check if a file should be transformed by the plugin.
 */
export function shouldTransform(id: string, options?: ZodAotPluginOptions): boolean {
  if (!/\.[cm]?[jt]sx?$/.test(id)) return false;
  if (id.includes("node_modules")) return false;
  if (id.endsWith(".d.ts")) return false;
  if (id.endsWith(".compiled.ts") || id.endsWith(".compiled.js")) return false;

  if (options?.exclude?.some((pattern) => picomatch.isMatch(id, pattern, { contains: true })))
    return false;
  if (
    options?.include &&
    !options.include.some((pattern) => picomatch.isMatch(id, pattern, { contains: true }))
  )
    return false;

  return true;
}

export function log(msg: string): void {
  // biome-ignore lint/suspicious/noConsole: build output
  console.log(`[zod-aot] ${msg}`);
}

function warn(msg: string): void {
  // biome-ignore lint/suspicious/noConsole: build output
  console.warn(`[zod-aot] ${msg}`);
}

/**
 * Transform source code by replacing compile() calls with optimized validators.
 * Returns the transformed code or null if no transformation was needed.
 */
export async function transformCode(
  code: string,
  id: string,
  options: TransformOptions,
): Promise<string | null> {
  const verbose = options.verbose === true;
  const autoDiscover = options.autoDiscover === true;
  const mode = options.mode;

  // Quick bail-out check
  if (autoDiscover) {
    // autoDiscover: any file with a runtime Zod import is a candidate.
    // Skip `import type` — these files have no runtime schemas.
    if (!HAS_RUNTIME_ZOD_IMPORT.test(code)) return null;
  } else {
    // Legacy mode: require compile() from zod-aot
    if (!code.includes("zod-aot") || !code.includes("compile")) return null;
  }

  // Discover schemas by executing the file (with cache busting for HMR)
  let schemas: DiscoveredSchema[];
  try {
    schemas = await discoverSchemas(id, { cacheBust: true, autoDiscover });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // In autoDiscover mode, files that can't be loaded (JSX components,
    // unresolved path aliases, etc.) are expected — warn and skip.
    if (autoDiscover) {
      if (verbose) {
        warn(`Skipping ${id}: ${msg}`);
      }
      return null;
    }
    throw new Error(`[zod-aot] Failed to load schemas from ${id}: ${msg}`);
  }
  if (schemas.length === 0) return null;

  // Lean mode (Vite/Rollup/etc.) uses virtual:zod-aot/runtime imports for cross-file dedup.
  // Inline mode (webpack/rspack) emits self-contained file-level helpers.
  let failedCount = 0;
  const compiled = compileSchemas(schemas, {
    mode,
    onError(exportName, error) {
      failedCount++;
      warn(
        `Failed to compile "${exportName}" in ${id}: ${error.message}. Keeping original${autoDiscover ? "" : " compile()"} call.`,
      );
    },
  });

  if (verbose) {
    if (autoDiscover) {
      log(
        `Auto-discovering: ${id} (${schemas.length} Zod export${schemas.length > 1 ? "s" : ""} found)`,
      );
    }
    for (const s of compiled) {
      const rfCount = s.refEntries.length;
      const rfSuffix = rfCount > 0 ? ` (${rfCount} ref${rfCount > 1 ? "s" : ""})` : "";
      log(`  ✓ ${s.exportName}${rfSuffix}`);
    }
    if (failedCount > 0) {
      log(`  ✗ ${failedCount} schema(s) failed`);
    }
  }

  if (compiled.length === 0) return null;

  // Report build stats only when at least one schema was compiled
  options.onBuildStats?.({
    files: 1,
    schemas: schemas.length,
    optimized: compiled.length,
    failed: failedCount,
  });

  // __mkv and __fin are always needed (they wrap every IIFE).
  const usedHelpers = aggregateUsedHelpers(compiled);
  usedHelpers.add("__mkv");
  usedHelpers.add("__fin");

  // Two-pass rewrite: separate compile() schemas from autoDiscover schemas
  if (autoDiscover) {
    // Detect compile() schemas by checking source code patterns
    const compileExportNames = new Set<string>();
    for (const s of compiled) {
      const pattern = new RegExp(`\\b${s.exportName}\\s*=\\s*compile[\\s<(]`);
      if (pattern.test(code)) {
        compileExportNames.add(s.exportName);
      }
    }
    const compileSchemaInfos = compiled.filter((s) => compileExportNames.has(s.exportName));
    const autoDiscoverSchemaInfos = compiled.filter((s) => !compileExportNames.has(s.exportName));

    let result = code;
    // Pass 1: rewrite compile() schemas with existing function
    if (compileSchemaInfos.length > 0) {
      result = rewriteSource(result, compileSchemaInfos, { zodCompat: options.zodCompat });
    }
    // Pass 2: rewrite autoDiscover schemas with new function
    if (autoDiscoverSchemaInfos.length > 0) {
      result = rewriteSourceAutoDiscover(result, autoDiscoverSchemaInfos, {
        zodCompat: options.zodCompat,
      });
    }
    return injectRuntime(result, usedHelpers, mode, options.runtimeId);
  }

  return injectRuntime(
    rewriteSource(code, compiled, { zodCompat: options.zodCompat }),
    usedHelpers,
    mode,
    options.runtimeId,
  );
}

/**
 * Prepend the runtime helpers required by the rewritten source.
 *
 * Lean mode emits a single `import { ... } from "<runtimeId>";` line —
 * bundlers whose resolveId hook intercepts the specifier dedup helpers across
 * every transformed file into one shared virtual module.
 *
 * Inline mode prepends file-level `function __mkv` / `function __fin`
 * declarations directly so the file is self-contained.
 *
 * Idempotent: if the file already contains the relevant marker (re-run during
 * watch/HMR), we skip re-injection.
 */
function injectRuntime(
  code: string,
  usedHelpers: Set<string>,
  mode: CodegenMode,
  runtimeId: string = VIRTUAL_RUNTIME_ID,
): string {
  if (mode === "lean") {
    if (usedHelpers.size === 0) return code;
    if (code.includes(runtimeId)) return code;
    const names = [...usedHelpers].sort().join(", ");
    return `import { ${names} } from "${runtimeId}";\n${code}`;
  }
  // Inline mode (CLI emitter, and any bundler not in VIRTUAL_MODULE_FRAMEWORKS):
  // ship file-level helper declarations instead of a virtual import.
  // Codegen emits per-IIFE issue literals + per-IIFE `__re_*` decls,
  // so we only need __mkv / __fin (plus __msg via the zod config import).
  if (!code.includes("__mkv")) return code;
  const prefix: string[] = [];
  if (!code.includes("__zodAotConfig")) {
    prefix.push(ZOD_CONFIG_IMPORT, ZOD_MSG_DECLARATION);
  }
  if (!code.includes("function __mkv(")) {
    prefix.push(MK_VALIDATOR_DECL);
  }
  if (!code.includes("function __fin(")) {
    prefix.push(FIN_DECL);
  }
  if (code.includes("__pfx(") && !code.includes("function __pfx(")) {
    prefix.push(PFX_DECL);
  }
  return prefix.length > 0 ? [...prefix, code].join("\n") : code;
}

/**
 * Find the matching closing parenthesis for a compile() call,
 * handling nested parentheses like compile(z.object({...})).
 * Returns the index of the closing ')' or -1 if not found.
 */
function findMatchingParen(code: string, openIndex: number): number {
  let depth = 1;
  for (let i = openIndex + 1; i < code.length; i++) {
    if (code[i] === "(") depth++;
    else if (code[i] === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Rewrite source code by replacing compile() calls with IIFE-wrapped optimized validators.
 */
export function rewriteSource(
  code: string,
  schemas: CompiledSchemaInfo[],
  options?: { zodCompat?: boolean | undefined },
): string {
  let result = code;

  for (const schema of schemas) {
    // Match: <exportName> = compile<...>( with word boundary to prevent substring matches
    const prefixPattern = new RegExp(
      `(\\b${schema.exportName}\\s*=\\s*)compile\\s*(?:<[^>]*(?:<[^>]*>[^>]*)?>)?\\s*\\(`,
    );
    const match = prefixPattern.exec(result);
    if (!match) continue;

    // Find the matching closing paren (handles nested parens)
    const openParenIndex = match.index + match[0].length - 1;
    const closeParenIndex = findMatchingParen(result, openParenIndex);
    if (closeParenIndex === -1) continue;

    const schemaArgName = result
      .slice(openParenIndex + 1, closeParenIndex)
      .trim()
      .replace(/,\s*$/, "");
    const prefix = match[1] ?? "";
    const fullMatch = result.slice(match.index, closeParenIndex + 1);
    const replacement = prefix + generateIIFE(schemaArgName, schema, options);
    result = result.replace(fullMatch, replacement);
  }

  return removeCompileImport(result);
}

/**
 * Find the end position of a JavaScript expression starting at `start` using acorn.
 * Returns the end offset, or -1 if the expression cannot be parsed.
 */
export function findExpressionEnd(code: string, start: number): number {
  try {
    const node = parseExpressionAt(code, start, {
      ecmaVersion: "latest",
      sourceType: "module",
    });
    return node.end;
  } catch {
    return -1;
  }
}

/**
 * Rewrite source code by replacing plain Zod schema exports with IIFE-wrapped optimized validators.
 * Used by autoDiscover mode (no compile() wrappers needed).
 */
export function rewriteSourceAutoDiscover(
  code: string,
  schemas: CompiledSchemaInfo[],
  options?: { zodCompat?: boolean | undefined },
): string {
  let result = code;

  for (const schema of schemas) {
    const escapedName = schema.exportName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Match: export? (const|let|var) ExportName[: TypeAnnotation] = <expr>
    const assignPattern = new RegExp(
      `((?:export\\s+)?(?:const|let|var)\\s+${escapedName}(?:\\s*:[^=]*)?\\s*=\\s*)`,
    );
    const match = assignPattern.exec(result);
    if (!match) continue;

    const rhsStart = match.index + match[0].length;
    const rhsEnd = findExpressionEnd(result, rhsStart);
    if (rhsEnd === -1) continue;

    const originalExpr = result.slice(rhsStart, rhsEnd).trim();
    const prefix = match[1] ?? "";
    const iife = generateIIFE(originalExpr, schema, options);
    result = result.slice(0, match.index) + prefix + iife + result.slice(rhsEnd);
  }

  return result;
}

/**
 * Remove the `compile` binding from `import { compile, ... } from "zod-aot"` statements.
 * If `compile` is the only import, the entire import line is removed.
 */
export function removeCompileImport(code: string): string {
  // Match: import { ... } from "zod-aot" or 'zod-aot'
  const importPattern = /import\s*\{([^}]*)\}\s*from\s*["']zod-aot["'];?/g;

  return code.replace(importPattern, (_match, imports: string) => {
    const names = imports
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    const remaining = names.filter((n) => n !== "compile");
    if (remaining.length === 0) return "";
    return `import { ${remaining.join(", ")} } from "zod-aot";`;
  });
}
