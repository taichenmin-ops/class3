/* 初三三班 · 学习空间 —— 学生/家长端 + 公共框架（老师端见 teacher.js） */
(function () {
"use strict";

/* ================= 工具 ================= */
var $ = function (id) { return document.getElementById(id); };
var enc = new TextEncoder(), dec = new TextDecoder();
function b64ToBytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
function bytesToB64(a) { var s = "", C = 0x8000; for (var i = 0; i < a.length; i += C) s += String.fromCharCode.apply(null, a.subarray(i, i + C)); return btoa(s); }
function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function num(v, d) { if (typeof v !== "number") return v == null || v === "" ? "—" : String(v); var p = Math.pow(10, d == null ? 2 : d); return String(Math.round(v * p) / p); }
function pct(v) { return Math.round(v * 1000) / 10 + "%"; }
function fmtVal(v, k) { if (typeof v === "number" && /率/.test(k || "") && v >= 0 && v <= 1) return pct(v); return num(v); }

var ICONS = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  exam: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 7h6"/>',
  check: '<path d="M4 12.5l5 5L20 7"/>',
  checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 10"/>',
  spark: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z"/>',
  fire: '<path d="M12 21c4 0 7-2.7 7-6.6 0-3.6-2.7-6-4.2-8.4-.4 2.2-1.6 3.4-2.8 3.4C12 6 10.5 4.3 10.5 3 7 5.5 5 9.6 5 14.4 5 18.3 8 21 12 21z"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.7c2 .7 3.2 2.5 3.5 5.3"/>',
  upload: '<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  tree: '<path d="M12 3l5 7h-3l4 6H6l4-6H7z"/><path d="M12 16v5"/>',
  key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M16 6l3 3"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 10h6M9 14h6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'
};
function icon(n, cls) { return '<svg class="i ' + (cls || "") + '" viewBox="0 0 24 24">' + (ICONS[n] || "") + "</svg>"; }

var toastTimer;
function toast(t) { $("toastText").textContent = t; var el = $("toast"); el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3200); }

/* ================= 加密 ================= */
var META = null;
async function derive(secret) {
  var base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  var bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64ToBytes(META.salt), iterations: META.iterations }, base, 512));
  return { keyRaw: bits.slice(0, 32), fid: hex(await crypto.subtle.digest("SHA-256", bits.slice(32))).slice(0, 32) };
}
function aes(raw) { return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]); }
async function openBox(raw, box) {
  var p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(box.iv) }, await aes(raw), b64ToBytes(box.ct));
  return JSON.parse(dec.decode(p));
}
async function sealBox(raw, obj) {
  var iv = crypto.getRandomValues(new Uint8Array(12));
  var ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, await aes(raw), enc.encode(JSON.stringify(obj)));
  return { iv: bytesToB64(iv), ct: bytesToB64(new Uint8Array(ct)) };
}
async function sealBin(raw, bytes) {
  var iv = crypto.getRandomValues(new Uint8Array(12));
  var ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, await aes(raw), bytes));
  var out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function openBin(raw, buf) {
  var a = new Uint8Array(buf);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: a.slice(0, 12) }, await aes(raw), a.slice(12)));
}
async function getJSON(path, bust) {
  var r = await fetch(path + "?t=" + (bust || Date.now()), { cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("net");
  return r.json();
}

/* ================= 状态 ================= */
var S = { mode: null, cred: null, me: null, classKey: null, honor: [], feed: [], stamps: "", view: "home", dots: {}, sig: {} };

var NAV_STUDENT = [
  { id: "home", label: "总览", icon: "home" },
  { id: "exams", label: "成绩", icon: "exam" },
  { id: "homework", label: "作业", icon: "book" },
  { id: "forest", label: "森林", icon: "tree" },
  { id: "board", label: "风采", icon: "spark" }
];

function greet() { var h = new Date().getHours(); return h < 6 ? "夜深了" : h < 11 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好"; }

/* ================= 数据加载（学生） ================= */
async function stampsNow() {
  var a = await getJSON("stamp-local.json").catch(function () { return null; });
  var b = await getJSON("stamp-web.json").catch(function () { return null; });
  return JSON.stringify([a && a.updated, b && b.updated]);
}
function latestStamp() {
  try { var s = JSON.parse(S.stamps); return [s[0], s[1]].filter(Boolean).sort().pop() || ""; } catch (e) { return ""; }
}
async function api(op, q) {
  var r, j;
  try { r = await fetch(window.API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ op: op, token: S.token }, q || {})) }); j = await r.json(); }
  catch (e) { var n = new Error("网络不太稳定，请稍后重试"); n.code = "net"; throw n; }
  if (!r.ok) { var x = new Error(j.msg); x.code = j.error; throw x; }
  return j;
}
async function loadStudent(ver) {
  var d = await api("data", { ver: ver || "" });
  if (d.same) return null;
  var ck = b64ToBytes(d.classKey), bust = Date.now();
  var hb = await getJSON("board/honor.json", bust).catch(function () { return null; });
  var fb = await getJSON("board/feed.json", bust).catch(function () { return null; });
  d.classKey = ck; d.homework = d.homework || []; d.corrections = d.corrections || [];
  d.honor = hb ? (await openBox(ck, hb).catch(function () { return { boards: [] }; })).boards : [];
  d.feed = fb ? (await openBox(ck, fb).catch(function () { return { posts: [] }; })).posts : [];
  return d;
}

