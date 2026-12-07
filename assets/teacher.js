/* 初三三班 · 学习空间 —— 老师端 */
(function () {
"use strict";
var A = window.App, $ = A.$, esc = A.esc, icon = A.icon;
var T = { vault: null, roster: [], aliases: {}, overview: null, exams: [], feed: [], honor: [], weekIdx: 0, draft: null, post: null, busy: false };
var CLASS_KEY = function () { return A.b64ToBytes(T.vault.classKey); };
var ADMIN_KEY = function () { return A.b64ToBytes(T.vault.adminKey); };

/* ================= 仓库读写（GitHub API / 本地预览） ================= */
var LOCAL = function () { return T.vault.repo === "__local__"; };
function api(path, opt) {
  opt = opt || {};
  var h = { Authorization: "Bearer " + T.vault.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (opt.raw) h.Accept = "application/vnd.github.raw+json";
  if (opt.body) h["Content-Type"] = "application/json";
  return fetch("https://api.github.com/repos/" + T.vault.repo + path, { method: opt.method || "GET", headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: "no-store" });
}
async function readFile(path) {
  if (LOCAL()) {
    var r0 = await fetch("/__dev/read?path=" + encodeURIComponent(path) + "&t=" + Date.now());
    return r0.status === 404 ? null : r0.json();
  }
  var r = await api("/contents/" + path + "?ref=main&t=" + Date.now(), { raw: true });
  if (r.status === 404) return null;
  if (r.status === 401 || r.status === 403) throw new Error("auth");
  if (!r.ok) throw new Error("net");
  return JSON.parse(await r.text());
}
async function okJSON(r) { if (!r.ok) { var t = await r.text(); var e = new Error("gh " + r.status + " " + t.slice(0, 160)); e.status = r.status; throw e; } return r.json(); }
/* changes: [{path, text} | {path, bytes} | {path, del:true}] */
async function commit(changes, msg, onStep) {
  if (LOCAL()) {
    var body = changes.map(function (c) { return c.del ? { path: c.path, del: true } : c.bytes ? { path: c.path, b64: A.bytesToB64(c.bytes) } : { path: c.path, text: c.text }; });
    var r0 = await fetch("/__dev/commit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes: body }) });
    if (!r0.ok) throw new Error("local commit failed");
    onStep && onStep(1);
    return;
  }
  for (var attempt = 0; attempt < 3; attempt++) {
    try {
      var ref = await okJSON(await api("/git/ref/heads/main"));
      var head = ref.object.sha;
      var cm = await okJSON(await api("/git/commits/" + head));
      var tree = [], done = 0, total = changes.length;
      for (var i = 0; i < changes.length; i++) {
        var c = changes[i];
        if (c.del) tree.push({ path: c.path, mode: "100644", type: "blob", sha: null });
        else if (c.bytes) {
          var b = await okJSON(await api("/git/blobs", { method: "POST", body: { content: A.bytesToB64(c.bytes), encoding: "base64" } }));
          tree.push({ path: c.path, mode: "100644", type: "blob", sha: b.sha });
        } else tree.push({ path: c.path, mode: "100644", type: "blob", content: c.text });
        done++; onStep && onStep(done / total * 0.85);
      }
      var nt = await okJSON(await api("/git/trees", { method: "POST", body: { base_tree: cm.tree.sha, tree: tree } }));
      var nc = await okJSON(await api("/git/commits", { method: "POST", body: { message: msg, tree: nt.sha, parents: [head] } }));
      await okJSON(await api("/git/refs/heads/main", { method: "PATCH", body: { sha: nc.sha } }));
      onStep && onStep(1);
      return;
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw new Error("auth");
      if (attempt === 2) throw e;
    }
  }
}
function stampChange() {
  var d = new Date(), p = function (n) { return ("0" + n).slice(-2); };
  return { path: "stamp-web.json", text: JSON.stringify({ updated: d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) }) };
}
function errText(e) { return e.message === "auth" ? "GitHub 令牌无效或已过期，请重新运行「设置老师账号」" : "网络不稳定，请稍后重试（" + esc(String(e.message).slice(0, 80)) + "）"; }

/* ================= 初始化 ================= */
async function loadAll() {
  var ak = ADMIN_KEY(), ck = CLASS_KEY();
  var rb = await A.getJSON("admin/roster.json"); if (rb) { var ro = await A.openBox(ak, rb); T.roster = ro.students; T.aliases = ro.aliases || {}; }
  var ob = await A.getJSON("admin/overview.json"); T.overview = ob ? await A.openBox(ak, ob) : null;
  var hb = await A.getJSON("board/honor.json"); T.honor = hb ? (await A.openBox(ck, hb)).boards : [];
  var eb = await readFile("admin/exams.json").catch(function () { return null; }); T.exams = eb ? (await A.openBox(ak, eb)).exams : [];
  var fb = await readFile("board/feed.json").catch(function () { return null; }); T.feed = fb ? (await A.openBox(ck, fb)).posts : [];
}

/* ================= 名字匹配 ================= */
function clean(s) { return String(s == null ? "" : s).replace(/\s/g, ""); }
function matcher() {
  var names = {}; T.roster.forEach(function (r) { names[r.name] = 1; });
  var alias = {}; Object.keys(T.aliases).forEach(function (k) { alias[clean(k)] = clean(T.aliases[k]); });
  return function (cell) {
    if (typeof cell !== "string") return null;
    var s = clean(cell).replace(/[（(].*?[）)]/g, "");
    if (names[s]) return s;
    if (alias[s] && names[alias[s]]) return alias[s];
    for (var n in names) if (n.indexOf("·") > 0 && n.split("·")[0] === s) return n;
    return null;
  };
}

/* ================= 视图：班级总览 ================= */
function viewHome() {
  var ov = T.overview || { corrections: [], homework: [] };
  var weeks = ov.corrections || [];
  var w = weeks[T.weekIdx] || weeks[0];
  var heat = "";
  if (w) {
    var rows = w.rows.slice().sort(function (a, b) { return cnt(b) - cnt(a); });
    heat = '<div class="table-wrap" style="border:0;max-height:560px"><table class="heat"><thead><tr><th></th>' + w.items.map(function (x) { return '<th class="v">' + esc(x) + "</th>"; }).join("") + "<th></th></tr></thead><tbody>" +
      rows.map(function (r) { return '<tr><td class="n">' + esc(r.name) + "</td>" + r.marks.map(function (m) { return '<td class="c' + (m ? " on" : "") + '"></td>'; }).join("") + '<td class="r num">' + cnt(r) + "/" + r.marks.length + "</td></tr>"; }).join("") +
      "</tbody></table></div>";
  }
  function cnt(r) { return r.marks.filter(Boolean).length; }
  var allPass = w ? w.rows.filter(function (r) { return r.marks.length && r.marks.every(Boolean); }).length : 0;
  var none = w ? w.rows.filter(function (r) { return !r.marks.some(Boolean); }).length : 0;

  // 作业：最近 6 次的等级分布
  var cols = [];
  (ov.homework || []).forEach(function (h) { h.items.forEach(function (it, i) { cols[i] = cols[i] || { name: it[0], A: 0, B: 0, C: 0, miss: 0, other: 0 }; var g = String(it[1] == null ? "" : it[1]).trim().toUpperCase(); if (!g) cols[i].miss++; else if (/^A/.test(g)) cols[i].A++; else if (/^B/.test(g)) cols[i].B++; else if (/^[CDE]/.test(g)) cols[i].C++; else cols[i].other++; }); });
  var hw = cols.slice(-6).reverse().map(function (c) {
    var tot = c.A + c.B + c.C + c.miss + c.other || 1;
    return '<div class="list-row"><div class="t"><b>' + esc(String(c.name).replace(/[（(].*?[）)]/, "")) + "</b><span>A " + c.A + " · B " + c.B + " · C及以下 " + c.C + " · 未交 " + c.miss + '</span></div><div style="display:flex;width:40%;height:10px;border-radius:99px;overflow:hidden;background:var(--surface-2)">' +
      [["A", "var(--good)"], ["B", "var(--lav)"], ["C", "var(--accent)"], ["miss", "var(--coral)"]].map(function (p) { return '<span style="width:' + (c[p[0]] / tot * 100) + "%;background:" + p[1] + '"></span>'; }).join("") + "</div></div>";
  }).join("");

  return '<div class="grid g-3">' +
    '<div class="card dark hero span-2"><div class="ring-deco"></div><div class="tag-row"><span class="pill y">班级总览</span><span class="pill dk">' + T.roster.length + " 位同学</span></div>" +
    '<div class="hero-row"><div><h2>' + (w ? esc(A.cleanTitle(w.title)) + " 订正" : "暂无订正数据") + '</h2><div class="big-score num">' + allPass + '<small>人全部过关</small></div></div>' +
    '<div class="chips"><div class="chip-stat"><b class="num">' + (w ? w.rows.length - allPass - none : 0) + '</b><span>部分过关</span></div><div class="chip-stat"><b class="num">' + none + '</b><span>尚未开始</span></div><div class="chip-stat"><b class="num">' + T.exams.length + '</b><span>已传考试</span></div></div></div></div>' +
    '<div class="card accent"><div class="card-h"><h3>快捷操作</h3></div><div style="display:flex;flex-direction:column;gap:10px">' +
    '<button class="btn btn-dark" data-go="t-exam">' + icon("upload") + "上传考试成绩</button>" +
    '<button class="btn btn-ghost" data-go="t-board">' + icon("photo") + "发布班级风采</button></div>" +
    '<p class="note" style="margin:14px 0 0">作业和订正 Excel 由电脑上的「自动同步」负责，保存后约 1 分钟家长端更新。</p></div>' +
    '<div class="card span-all"><div class="card-h"><h3>订正过关热力图</h3>' +
    (weeks.length ? '<select class="input sm" id="weekSel" style="width:auto">' + weeks.map(function (x, i) { return '<option value="' + i + '"' + (i === T.weekIdx ? " selected" : "") + ">" + esc(A.cleanTitle(x.title)) + "</option>"; }).join("") + "</select>" : "") +
    "</div>" + (heat || A.emptyBox("暂无订正数据")) + '<div class="legend"><span><i style="background:var(--sage)"></i>已过关</span><span><i style="background:var(--surface-2)"></i>未过关</span><span>按过关项数从多到少排列</span></div></div>' +
    '<div class="card span-2"><div class="card-h"><h3>最近作业等级分布</h3></div>' + (hw || A.emptyBox("暂无作业数据", "book")) + "</div>" +
    '<div class="card"><div class="card-h"><h3>已上传的考试</h3><button class="link" data-go="t-exam">管理 ' + icon("arrow") + "</button></div>" +
    (T.exams.length ? T.exams.slice(0, 5).map(function (e) { return '<div class="list-row"><div class="t"><b>' + esc(e.title) + "</b><span>" + esc(e.subject) + " · " + esc(e.date) + " · 平均 " + (e.stats ? A.num(e.stats.avg, 1) : "—") + "</span></div></div>"; }).join("") : A.emptyBox("还没有通过网页上传过考试", "exam")) + "</div>" +
    "</div>";
}

/* ================= 视图：上传考试 ================= */
var SUBJECTS = ["数学", "语文", "英语", "物理", "化学", "道法", "历史", "综合"];
function todayISO() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function viewExam() {
  var d = T.draft, html = "";
  if (!d) {
    html += '<label class="drop" id="drop"><input type="file" id="xlsFile" accept=".xlsx,.xls,.csv" hidden>' +
      '<div class="big">' + icon("upload") + '</div><b style="font-size:17px">选择或拖入考试成绩 Excel</b><p class="note" style="margin:6px 0 0">表格里要有一列是学生姓名；程序会自动找到表头和分数列</p></label>';
  } else {
    var cols = d.headers;
    html += '<div class="card"><div class="card-h"><h3>' + icon("check") + " 已读取：" + esc(d.fileName) + '</h3><button class="btn btn-ghost btn-sm" id="resetDraft">重新选择</button></div>' +
      '<div class="form-grid">' +
      '<div class="field"><label>考试名称</label><input class="input sm" id="exTitle" value="' + esc(d.title) + '"></div>' +
      '<div class="field"><label>科目</label><select class="input sm" id="exSubject">' + SUBJECTS.map(function (s) { return "<option" + (s === d.subject ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label>考试日期</label><input class="input sm" type="date" id="exDate" value="' + esc(d.iso) + '"></div>' +
      (d.sheets.length > 1 ? '<div class="field"><label>工作表</label><select class="input sm" id="exSheet">' + d.sheets.map(function (s) { return "<option" + (s === d.sheet ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select></div>" : "") +
      '<div class="field"><label>主分数列（用于算平均分）</label><select class="input sm" id="exScore"><option value="">（无）</option>' + cols.map(function (c) { return "<option" + (c === d.scoreKey ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></div>" +
      "</div>" +
      '<div class="field" style="margin-top:16px"><label>给家长显示哪些列（取消勾选即隐藏）</label><div class="colpick">' + cols.map(function (c, i) { return '<label><input type="checkbox" data-col="' + i + '"' + (d.show[i] ? " checked" : "") + "> " + esc(c) + "</label>"; }).join("") + "</div></div></div>";

    var st = stats(d);
    html += '<div class="grid g-3" style="margin-top:16px">' +
      '<div class="card sage stat-tile"><div class="k">匹配到的学生</div><div class="v num">' + Object.keys(d.rows).length + '<span style="font-size:16px"> / ' + T.roster.length + "</span></div>" +
      '<div class="s">' + (d.unmatched.length ? "表中有 " + d.unmatched.length + " 行没认出：" + esc(d.unmatched.slice(0, 6).join("、")) : "全部认出 ✓") + "</div></div>" +
      '<div class="card accent stat-tile"><div class="k">班级平均分</div><div class="v num">' + (st ? A.num(st.avg, 1) : "—") + '</div><div class="s">' + (st ? "最高 " + A.num(st.max) + " · " + st.n + " 人有成绩" : "请选择主分数列") + "</div></div>" +
      '<div class="card lav stat-tile"><div class="k">没有成绩的同学</div><div class="v num">' + missing(d).length + '</div><div class="s">' + esc(missing(d).slice(0, 8).join("、") || "无") + "</div></div></div>";

    html += '<div class="section-title">预览（家长只能看到自己孩子那一行）</div><div class="table-wrap"><table class="t"><thead><tr><th>姓名</th>' +
      cols.map(function (c, i) { return '<th class="' + (d.show[i] ? "" : "off") + '">' + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      Object.keys(d.rows).map(function (n) { return "<tr><td><b>" + esc(n) + "</b></td>" + d.rows[n].map(function (v, i) { return '<td class="' + (d.show[i] ? "" : "off") + '">' + esc(A.num(v)) + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody></table></div>" +
      '<div style="display:flex;gap:12px;align-items:center;margin-top:18px;flex-wrap:wrap"><button class="btn btn-dark" id="publishExam">' + icon("upload") + '发布给家长</button><span class="note" id="pubMsg"></span></div><div class="progress hidden" id="pubBar"><span style="width:0"></span></div>';
  }

  html += '<div class="section-title">已发布的考试 <span class="pill">' + T.exams.length + "</span></div><div class=\"card\">" +
    (T.exams.length ? T.exams.map(function (e) {
      return '<div class="list-row"><div class="t"><b>' + esc(e.title) + "</b><span>" + esc(e.subject) + " · " + esc(e.date) + " · " + Object.keys(e.rows).length + " 人" + (e.stats ? " · 平均 " + A.num(e.stats.avg, 1) : "") + '</span></div><button class="icon-btn" data-del-exam="' + esc(e.id) + '" title="删除">' + icon("trash") + "</button></div>";
    }).join("") : A.emptyBox("还没有发布过考试", "exam")) + "</div>" +
    '<p class="note">提示：电脑「成绩」文件夹里的周测等 Excel 仍会自动同步；网页上传适合在外面、只用手机或其他电脑时使用。</p>';
  return html;
}
function stats(d) {
  if (!d.scoreKey) return null;
  var i = d.headers.indexOf(d.scoreKey), vals = [];
  Object.keys(d.rows).forEach(function (n) { var v = d.rows[n][i]; if (typeof v === "number") vals.push(v); });
  if (!vals.length) return null;
  return { key: d.scoreKey, avg: Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length * 10) / 10, max: Math.max.apply(null, vals), n: vals.length };
}
function missing(d) { return T.roster.map(function (r) { return r.name; }).filter(function (n) { return !d.rows[n] && n.indexOf("测试同学") !== 0; }); }

var xlsxReady = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return xlsxReady || (xlsxReady = new Promise(function (ok, bad) {
    var s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"; s.onload = ok; s.onerror = function () { xlsxReady = null; bad(new Error("xlsx")); }; document.head.appendChild(s);
  }));
}
async function readExcel(file) {
  await loadXLSX();
  var wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  T.wb = wb;
  var draft = parseSheet(wb, wb.SheetNames[0]);
  draft.fileName = file.name; draft.sheets = wb.SheetNames;
  draft.title = file.name.replace(/\.(xlsx|xls|csv)$/i, "");
  draft.subject = "数学"; draft.iso = guessDate(draft.title) || todayISO();
  // 自动挑选含名字最多的工作表
  if (!Object.keys(draft.rows).length) wb.SheetNames.forEach(function (s) { var d2 = parseSheet(wb, s); if (Object.keys(d2.rows).length > Object.keys(draft.rows).length) { Object.assign(draft, d2); } });
  return draft;
}
function guessDate(t) {
  var m = String(t).match(/(?:^|\D)(\d{1,2})[.\-月](\d{1,2})(?!\d)/); if (!m) return null;
  var mo = +m[1], d = +m[2], now = new Date(), y0 = now.getMonth() + 1 >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return (mo >= 8 ? y0 : y0 + 1) + "-" + ("0" + mo).slice(-2) + "-" + ("0" + d).slice(-2);
}
function parseSheet(wb, name) {
  var match = matcher();
  var rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
  var nameCol = -1, first = -1;
  for (var i = 0; i < rows.length && nameCol < 0; i++) for (var j = 0; j < rows[i].length; j++) if (match(rows[i][j])) { nameCol = j; first = i; break; }
  var out = { sheet: name, headers: [], rows: {}, unmatched: [], show: [], scoreKey: "" };
  if (nameCol < 0) return out;
  var header = null;
  for (var k = first - 1; k >= 0; k--) if (rows[k].filter(function (c) { return c !== null && c !== ""; }).length >= 2) { header = rows[k]; break; }
  header = header || [];
  var idx = [];
  for (var c = 0; c < Math.max(header.length, rows[first].length); c++) {
    var h = header[c] == null ? "" : String(header[c]).replace(/\s+/g, " ").trim();
    if (c === nameCol || h === "姓名") continue;
    if (!h) { var any = rows.slice(first).some(function (r) { return r[c] !== null && r[c] !== ""; }); if (!any) continue; h = "第" + (c + 1) + "列"; }
    idx.push(c); out.headers.push(h);
  }
  rows.slice(first).forEach(function (r) {
    var raw = r[nameCol]; if (raw == null || raw === "") return;
    var n = match(raw);
    if (!n) { if (typeof raw === "string" && /[一-龥]/.test(raw) && raw.length <= 12) out.unmatched.push(raw); return; }
    if (out.rows[n]) return;
    out.rows[n] = idx.map(function (c) {
      var v = r[c];
      if (v instanceof Date) v = (v.getMonth() + 1) + "月" + v.getDate() + "日";
      if (typeof v === "string") { v = v.trim(); if (/^#/.test(v)) v = null; }
      if (typeof v === "number") v = Math.round(v * 100) / 100;
      return v;
    });
  });
  out.show = out.headers.map(function (h) { return !/^(序号|学号|备注|考号)$/.test(h); });
  out.scoreKey = out.headers.find(function (h) { return /得分|总分|分数|成绩/.test(h); }) || out.headers.find(function (h, i) { return Object.keys(out.rows).some(function (n) { return typeof out.rows[n][i] === "number"; }) && !/排/.test(h); }) || "";
  return out;
}

async function rebuildWebFiles(exams) {
  var changes = [];
  for (var i = 0; i < T.roster.length; i++) {
    var r = T.roster[i], key = A.b64ToBytes(r.key);
    var mine = exams.filter(function (e) { return e.rows[r.name]; }).map(function (e) {
      return { title: e.title, subject: e.subject, iso: e.iso, date: e.date, stats: e.stats, src: "web",
        fields: e.cols.map(function (c, j) { return [c, e.rows[r.name][j]]; }) };
    });
    changes.push({ path: "data/" + r.fid + "/web.json", text: JSON.stringify(await A.sealBox(key, { exams: mine })) });
  }
  changes.push({ path: "admin/exams.json", text: JSON.stringify(await A.sealBox(ADMIN_KEY(), { exams: exams })) });
  changes.push(stampChange());
  return changes;
}
async function publishExam() {
  var d = T.draft; if (T.busy || !d) return;
  d.title = $("exTitle").value.trim() || d.title; d.subject = $("exSubject").value; d.iso = $("exDate").value || todayISO();
  if (!Object.keys(d.rows).length) { $("pubMsg").innerHTML = '<span class="bad-msg">没有匹配到任何学生，无法发布</span>'; return; }
  var keep = d.headers.map(function (h, i) { return i; }).filter(function (i) { return d.show[i]; });
  var dt = new Date(d.iso + "T00:00:00");
  var ex = {
    id: Date.now().toString(36), title: d.title, subject: d.subject, iso: d.iso, date: (dt.getMonth() + 1) + "月" + dt.getDate() + "日",
    cols: keep.map(function (i) { return d.headers[i]; }), stats: stats(d), rows: {}
  };
  Object.keys(d.rows).forEach(function (n) { ex.rows[n] = keep.map(function (i) { return d.rows[n][i]; }); });
  await runPublish(T.exams.concat([ex]), "发布考试：" + ex.title, function () { T.draft = null; });
}
async function runPublish(newExams, msg, onDone) {
  T.busy = true;
  var bar = $("pubBar"), m = $("pubMsg");
  if (bar) { bar.classList.remove("hidden"); bar.firstChild.style.width = "5%"; }
  if (m) m.textContent = "正在加密并上传…";
  try {
    var fresh = await readFile("admin/exams.json");      // 以 GitHub 上最新的为准（防止多处同时操作）
    if (fresh) { var cur = (await A.openBox(ADMIN_KEY(), fresh)).exams; var ids = {}; T.exams.forEach(function (e) { ids[e.id] = 1; }); cur.forEach(function (e) { if (!ids[e.id] && !newExams.some(function (x) { return x.id === e.id; })) newExams.push(e); }); }
    newExams.sort(function (a, b) { return b.iso.localeCompare(a.iso); });
    var changes = await rebuildWebFiles(newExams);
    await commit(changes, msg, function (p) { if (bar) bar.firstChild.style.width = Math.max(5, p * 100) + "%"; });
    T.exams = newExams; onDone && onDone();
    A.toast("已发布！家长端约 1～2 分钟内自动更新");
    A.render();
  } catch (e) {
    if (m) m.innerHTML = '<span class="bad-msg">' + errText(e) + "</span>"; else A.toast("操作失败，请重试");
  } finally { T.busy = false; }
}

/* ================= 视图：发布风采 ================= */
var TAGS = ["活动", "荣誉", "通知", "日常"];
function viewPost() {
  var p = T.post || (T.post = { title: "", text: "", tag: "活动", iso: todayISO(), photos: [] });
  return '<div class="grid g-3"><div class="card span-2">' +
    '<div class="card-h"><h3>发布一条班级动态</h3><span class="pill">所有家长可见</span></div>' +
    '<div class="field"><label>标签</label><div class="tagpick" id="tagPick">' + TAGS.map(function (t) { return '<button type="button" class="' + (t === p.tag ? "on" : "") + '" data-tag="' + t + '">' + t + "</button>"; }).join("") + "</div></div>" +
    '<div class="form-grid" style="grid-template-columns:2fr 1fr"><div class="field"><label>标题</label><input class="input sm" id="pTitle" maxlength="40" placeholder="例如：秋季运动会 4×100 接力夺冠" value="' + esc(p.title) + '"></div>' +
    '<div class="field"><label>日期</label><input class="input sm" type="date" id="pDate" value="' + esc(p.iso) + '"></div></div>' +
    '<div class="field" style="margin-top:12px"><label>内容</label><textarea class="input sm" id="pText" maxlength="800" placeholder="写几句话记录这个瞬间…">' + esc(p.text) + "</textarea></div>" +
    '<div class="field"><label>照片（最多 9 张，会自动压缩并加密）</label><div class="thumbs" id="thumbs">' +
    p.photos.map(function (ph, i) { return '<div class="th"><img src="' + ph.preview + '" alt=""><button type="button" data-rm="' + i + '">' + icon("x") + "</button></div>"; }).join("") +
    (p.photos.length < 9 ? '<label class="add">' + icon("plus") + '<input type="file" id="pFiles" accept="image/*" multiple hidden></label>' : "") + "</div></div>" +
    '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:6px"><button class="btn btn-dark" id="publishPost">' + icon("upload") + '发布</button><span class="note" id="pubMsg"></span></div><div class="progress hidden" id="pubBar"><span style="width:0"></span></div>' +
    "</div>" +
    '<div class="card accent"><div class="card-h"><h3>小建议</h3></div><div class="note" style="color:var(--ink-2)">' +
    "· <b>活动</b>：运动会、研学、主题班会<br>· <b>荣誉</b>：比赛获奖、流动红旗<br>· <b>通知</b>：放假安排、家长会<br>· <b>日常</b>：课堂瞬间、黑板报<br><br>照片里有学生正脸时，内容只对登录的家长可见（加密存储）。表扬榜会根据作业和订正自动生成。</div></div></div>" +
    '<div class="section-title">已发布 <span class="pill">' + T.feed.length + '</span></div><div class="card">' +
    (T.feed.length ? T.feed.map(function (x) {
      return '<div class="list-row"><div class="mini-post" style="flex:1;background:none;padding:0" ><div class="th">' + (x.images[0] ? '<img data-img="' + esc(x.images[0].id) + '" data-thumb alt="">' : icon("photo")) + '</div><div><b>' + esc(x.title) + "</b><span>" + esc(x.tag) + " · " + esc(x.date) + " · " + x.images.length + ' 张照片</span></div></div><button class="icon-btn" data-del-post="' + esc(x.id) + '" title="删除">' + icon("trash") + "</button></div>";
    }).join("") : A.emptyBox("还没有发布过动态", "photo")) + "</div>";
}
function savePostForm() {
  if (!T.post || !$("pTitle")) return;
  T.post.title = $("pTitle").value; T.post.text = $("pText").value; T.post.iso = $("pDate").value || todayISO();
}
async function compress(file, max, q) {
  var bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch (e) { bmp = await new Promise(function (ok, bad) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = bad; im.src = URL.createObjectURL(file); }); }
  var w = bmp.width, h = bmp.height, s = Math.min(1, max / Math.max(w, h));
  var cv = document.createElement("canvas"); cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  var blob = await new Promise(function (ok) { cv.toBlob(ok, "image/jpeg", q); });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height };
}
async function addPhotos(files) {
  savePostForm();
  for (var i = 0; i < files.length && T.post.photos.length < 9; i++) {
    try {
      var full = await compress(files[i], 1600, 0.82), th = await compress(files[i], 520, 0.75);
      T.post.photos.push({ full: full, thumb: th, preview: URL.createObjectURL(new Blob([th.bytes], { type: "image/jpeg" })) });
    } catch (e) { A.toast("有一张照片无法读取（iPhone 的 HEIC 格式请先转成 JPG）"); }
  }
  A.render();
}
async function publishPost() {
  if (T.busy) return;
  savePostForm();
  var p = T.post;
  if (!p.title.trim()) { $("pubMsg").innerHTML = '<span class="bad-msg">请填写标题</span>'; return; }
  T.busy = true;
  var bar = $("pubBar"); bar.classList.remove("hidden"); $("pubMsg").textContent = "正在加密照片并上传…";
  try {
    var ck = CLASS_KEY(), changes = [], imgs = [];
    for (var i = 0; i < p.photos.length; i++) {
      var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      changes.push({ path: "board/img/" + id + ".bin", bytes: await A.sealBin(ck, p.photos[i].full.bytes) });
      changes.push({ path: "board/img/" + id + "-t.bin", bytes: await A.sealBin(ck, p.photos[i].thumb.bytes) });
      imgs.push({ id: id, w: p.photos[i].full.w, h: p.photos[i].full.h });
    }
    var dt = new Date(p.iso + "T00:00:00");
    var post = { id: Date.now().toString(36), title: p.title.trim(), text: p.text.trim(), tag: p.tag, iso: p.iso, date: (dt.getMonth() + 1) + "月" + dt.getDate() + "日", images: imgs };
    var cur = await readFile("board/feed.json"); var posts = cur ? (await A.openBox(ck, cur)).posts : [];
    posts.unshift(post); posts.sort(function (a, b) { return b.iso.localeCompare(a.iso); });
    changes.push({ path: "board/feed.json", text: JSON.stringify(await A.sealBox(ck, { posts: posts })) });
    changes.push(stampChange());
    await commit(changes, "发布班级动态：" + post.title, function (x) { bar.firstChild.style.width = Math.max(5, x * 100) + "%"; });
    // 本地缓存刚上传的图片，避免等待 GitHub 部署
    p.photos.forEach(function (ph, i) { A.imgCache[imgs[i].id + "-t"] = ph.preview; A.imgCache[imgs[i].id] = URL.createObjectURL(new Blob([ph.full.bytes], { type: "image/jpeg" })); });
    T.feed = posts; T.post = null;
    A.toast("已发布！家长端约 1～2 分钟内可以看到");
    A.render();
  } catch (e) { $("pubMsg").innerHTML = '<span class="bad-msg">' + errText(e) + "</span>"; }
  finally { T.busy = false; }
}
async function deletePost(id) {
  if (T.busy || !confirm("确定删除这条动态吗？删除后家长端也会消失。")) return;
  T.busy = true;
  try {
    var ck = CLASS_KEY();
    var cur = await readFile("board/feed.json"); var posts = cur ? (await A.openBox(ck, cur)).posts : [];
    var p = posts.find(function (x) { return x.id === id; });
    posts = posts.filter(function (x) { return x.id !== id; });
    var changes = [{ path: "board/feed.json", text: JSON.stringify(await A.sealBox(ck, { posts: posts })) }, stampChange()];
    (p && p.images || []).forEach(function (im) { changes.push({ path: "board/img/" + im.id + ".bin", del: true }, { path: "board/img/" + im.id + "-t.bin", del: true }); });
    await commit(changes, "删除班级动态");
    T.feed = posts; A.toast("已删除"); A.render();
  } catch (e) { A.toast(e.message === "auth" ? "令牌无效，请重新设置老师账号" : "删除失败，请重试"); }
  finally { T.busy = false; }
}

/* ================= 事件绑定 ================= */
function after(view) {
  if (view === "t-home") {
    var ws = $("weekSel"); if (ws) ws.onchange = function () { T.weekIdx = +ws.value; A.render(); };
  }
  if (view === "t-exam") {
    var f = $("xlsFile"), drop = $("drop");
    var handle = async function (file) {
      if (!file) return;
      try { A.toast("正在读取…"); T.draft = await readExcel(file); A.render(); }
      catch (e) { A.toast(e.message === "xlsx" ? "表格读取组件加载失败，请检查网络" : "这个文件读不出来，请另存为 .xlsx 再试"); }
    };
    if (f) f.onchange = function () { handle(f.files[0]); };
    if (drop) {
      drop.ondragover = function (e) { e.preventDefault(); drop.classList.add("over"); };
      drop.ondragleave = function () { drop.classList.remove("over"); };
      drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove("over"); handle(e.dataTransfer.files[0]); };
    }
    if (T.draft) {
      var sync = function () { T.draft.title = $("exTitle").value; T.draft.subject = $("exSubject").value; T.draft.iso = $("exDate").value; };
      $("resetDraft").onclick = function () { T.draft = null; A.render(); };
      $("exScore").onchange = function () { sync(); T.draft.scoreKey = this.value; A.render(); };
      if ($("exSheet")) $("exSheet").onchange = function () { sync(); var keep = { fileName: T.draft.fileName, sheets: T.draft.sheets, title: T.draft.title, subject: T.draft.subject, iso: T.draft.iso }; T.draft = Object.assign(parseSheet(T.wb, this.value), keep); A.render(); };
      document.querySelectorAll("[data-col]").forEach(function (cb) { cb.onchange = function () { sync(); T.draft.show[+cb.getAttribute("data-col")] = cb.checked; A.render(); }; });
      $("publishExam").onclick = publishExam;
    }
    document.querySelectorAll("[data-del-exam]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-del-exam"), e = T.exams.find(function (x) { return x.id === id; });
        if (!e || !confirm("确定删除「" + e.title + "」吗？家长端也会同时删除。")) return;
        runPublish(T.exams.filter(function (x) { return x.id !== id; }), "删除考试：" + e.title);
      };
    });
  }
  if (view === "t-board") {
    var pf = $("pFiles"); if (pf) pf.onchange = function () { addPhotos(Array.prototype.slice.call(pf.files)); };
    document.querySelectorAll("[data-rm]").forEach(function (b) { b.onclick = function () { savePostForm(); T.post.photos.splice(+b.getAttribute("data-rm"), 1); A.render(); }; });
    document.querySelectorAll("[data-tag]").forEach(function (b) { b.onclick = function () { savePostForm(); T.post.tag = b.getAttribute("data-tag"); A.render(); }; });
    $("publishPost").onclick = publishPost;
    document.querySelectorAll("[data-del-post]").forEach(function (b) { b.onclick = function () { deletePost(b.getAttribute("data-del-post")); }; });
  }
}

window.Teacher = {
  nav: [
    { id: "t-home", label: "班级总览", icon: "grid" },
    { id: "t-exam", label: "上传考试", icon: "upload" },
    { id: "t-board", label: "发布风采", icon: "photo" },
    { id: "board", label: "风采预览", icon: "spark" }
  ],
  init: async function (vault) { T.vault = vault; await loadAll(); },
  title: function (v) { return { "t-home": "班级总览", "t-exam": "上传考试成绩", "t-board": "发布班级风采", board: "班级风采（家长看到的样子）" }[v]; },
  render: function (v) {
    if (v === "t-home") return viewHome();
    if (v === "t-exam") return viewExam();
    if (v === "t-board") return viewPost();
    return A.viewBoard({ name: "", honor: T.honor, feed: T.feed });
  },
  after: after,
  aside: function () {
    return '<div class="card dark"><div class="card-h"><h3>数据怎么更新</h3></div><div class="note" style="color:var(--on-dark-muted)">' +
      "<b style=\"color:var(--on-dark)\">作业 · 订正 · 周测</b><br>在电脑上改 Excel 并保存，「自动同步」约 1 分钟内上传。<br><br>" +
      "<b style=\"color:var(--on-dark)\">网页上传考试</b><br>在任何电脑上登录老师账号即可上传，不需要那台电脑开机。<br><br>" +
      "<b style=\"color:var(--on-dark)\">家长端</b><br>页面开着时每 45 秒检查一次，有新内容会弹出提示并自动刷新。</div></div>" +
      '<div class="card accent"><div class="card-h"><h3>班级风采</h3><button class="link" data-go="t-board">发布 ' + icon("arrow") + "</button></div>" +
      (T.feed.length ? T.feed.slice(0, 3).map(function (p) { return '<div class="mini-post" data-go="board"><div class="th">' + (p.images[0] ? '<img data-img="' + esc(p.images[0].id) + '" data-thumb alt="">' : icon("photo")) + "</div><div><b>" + esc(p.title) + "</b><span>" + esc(p.tag) + " · " + esc(p.date) + "</span></div></div>"; }).join("") : '<p class="note" style="margin:0">还没有动态，发布第一条吧。</p>') + "</div>";
  },
  feed: function () { return T.feed; },
  stamp: function () { return (LOCAL() ? "本地预览模式" : "老师模式 · 已连接 GitHub") + (T.overview ? " · Excel 数据 " + T.overview.updated : ""); },
  refresh: async function () { A.toast("正在刷新…"); await loadAll(); A.render(); A.toast("已刷新"); }
};
})();
