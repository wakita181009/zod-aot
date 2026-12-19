/**
 * SchemaIR — Intermediate representation for Zod schemas.
 * Extracted from Zod's `_zod.def` and `_zod.bag` at build time.
 */

// ─── Check IR ───────────────────────────────────────────────────────────────

export interface CheckMinLength {
  kind: "min_length";
  minimum: number;
}

export interface CheckMaxLength {
  kind: "max_length";
  maximum: number;
}

export interface CheckLengthEquals {
  kind: "length_equals";
  length: number;
}

export interface CheckGreaterThan {
  kind: "greater_than";
  value: number;
  inclusive: boolean;
}

export interface CheckLessThan {
  kind: "less_than";
  value: number;
  inclusive: boolean;
}

export interface CheckMultipleOf {
  kind: "multiple_of";
  value: number;
}

export interface CheckNumberFormat {
  kind: "number_format";
  format: "safeint" | "int32" | "uint32" | "float32" | "float64";
  /** Zod < 4.3 issue shape: no `inclusive` on range issues, and the range too_big aborts. */
  legacy?: true;
}

export interface CheckStringFormat {
  kind: "string_format";
  format: string;
  pattern?: string;
  /** RegExp flags of `pattern` (e.g. "i", "u"). Omitted when empty. */
  flags?: string;
}

export interface CheckIncludes {
  kind: "includes";
  includes: string;
  position?: number;
}

export interface CheckStartsWith {
  kind: "starts_with";
  prefix: string;
}

export interface CheckEndsWith {
  kind: "ends_with";
  suffix: string;
}

export type LengthCheckIR = CheckMinLength | CheckMaxLength | CheckLengthEquals;

// ─── Refine Effect Check IR ────────────────────────────────────────────────
// Inline refine effects compiled via fn.toString(). Inserted into checks[]
// arrays preserving original Zod check ordering.

export interface RefineEffectCheckIR {
  kind: "refine_effect";
  /** fn.toString() result, e.g. "v => v.includes('@')" */
  source: string;
  /** Custom error message from .refine(fn, "message") or .refine(fn, { message }) */
  message?: string;
}

/**
 * Inline value rewrite compiled from a zero-capture `.overwrite(fn)` (also backs
 * `.trim()`, `.toLowerCase()`, `.toUpperCase()`). Later checks see the rewritten value.
 */
export interface OverwriteEffectCheckIR {
  kind: "overwrite_effect";
  /** fn.toString() result, e.g. "(input) => input.trim()" */
  source: string;
}

// ─── Per-type check unions ─────────────────────────────────────────────────
// Each schema type carries only the checks its codegen implements, so a codegen
// switch that forgets one fails to compile instead of silently dropping it.

export type StringCheckIR =
  | LengthCheckIR
  | CheckStringFormat
  | CheckIncludes
  | CheckStartsWith
  | CheckEndsWith
  | RefineEffectCheckIR
  | OverwriteEffectCheckIR;

export type NumberCheckIR =
  | CheckGreaterThan
  | CheckLessThan
  | CheckMultipleOf
  | CheckNumberFormat
  | RefineEffectCheckIR;

export type ArrayCheckIR = LengthCheckIR | RefineEffectCheckIR;

// ─── Date Check IR ──────────────────────────────────────────────────────────

export interface CheckDateGreaterThan {
  kind: "date_greater_than";
  value: string;
  timestamp: number;
  inclusive: boolean;
}

export interface CheckDateLessThan {
  kind: "date_less_than";
  value: string;
  timestamp: number;
  inclusive: boolean;
}

export type DateCheckIR = CheckDateGreaterThan | CheckDateLessThan;

// ─── BigInt Check IR ───────────────────────────────────────────────────────

export interface CheckBigIntGreaterThan {
  kind: "bigint_greater_than";
  /** String representation of the BigInt value (e.g. "10") */
  value: string;
  inclusive: boolean;
}

export interface CheckBigIntLessThan {
  kind: "bigint_less_than";
  /** String representation of the BigInt value (e.g. "100") */
  value: string;
  inclusive: boolean;
}

export interface CheckBigIntMultipleOf {
  kind: "bigint_multiple_of";
  /** String representation of the BigInt value (e.g. "3") */
  value: string;
}

export type BigIntCheckIR = CheckBigIntGreaterThan | CheckBigIntLessThan | CheckBigIntMultipleOf;

// ─── Set Check IR ──────────────────────────────────────────────────────────

export interface CheckMinSize {
  kind: "min_size";
  minimum: number;
}

export interface CheckMaxSize {
  kind: "max_size";
  maximum: number;
}

