/**
 * Batch-level shared sub-schema deduplication (`dedupe: true`).
 *
 * Pass 1 (Discovery):
 *   Walks all schemas in the batch by Zod schema reference identity, recording
 *   DAG in-degree (`count`), cycle targets (`z.lazy`), and the first root anchor
 *   `(exportName, exportKind, accessPath)`. In post-order, selects sub-schemas to
 *   hoist into shared module-level helpers (`__v_N` / `__f_N`).
 *
 * Pass 2 (Extraction & Codegen):
 *   Extracts hoisted helper IRs bottom-up, solves exact `mutates` / `acceptsUndefined`
 *   fixed points for cycles, extracts & generates root validators sharing a file-level
 *   `ConstantPool` (`Set` / `RegExp`), and emits shared slow helpers (`__v_N`) plus
 *   on-demand fast helpers (`__f_N`) only when referenced by fast-path-eligible callers.
 */

import { assertNever } from "./assert-never.js";
import type { CodeGenContext, CodegenMode, PooledConstant } from "./codegen/context.js";
import { ConstantPool, hasMutation, mayAcceptUndefined } from "./codegen/context.js";
import { createFastGen, generateFast } from "./codegen/fast-path.js";
import {
  generateSharedFastHelper,
  generateSharedSlowHelper,
  generateValidator,
} from "./codegen/index.js";
import type { RefEntry, SchemaRefResolver } from "./extract/index.js";
import { extractSchema } from "./extract/index.js";
import type { ZodSchema } from "./extract/types.js";
import type { CompiledSchemaInfo, CompileSchemasOptions } from "./pipeline.js";
import type { DiscoveredSchema, SchemaExportKind, SchemaIR, SchemaRefIR } from "./types.js";

/** Minimum effective IR node count required to hoist a shared non-cyclic sub-schema. */
const MIN_HOIST_SIZE = 5;

/** A fallback/default runtime schema reference anchored to a specific source export. */
export interface SharedRefEntry {
  readonly schema: unknown;
  readonly exportName: string;
  readonly exportKind: SchemaExportKind;
  readonly accessPath: string;
}

/** Shared batch-level codegen artifacts attached when `dedupe: true` is used. */
export interface SharedBatchInfo {
  /** Deduplicated file-level `RegExp` / `Set` declarations. */
  readonly pool: readonly PooledConstant[];
  /** Shared fallback/default runtime schema references (`__srf[]`). */
  readonly refEntries: readonly SharedRefEntry[];
  /** Shared preamble declarations emitted by shared helpers (e.g. `__fu_*`, `__af_*`, `__tt_*`). */
  readonly preamble: readonly string[];
  /** Shared slow validator helper definitions (`function __v_N(input,_p,_e){...}`). */
  readonly slowHelpers: readonly string[];
  /** Shared on-demand fast predicate helper definitions (`function __f_N(x){...}`). */
  readonly fastHelpers: readonly string[];
  /** Virtual runtime helper names used by shared helpers (lean mode only). */
  readonly usedHelpers: ReadonlySet<string>;
}

interface SchemaAnchor {
  readonly exportName: string;
  readonly exportKind: SchemaExportKind;
  readonly accessPath: string;
}

interface SchemaNode {
  readonly schema: unknown;
  count: number;
  readonly firstAnchor: SchemaAnchor;
  isCycleTarget: boolean;
  readonly children: unknown[];
}

interface HoistedPlan {
  readonly id: string;
  readonly node: SchemaNode;
}

interface ExtractedHelper {
  readonly id: string;
  readonly ir: SchemaIR;
  mutates: boolean;
  acceptsUndefined: boolean;
}

function isZodSchemaLike(value: unknown): value is ZodSchema {
  return (
    typeof value === "object" &&
    value !== null &&
    "_zod" in value &&
    typeof (value as ZodSchema)._zod === "object" &&
    (value as ZodSchema)._zod !== null &&
    typeof (value as ZodSchema)._zod.def === "object" &&
    (value as ZodSchema)._zod.def !== null
  );
}

