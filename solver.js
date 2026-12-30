import loadHighs from "./vendor/highs/build/highs.mjs";

import {compile} from "./model.js";

function check(model, values, objective) {
  const failures = [];
  const sum = terms => Object.entries(terms).reduce((total,[id,n]) => total + n * values[id], 0);
  const tol = 1e-6;
  for (const {id,type,lb,ub} of model.variables) {
    const x = values[id];
    if (!Number.isFinite(x) || (type !== "C" && Math.abs(Math.round(x)-x) > tol) ||
        (type === "B" && (x < -tol || x > 1+tol)) ||
        (lb !== null && x < lb-tol) || (ub !== null && x > ub+tol)) failures.push(id);
  }
  for (const [i, row] of model.constraints.entries()) {
    const residual = sum(row.terms) - row.rhs;
    if ((row.op !== ">=" && residual > tol) || (row.op !== "<=" && residual < -tol))
      failures.push(row.name || "约束 " + (i+1));
  }
  if (Math.abs(sum(model.objective) + (model.offset ?? 0) - objective) > tol) failures.push("目标值");
  return failures;
}

self.onmessage = async ({data: model}) => {
  try {
    const lp = compile(model);
    const highs = await loadHighs();
    self.postMessage({ready:true});
    const output = highs.solve(lp, {output_flag:false, time_limit:20, mip_rel_gap:0});
    const result = {status:output.Status};
    if (output.Status === "Optimal") {
      result.values = Object.fromEntries(model.variables.map(({id}, i) => [id, output.Columns["v"+i]?.Primal]));
      result.objective = output.ObjectiveValue;
      result.failures = check(model, result.values, result.objective);
    }
    self.postMessage({result});
  } catch (error) {
    self.postMessage({error: error.message || "求解失败，请核对数学模型。"});
  }
};
