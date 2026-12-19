import type { SchemaRefIR } from "../../types.js";
import type { FastGen, SlowGen } from "../context.js";

export function slowRef(ir: SchemaRefIR, g: SlowGen): string {
  const call = `__v_${ir.id}(${g.input},${g.path},${g.issues})`;
  return ir.mutates ? `${g.output}=${call};\n` : `${call};\n`;
}

export function fastRef(ir: SchemaRefIR, g: FastGen): string | null {
  const resolver = g.ctx.sharedFast;
  if (!resolver?.canFast(ir.id)) return null;
  resolver.recordRef(ir.id);
  return `__f_${ir.id}(${g.input})`;
}