/* ================= 图片（加密） ================= */
var imgCache = {};
async function imgURL(id, thumb) {
  var k = id + (thumb ? "-t" : "");
  if (imgCache[k]) return imgCache[k];
  var r = await fetch("board/img/" + k + ".bin");
  if (!r.ok) throw new Error("img");
  var bytes = await openBin(S.classKey, await r.arrayBuffer());
  return (imgCache[k] = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })));
}
function hydrateImages(root) {
  (root || document).querySelectorAll("img[data-img]").forEach(function (im) {
    var id = im.getAttribute("data-img"); im.removeAttribute("data-img");
    imgURL(id, im.hasAttribute("data-thumb")).then(function (u) {
      im.onload = function () { im.classList.add("ld"); };
      im.src = u;
      if (im.complete) im.classList.add("ld");
    }).catch(function () {});
  });
}
var LB = { list: [], i: 0 };
function openLightbox(list, i) { LB.list = list; LB.i = i; $("lightbox").classList.remove("hidden"); showLB(); }
function showLB() {
  var img = $("lbImg"); img.removeAttribute("src");
  imgURL(LB.list[LB.i], false).then(function (u) { img.src = u; });
  $("lbPrev").classList.toggle("hidden", LB.list.length < 2); $("lbNext").classList.toggle("hidden", LB.list.length < 2);
}
$("lbClose").onclick = function () { $("lightbox").classList.add("hidden"); };
$("lbPrev").onclick = function (e) { e.stopPropagation(); LB.i = (LB.i - 1 + LB.list.length) % LB.list.length; showLB(); };
$("lbNext").onclick = function (e) { e.stopPropagation(); LB.i = (LB.i + 1) % LB.list.length; showLB(); };
$("lightbox").onclick = function (e) { if (e.target.id === "lightbox") $("lightbox").classList.add("hidden"); };

/* ================= 图表组件 ================= */
function ring(value, opt) {
  opt = opt || {};
  var r = 42, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value || 0));
  return '<div class="ring" style="' + (opt.size ? "width:" + opt.size + "px;height:" + opt.size + "px" : "") + '"><svg viewBox="0 0 100 100">' +
    '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + (opt.track || "var(--surface-2)") + '" stroke-width="10"/>' +
    '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + (opt.color || "var(--coral)") + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (c * v) + " " + c + '"/>' +
    '</svg><div class="c"><div><b class="num">' + esc(opt.center != null ? opt.center : pct(v)) + "</b><br><span>" + esc(opt.label || "") + "</span></div></div></div>";
}
function donut(parts, center, label) {
  var total = parts.reduce(function (s, p) { return s + p.n; }, 0) || 1, r = 40, c = 2 * Math.PI * r, off = 0, segs = "";
  parts.forEach(function (p) {
    if (!p.n) return;
    var len = c * p.n / total;
    segs += '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="14" stroke-dasharray="' + Math.max(0, len - 1.5) + " " + c + '" stroke-dashoffset="' + (-off) + '"/>';
    off += len;
  });
  return '<div class="donut"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="' + r + '" fill="none" stroke="var(--surface-2)" stroke-width="14"/>' + segs +
    '</svg><div class="c"><div><b class="num">' + esc(center) + "</b><br><span>" + esc(label) + "</span></div></div></div>";
}
function segs(items, green) {
  return '<div class="segs' + (green ? " green" : "") + '">' + items.map(function (it) { return "<i" + (it[1] === true ? ' class="on"' : "") + ' title="' + esc(it[0]) + '"></i>'; }).join("") + "</div>";
}
function emptyBox(t, ic) { return '<div class="empty">' + icon(ic || "clock") + "<div>" + esc(t) + "</div></div>"; }