export type SetCheckIR = CheckMinSize | CheckMaxSize;

// ─── File Check IR ────────────────────────────────────────────────────────

export interface CheckMimeType {
  kind: "mime_type";
  mime: string[];
}

export type FileCheckIR = CheckMinSize | CheckMaxSize | CheckMimeType;

// ─── Schema IR: Primitives ─────────────────────────────────────────────────

export interface StringIR {
  type: "string";
  checks: StringCheckIR[];
  coerce?: boolean;
}

export interface NumberIR {
  type: "number";
  checks: NumberCheckIR[];
  coerce?: boolean;
}

export interface BooleanIR {
  type: "boolean";
  coerce?: boolean;
}

export interface BigIntIR {
  type: "bigint";
  checks: BigIntCheckIR[];
  coerce?: boolean;
}

export interface DateIR {
  type: "date";
  checks: DateCheckIR[];
  coerce?: boolean;
}

export interface SymbolIR {
  type: "symbol";
}

export interface NullIR {
  type: "null";
}

export interface UndefinedIR {
  type: "undefined";
}

export interface VoidIR {
  type: "void";
}

export interface NanIR {
  type: "nan";
}

export interface NeverIR {
  type: "never";
}

export interface AnyIR {
  type: "any";
}

export interface UnknownIR {
  type: "unknown";
}

export interface LiteralIR {
  type: "literal";
  values: (string | number | boolean | null)[];
}

export interface EnumIR {
  type: "enum";
  values: string[];
}

// ─── Schema IR: Containers ─────────────────────────────────────────────────

export interface ObjectIR {
  type: "object";
  properties: Record<string, SchemaIR>;
  /**
   * Required keys that must be present in the input even though their schema
   * accepts undefined. Zod >= 4.4 reports an absent one as a "nonoptional" issue.
   */
  presenceKeys?: string[];
  /**
   * Keys that Zod 4.0 writes to the output even when the input lacks them (as
   * undefined unless the schema substitutes a value): all but optional ones.
   */
  absentWrittenKeys?: string[];
  /**
   * Policy for keys outside `properties`, mirroring Zod's `def.catchall`:
   * absent strips them (z.object), `never` rejects them (z.strictObject),
   * `unknown` keeps them (z.looseObject), any other schema validates them.
   */
  catchall?: SchemaIR;
  /** Object-level refine effects from z.object({...}).refine(fn) */
  checks?: RefineEffectCheckIR[];
}

export interface ArrayIR {
  type: "array";
  element: SchemaIR;
  checks: ArrayCheckIR[];
}

export interface TupleIR {
  type: "tuple";
  items: SchemaIR[];
  rest: SchemaIR | null;
  /** How Zod treats missing trailing items; absent means every item is required (Zod >= 4.4 rules). */
  absence?: TupleAbsenceIR;
}

/**
 * Zod's rules for a tuple input shorter than its items, computed from each
 * item's optin/optout at extraction because they changed in Zod 4.4.
 */
export type TupleAbsenceIR =
  | {
      /** Zod >= 4.4. */
      mode: "current";
      /** Shorter inputs fail with too_small (minimum: optinStart). */
      optinStart: number;
      /** From here on an absent item may end the output instead of filling it. */
      optoutStart: number;
      /** Per item: optin is "optional" (Zod >= 4.5), so an absent one past optoutStart ends the output. */
      skipAbsent: boolean[];
      /** Per item: optout is "optional", so a trailing absent undefined is dropped. */
      trimUndefined: boolean[];
    }
  | {
      /** Zod < 4.4. */
      mode: "legacy";
      /** Items from here on are skipped when absent; shorter inputs by more than one fail. */
      optStart: number;
      /** Whether too_big carries inclusive: true (Zod 4.3). */
      tooBigInclusive: boolean;
    };

export interface RecordIR {
  type: "record";
  keyType: SchemaIR;
  valueType: SchemaIR;
}

export interface SetIR {
  type: "set";
  valueType: SchemaIR;
  checks?: SetCheckIR[];
}

export interface MapIR {
  type: "map";
  keyType: SchemaIR;
  valueType: SchemaIR;
}

export interface FileIR {
  type: "file";
  checks?: FileCheckIR[];
}

// ─── Schema IR: Unions & Intersections ─────────────────────────────────────

export interface UnionIR {
  type: "union";
  options: SchemaIR[];
}

export interface DiscriminatedUnionIR {
  type: "discriminatedUnion";
  discriminator: string;
  options: SchemaIR[];
  mapping: Record<string, number>;
}

