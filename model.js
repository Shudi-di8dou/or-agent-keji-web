const valid = n => Number.isFinite(n) && Math.abs(n) <= 1e12;
function ensure(condition, description) {
  if (!condition) throw Error(description);
}

export function compile(model) {
  const {variables, constraints, sense, objective, offset = 0} = model;
  ensure(["min","max"].includes(sense) && valid(offset), "目标方向或常数项错误");
  ensure(Array.isArray(variables) && variables.length > 0 && variables.length <= 500, "变量数量须在 1 至 500 之间");
  ensure(Array.isArray(constraints) && constraints.length <= 1500, "约束超过 1500 条或格式错误");
  const index = new Map();
  const bounds = [], integers = [];
  variables.forEach(({id, type, lb, ub}, i) => {
    ensure(typeof id === "string" && id.length && !index.has(id), "变量名为空或重复");
    ensure(["C","I","B"].includes(type), "变量类型错误");
    ensure((lb === null || valid(lb)) && (ub === null || valid(ub)), "变量上下界缺失或不合法");
    const name = "v" + i;
    index.set(id, name);
    const lower = type === "B" ? Math.max(lb ?? 0, 0) : lb;
    const upper = type === "B" ? Math.min(ub ?? 1, 1) : ub;
    ensure(lower === null || upper === null || lower <= upper, "变量上下界冲突");
    bounds.push(lower === null && upper === null ? name + " free" :
      (lower ?? "-inf") + " <= " + name + (upper === null ? "" : " <= " + upper));
    if (type !== "C") integers.push(name);
  });
  function expression(terms) {
    ensure(terms && typeof terms === "object" && !Array.isArray(terms), "线性系数格式错误");
    return Object.entries(terms).map(([id, coef]) => {
      ensure(index.has(id) && valid(coef), "系数不合法或变量未定义");
      return (coef < 0 ? "- " : "+ ") + Math.abs(coef) + " " + index.get(id);
    }).join(" ") || "0 v0";
  }
  // A fixed variable preserves objective offsets across LP readers.
  const constant = offset ? (offset > 0 ? " + " : " - ") + Math.abs(offset) + " fixed_one" : "";
  if (offset) bounds.push("fixed_one = 1");
  const lines = [sense === "max" ? "Maximize" : "Minimize", " obj: " + expression(objective) + constant, "Subject To"];
  constraints.forEach(({terms, op, rhs}, i) => {
    ensure(["<=",">=","="].includes(op) && valid(rhs), "约束符号或右端项错误");
    lines.push(" r" + i + ": " + expression(terms) + " " + op + " " + rhs);
  });
  lines.push("Bounds", ...bounds);
  if (integers.length) lines.push("Generals", integers.join(" "));
  return [...lines, "End"].join("\n");
}