/* ================= 数据整理 ================= */
var SCORE_RE = /得分|总分|分数|成绩/;
var RANK_RE = /排名|名次/;
function mainScore(ex) {
  var k = ex.stats && ex.stats.key;
  var f = ex.fields.find(function (f) { return k ? f[0] === k : SCORE_RE.test(f[0]) && typeof f[1] === "number"; });
  return f ? { key: f[0], v: f[1] } : null;
}
function classRank(ex) { var f = ex.fields.find(function (f) { return /班级排名|^排名$|班排/.test(f[0]); }); return f ? f[1] : null; }
function gradeBucket(g) {
  if (g == null || g === "") return "miss";
  var s = String(g).trim().toUpperCase();
  if (/^A/.test(s)) return "A"; if (/^B/.test(s)) return "B"; if (/^C/.test(s)) return "C"; if (/^[DE]/.test(s)) return "D";
  return "X";
}
function gradeCls(g) { return { A: "gA", B: "gB", C: "gC", D: "gD", X: "gX", miss: "gD" }[gradeBucket(g)]; }
function cleanTitle(t) { return String(t).replace(/订正过关$/, "").replace(/\s+/g, " "); }

/* ================= 班级风采 ================= */
function boardPreview(d, n) {
  var posts = d.feed.slice(0, n || 3), hb = d.honor[0];
  var me = d.name;
  return (hb ? '<div class="honor-card c0" style="margin-bottom:10px"><div class="h"><span class="ico">' + icon(hb.icon || "star") + "</span><div><b>" + esc(hb.title) + "</b><span>" + esc(hb.sub || "") + "</span></div></div>" +
    '<div class="names">' + hb.names.slice(0, 12).map(function (x) { return "<span" + (x === me ? ' class="me"' : "") + ">" + esc(x) + "</span>"; }).join("") + (hb.names.length > 12 ? "<span>等 " + hb.names.length + " 人</span>" : "") + "</div></div>" : "") +
    (posts.length ? posts.map(function (p) {
      return '<div class="mini-post" data-go="board"><div class="th">' + (p.images && p.images[0] ? '<img data-img="' + esc(p.images[0].id) + '" data-thumb alt="">' : icon("photo")) + "</div><div><b>" + esc(p.title) + "</b><span>" + esc(p.tag || "") + " · " + esc(p.date || "") + "</span></div></div>";
    }).join("") : (hb ? "" : emptyBox("老师还没有发布班级动态", "photo")));
}

