import {compile} from "./model.js";
import {providers, endpoint, verify, runTask} from "./client.js";
import {readFile, maxText} from "./files.js";

const $ = id => document.getElementById(id);
const narrow = matchMedia("(max-width:760px)");
let config, task, testing, database, current, selected, tab = "trace";
let chats = [], projects = [], project = "", attachments = [], reading = false;

const icons = {
  side:"M3 4h18v16H3z M9 4v16", panel:"M3 4h18v16H3z M15 4v16",
  edit:"M13 4H4v16h16v-9 M10 14l1-4 8-8 3 3-8 8z",
  folder:"M2 6h7l2 2h11v12H2z M12 11v6 M9 14h6",
  settings:"M2 7h4m5 0h11M2 17h11m5 0h4 M11 7a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0 M18 17a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0",
  close:"M6 6l12 12M18 6L6 18", up:"M12 20V4M5 11l7-7 7 7",
  stop:"M6 6h12v12H6z", plus:"M12 4v16M4 12h16",
  trash:"M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7"
};
function icon(button, key) {
  button.querySelector("svg")?.remove();
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI,"path");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d",icons[key]);
  path.setAttribute("fill",key === "stop" ? "currentColor" : "none");
  path.setAttribute("stroke","currentColor");
  path.setAttribute("stroke-linecap","round");
  path.setAttribute("stroke-linejoin","round");
  path.setAttribute("stroke-width","1.7");
  svg.append(path);
  button.prepend(svg);
}
for (const button of document.querySelectorAll("[data-icon]")) icon(button,button.dataset.icon);

function add(parent, tag, text = "", style = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = style;
  parent.append(el);
  return el;
}
function button(parent, label, action, symbol) {
  const el = add(parent,"button",symbol ? "" : label,symbol ? "icon" : "");
  el.title = label;
  el.setAttribute("aria-label",label);
  if (symbol) icon(el,symbol);
  el.onclick = action;
  return el;
}
function notify(message = "") { $("notice").textContent = message; }

