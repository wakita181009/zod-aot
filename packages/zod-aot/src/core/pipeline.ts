import type { CodeGenResult, CodegenMode } from "./codegen/context.js";
import { generateValidator } from "./codegen/index.js";
import { compileBatchDeduped, type SharedBatchInfo } from "./dedupe.js";
import type { RefEntry } from "./extract/index.js";
import { extractSchema } from "./extract/index.js";
import type { DiscoveredSchema, SchemaExportKind } from "./types.js";

export type { PooledConstant } from "./codegen/context.js";
export type { SharedBatchInfo, SharedRefEntry } from "./dedupe.js";

/** Result of compiling a single discovered schema through extract → generate pipeline. */
export interface CompiledSchemaInfo {
  exportName: string;
  exportKind: SchemaExportKind;
  codegenResult: CodeGenResult;
  refEntries: RefEntry[];
}

/**
 * Batch of compiled schemas returned by `compileSchemas()`.
 * Always a standard `CompiledSchemaInfo[]`; carries non-enumerable `shared`
 * batch artifacts when compiled with `{ dedupe: true }`.
 */
export type CompiledSchemaBatch = CompiledSchemaInfo[] & {
  shared?: SharedBatchInfo | undefined;
};

export interface CompileSchemasOptions {
  /** "inline" for CLI .compiled.ts; "lean" for unplugin (imports from virtual:zod-aot/runtime). */
  mode: CodegenMode;
  /**
   * Deduplicate shared sub-schemas into file-level helpers (`__v_N` / `__f_N`)
   * and pool duplicate `Set` / `RegExp` constants across the batch.
   * @default false
   */
  dedupe?: boolean | undefined;
  /** When provided, per-schema failures call this and continue. Otherwise the first error throws. */
  onError?: (exportName: string, error: Error) => void;
}

/**
 * Run the extract → generate pipeline for each discovered schema.
 * Shared by CLI generate and unplugin transform.
 */
export function compileSchemas(
  schemas: DiscoveredSchema[],
  options: CompileSchemasOptions,
): CompiledSchemaBatch {
  if (options.dedupe) {
    const { results, shared } = compileBatchDeduped(schemas, options);
    if (shared) {
      Object.defineProperty(results, "shared", { value: shared, enumerable: false });
    }
    return results as CompiledSchemaBatch;
  }

  const results: CompiledSchemaInfo[] = [];

  for (const s of schemas) {
    try {
      const refEntries: RefEntry[] = [];
      const ir = extractSchema(s.schema, refEntries);
      const codegenResult = generateValidator(ir, s.exportName, {
        refCount: refEntries.length,
        mode: options.mode,
      });
      results.push({
        exportName: s.exportName,
        exportKind: s.exportKind,
        codegenResult,
        refEntries,
      });
    } catch (err) {
      if (options.onError) {
        options.onError(s.exportName, err instanceof Error ? err : new Error(String(err)));
      } else {
        throw err;
      }
    }
  }

  return results;
}

/**
 * Aggregate `usedHelpers` across multiple compiled schemas (typically all schemas in one file).
 * Used by the unplugin transform to construct a single import statement per file.
 */
export function aggregateUsedHelpers(schemas: CompiledSchemaBatch): Set<string> {
  const all = new Set<string>();
  for (const s of schemas) {
    for (const h of s.codegenResult.usedHelpers) all.add(h);
  }
  if (schemas.shared) {
    for (const h of schemas.shared.usedHelpers) all.add(h);
  }
  return all;
}