/** Enumerate child Zod schemas with the exact access-path suffixes used by extractors. */
function* iterSchemaChildren(schema: ZodSchema): Generator<[unknown, string]> {
  const def = schema._zod.def;
  switch (def.type) {
    case "object":
      if (def.shape) {
        for (const [key, value] of Object.entries(def.shape)) {
          yield [value, `.shape[${JSON.stringify(key)}]`];
        }
      }
      if (def.catchall) {
        yield [def.catchall, "._zod.def.catchall"];
      }
      break;
    case "array":
      if (def.element) yield [def.element, "._zod.def.element"];
      break;
    case "tuple":
      if (def.items) {
        for (let i = 0; i < def.items.length; i++) {
          yield [def.items[i], `._zod.def.items[${i}]`];
        }
      }
      if (def.rest) yield [def.rest, "._zod.def.rest"];
      break;
    case "record":
    case "map":
      if (def.keyType) yield [def.keyType, "._zod.def.keyType"];
      if (def.valueType) yield [def.valueType, "._zod.def.valueType"];
      break;
    case "set":
      if (def.valueType) yield [def.valueType, "._zod.def.valueType"];
      break;
    case "union":
      if (def.options) {
        for (let i = 0; i < def.options.length; i++) {
          yield [def.options[i], `._zod.def.options[${i}]`];
        }
      }
      break;
    case "intersection":
      if (def.left) yield [def.left, "._zod.def.left"];
      if (def.right) yield [def.right, "._zod.def.right"];
      break;
    case "optional":
    case "nullable":
    case "readonly":
    case "default":
    case "catch":
      if (def.innerType) yield [def.innerType, "._zod.def.innerType"];
      break;
    case "pipe":
      if (def.in) yield [def.in, "._zod.def.in"];
      if (def.out && def.out._zod?.def?.type !== "transform") {
        yield [def.out, "._zod.def.out"];
      }
      break;
    case "lazy": {
      const inner = schema._zod.innerType;
      if (inner) yield [inner, "._zod.innerType"];
      break;
    }
  }
}

/** Collect all `SchemaRefIR.id`s referenced inside an IR tree. */
function collectRefIds(ir: SchemaIR, out: Set<string>): void {
  switch (ir.type) {
    case "ref":
      out.add(ir.id);
      return;
    case "object":
      for (const prop of Object.values(ir.properties)) collectRefIds(prop, out);
      if (ir.catchall) collectRefIds(ir.catchall, out);
      return;
    case "array":
      collectRefIds(ir.element, out);
      return;
    case "tuple":
      for (const item of ir.items) collectRefIds(item, out);
      if (ir.rest) collectRefIds(ir.rest, out);
      return;
    case "record":
    case "map":
      collectRefIds(ir.keyType, out);
      collectRefIds(ir.valueType, out);
      return;
    case "set":
      collectRefIds(ir.valueType, out);
      return;
    case "union":
    case "discriminatedUnion":
      for (const opt of ir.options) collectRefIds(opt, out);
      return;
    case "intersection":
      collectRefIds(ir.left, out);
      collectRefIds(ir.right, out);
      return;
    case "optional":
    case "nullable":
    case "readonly":
    case "default":
    case "catch":
    case "effect":
      collectRefIds(ir.inner, out);
      return;
    case "pipe":
      collectRefIds(ir.in, out);
      collectRefIds(ir.out, out);
      return;
    case "string":
    case "number":
    case "boolean":
    case "bigint":
    case "date":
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
    case "file":
    case "templateLiteral":
    case "fallback":
    case "recursiveRef":
    case "stringBool":
      return;
    default:
      assertNever(ir);
  }
}

/**
 * Pass 1: Walk all valid Zod schemas in the batch as a memoized DAG and pick
 * sub-schemas to hoist (cycle targets or repeated non-trivial subtrees).
 */
