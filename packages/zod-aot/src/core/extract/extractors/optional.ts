import type { Extractor, ZodSchema } from "../types.js";
import { zodAtLeast } from "../zod-version.js";

export const extractOptional: Extractor = (def, ctx) => {
  const runsOnUndefined = runsInnerOnUndefined(ctx.schema as ZodSchema, def.innerType);
  // Expand inline when Zod runs the inner schema on undefined so default/optional checks see the concrete node.
  const inner = ctx.visit(
    def.innerType,
    "._zod.def.innerType",
    runsOnUndefined ? { inline: true } : undefined,
  );
  // Codegen runs a direct default on undefined; a nested optional yields
  // undefined either way. Anything else Zod runs on undefined may substitute a
  // value under version-specific rules, so Zod handles it.
  if (inner.type !== "default" && inner.type !== "optional" && runsOnUndefined) {
    return ctx.fallback("unsupported");
  }
  return { type: "optional", inner };
};

/**
 * Whether Zod's optional parses `undefined` with its inner schema instead of
 * returning it. Before 4.5 it does so for an inner with optin "optional"
 * (default, prefault, and wrappers around them); from 4.5 only for "defaulted".
 */
function runsInnerOnUndefined(schema: ZodSchema, innerType: ZodSchema): boolean {
  const since45 = zodAtLeast(schema, 4, 5);
  if (since45 === undefined) return false;
  const optin = innerType._zod.optin;
  return since45 ? optin === "defaulted" : optin === "optional";
}