function storage(store, op, arg) {
  if (!database) return Promise.resolve([]);
  return new Promise((resolve,reject) => {
    const tx = database.transaction(store, op === "getAll" ? "readonly" : "readwrite");
    const req = tx.objectStore(store)[op](arg);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
function persist(store, op, arg) {
  storage(store,op,arg).catch(() => {
    $("hint").textContent = "本次保存失败，请检查浏览器存储空间。";
  });
}
async function restore() {
  try {
    database = await new Promise((resolve,reject) => {
      const req = indexedDB.open("kj-or-workspace",1);
      req.onupgradeneeded = () => {
        for (const name of ["projects","chats"]) req.result.createObjectStore(name,{keyPath:"id"});
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    [projects,chats] = await Promise.all(["projects","chats"].map(name => storage(name,"getAll")));
    chats.sort((a,b) => b.updated - a.updated);
    for (const chat of chats) {
      for (const turn of chat.turns) {
        if (turn.pending) {
          turn.pending = false;
          turn.warning = "上次请求中断，请重新发送。";
          for (const s of turn.steps) if (s.state === "running") s.state = "stopped";
        }
      }
    }
  } catch {
    $("hint").textContent = "浏览器存储不可用，当前会话仅在此页保留。";
  }
  project = chats[0]?.project ?? "";
  openChat(chats[0]);
}
function saveChat() {
  current.updated = Date.now();
  chats = [current,...chats.filter(c => c.id !== current.id)];
  persist("chats","put",current);
}

function setSide(open) {
  $("side").hidden = !open;
  $("open-side").hidden = open;
}
$("open-side").onclick = () => setSide(true);
$("close-side").onclick = () => setSide(false);
narrow.onchange = () => setSide(!narrow.matches);
setSide(!narrow.matches);

function navigation() {
  $("projects").replaceChildren();
  $("history").replaceChildren();
  const row = (el, entry, active, pick) => {
    const div = add($(el),"div","","nav-item" + (active ? " active" : ""));
    button(div,entry.name,pick);
    return div;
  };
  for (const group of [{id:"",name:"未分组"}, ...projects]) {
    const item = row("projects",group,project === group.id,() => {
      if (busy()) return;
      project = group.id;
      openChat(chats.find(chat => chat.project === project));
    });
    if (group.id) button(item,"重命名项目",() => naming(group,"projects"),"edit");
  }
  for (const chat of chats.filter(c => c.project === project)) {
    const item = row("history",chat,current?.id === chat.id,() => openChat(chat));
    button(item,"重命名对话",() => naming(chat,"chats"),"edit");
    button(item,"删除对话",() => {
      if (busy()) return;
      $("removal").returnValue = "";
      $("removal").onclose = () => {
        if ($("removal").returnValue !== "remove") return;
        chats = chats.filter(c => c !== chat);
        persist("chats","delete",chat.id);
        if (current === chat) openChat(chats.find(c => c.project === project));
        else navigation();
      };
      $("removal").showModal();
    },"trash");
  }
  $("title").textContent = current?.name || "OR agent for Keji‘s group";
  $("where").textContent = projects.find(p => p.id === project)?.name || "";
}
function busy() {
  if (!task && !reading) return false;
  notify("请等待当前任务结束，或先停止运行。");
  return true;
}
function naming(entry,store) {
  if (busy()) return;
  $("name").value = entry?.name || "";
  $("name-title").textContent = !entry ? "新建项目" : store === "projects" ? "重命名项目" : "重命名对话";
  $("name-form").onsubmit = event => {
    event.preventDefault();
    const name = $("name").value.trim();
    if (!name) return;
    const record = entry || {id:crypto.randomUUID()};
    record.name = name;
    persist(store,"put",record);
    if (!entry) {
      projects.push(record);
      project = record.id;
      openChat();
    } else navigation();
    $("naming").close();
  };
  $("naming").showModal();
  $("name").select();
}
$("new-project").onclick = () => naming(null,"projects");
$("cancel-name").onclick = () => $("naming").close();
$("new-chat").onclick = () => openChat();

function openChat(chat) {
  if (busy()) return;
  current = chat;
  selected = chat?.turns.at(-1);
  $("question").value = "";
  $("question").style.height = "";
  attachments = [];
  fileList();
  notify();
  navigation();
  renderMessages();
  progress();
  if (narrow.matches) setSide(false);
  $("inspector").hidden = true;
  $("question").focus();
}
function renderMessages() {
  const messages = $("messages");
  messages.replaceChildren();
  $("greeting").hidden = Boolean(current);
  document.querySelector("main").classList.toggle("empty",!current);
  for (const turn of current?.turns || []) {
    const user = add(messages,"article","","message user");
    for (const f of turn.files) add(user,"div",f.name + " · " + f.text.length + " 字","file");
    add(user,"div",turn.question,"text");
    const answer = add(messages,"article","","message");
    const author = add(answer,"div","","author");
    add(author,"span","Kj","logo");
    add(author,"span","OR agent");
    if (turn.answer) add(answer,"div",turn.answer,"text");
    if (turn.warning) add(answer,"p",turn.warning,"error");
    if (turn.pending) add(answer,"div","处理中…","live");
    const tools = add(answer,"div","","reply-tools");
    button(tools,"执行轨迹",() => inspect("trace",turn));
    if (turn.model) button(tools,"数学模型",() => inspect("model",turn));
    if (turn.solution) button(tools,"求解结果",() => inspect("result",turn));
    if (!turn.pending && turn === current.turns.at(-1) && turn.warning)
      button(tools,"重新编辑",() => {
        if (busy()) return;
        $("question").value = turn.question;
        attachments = [...turn.files];
        fileList();
        $("question").focus();
      });
  }
  $("scroll").scrollTop = $("scroll").scrollHeight;
}

function inspect(name, turn = selected) {
  selected = turn;
  tab = name;
  $("inspector").hidden = false;
  $("activity").setAttribute("aria-expanded","true");
  details();
}
function togglePanel() {
  if ($("inspector").hidden) inspect("trace");
  else {
    $("inspector").hidden = true;
    $("activity").setAttribute("aria-expanded","false");
  }
}
$("close-result").onclick = $("toggle-result").onclick = togglePanel;
$("activity").onclick = () => inspect("trace",current?.turns.at(-1));
for (const t of document.querySelectorAll("[data-tab]")) t.onclick = () => inspect(t.dataset.tab);
function download(value, lp = false) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lp ? value : JSON.stringify(value,null,2)],{type:lp ? "text/plain" : "application/json"}));
  link.download = lp ? "Kj-OR.lp" : "Kj-OR.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),1000);
}
function details() {
  if ($("inspector").hidden) return;
  for (const t of document.querySelectorAll("[data-tab]")) t.classList.toggle("current",tab === t.dataset.tab);
  const area = $("details");
  area.replaceChildren();
  if (!selected) return add(area,"p","发送问题后，可在这里查看任务详情。");
  const {model, solution, steps, audit} = selected;
  if (tab === "trace") {
    const status = {running:"运行中",done:"完成",failed:"失败",stopped:"已停止"};
    for (const s of steps) {
      const item = add(area,"div","","step " + s.state);
      add(item,"b",s.name);
      add(item,"small",(s.role === "agent" ? "子 Agent" : "工具") + " · " + status[s.state] +
        (s.ms === undefined ? "" : " · " + (s.ms/1000).toFixed(1) + " 秒"));
    }
    if (audit) {
      add(area,"h3","建模审查");
      add(area,"p",audit);
    }
  } else if (tab === "model") {
    if (!model) return add(area,"p","本轮暂无数学模型。");
    button(area,"导出模型 JSON",() => download(model));
    if (solution) {
      button(area,"导出 LP 文件",() => download(compile(model),true));
      add(area,"p","LP 中的 v0、v1 等按下方变量顺序编号，r0、r1 等按约束顺序编号。");
    }
    add(area,"pre",JSON.stringify(model,null,2));
  } else {
    if (!solution) return add(area,"p","本轮暂无求解结果。");
    add(area,"b","HiGHS · " + solution.status);
    if (solution.objective !== undefined) {
      add(area,"div",String(solution.objective),"metric");
      add(area,"p",solution.failures.length ? "未通过：" + solution.failures.join("、") : "变量、约束与目标值数值复核通过。");
      const table = add(area,"table");
      for (const variable of model.variables) {
        const row = table.insertRow();
        row.insertCell().textContent = variable.label || variable.id;
        row.insertCell().textContent = solution.values[variable.id];
      }
    }
    if (audit) add(area,"p",audit);
    button(area,"导出结果 JSON",() => download({model,solution,audit}));
  }
}

function progress() {
  const active = (current?.turns.at(-1)?.steps || []).filter(s => s.state === "running");
  const count = active.filter(s => s.role === "agent").length;
  $("active-count").textContent = count + " 个子 Agent 运行中";
  $("activity").classList.toggle("busy",active.length > 0);
  const live = document.querySelector(".live");
  if (live) live.textContent = active.map(s => s.name).join(" · ") || "正在整理结果…";
  details();
}
function updateSend() {
  $("send").disabled = !task && (reading || (!attachments.length && !$("question").value.trim()));
  $("attach").disabled = Boolean(task || reading);
  $("send").title = task ? "停止" : "发送";
  $("send").setAttribute("aria-label",$("send").title);
  icon($("send"),task ? "stop" : "up");
}
function fileList() {
  $("attachments").replaceChildren();
  for (const f of attachments) {
    const chip = add($("attachments"),"div",f.name + " · " + f.text.length + " 字 " + f.note,"file");
    button(chip,"移除文件",() => {
      attachments = attachments.filter(item => item !== f);
      fileList();
    },"close");
  }
  updateSend();
}
async function importFiles(list) {
  if (busy() || !config) return;
  reading = true;
  updateSend();
  const errors = [];
  for (const file of list) {
    notify("正在读取 " + file.name);
    try {
      if (attachments.length >= 8) throw Error("一次最多添加 8 个文件。");
      const item = await readFile(file);
      if (attachments.reduce((n,f) => n + f.text.length, item.text.length) > maxText)
        throw Error("附件正文合计超过 6 万字，请分批发送。");
      attachments.push(item);
    } catch (error) { errors.push(file.name + " · " + error.message); }
  }
  reading = false;
  notify(errors.join("  "));
  fileList();
}
$("attach").onclick = () => $("files").click();
$("files").onchange = () => {
  importFiles([...$("files").files]);
  $("files").value = "";
};
window.ondragover = event => {
  event.preventDefault();
  if (config && !task && event.dataTransfer.types.includes("Files")) $("drop").hidden = false;
};
window.ondragleave = event => { if (!event.relatedTarget) $("drop").hidden = true; };
window.ondrop = event => {
  event.preventDefault();
  $("drop").hidden = true;
  if (event.dataTransfer.files.length) importFiles([...event.dataTransfer.files]);
};
$("question").oninput = () => {
  $("question").style.height = "auto";
  $("question").style.height = $("question").scrollHeight + "px";
  updateSend();
};
$("question").onkeydown = event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    if (!task) $("send").click();
  }
};
$("send").onclick = async () => {
  if (task) return task.abort();
  if (!config) return showConnect();
  const question = $("question").value.trim() || "请分析附件中的问题并给出解答。";
  if ([question,...attachments.map(f => f.text),...attachments.map(f => f.name)].some(s => s.includes(config.key)))
    return notify("输入内容包含当前密钥，请移除后再发送。");
  if (!current) current = {id:crypto.randomUUID(),project,name:($("question").value.trim() || attachments[0]?.name || "新对话").slice(0,32),turns:[]};
  const turn = {question, files:attachments, steps:[],pending:true};
  current.turns.push(turn);
  selected = turn;
  task = new AbortController();
  saveChat();
  $("question").value = "";
  $("question").style.height = "";
  attachments = [];
  fileList();
  navigation();
  renderMessages();
  notify();
  if (innerWidth > 1040) inspect("trace",turn);
  try {
    await runTask(config,current.turns,turn,progress,task.signal);
  } catch (error) {
    turn.warning = task.signal.aborted ? "任务已停止。" : error.message.replaceAll(config.key, "[已隐藏]");
  } finally {
    turn.pending = false;
    task = null;
    saveChat();
    updateSend();
    renderMessages();
    if (selected === turn && turn.solution && !$("inspector").hidden) tab = "result";
    progress();
  }
};

