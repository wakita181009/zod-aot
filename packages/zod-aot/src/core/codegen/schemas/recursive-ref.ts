import type { RecursiveRefIR } from "../../types.js";
import type { FastGen, SlowGen } from "../context.js";
import { emit } from "../emit.js";

export function slowRecursiveRef(_ir: RecursiveRefIR, g: SlowGen): string {
  const n = g.ctx.counter++;
  const rVar = `__rec_r${n}`;
  const iVar = `__rec_i${n}`;
  const jVar = `__rec_j${n}`;
  const pushExpr =
    g.path === "[]"
      ? `${g.issues}.push(${iVar}[${jVar}]);`
      : `${g.issues}.push(__pfx(${iVar}[${jVar}],${g.path}));`;
  if (g.path !== "[]" && g.ctx.mode === "lean") {
    g.ctx.usedHelpers.add("__pfx");
  }
  return `${emit`
    var ${rVar}=${g.ctx.fnName}(${g.input});
    if(!${rVar}.success){
      var ${iVar}=${rVar}.error.issues;
      for(var ${jVar}=0;${jVar}<${iVar}.length;${jVar}++){
        ${pushExpr}
      }
    }else{
      ${g.output}=${rVar}.data;
    }
  `}\n`;
}

export function fastRecursiveRef(_ir: RecursiveRefIR, _g: FastGen): string | null {
  // recursiveRef needs auxiliary function generation — ineligible for now
  return null;
}