function examCard(ex) {
  var ms = mainScore(ex), st = ex.stats, rk = classRank(ex);
  var subjFields = ex.fields.filter(function (f) { return f !== undefined; });
  var subjects = ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "政治", "道法"];
  var isMulti = subjects.filter(function (s) { return ex.fields.some(function (f) { return f[0].indexOf(s) === 0 && !RANK_RE.test(f[0]) && !/年排|排/.test(f[0]); }); }).length >= 3;
  var body = "";
  if (isMulti) {
    var subj = subjects.map(function (s) {
      var sc = ex.fields.find(function (f) { return f[0].indexOf(s) === 0 && !/排/.test(f[0]); });
      var rkf = ex.fields.find(function (f) { return f[0].indexOf(s) === 0 && /排/.test(f[0]); });
      return sc ? '<div class="subj"><div class="n">' + esc(sc[0]) + '</div><div class="s num">' + esc(num(sc[1])) + "</div>" + (rkf ? '<div class="r">' + esc(rkf[0].replace(s, "")) + " " + esc(num(rkf[1])) + "</div>" : "") + "</div>" : "";
    }).join("");
    var others = ex.fields.filter(function (f) { return !subjects.some(function (s) { return f[0].indexOf(s) === 0; }) && (!ms || f[0] !== ms.key); });
    body = '<div class="subject-row">' + subj + "</div>" + kvGrid(others);
  } else {
    var rest = subjFields.filter(function (f) { return (!ms || f[0] !== ms.key) && !/班级排名|^排名$/.test(f[0]); });
    body = (st ? '<div class="compare"><div><b class="num">' + num(st.avg, 1) + '</b><span>班级平均</span></div><div><b class="num">' + num(st.max) + '</b><span>班级最高</span></div><div><b class="num">' + (rk != null ? esc(rk) : "—") + "</b><span>班级排名</span></div></div>" : "") + kvGrid(rest);
  }
  var delta = ms && st && typeof ms.v === "number" ? ms.v - st.avg : null;
  return '<div class="card exam"><div class="exam-top"><div><div style="display:flex;gap:6px;flex-wrap:wrap"><span class="pill">' + esc(ex.subject || "考试") + '</span><span class="pill">' + esc(ex.date || "") + "</span>" +
    (delta != null ? '<span class="pill ' + (delta >= 0 ? "up" : "down") + '">' + (delta >= 0 ? "+" : "−") + num(Math.abs(delta), 1) + "</span>" : "") +
    "</div><h3>" + esc(ex.title) + "</h3></div>" + (ms ? '<div class="exam-score"><div class="v num">' + esc(num(ms.v)) + '</div><div class="l">' + esc(ms.key) + "</div></div>" : "") + "</div>" + body + "</div>";
}
function kvGrid(fields) {
  if (!fields.length) return "";
  return '<div class="kv-grid">' + fields.map(function (f) {
    var cls = "", v = fmtVal(f[1], f[0]);
    if (/变化|进退/.test(f[0]) && typeof f[1] === "number") { cls = f[1] > 0 ? " up" : f[1] < 0 ? " down" : ""; v = (f[1] > 0 ? "↑ " : f[1] < 0 ? "↓ " : "") + Math.abs(f[1]); }
    return '<div class="kv"><div class="k">' + esc(f[0]) + '</div><div class="v num' + cls + '">' + esc(v) + "</div></div>";
  }).join("") + "</div>";
}
function postHTML(p) {
  var ims = p.images || [], n = Math.min(ims.length, 4);
  var ph = n ? '<div class="ph n' + n + '">' + ims.slice(0, n).map(function (im, i) {
    return '<div class="im" data-lb="' + esc(p.id) + '" data-i="' + i + '"><img data-img="' + esc(im.id) + '" data-thumb alt="">' + (i === 3 && ims.length > 4 ? '<div class="more">+' + (ims.length - 4) + "</div>" : "") + "</div>";
  }).join("") + "</div>" : "";
  return '<article class="post">' + ph + '<div class="body"><div class="meta"><span class="pill tag-' + esc(p.tag || "日常") + '">' + esc(p.tag || "日常") + '</span><span class="date">' + esc(p.date || "") + "</span></div>" +
    "<h4>" + esc(p.title) + "</h4>" + (p.text ? "<p>" + esc(p.text) + "</p>" : "") + "</div></article>";
}
function viewBoard(d) {
  var hb = d.honor || [];
  var honor = hb.length ? '<div class="grid g-3">' + hb.map(function (b, i) {
    return '<div class="honor-card c' + (i % 3) + '"><div class="h"><span class="ico">' + icon(b.icon || "star") + "</span><div><b>" + esc(b.title) + "</b><span>" + esc(b.sub || "") + '</span></div></div><div class="names">' +
      b.names.map(function (x) { return "<span" + (x === d.name ? ' class="me"' : "") + ">" + esc(x) + "</span>"; }).join("") + "</div></div>";
  }).join("") + "</div>" : "";
  return (honor ? '<div class="section-title">表扬榜 <span class="pill y">随作业与订正自动更新</span></div>' + honor : "") +
    '<div class="section-title">班级动态</div>' +
    (d.feed.length ? '<div class="feed">' + d.feed.map(postHTML).join("") + "</div>" : '<div class="card">' + emptyBox("老师还没有发布班级动态", "photo") + "</div>");
}
function asideHTML(d) {
  return '<div class="card dark"><div class="card-h"><h3>班级风采</h3><button class="link" data-go="board" style="color:var(--on-dark-muted)">更多 ' + icon("arrow") + "</button></div>" +
    '<div style="color:var(--ink)">' + boardPreview(d, 3) + "</div></div>" +
    '<div class="card lav"><div class="card-h"><h3>实时同步</h3><span class="live"></span></div><p class="note" style="margin:0">老师更新成绩、作业或订正后，这里大约半分钟内自动刷新。</p></div>';
}