function sourceChanged() {
  const source = $("provider").value;
  const [url,model] = providers[source];
  $("url-label").hidden = Boolean(url);
  $("campus").hidden = source !== "tongji";
  $("endpoint").required = !url;
  $("endpoint").value = url;
  $("model").value = model;
  $("secret").value = "";
  $("feedback").hidden = true;
  showTarget();
}
function showTarget() {
  try { $("target").textContent = "请求将直达 " + new URL(endpoint($("endpoint").value)).host; }
  catch { $("target").textContent = "请填写供应商给出的 HTTPS 接口地址。"; }
}
$("provider").onchange = sourceChanged;
$("endpoint").oninput = () => {
  $("secret").value = "";
  showTarget();
};
function showConnect() {
  if (busy()) return;
  $("secret").value = "";
  $("feedback").hidden = true;
  $("disconnect").hidden = $("dismiss").hidden = !config;
  if (config) {
    $("provider").value = config.provider;
    sourceChanged();
    $("model").value = config.model;
    $("endpoint").value = config.base;
    showTarget();
  }
  $("connect").showModal();
  if ($("url-label").hidden) $("secret").focus();
}
$("settings").onclick = $("model-button").onclick = showConnect;
$("dismiss").onclick = () => $("connect").close();
$("connect").oncancel = event => {
  if (testing) { testing.abort(); event.preventDefault(); }
  else if (!config) event.preventDefault();
};
$("connect").onclose = () => { $("secret").value = ""; };
$("disconnect").onclick = () => {
  config = null;
  $("model-button").textContent = "连接模型";
  $("provider").value = "deepseek";
  sourceChanged();
  $("disconnect").hidden = $("dismiss").hidden = true;
};
$("connect-form").onsubmit = async event => {
  event.preventDefault();
  if (testing) return testing.abort();
  $("feedback").hidden = true;
  const controls = [...$("connect-form").elements].filter(el => el !== $("verify"));
  try {
    const candidate = {
      provider: $("provider").value, model: $("model").value.trim(),
      base:$("endpoint").value.trim(), url:endpoint($("endpoint").value), key:$("secret").value.trim()
    };
    if (!candidate.model || !candidate.key || candidate.model.includes(candidate.key))
      throw Error("请检查模型名和 API Key。");
    testing = new AbortController();
    controls.forEach(el => el.disabled = true);
    $("verify").textContent = "正在验证 · 点击取消";
    await verify(candidate, testing.signal);
    config = candidate;
    $("model-button").textContent = config.model + " ⌄";
    $("secret").value = "";
    $("connect").close();
    $("question").focus();
  } catch (error) {
    $("feedback").hidden = false;
    $("feedback").textContent = testing?.signal.aborted ? "已取消验证。" : error.message;
  } finally {
    testing = null;
    controls.forEach(el => el.disabled = false);
    $("verify").textContent = "验证并进入工作台";
  }
};
if (location.hostname === "kj-or.example") {
  document.querySelectorAll(".installer").forEach(el => el.remove());
  document.querySelector(".privacy").textContent = "记录仅保存在本机桌面端";
}
sourceChanged();
showConnect();
await restore();