export interface IntersectionIR {
  type: "intersection";
  left: SchemaIR;
  right: SchemaIR;
}

// ─── Schema IR: Modifiers ──────────────────────────────────────────────────

export interface OptionalIR {
  type: "optional";
  inner: SchemaIR;
}

export interface NullableIR {
  type: "nullable";
  inner: SchemaIR;
}

export interface ReadonlyIR {
  type: "readonly";
  inner: SchemaIR;
}

export interface DefaultIR {
  type: "default";
  inner: SchemaIR;
  refIndex: number;
}

export interface PipeIR {
  type: "pipe";
  in: SchemaIR;
  out: SchemaIR;
}

// ─── Schema IR: Effects ───────────────────────────────────────────────────

export interface TransformEffectIR {
  type: "effect";
  effectKind: "transform";
  /** fn.toString() result, e.g. "v => v.toLowerCase()" */
  source: string;
  /** The input schema to validate before applying the transform */
  inner: SchemaIR;
}

// ─── Schema IR: Special ────────────────────────────────────────────────────

export interface FallbackIR {
  type: "fallback";
  reason: "transform" | "refine" | "superRefine" | "custom" | "lazy" | "unsupported";
  /** Index into the __rf[] fallback schemas array. Present when partial fallback is used. */
  refIndex?: number;
}

export interface TemplateLiteralIR {
  type: "templateLiteral";
  pattern: string;
}

export interface CatchIR {
  type: "catch";
  inner: SchemaIR;
  defaultValue: unknown;
}

export interface RecursiveRefIR {
  type: "recursiveRef";
}

export interface SchemaRefIR {
  type: "ref";
  /** Shared helper identifier (e.g. "0", invoking __v_0 / __f_0). */
  id: string;
  /** Whether the referenced helper may return a mutated/rebuilt value. */
  mutates: boolean;
  /** Whether the referenced schema may accept undefined. Defaults to true when omitted. */
  acceptsUndefined?: boolean;
}

export interface StringBoolIR {
  type: "stringBool";
  truthy: string[];
  falsy: string[];
  caseSensitive: boolean;
}

// ─── Schema IR Union ───────────────────────────────────────────────────────

export type SchemaIR =
  // Primitives
  | StringIR
  | NumberIR
  | BooleanIR
  | BigIntIR
  | DateIR
  | SymbolIR
  | NullIR
  | UndefinedIR
  | VoidIR
  | NanIR
  | NeverIR
  | AnyIR
  | UnknownIR
  | LiteralIR
  | EnumIR
  // Containers
  | ObjectIR
  | ArrayIR
  | TupleIR
  | RecordIR
  | SetIR
  | MapIR
  | FileIR
  // Unions & Intersections
  | UnionIR
  | DiscriminatedUnionIR
  | IntersectionIR
  // Modifiers
  | OptionalIR
  | NullableIR
  | ReadonlyIR
  | DefaultIR
  | PipeIR
  // Effects
  | TransformEffectIR
  // Special
  | TemplateLiteralIR
  | CatchIR
  | FallbackIR
  | RecursiveRefIR
  | SchemaRefIR
  | StringBoolIR;

// ─── Compiled Schema Interface ──────────────────────────────────────────────

export interface SafeParseSuccess<T> {
  success: true;
  data: T;
}

export interface SafeParseError {
  success: false;
  error: ZodErrorLike;
}

export type SafeParseResult<T> = SafeParseSuccess<T> | SafeParseError;

export interface ZodIssueLike {
  code: string;
  path: (string | number)[];
  message: string;

  [key: string]: unknown;
}

export interface ZodErrorLike {
  issues: ZodIssueLike[];
}

/**
 * How a schema was exported. A compile() wrapper holds its Zod schema at
 * `.schema`; a plain Zod export (autoDiscover) is the schema itself.
 */
export type SchemaExportKind = "compiled" | "plain";

export interface DiscoveredSchema {
  exportName: string;
  schema: unknown;
  exportKind: SchemaExportKind;
}

export interface CompiledSchema<T> {
  parse(input: unknown): T;
  parseAsync(input: unknown): Promise<T>;
  safeParse(input: unknown): SafeParseResult<T>;
  safeParseAsync(input: unknown): Promise<SafeParseResult<T>>;
}

/** Any check of any schema type (for type-agnostic helpers such as cost sorting). */
export type AnyCheckIR =
  | StringCheckIR
  | NumberCheckIR
  | ArrayCheckIR
  | BigIntCheckIR
  | DateCheckIR
  | SetCheckIR
  | FileCheckIR;