function analyzeBatch(schemas: DiscoveredSchema[]): HoistedPlan[] {
  const nodes = new Map<unknown, SchemaNode>();
  const visiting = new Set<unknown>();
  const postOrder: SchemaNode[] = [];

  function walk(
    schema: unknown,
    exportName: string,
    exportKind: SchemaExportKind,
    accessPath: string,
  ): void {
    if (!isZodSchemaLike(schema)) return;
    const existing = nodes.get(schema);
    if (existing) {
      existing.count++;
      if (visiting.has(schema)) {
        existing.isCycleTarget = true;
      }
      return;
    }

    const node: SchemaNode = {
      schema,
      count: 1,
      firstAnchor: { exportName, exportKind, accessPath },
      isCycleTarget: false,
      children: [],
    };
    nodes.set(schema, node);
    visiting.add(schema);

    for (const [child, suffix] of iterSchemaChildren(schema)) {
      if (!isZodSchemaLike(child)) continue;
      node.children.push(child);
      walk(child, exportName, exportKind, `${accessPath}${suffix}`);
    }

    visiting.delete(schema);
    postOrder.push(node);
  }

  for (const s of schemas) {
    walk(s.schema, s.exportName, s.exportKind, "");
  }

  // Post-order selection: children are decided before parents, so a thin wrapper
  // (e.g. optional/nullable/array) around an already-hoisted child sees effective
  // size 2 instead of re-counting the hoisted child's subtree.
  const hoistedSet = new Set<unknown>();
  const effectiveSize = new Map<unknown, number>();
  const plans: HoistedPlan[] = [];

  for (const node of postOrder) {
    let size = 1;
    for (const child of node.children) {
      size += hoistedSet.has(child) ? 1 : (effectiveSize.get(child) ?? 1);
    }
    effectiveSize.set(node.schema, size);

    if (node.isCycleTarget || (node.count >= 2 && size >= MIN_HOIST_SIZE)) {
      const id = String(plans.length);
      hoistedSet.add(node.schema);
      plans.push({ id, node });
    }
  }

  return plans;
}

/**
 * Compute fast-path eligibility for every hoisted helper using `generateFast`
 * as the single source of truth. Cyclic helpers are ineligible (matching `fastRecursiveRef`).
 */
function computeFastEligibility(
  helpers: Map<string, ExtractedHelper>,
  mode: CodegenMode,
): Map<string, boolean> {
  const deps = new Map<string, Set<string>>();
  for (const [id, h] of helpers) {
    const refIds = new Set<string>();
    collectRefIds(h.ir, refIds);
    deps.set(id, refIds);
  }

  // 0 = unvisited, 1 = visiting (on stack), 2 = visited
  const state = new Map<string, number>();
  const canFast = new Map<string, boolean>();

  function probe(id: string): boolean {
    const st = state.get(id) ?? 0;
    if (st === 2) return canFast.get(id) === true;
    if (st === 1) {
      // Back-edge: part of a cycle, ineligible for fast path
      canFast.set(id, false);
      return false;
    }

    state.set(id, 1);
    let childOk = true;
    for (const depId of deps.get(id) ?? []) {
      if (!probe(depId)) {
        childOk = false;
      }
    }

    // If a cycle closed back onto `id`, canFast.get(id) is already false
    if (!childOk || canFast.get(id) === false) {
      canFast.set(id, false);
      state.set(id, 2);
      return false;
    }

    const helper = helpers.get(id);
    if (!helper) {
      canFast.set(id, false);
      state.set(id, 2);
      return false;
    }

    const scratchCtx: CodeGenContext = {
      preamble: [],
      counter: 0,
      fnName: `__f_${id}`,
      regexCache: new Map(),
      mode,
      usedHelpers: new Set(),
      sharedFast: {
        canFast: (depId) => canFast.get(depId) === true,
        recordRef: () => {
          // Dry-run probe only.
        },
      },
    };
    const expr = generateFast(helper.ir, createFastGen("x", scratchCtx));
    const eligible = expr !== null;
    canFast.set(id, eligible);
    state.set(id, 2);
    return eligible;
  }

  for (const id of helpers.keys()) {
    probe(id);
  }
  return canFast;
}

