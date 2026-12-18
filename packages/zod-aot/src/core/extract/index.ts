import type { SchemaIR } from "../types.js";
import { dispatch } from "./registry.js";
import type { RefEntry, SchemaRefResolver } from "./types.js";

export type { RefEntry, SchemaRefResolver } from "./types.js";

export interface ExtractSchemaOptions {
  /** Optional resolver turning hoisted sub-schemas into `SchemaRefIR` nodes. */
  refResolver?: SchemaRefResolver;
  /** When true, expand the root schema inline even if `refResolver` knows it. */
  inlineRoot?: boolean;
}

/**
 * Extract SchemaIR from a Zod schema by traversing its `_zod.def` and `_zod.bag`.
 *
 * When `fallbacks` is provided, non-compilable sub-schemas are collected with their
 * access paths for partial fallback (Zod delegation at runtime).
 */
export function extractSchema(
  zodSchema: unknown,
  refs?: RefEntry[],
  currentPath?: string,
  visiting?: Set<unknown>,
  options?: ExtractSchemaOptions,
): SchemaIR {
  return dispatch(
    zodSchema,
    currentPath ?? "",
    refs,
    visiting ?? new Set<unknown>(),
    options?.refResolver,
    options?.inlineRoot,
  );
}
