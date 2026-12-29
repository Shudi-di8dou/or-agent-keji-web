"use strict";

const byId = (id) => document.getElementById(id);
const demands = { A: 2, B: 2, C: 3, D: 3 };
const distances = { "0A": 1, "0B": 2, "0C": 2, "0D": 3, AB: 1, AC: 3, AD: 4, BC: 4, BD: 5, CD: 1 };
const caseGroups = [
  [["A", "B"], ["C", "D"]],
  [["A", "C"], ["B", "D"]],
  [["A", "D"], ["B", "C"]]
];

function getRoute(customers) {
  const stops = ["0", ...customers, "0"];
  const distance = stops.slice(1).reduce((sum, stop, index) => {
    const edge = [stops[index], stop].sort().join("");
    return sum + distances[edge];
  }, 0);
  const load = customers.reduce((sum, name) => sum + demands[name], 0);
  return { customers, stops, distance, load };
}

function evaluatePlan(groups) {
  const routes = groups.map(getRoute);
  const distance = routes.reduce((sum, route) => sum + route.distance, 0);
  const fixedCost = routes.length * 20;
  const distanceCost = distance * 2;
  return { routes, distance, fixedCost, distanceCost, total: fixedCost + distanceCost };
}

function activateTab(tabs, button, panelKey) {
  for (const tab of tabs) {
    const selected = tab === button;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    byId(tab.dataset[panelKey]).hidden = !selected;
  }
}

function setupTabs(selector, panelKey) {
  const tabs = Array.from(document.querySelectorAll(selector));
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => activateTab(tabs, tab, panelKey));
    tab.addEventListener("keydown", (event) => {
      const offsets = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - index - 1 };
      if (!(event.key in offsets)) return;
      event.preventDefault();
      const target = tabs[(index + offsets[event.key] + tabs.length) % tabs.length];
      target.click();
      target.focus();
    });
  }
}

function appendText(parent, tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
}

function showTrace(best, plans) {
  const trace = byId("trace-steps");
  trace.replaceChildren();
  const steps = [
    ["读取案例数据", "读入四个小区的需求、道路里程、车辆容量和费用。"],
    ["枚举可行分组", "总需求为 10 件，至少使用两辆车。任意三个小区的需求都超过 6 件，因此每辆车恰好服务两个小区。"],
    ["计算并比较费用", "比较 " + plans.length + " 种分组。每种分组按最短往返里程计算费用，最低为 " + best.total + " 元。"],
    ["复核配送方案", "核对客户是否覆盖、每车载量、路线是否回站，以及费用加总。"]
  ];
  for (const [title, detail] of steps) {
    const item = document.createElement("li");
    appendText(item, "b", title);
    appendText(item, "span", detail);
    trace.append(item);
  }
}

function showChecks(best) {
  const customers = best.routes.flatMap((route) => route.customers);
  const checks = [
    [customers.length === 4 && new Set(customers).size === 4, "四个小区均恰好服务一次"],
    [best.routes.length === 2 && best.routes.every((route) => route.load <= 6), "车辆数量和装载量满足上限"],
    [best.routes.every((route) => route.stops[0] === "0" && route.stops.at(-1) === "0"), "每辆车从配送站出发并返回"],
    [best.total === best.fixedCost + best.distance * 2, "启用费与行驶费加总正确"]
  ];
  const list = byId("constraint-checks");
  list.replaceChildren();
  for (const [passed, label] of checks) {
    appendText(list, "li", (passed ? "通过 · " : "未通过 · ") + label);
  }
}

function renderSolution() {
  const plans = caseGroups.map(evaluatePlan).sort((a, b) => a.total - b.total);
  const best = plans[0];
  byId("total").textContent = best.total;
  byId("fixed-cost").textContent = best.fixedCost + " 元";
  byId("distance-cost").textContent = best.distanceCost + " 元";
  byId("distance-total").textContent = best.distance + " km";
  byId("summary").textContent = "最小总费用为 " + best.total + " 元。建议将 A、B 交给同一辆车，C、D 交给另一辆车，两条路线合计 " + best.distance + " 千米。";
  const routes = byId("result-routes");
  routes.replaceChildren();
  for (const route of best.routes) {
    const item = appendText(routes, "li", route.stops.join(" → "));
    appendText(item, "span", "装载 " + route.load + " 件 · " + route.distance + " km");
  }
  const table = byId("plan-rows");
  table.replaceChildren();
  for (const [index, plan] of plans.entries()) {
    const row = table.insertRow();
    if (index === 0) row.className = "best";
    row.insertCell().textContent = plan.routes.map((route) => route.customers.join("、")).join(" / ");
    row.insertCell().textContent = plan.total + " 元";
  }
  showTrace(best, plans);
  showChecks(best);
  byId("response").hidden = false;
  byId("empty-result").hidden = true;
  byId("run-status").textContent = "示例已求解";
  byId("output-tab").click();
}

function openSample() {
  byId("task-title").textContent = "末端配送";
  byId("conversation").hidden = false;
  byId("empty-task").hidden = true;
  byId("trace-tab").disabled = false;
  byId("sample").classList.add("selected");
  byId("sample").setAttribute("aria-current", "true");
  byId("composer-hint").textContent = "重新计算路线并查看完整轨迹";
  byId("task-tab").click();
  renderSolution();
}

function newTask() {
  byId("task-tab").click();
  byId("task-title").textContent = "新建会话";
  byId("conversation").hidden = true;
  byId("empty-task").hidden = false;
  byId("trace-tab").disabled = true;
  byId("sample").classList.remove("selected");
  byId("sample").removeAttribute("aria-current");
  byId("composer-hint").textContent = "选择内置任务开始体验";
  byId("empty-result").hidden = false;
  byId("run-status").textContent = "等待示例";
  for (const tab of document.querySelectorAll("[data-result]")) {
    tab.disabled = true;
    byId(tab.dataset.result).hidden = true;
  }
}

function setInspector(open) {
  byId("inspector").hidden = !open;
  document.querySelector(".shell").classList.toggle("hide-inspector", !open);
  byId("panel-toggle").setAttribute("aria-expanded", String(open));
}

setupTabs("[data-work]", "work");
setupTabs("[data-result]", "result");
function selectSample() {
  for (const tab of document.querySelectorAll("[data-result]")) tab.disabled = false;
  openSample();
}

for (const id of ["sample", "load-sample", "run"]) byId(id).addEventListener("click", selectSample);
byId("new-task").addEventListener("click", newTask);
byId("panel-toggle").addEventListener("click", () => setInspector(byId("inspector").hidden));
byId("view-trace").addEventListener("click", () => {
  byId("trace-tab").click();
  byId("trace-tab").focus();
});
byId("view-check").addEventListener("click", () => {
  setInspector(true);
  byId("check-tab").click();
  byId("check-tab").focus();
});
selectSample();