/* ================= 外壳 / 路由 ================= */
var F = window.Family, VIEWS = { home: F.home, exams: F.exams, homework: F.homework, forest: F.forest, board: viewBoard };
var TITLES = { home: null, exams: "考试成绩", homework: "作业和订正", forest: "订正森林", board: "班级风采" };

function navHTML(items) {
  return items.map(function (n) {
    return '<button data-view="' + n.id + '" class="' + (S.view === n.id ? "on" : "") + '">' + icon(n.icon) + "<span>" + esc(n.label) + "</span>" + (S.dots[n.id] ? '<i class="badge-dot"></i>' : "") + "</button>";
  }).join("");
}
function renderNav() {
  var items = S.mode === "teacher" ? window.Teacher.nav : NAV_STUDENT;
  $("sideNav").innerHTML = navHTML(items);
  $("bottomNav").innerHTML = navHTML(items);
}
function render() {
  renderNav();
  var view;
  if (S.mode === "teacher") {
    view = window.Teacher.render(S.view);
    $("pageTitle").innerHTML = esc(window.Teacher.title(S.view));
    $("aside").innerHTML = window.Teacher.aside();
  } else {
    view = VIEWS[S.view](S.me);
    var t = TITLES[S.view];
    $("pageTitle").innerHTML = t ? esc(t) : greet() + '，<span class="soft">' + esc(S.me.name) + "</span>";
    $("aside").innerHTML = asideHTML(S.me);
  }
  $("view").innerHTML = view;
  $("stampText").textContent = S.mode === "teacher" ? window.Teacher.stamp() : "数据更新于 " + (S.me && S.me.updated || "");
  hydrateImages();
  if (S.mode === "teacher") { if (window.Teacher.after) window.Teacher.after(S.view); } else F.after(S.view, S.me);
}
function go(v) {
  S.view = v; delete S.dots[v]; render();
  window.scrollTo({ top: 0 });
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-view]"); if (b && b.closest("#sideNav,#bottomNav")) { go(b.getAttribute("data-view")); return; }
  var g = e.target.closest("[data-go]"); if (g) { go(g.getAttribute("data-go")); return; }
  var lb = e.target.closest("[data-lb]");
  if (lb) {
    var feed = S.mode === "teacher" ? window.Teacher.feed() : S.me.feed;
    var p = feed.find(function (x) { return x.id === lb.getAttribute("data-lb"); });
    if (p) openLightbox(p.images.map(function (i) { return i.id; }), +lb.getAttribute("data-i"));
  }
});

function setProfile(name, who) {
  var ch = (name || "?").replace(/^测试同学（/, "").slice(0, 1);
  $("sideAvatar").textContent = ch; $("topAvatar").textContent = ch;
  $("sideName").textContent = name; $("sideWho").textContent = who;
}

/* ================= 自动刷新 ================= */
function sigOf(d) {
  return { exams: JSON.stringify([d.exams, d.scores]), homework: JSON.stringify(d.homework), corrections: JSON.stringify(d.corrections), board: JSON.stringify([d.honor, d.feed]) };
}
async function poll() {
  if (S.mode !== "student" || document.hidden) return;
  try {
    var d = await loadStudent(S.me.ver);
    if (S.view === "forest" || S.view === "home") F.pull();
    if (!d) return;
    var ns = sigOf(d), changed = [];
    Object.keys(ns).forEach(function (k) { if (S.sig[k] !== ns[k]) { changed.push(k); var at = k === "corrections" ? "homework" : k; if (at !== S.view) S.dots[at] = 1; } });
    S.me = d; S.classKey = d.classKey; S.sig = ns;
    if (changed.length) {
      if (changed.indexOf("exams") >= 0 || changed.indexOf("homework") >= 0 || changed.indexOf("corrections") >= 0) S.dots.home = S.view !== "home" ? 1 : 0;
      toast("老师刚刚更新了" + changed.map(function (k) { return { exams: "考试成绩", homework: "作业情况", corrections: "订正情况", board: "班级风采" }[k]; }).join("、"));
    }
    render();
  } catch (e) { if (e.code === "login" || e.code === "must") logout(); }
}
// 云开发免费版按分钟扣额度：看着页面时按 config.js 里的 REFRESH_MIN 分钟更新一次，15 分钟没动就停；切回来隔了 2 分钟以上才更新；随时可点右上角手动更新
let lastPoll = Date.now(), lastTouch = Date.now();
function autoPoll(gap) { if (document.hidden || Date.now() - lastPoll < gap) return; lastPoll = Date.now(); poll(); }
["pointerdown", "keydown", "scroll"].forEach(function (k) { document.addEventListener(k, function () { const back = Date.now() - lastTouch > 900000; lastTouch = Date.now(); if (back) autoPoll(120000); }, { passive: true, capture: true }); });
setInterval(function () { if (Date.now() - lastTouch < Math.max(900000, (window.REFRESH_MIN || 5) * 60000 + 60000)) autoPoll((window.REFRESH_MIN || 5) * 60000); }, 30000);
document.addEventListener("visibilitychange", function () { if (!document.hidden) { lastTouch = Date.now(); autoPoll(120000); } });
$("refreshBtn").onclick = async function () {
  if (S.mode === "teacher") { window.Teacher.refresh(); return; }
  await poll(); toast("已是最新数据");
};