/**
 * Compile a batch of discovered schemas with sub-schema deduplication and
 * file-level Set/RegExp constant pooling.
 */
export function compileBatchDeduped(
  schemas: DiscoveredSchema[],
  options: CompileSchemasOptions,
): { results: CompiledSchemaInfo[]; shared: SharedBatchInfo | undefined } {
  const plans = analyzeBatch(schemas);

  const schemaToHelperId = new Map<unknown, string>();
  for (const plan of plans) {
    schemaToHelperId.set(plan.node.schema, plan.id);
  }

  const extractedHelpers = new Map<string, ExtractedHelper>();
  const sharedRawRefs: RefEntry[] = [];
  const sharedRefOrigins: { exportName: string; exportKind: SchemaExportKind }[] = [];
  const allRefs: SchemaRefIR[] = [];

  const refResolver: SchemaRefResolver = {
    resolve(zodSchema: unknown): SchemaRefIR | undefined {
      const id = schemaToHelperId.get(zodSchema);
      if (id === undefined) return undefined;
      const already = extractedHelpers.get(id);
      const ref: SchemaRefIR = {
        type: "ref",
        id,
        // Already-extracted helpers have exact metadata; in-progress cyclic back-edges
        // start conservative (true) and are refined by the fixed-point pass below.
        mutates: already ? already.mutates : true,
        acceptsUndefined: already ? already.acceptsUndefined : true,
      };
      allRefs.push(ref);
      return ref;
    },
    isFallback(zodSchema: unknown): boolean {
      const id = schemaToHelperId.get(zodSchema);
      if (id === undefined) return false;
      return extractedHelpers.get(id)?.ir.type === "fallback";
    },
  };

  // Pass 2a: Extract hoisted helper IRs bottom-up (plans are already in post-order).
  for (const plan of plans) {
    const startIdx = sharedRawRefs.length;
    const ir = extractSchema(
      plan.node.schema,
      sharedRawRefs,
      plan.node.firstAnchor.accessPath,
      undefined,
      { refResolver, inlineRoot: true },
    );
    for (let i = startIdx; i < sharedRawRefs.length; i++) {
      sharedRefOrigins.push({
        exportName: plan.node.firstAnchor.exportName,
        exportKind: plan.node.firstAnchor.exportKind,
      });
    }
    extractedHelpers.set(plan.id, {
      id: plan.id,
      ir,
      mutates: hasMutation(ir),
      acceptsUndefined: mayAcceptUndefined(ir),
    });
  }

  // Pass 2b: Least fixed-point refinement for `mutates` and `acceptsUndefined` across cycles.
  if (plans.length > 0) {
    const helperList = [...extractedHelpers.values()];

    const mutatesMap = new Map<string, boolean>();
    for (const h of helperList) mutatesMap.set(h.id, false);
    let mutChanged = true;
    while (mutChanged) {
      mutChanged = false;
      for (const ref of allRefs) {
        ref.mutates = mutatesMap.get(ref.id) ?? true;
      }
      for (const h of helperList) {
        if (mutatesMap.get(h.id)) continue;
        if (hasMutation(h.ir)) {
          mutatesMap.set(h.id, true);
          mutChanged = true;
        }
      }
    }
    for (const h of helperList) h.mutates = mutatesMap.get(h.id) ?? true;
    for (const ref of allRefs) ref.mutates = mutatesMap.get(ref.id) ?? true;

    const undefMap = new Map<string, boolean>();
    for (const h of helperList) undefMap.set(h.id, false);
    let undefChanged = true;
    while (undefChanged) {
      undefChanged = false;
      for (const ref of allRefs) {
        ref.acceptsUndefined = undefMap.get(ref.id) ?? true;
      }
      for (const h of helperList) {
        if (undefMap.get(h.id)) continue;
        if (mayAcceptUndefined(h.ir)) {
          undefMap.set(h.id, true);
          undefChanged = true;
        }
      }
    }
    for (const h of helperList) h.acceptsUndefined = undefMap.get(h.id) ?? true;
    for (const ref of allRefs) ref.acceptsUndefined = undefMap.get(ref.id) ?? true;
  }

  const canFastMap = computeFastEligibility(extractedHelpers, options.mode);

  // Pass 2c: Extract and generate code for every root schema.
  const pool = new ConstantPool();
  const neededFastHelpers = new Set<string>();
  const reachableSlowHelpers = new Set<string>();
  const results: CompiledSchemaInfo[] = [];

  for (const s of schemas) {
    try {
      const refEntries: RefEntry[] = [];
      const ir = extractSchema(s.schema, refEntries, "", undefined, { refResolver });
      collectRefIds(ir, reachableSlowHelpers);
      const codegenResult = generateValidator(ir, s.exportName, {
        refCount: refEntries.length,
        mode: options.mode,
        pool,
        sharedFast: {
          canFast: (id) => canFastMap.get(id) === true,
          onUsed: (id) => {
            neededFastHelpers.add(id);
          },
        },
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

  // Transitively expand reachable slow helpers from compiled roots.
  const slowQueue = [...reachableSlowHelpers];
  while (slowQueue.length > 0) {
    const id = slowQueue.shift() as string;
    const h = extractedHelpers.get(id);
    if (!h) continue;
    const nested = new Set<string>();
    collectRefIds(h.ir, nested);
    for (const depId of nested) {
      if (!reachableSlowHelpers.has(depId)) {
        reachableSlowHelpers.add(depId);
        slowQueue.push(depId);
      }
    }
  }

  // Pass 2d: Generate shared slow helpers (__v_N) and on-demand fast helpers (__f_N).
  const sharedCtx: CodeGenContext = {
    preamble: [],
    counter: 0,
    fnName: "__shared",
    regexCache: new Map(),
    mode: options.mode,
    usedHelpers: new Set(),
    refVarName: "__srf",
    pool,
  };

  const slowHelpers: string[] = [];
  for (const plan of plans) {
    if (!reachableSlowHelpers.has(plan.id)) continue;
    const h = extractedHelpers.get(plan.id);
    if (!h) continue;
    slowHelpers.push(generateSharedSlowHelper(h.id, h.ir, h.mutates, sharedCtx));
  }

  const fastHelpers: string[] = [];
  const emittedFast = new Set<string>();
  const fastQueue = [...neededFastHelpers];
  sharedCtx.sharedFast = {
    canFast: (id) => canFastMap.get(id) === true,
    recordRef: (id) => {
      if (!neededFastHelpers.has(id)) {
        neededFastHelpers.add(id);
        fastQueue.push(id);
      }
    },
  };
  while (fastQueue.length > 0) {
    const id = fastQueue.shift() as string;
    if (emittedFast.has(id)) continue;
    emittedFast.add(id);
    const h = extractedHelpers.get(id);
    if (!h) continue;
    const def = generateSharedFastHelper(h.id, h.ir, sharedCtx);
    if (def !== null) {
      fastHelpers.push(def);
    }
  }

  const sharedRefEntries: SharedRefEntry[] = sharedRawRefs.map((entry, idx) => {
    const origin = sharedRefOrigins[idx] as { exportName: string; exportKind: SchemaExportKind };
    return {
      schema: entry.schema,
      exportName: origin.exportName,
      exportKind: origin.exportKind,
      accessPath: entry.accessPath,
    };
  });

  const hasShared =
    pool.entries.length > 0 ||
    sharedRefEntries.length > 0 ||
    sharedCtx.preamble.length > 0 ||
    slowHelpers.length > 0 ||
    fastHelpers.length > 0;

  const shared: SharedBatchInfo | undefined = hasShared
    ? {
        pool: pool.entries,
        refEntries: sharedRefEntries,
        preamble: sharedCtx.preamble,
        slowHelpers,
        fastHelpers,
        usedHelpers: sharedCtx.usedHelpers,
      }
    : undefined;

  return { results, shared };
}