/* ================= 登录 ================= */
function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function sstore(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function sload(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }

function validId(id) {
  if (!/^\d{17}[\dX]$/.test(id)) return false;
  var w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2], c = "10X98765432", s = 0;
  for (var i = 0; i < 17; i++) s += +id[i] * w[i];
  return c[s % 11] === id[17];
}

var loginMode = "student", setting = false;
var TIPS = { student: ["欢迎回来", "学生登录，用自己的身份证号", "学生和家长各用各的密码，互不相通。<br>忘了密码，请联系老师重置。"],
  parent: ["家长您好", "家长登录，用孩子的身份证号", "家长账号只能看孩子的情况，不能替孩子操作森林。<br>忘了密码，请联系老师重置。"],
  teacher: ["老师登录", "使用手机号和密码登录", "老师账号可以上传考试成绩、发布班级风采。<br>关闭浏览器标签页后需要重新登录。"] };
function setLogin(m, isNew) {
  loginMode = m; setting = !!isNew;
  document.querySelectorAll("#modeSeg button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-mode") === m); });
  $("modeSeg").classList.toggle("hidden", setting);
  $("studentFields").classList.toggle("hidden", m === "teacher" || setting);
  $("teacherFields").classList.toggle("hidden", m !== "teacher");
  $("newFields").classList.toggle("hidden", !setting);
  $("loginTitle").textContent = setting ? "设置新密码" : TIPS[m][0];
  $("loginSub").textContent = setting ? "第一次登录" + (m === "parent" ? "家长" : "学生") + "账号，请先换一个自己的密码" : TIPS[m][1];
  $("loginFine").innerHTML = setting ? (m === "parent" ? "这个密码请不要告诉孩子。" : "这个密码只有自己知道就好。") + "<br>以后登录都用新密码。" : TIPS[m][2];
  $("loginBtnText").textContent = setting ? "保存并进入" : "进入";
  $("loginErr").textContent = "";
}
$("modeSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) setLogin(b.getAttribute("data-mode")); });

async function enterStudent() {
  var d = await loadStudent();
  S.mode = "student"; S.me = d; S.classKey = d.classKey; S.sig = sigOf(d); S.view = "home";
  document.body.setAttribute("data-role", d.role);
  setProfile(d.name, d.role === "parent" ? "家长" : "学生");
  showApp(); F.pull();
}
function keepToken(t, keep) { S.token = t; store("fam", keep ? t : null); sstore("fam", keep ? null : t); }
async function loadTeacherJS() {
  if (window.Teacher) return;
  await new Promise(function (ok, bad) { var s = document.createElement("script"); s.src = "assets/teacher.js?v=" + (META.v || Date.now()); s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
}
async function enterTeacher(cred) {
  var box = await getJSON("auth/" + cred.fid + ".json");
  if (!box) throw new Error("notfound");
  var vault = await openBox(cred.keyRaw, box);
  await loadTeacherJS();
  S.mode = "teacher"; S.cred = cred; S.classKey = b64ToBytes(vault.classKey);
  await window.Teacher.init(vault);
  S.view = window.Teacher.nav[0].id;
  setProfile("老师", "老师账号");
  showApp();
}
function showApp() {
  $("loginView").classList.add("hidden"); $("appView").classList.remove("hidden");
  render();
}
function logout() {
  store("stu_cred", null); store("fam", null); sstore("fam", null); sstore("tch", null);
  location.reload();
}
$("logoutBtn").onclick = logout;
$("topAvatar").onclick = $("sideAvatar").onclick = function () { if (S.mode === "teacher") { if (confirm("要退出登录吗？")) logout(); } else F.account(); };

$("loginForm").addEventListener("submit", async function (e) {
  e.preventDefault();
  var err = $("loginErr"); err.textContent = "";
  var btn = $("loginBtn"), txt = $("loginBtnText");
  try {
    if (setting) {
      var p1 = $("np1").value, p2 = $("np2").value;
      if (p1.length < 6) { err.textContent = "密码要 6 位以上"; return; }
      if (p1 !== p2) { err.textContent = "两次输入的不一样"; return; }
      btn.disabled = true; txt.textContent = "正在保存…";
      keepToken((await api("password", { pw: p1, keep: $("remember").checked })).token, $("remember").checked);
      $("np1").value = $("np2").value = "";
      await enterStudent();
    } else if (loginMode !== "teacher") {
      var id = $("idInput").value.replace(/\s/g, "").toUpperCase(), sp = $("spInput").value;
      if (!validId(id)) { err.textContent = "身份证号格式不正确，请检查后重新输入"; return; }
      if (!sp) { err.textContent = "请输入密码"; return; }
      btn.disabled = true; txt.textContent = "正在验证…";
      var got = await api("login", { role: loginMode, id: id, pw: sp, keep: $("remember").checked });
      $("spInput").value = "";
      if (got.must) { S.token = got.token; setLogin(loginMode, true); return; }
      keepToken(got.token, $("remember").checked);
      await enterStudent();
    } else {
      var phone = $("phoneInput").value.replace(/\D/g, ""), pw = $("pwInput").value;
      if (!phone || !pw) { err.textContent = "请输入手机号和密码"; return; }
      if (!META) { err.textContent = "网络不太稳定，请刷新页面重试"; return; }
      btn.disabled = true; txt.textContent = "正在验证…";
      var tc = await derive("T:" + phone + ":" + pw);
      await enterTeacher(tc);
      sstore("tch", { k: bytesToB64(tc.keyRaw), f: tc.fid });
      $("pwInput").value = "";
    }
  } catch (ex) {
    err.textContent = ex.message === "notfound"
      ? "手机号或密码不正确" : ex.code ? ex.message : "网络不太稳定，请稍后重试";
    if (setting && ex.code === "login") setLogin(loginMode);
  } finally { btn.disabled = false; txt.textContent = setting ? "保存并进入" : "进入"; }
});

/* ================= 启动 ================= */
async function init() {
  if (!window.crypto || !crypto.subtle) {
    $("loginView").classList.remove("hidden");
    $("loginErr").textContent = "当前浏览器版本过低，请用手机自带浏览器或最新版微信打开";
    return;
  }
  META = await getJSON("meta.json").catch(function () { return null; });      // 只有老师登录要用
  var t = sload("tch");
  if (t) { try { await enterTeacher({ keyRaw: b64ToBytes(t.k), fid: t.f }); return; } catch (e) { sstore("tch", null); } }
  setLogin("student");
  S.token = sload("fam") || load("fam");
  if (S.token) { try { await enterStudent(); return; } catch (e) { if (e.code === "login" || e.code === "must") { store("fam", null); sstore("fam", null); } else $("loginErr").textContent = "网络不太稳定，请刷新页面重试"; S.token = null; } }
  $("loginView").classList.remove("hidden");
}

/* 给老师端用的公共接口 */
window.App = {
  api: api, segs: segs, donut: donut, greet: greet, boardPreview: boardPreview, keepToken: keepToken, logout: logout,
  S: S, $: $, esc: esc, num: num, pct: pct, icon: icon, toast: toast, render: render, go: go, getJSON: getJSON,
  openBox: openBox, sealBox: sealBox, sealBin: sealBin, b64ToBytes: b64ToBytes, bytesToB64: bytesToB64,
  ring: ring, emptyBox: emptyBox, postHTML: postHTML, viewBoard: viewBoard, hydrateImages: hydrateImages, imgCache: imgCache,
  cleanTitle: cleanTitle, examCard: examCard
};
window.Family.use(window.App);
init();
})();
