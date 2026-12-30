/* 学生、家长端的页面：总览、成绩分析、作业和订正、森林、账号。框架在 app.js */
(function () {
"use strict";
var A, C = window.Catalog, R = window.Rules, BASE = 2024;      // BASE：七年级上学期开始的那一年
var st = { subj: "总分", by: "gr", exam: null, only: "all", hw: "hand", tab: "land", tier: -1, plot: null, plotErr: "", busy: false };
function $(id) { return document.getElementById(id); }
function esc(s) { return A.esc(s); }
function n1(v) { return A.num(v, 1); }
function big(e) { return e.scope === "大考"; }

/* ================= 成绩：整理 ================= */
function term(e) { var y = +e.date.slice(0, 4), m = +e.date.slice(5, 7), s = m >= 8 ? y : y - 1; return ["七", "八", "九"][s - BASE] ? ["七", "八", "九"][s - BASE] + (m >= 8 || m === 1 ? "上" : "下") : ""; }
function short(e) { return e.type === "月考" ? "月考" : e.type === "年级单科" ? "练习" : e.type === "班级模拟" ? "模拟" : e.type; }
function val(d, e, k) { var s = d.scores[e.id]; return s && s[k] || null; }
function subjects(d) { return ["总分", "语文", "数学", "英语", "物理", "化学", "道法", "历史"].filter(function (k) { return d.exams.filter(function (e) { return big(e) && val(d, e, k); }).length >= (k === "化学" ? 1 : 2); }); }
function beat(v) { return v.gr ? (v.gn - v.gr) / v.gn : null; }      // 超过年级百分之几。每次人数不同，这样比才公平
function ranked(d, k) { return d.exams.filter(function (e) { var v = val(d, e, k); return big(e) && v && v.gr; }); }
/* 近期水平：最近 4 次大考，越重要、越近的分量越大 */
function level(d, k, skip) {
  var l = ranked(d, k), end = l.length - (skip || 0), a = l.slice(Math.max(0, end - 4), Math.max(0, end)); if (!a.length) return null;
  var w = 0, s = 0; a.forEach(function (e, i) { var q = e.w * Math.pow(.8, a.length - 1 - i); w += q; s += q * beat(val(d, e, k)); });
  var last = val(d, l[l.length - 1], k).gn; return { p: s / w, n: a.length, rank: Math.max(1, Math.round((1 - s / w) * last)) };
}
function before(d, e, k) { var l = ranked(d, k), i = l.indexOf(e); return i > 0 ? { e: l[i - 1], v: val(d, l[i - 1], k) } : null; }
function move(n) { return n > 0 ? '<span class="mv up">↑ ' + n + "</span>" : n < 0 ? '<span class="mv dn">↓ ' + -n + "</span>" : '<span class="mv">持平</span>'; }
function lastBig(d) { var l = d.exams.filter(function (e) { return big(e) && d.scores[e.id]; }); return l[l.length - 1] || null; }

/* ================= 趋势图 ================= */
function niceRange(vs) {
  var lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs), pad = Math.max(3, (hi - lo) * .15); lo = Math.max(1, lo - pad); hi += pad;
  var step = [1, 2, 5, 10, 20, 25, 50, 100].find(function (s) { return (hi - lo) / s <= 5; }) || 100, t = []; for (var x = Math.ceil(lo / step) * step; x <= hi; x += step) t.push(x); return { lo: lo, hi: hi, ticks: t };
}
function trend(d, k, by, W, mini) {
  var pts = d.exams.map(function (e) { return { e: e, v: val(d, e, k) }; }).filter(function (p) { return p.v && p.v[by]; });
  if (!mini && pts.length < 1) return A.emptyBox("这一科还没有" + (by === "gr" ? "年级" : "班级") + "排名", "exam");
  if (mini) pts = pts.filter(function (p) { return big(p.e); });
  var H = mini ? 56 : W < 520 ? 250 : 300, L = mini ? 4 : 40, Rr = mini ? 8 : 18, T = mini ? 8 : 22, B = mini ? 8 : 44, r = niceRange(pts.map(function (p) { return p.v[by]; }));
  var x = function (i) { return pts.length < 2 ? (L + W - Rr) / 2 : L + 10 + i * (W - L - Rr - 20) / (pts.length - 1); }, y = function (v) { return T + (v - r.lo) / (r.hi - r.lo) * (H - T - B); };
  var main = [], s = ""; pts.forEach(function (p, i) { p.x = x(i); p.y = y(p.v[by]); if (big(p.e)) main.push(p); });
  var line = main.map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join("");
  if (mini) { var z = main[main.length - 1]; return '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="' + H + '" aria-hidden="true"><path d="' + line + '" class="ln"/>' + (z ? '<circle cx="' + z.x + '" cy="' + z.y + '" r="4.5" class="pt last"/>' : "") + "</svg>"; }
  r.ticks.forEach(function (t) { s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(t) + '" y2="' + y(t) + '" class="gd"/><text x="' + (L - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + t + "</text>"; });
  var g = []; pts.forEach(function (p, i) { var t = term(p.e), q = g[g.length - 1]; if (q && q.t === t) q.b = i; else g.push({ t: t, a: i, b: i }); });      // 学期分段
  var step = pts.length > 1 ? x(1) - x(0) : W; g.forEach(function (q, i) { var a = i ? x(q.a) - step / 2 : L, b = i < g.length - 1 ? x(q.b) + step / 2 : W - Rr; if (i % 2) s += '<rect x="' + a + '" y="' + (T - 14) + '" width="' + (b - a) + '" height="' + (H - T - B + 24) + '" class="bd"/>'; s += '<text x="' + (a + b) / 2 + '" y="' + (H - 6) + '" text-anchor="middle" class="tm">' + (b - a > 60 ? q.t.replace("上", "年级上").replace("下", "年级下") : q.t) + "</text>"; });
  s += '<path d="' + line + '" class="ln"/>';
  var sel = st.exam && pts.find(function (p) { return p.e.id === st.exam; });
  if (sel) s += '<line x1="' + sel.x + '" x2="' + sel.x + '" y1="' + (T - 10) + '" y2="' + (H - B + 8) + '" class="cu"/>';
  var last = main[main.length - 1], best = main.slice().sort(function (a, b) { return a.v[by] - b.v[by]; })[0];
  pts.forEach(function (p, i) {
    var on = sel === p, rr = big(p.e) ? 3.5 + p.e.w * .6 : 4; s += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (on ? rr + 2 : rr) + '" class="pt' + (big(p.e) ? "" : " sm") + (on ? " on" : "") + '"/>';
    if (on || p === last || p === best) { var edge = i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"; if (on || !sel || Math.abs(p.x - sel.x) > 34) s += '<text x="' + (edge === "end" ? p.x + 8 : edge === "start" ? p.x - 8 : p.x) + '" y="' + (p.y - rr - 8) + '" text-anchor="' + edge + '" class="vl">' + p.v[by] + "</text>"; }
    if (step >= 44) s += '<text x="' + p.x + '" y="' + (H - B + 22) + '" text-anchor="middle">' + short(p.e) + "</text>";
    s += '<rect x="' + (p.x - step / 2) + '" y="0" width="' + step + '" height="' + (H - 20) + '" fill="transparent" data-pt="' + esc(p.e.id) + '" data-x="' + p.x + '" data-y="' + p.y + '"/>';
  });
  return '<div class="trend"><svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(k) + '排名趋势，数值在下方历次考试里也能查到">' + s + '</svg><div class="tip hidden"></div></div>';
}
function tipHTML(d, e) { var v = val(d, e, st.subj); return "<b>" + esc(e.title) + "</b><span>" + e.date.replace(/-/g, ".") + "</span><div>" + esc(st.subj) + " " + n1(v.s) + " 分</div><div>" + (v.gr ? "年级第 " + v.gr + "（共 " + v.gn + " 人）" : "") + "</div><div>班级第 " + v.cr + "</div>"; }

/* ================= 成绩页 ================= */
function pickBar(name, opts, cur) { return '<div class="pick" role="tablist">' + opts.map(function (o) { return '<button role="tab" aria-selected="' + (o[0] === cur) + '" class="' + (o[0] === cur ? "on" : "") + '" data-' + name + '="' + esc(o[0]) + '">' + esc(o[1]) + "</button>"; }).join("") + "</div>"; }
function summary(d, k) {
  var a = level(d, k), b = level(d, k, 4), l = ranked(d, k); if (!a) return "";
  var best = l.slice().sort(function (x, y) { return beat(val(d, y, k)) - beat(val(d, x, k)); })[0], bv = val(d, best, k), df = b && b.n === 4 && a.n === 4 ? b.rank - a.rank : null;
  return '<div class="facts"><div><span>近期水平</span><b class="num">约第 ' + a.rank + " 名</b><small>近 " + a.n + " 次大考加权，超过年级 " + Math.round(a.p * 100) + "%</small></div>" +
    "<div><span>和再往前 4 次比</span><b class=\"num\">" + (df == null ? "—" : Math.abs(df) <= 5 ? "基本稳定" : (df > 0 ? "进步 " : "退步 ") + Math.abs(df) + " 名") + "</b><small>" + (df == null ? "大考还不够 8 次" : "上一段约第 " + b.rank + " 名") + "</small></div>" +
    '<div><span>最好的一次</span><b class="num">第 ' + bv.gr + " 名</b><small>" + esc(best.title) + "</small></div></div>";
}
function profile(d) {
  var t = level(d, "总分"), ks = subjects(d).filter(function (k) { return k !== "总分" && level(d, k) && ranked(d, k).indexOf(lastBig(d)) >= 0 || ["语文", "数学", "英语", "物理", "化学"].indexOf(k) >= 0 && level(d, k); }); if (!t || !ks.length) return "";
  var rows = ks.map(function (k) { return { k: k, l: level(d, k) }; }).sort(function (a, b) { return b.l.p - a.l.p; }), hi = rows.filter(function (r) { return r.l.p - t.p >= .05; }), lo = rows.filter(function (r) { return r.l.p - t.p <= -.05; }).reverse();
  var say = hi.length || lo.length ? (hi.length ? "<b>" + hi.map(function (r) { return r.k; }).join("、") + "</b>在帮总分往上拉" : "") + (hi.length && lo.length ? "，" : "") + (lo.length ? "<b>" + lo.map(function (r) { return r.k; }).join("、") + "</b>比总分的位置低，提升空间最大" : "") + "。" : "各科比较均衡，没有明显偏科。";
  return '<div class="card"><div class="card-h"><h3>各科强弱</h3></div><p class="say">' + say + '</p><div class="prof">' + rows.map(function (r) { return '<button data-subj="' + r.k + '"><span>' + r.k + '</span><i class="tr"><i class="fl" style="width:' + r.l.p * 100 + '%"></i><i class="mk" style="left:' + t.p * 100 + '%"></i></i><b class="num">约 ' + r.l.rank + "</b></button>"; }).join("") + '</div><p class="note">条越长，超过的人越多。竖线是总分所在的位置，右边是近期年级名次。' + (level(d, "化学") && level(d, "化学").n < 3 ? "化学只考过 " + level(d, "化学").n + " 次，仅供参考。" : "") + "</p></div>";
}
function detail(d, e) {
  if (!e) return ""; var s = d.scores[e.id], ks = e.keys.filter(function (k) { return s[k]; }), single = e.subject !== "全科", h = "";
  h += '<div class="card" id="examDetail"><div class="ex-h"><div><div class="tags"><span class="pill' + (big(e) ? " y" : "") + '">' + esc(e.type) + '</span><span class="pill">' + e.date.replace(/-/g, ".") + '</span><span class="pill">' + (e.grade ? "全年级 " + e.n + " 人" : "本班") + "</span></div><h3>" + esc(e.title) + "</h3></div>";
  var m = s[ks[0]]; h += '<div class="ex-s"><b class="num">' + n1(m.s) + "</b><span>" + esc(ks[0]) + "</span></div></div>";
  h += '<table class="sc"><thead><tr><th>科目</th><th>得分</th><th>年级</th><th>比上次</th><th>班级</th><th>班级平均</th></tr></thead><tbody>' + ks.map(function (k) {
    var v = s[k], b = big(e) && v.gr ? before(d, e, k) : null, df = v.s - v.ca;
    return "<tr><th>" + esc(k) + '</th><td><b class="num">' + n1(v.s) + "</b>" + (v.ab ? "<small>A " + n1(v.ab[0]) + "　B " + n1(v.ab[1]) + "</small>" : "") + '</td><td class="num">' + (v.gr || "—") + "</td><td>" + (b ? move(b.v.gr - v.gr) : "—") + '</td><td class="num">' + v.cr + "</td><td><span class=\"num\">" + n1(v.ca) + "</span><small>" + (df >= 0 ? "高 " : "低 ") + n1(Math.abs(df)) + "</small></td></tr>";
  }).join("") + "</tbody></table>";
  var prev = big(e) && before(d, e, ks[0]); if (prev) h += '<p class="note">年级、班级两列是名次，“比上次”指' + esc(prev.e.title) + "的年级名次变化。" + (e.title.indexOf("九") === 0 && !single ? "总分里物理、化学按折合分计算。" : "") + "</p>";
  if (s.kp && e.kp) h += "<h4>考点掌握</h4><div class=\"kps\">" + e.kp.map(function (t, i) { return [t, s.kp[i]]; }).filter(function (x) { return x[1] != null; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (x) { return "<div><span>" + esc(x[0]) + '</span><i class="tr"><i class="fl" style="width:' + x[1] * 100 + '%"></i></i><b class="num">' + Math.round(x[1] * 100) + "%</b></div>"; }).join("") + "</div>";
  if (s.it && e.items) {
    var it = e.items, lost = it.no.map(function (q, i) { return { q: q, got: s.it[i] || 0, full: it.full[i], rate: it.rate[i] }; }), pick = lost.filter(function (q) { return q.rate >= .6 && q.got < q.full * .6; }).sort(function (a, b) { return (b.full - b.got) * b.rate - (a.full - a.got) * a.rate; }).slice(0, 5);
    h += "<h4>逐题得分</h4>" + (pick.length ? '<p class="say">最值得先捡回来的是第 <b>' + pick.map(function (q) { return q.q; }).join("、") + "</b> 题，班上多数同学都拿到了分。</p>" : "") + '<div class="its">' + lost.map(function (q) { var r = q.full ? q.got / q.full : 0; return '<div class="' + (r >= .999 ? "f" : r > 0 ? "h" : "z") + '" title="班级得分率 ' + Math.round(q.rate * 100) + '%"><span>' + q.q + "</span><b class=\"num\">" + n1(q.got) + "<i>/" + n1(q.full) + "</i></b></div>"; }).join("") + '</div><div class="legend"><span><i class="k f"></i>满分</span><span><i class="k h"></i>得了一部分</span><span><i class="k z"></i>没得分</span></div>';
  }
  return h + "</div>";
}
function exams(d) {
  var has = d.exams.filter(function (e) { return d.scores[e.id]; }); if (!has.length) return '<div class="card">' + A.emptyBox("暂无考试记录", "exam") + "</div>";
  var ks = subjects(d); if (ks.indexOf(st.subj) < 0) st.subj = ks[0] || "数学"; if (!st.exam || !d.scores[st.exam]) st.exam = (lastBig(d) || has[has.length - 1]).id;
  var list = has.filter(function (e) { return st.only === "all" || (st.only === "big") === big(e); }).slice().reverse(), g = [];
  list.forEach(function (e) { var t = term(e), q = g[g.length - 1]; if (q && q.t === t) q.l.push(e); else g.push({ t: t, l: [e] }); });
  return '<div class="card"><div class="card-h wrap"><h3>初中以来的排名走势</h3>' + pickBar("by", [["gr", "年级排名"], ["cr", "班级排名"]], st.by) + "</div>" + pickBar("subj", ks.map(function (k) { return [k, k]; }), st.subj) + '<div id="trend"></div><div class="legend"><span><i class="k l"></i>大考（月考、期中、期末），圆点越大越重要</span>' + (st.subj === "数学" ? '<span><i class="k o"></i>小测和单科练习，不连线</span>' : "") + "<span>越靠上名次越好，点一下看那次考试</span></div>" + summary(d, st.subj) + "</div>" +
    '<div class="grid g-ex"><div>' + detail(d, d.exams.find(function (e) { return e.id === st.exam; })) + "</div><div>" + profile(d) + "</div></div>" +
    '<div class="section-title">历次考试' + pickBar("only", [["all", "全部"], ["big", "大考"], ["small", "单科和小测"]], st.only) + '</div><div class="card list">' + g.map(function (q) {
      return "<h4>" + (q.t ? q.t.replace("上", "年级上学期").replace("下", "年级下学期") : "其他") + "</h4>" + q.l.map(function (e) {
        var s = d.scores[e.id], k = e.keys.find(function (k) { return s[k]; }), v = s[k], b = big(e) && v.gr ? before(d, e, k) : null;
        return '<button class="er' + (e.id === st.exam ? " on" : "") + '" data-exam="' + esc(e.id) + '"><span class="t"><b>' + esc(e.title) + "</b><small>" + e.date.replace(/-/g, ".") + "　" + esc(e.type) + (e.subject !== "全科" ? "　" + esc(e.subject) : "") + '</small></span><span class="s num">' + n1(v.s) + '</span><span class="r"><b class="num">' + (v.gr ? "年级 " + v.gr : "班级 " + v.cr) + "</b>" + (b ? move(b.v.gr - v.gr) : "") + "</span></button>";
      }).join("");
    }).join("") + "</div>";
}

/* ================= 作业和订正 ================= */
function bucket(g) { return g == null ? "none" : g === "未交" ? "miss" : typeof g === "number" ? "num" : /^[A-E]/.test(g) ? g[0] : "X"; }
function hwStat(d) { var all = 0, ok = 0, miss = []; d.homework.forEach(function (t) { t.items.forEach(function (i) { if (i[1] == null || /没书/.test(i[1])) return; all++; if (i[1] === "未交") miss.push(i[0]); else ok++; }); }); return { all: all, ok: ok, miss: miss }; }
function mark(v) { var b = bucket(v); return '<span class="grade ' + ({ A: "gA", B: "gB", C: "gC", D: "gD", E: "gD", miss: "gD", num: "gN" }[b] || "gX") + '">' + (b === "none" ? "未登记" : b === "num" ? n1(v) + " 分" : esc(v)) + "</span>"; }
function hand(d) {
  if (!d.homework.length) return '<div class="card">' + A.emptyBox("暂无作业记录", "book") + "</div>";
  var s = hwStat(d), sc = d.homework.find(function (t) { return t.kind === "score"; }), gr = d.homework.filter(function (t) { return t.kind === "grade"; }), cnt = { A: 0, B: 0, C: 0, D: 0, E: 0 }; gr.forEach(function (t) { t.items.forEach(function (i) { var b = bucket(i[1]); if (b in cnt) cnt[b]++; }); }); var tot = cnt.A + cnt.B + cnt.C + cnt.D + cnt.E;
  var h = '<div class="grid g-2"><div class="card accent"><div class="card-h"><h3>提交情况</h3></div><div class="ring-row">' + A.ring(s.all ? s.ok / s.all : 0, { color: "var(--coral)", track: "rgba(255,255,255,.55)", label: "提交率" }) + '<div class="stat-tile"><div class="v num">' + s.ok + '<span class="muted" style="font-size:16px"> / ' + s.all + '</span></div><div class="s">已交次数</div></div></div>' + (s.miss.length ? '<p class="say">没交的 ' + s.miss.length + " 次：" + esc(s.miss.slice(-6).reverse().join("、")) + (s.miss.length > 6 ? " 等" : "") + "</p>" : '<p class="say">每一次都交了，很好。</p>') + "</div>";
  h += '<div class="card"><div class="card-h"><h3>作业等级</h3><span class="muted">' + tot + " 次评级</span></div>" + (tot ? '<div class="dist">' + ["A", "B", "C", "D"].map(function (k) { var v = cnt[k] + (k === "D" ? cnt.E : 0); return '<div class="dist-row"><span class="grade ' + { A: "gA", B: "gB", C: "gC", D: "gD" }[k] + '">' + k + '</span><div class="bar"><span style="width:' + v / tot * 100 + '%;background:var(--ink-2)"></span></div><b class="num">' + v + "</b></div>"; }).join("") + "</div>" : A.emptyBox("暂无等级", "book")) + "</div></div>";
  return h + '<div class="grid g-2 top">' + (sc ? [sc] : []).concat(gr).map(function (t) { return '<div class="card"><div class="card-h"><h3>' + esc(t.title) + '</h3><span class="muted">最新在上</span></div><div class="hw-list scroll">' + t.items.slice().reverse().map(function (i) { return '<div class="hw-item"><div class="t"><b>' + esc(i[0]) + "</b></div>" + mark(i[1]) + "</div>"; }).join("") + "</div>" + (t.kind === "score" ? '<p class="note">每次的题目和难度都不同，分数不适合前后直接比较。</p>' : "") + "</div>"; }).join("") + "</div>";
}
function wk(w) { var p = w.items.filter(function (i) { return i[1] === true; }).length; return { p: p, n: w.items.length, r: w.items.length ? p / w.items.length : 0 }; }
function fix(d) {
  var ws = d.corrections; if (!ws.length) return '<div class="card">' + A.emptyBox("暂无订正记录", "checkc") + "</div>";
  var all = 0, ok = 0; ws.forEach(function (w) { var k = wk(w); all += k.n; ok += k.p; }); var todo = []; ws.slice(0, 3).forEach(function (w) { w.items.forEach(function (i) { if (i[1] !== true) todo.push([i[0], i[1] !== false]); }); });
  return '<div class="grid g-2"><div class="card dark"><div class="card-h"><h3>累计过关</h3></div><div class="ring-row">' + A.ring(ok / all, { color: "var(--accent)", track: "var(--dark-2)", label: "累计过关率" }) + '<div class="stat-tile"><div class="v num" style="color:var(--on-dark)">' + ok + '<span style="font-size:16px;color:var(--on-dark-muted)"> / ' + all + '</span></div><div class="s" style="color:var(--on-dark-muted)">过关项数</div></div></div></div>' +
    '<div class="card"><div class="card-h"><h3>最近还没过关</h3><span class="muted">' + todo.length + " 项</span></div>" + (todo.length ? '<div class="tags">' + todo.map(function (t) { return '<span class="pill' + (t[1] ? " y" : "") + '">' + esc(t[0]) + (t[1] ? "　要改错" : "") + "</span>"; }).join("") + '</div><p class="note">黄色的已经交过，还有错题要改；其余的还没有交订正。</p>' : '<p class="say">最近三周都过关了。</p>') + "</div></div>" +
    '<div class="section-title">每一周</div><div class="grid g-2">' + ws.map(function (w) {
      var k = wk(w); return '<div class="card week"><div class="week-h"><div><h3>' + esc(A.cleanTitle(w.title)) + '</h3><span class="muted">过关 ' + k.p + " / " + k.n + '</span></div><span class="pill ' + (k.r === 1 ? "up" : "") + '">' + (k.r === 1 ? "全部过关" : A.pct(k.r)) + '</span></div><div class="tiles">' + w.items.map(function (i) { return i[1] === true ? '<div class="tile ok"><span class="mk">' + A.icon("check") + "</span><span>" + esc(i[0]) + "</span></div>" : '<div class="tile' + (i[1] === false ? "" : " other") + '"><span class="mk">' + (i[1] === false ? "" : "!") + "</span><span>" + esc(i[0]) + "</span></div>"; }).join("") + "</div></div>";
    }).join("") + "</div>";
}
function homework(d) { return '<div class="tabrow">' + pickBar("hw", [["hand", "提交情况"], ["fix", "订正情况"]], st.hw) + "</div>" + (st.hw === "hand" ? hand(d) : fix(d)); }

/* ================= 总览 ================= */
function home(d) {
  var e = lastBig(d), h = "", kid = d.role === "parent";
  if (e) { var k = e.keys.find(function (k) { return d.scores[e.id][k]; }), v = d.scores[e.id][k], b = v.gr ? before(d, e, k) : null, lv = level(d, k);
    h += '<div class="card dark hero span-2" data-go="exams"><div class="tag-row"><span class="pill y">最近一次大考</span><span class="pill dk">' + e.date.replace(/-/g, ".") + '</span></div><div class="hero-row"><div><h2>' + esc(e.title) + '</h2><div class="big-score num">' + n1(v.s) + "<small>" + esc(k) + '</small></div></div><div class="chips">' + (v.gr ? '<div class="chip-stat"><b class="num">' + v.gr + "</b><span>年级排名</span></div>" : "") + '<div class="chip-stat"><b class="num">' + v.cr + "</b><span>班级排名</span></div>" + (b ? '<div class="chip-stat"><b class="num">' + (b.v.gr === v.gr ? "持平" : (b.v.gr > v.gr ? "↑ " : "↓ ") + Math.abs(b.v.gr - v.gr)) + "</b><span>比上次大考</span></div>" : "") + "</div></div>" + (lv ? '<div class="hero-mini">' + trend(d, k, "gr", 600, true) + "</div>" : "") + "</div>"; }
  else h += '<div class="card dark hero span-2"><h2>' + esc(d.name) + "的学习空间</h2></div>";
  h += '<div class="card fcard" data-go="forest"><div class="card-h"><h3>' + (kid ? "孩子的森林" : "我的森林") + '</h3></div><div id="homeForest">' + homeForest() + "</div></div>";
  var s = hwStat(d), w = d.corrections.find(function (w) { return w.items.some(function (i) { return i[1] !== false; }); }) || d.corrections[0], last = []; d.homework.forEach(function (t) { last = last.concat(t.items.slice(-3).reverse()); });
  if (s.all) h += '<div class="card sage" data-go="homework" data-hwgo="hand"><div class="card-h"><h3>作业提交</h3></div><div class="stat-tile"><div class="v num">' + s.ok + '<span style="font-size:18px"> / ' + s.all + '</span></div><div class="s">' + (s.miss.length ? "有 " + s.miss.length + " 次没交" : "每次都交了") + '</div></div><div class="tags" style="margin-top:12px">' + last.slice(0, 5).map(function (i) { return mark(i[1]); }).join("") + "</div></div>";
  if (w) { var q = wk(w); h += '<div class="card accent span-2" data-go="homework" data-hwgo="fix"><div class="card-h"><h3>订正过关</h3><span class="pill">' + esc(A.cleanTitle(w.title)) + '</span></div><div class="ring-row">' + A.ring(q.r, { color: "var(--coral)", track: "rgba(255,255,255,.55)", label: "本周过关" }) + '<div style="flex:1;min-width:0"><div class="v big num">' + q.p + "<small> / " + q.n + " 项</small></div>" + (q.p < q.n ? '<p class="say">还差：' + esc(w.items.filter(function (i) { return i[1] !== true; }).slice(0, 4).map(function (i) { return i[0]; }).join("、")) + (q.n - q.p > 4 ? " 等" : "") + "</p>" : '<p class="say">这周全部过关。</p>') + "</div></div></div>"; }
  return '<div class="grid g-3">' + h + '<div class="card span-all tablet-only"><div class="card-h"><h3>班级风采</h3><button class="link" data-go="board">更多 ' + A.icon("arrow") + "</button></div>" + A.boardPreview(d, 2) + "</div></div>";
}
function homeForest() {
  var p = st.plot; if (!p) return '<div class="loading"><div class="spinner"></div></div>'; var i = Object.keys(p.tiles).sort(function (a, b) { return p.tiles[b].grow - p.tiles[a].grow; })[0];
  return '<div class="mini-land">' + tile(p, +i, 160) + '</div><p class="say">' + esc(p.mood) + '</p><div class="tags"><span class="pill">' + p.grown + ' 棵长成</span><span class="pill">水分 ' + p.water + "%</span>" + (A.S.me.role === "student" && p.gifts.length ? '<span class="pill y">有礼包</span>' : "") + "</div>";
}

/* ================= 森林 ================= */
function sprite(id, k, w, dead) {      // 一张图里横排四个阶段
  var t = R.tree(id), s = t.st[k], z = w / 400 * 1.2 / .62 * (k === 0 ? 1.25 : 1);
  return { w: s[1] * z, h: s[2] * z, rx: s[3] * z, ry: s[4] * z, css: "width:" + s[1] * z + "px;height:" + s[2] * z + "px;background:url(assets/forest/p" + t.id + ".webp) " + -s[0] * z + "px 0/" + t.w * z + "px auto no-repeat" + (dead ? ";filter:grayscale(.85) brightness(.75)" : "") };
}
function tree(id, k, w, dead, x, y, sway) { var s = sprite(id, k, w, dead); return '<i class="tree' + (sway ? " sway" : "") + '" style="' + s.css + ";left:" + (x - s.rx) + "px;top:" + (y - s.ry) + "px;transform-origin:" + s.rx + "px " + s.ry + "px;animation-delay:" + -(x * 7 % 5).toFixed(1) + 's"></i>'; }
function tile(p, i, w) {
  var l = R.landOf(p.skin), lh = w * l.r, up = w * .62, t = p.tiles[i], cy = up + lh * .5; if (t) up = Math.max(up, sprite(t.sp, R.stage(t.grow), w).ry - lh * .62 + 6); cy = up + lh * .62;
  return '<span class="tile3" style="width:' + w + "px;height:" + (up + lh) + 'px"><img src="assets/forest/l' + l.no + '.webp" alt="" style="top:' + up + "px;width:" + w + 'px">' + (t ? tree(t.sp, R.stage(t.grow), w, t.dead, w / 2, cy - lh * .1, !t.dead) : '<b class="plus" style="top:' + (up + lh * .4) + 'px">' + (A.S.me.role === "student" ? "+" : "") + "</b>") + "</span>";
}
function when(t) { var a = new Date((t + 28800) * 1000), z = function (n) { return ("0" + n).slice(-2); }; return a.getUTCMonth() + 1 + "月" + a.getUTCDate() + "日 " + z(a.getUTCHours()) + ":" + z(a.getUTCMinutes()); }
var HIST = { pass: ["订正过关，下雨了，树长高了", "+10"], "try": ["交了订正，还没过关", "+2"], dry: ["没有新的过关，水分少了一些", ""], dead: ["水分用完，小树枯了", ""], feed: ["施了一袋肥料", ""] };
function histLine(h) {
  var a = HIST[h[1]], v = h[2], c = h[3]; if (!a) a = h[1] === "buy" ? ["买了一棵" + R.tree(v).name, "−" + c] : h[1] === "plant" ? ["种下了" + R.tree(String(v).split("@")[0]).name, ""] : h[1] === "bag" ? ["买了一袋肥料", "−" + c] : h[1] === "gift" ? ["拆开了礼包「" + String(v).split("|")[0] + "」", "+" + String(v).split("~")[1]] : h[1] === "use" ? ["土地换成" + R.landOf(v).name, ""] : ["买了土地" + R.landOf(v).name, "−" + c];
  return '<div class="hl"><span>' + when(h[0]) + "</span><b>" + esc(a[0]) + "</b><i class=\"num\">" + a[1] + "</i></div>";
}
function gauge(n, v, c) { return '<div class="gg"><span>' + n + '</span><i class="tr"><i class="fl" style="width:' + v + "%;background:" + c + '"></i></i><b class="num">' + v + "%</b></div>"; }
function forest(d) {
  var p = st.plot; if (!p) return '<div class="card">' + (st.plotErr ? A.emptyBox(st.plotErr, "tree") : '<div class="loading"><div class="spinner"></div></div>') + "</div>";
  var me = d.role === "student", tab = me ? st.tab : "land", have = me ? Object.keys(p.stock).reduce(function (s, k) { return s + p.stock[k]; }, 0) + p.bags + p.gifts.length : 0;
  return (me ? '<div class="tabrow">' + pickBar("ftab", [["land", "林地"], ["shop", "商店"], ["bag", "仓库" + (have ? " " + have : "")]], tab) + '<span class="coin num"><i></i>' + Math.max(0, p.coins) + "</span></div>" : "") + (tab === "land" ? landView(p, me) : tab === "shop" ? shopView(p) : bagView(p));
}
function landView(p, me) {
  var wet = p.hist.length && p.hist.some(function (h) { return h[1] === "pass" && Date.now() / 1000 - h[0] < 43200; }), sky = p.dead || p.water < 15 ? "dry" : wet ? "rain" : "fair";
  return '<div class="scene ' + sky + '"><div class="sun"></div><div class="cloud a"></div><div class="cloud b"></div>' + (sky === "rain" ? '<div class="drops">' + Array.apply(null, { length: 26 }).map(function (_, i) { return '<i style="left:' + (i * 37 % 100) + "%;animation-delay:-" + (i * .13 % 1.1).toFixed(2) + 's"></i>'; }).join("") + "</div>" : "") + '<div class="lots" id="field"></div><div class="mood">' + esc(p.mood) + "</div></div>" +
    '<div class="grid g-2 top"><div class="card">' + gauge("水分", p.water, "#4a90c4") + gauge("肥力", p.fert, "var(--sage)") + '<div class="facts f3"><div><span>土地</span><b class="num">' + p.lands + " 片</b></div><div><span>长成</span><b class=\"num\">" + p.grown + " 棵</b></div><div><span>过关</span><b class=\"num\">" + p.passed + ' 项</b></div></div><p class="note">' + (p.goal ? esc(p.goal) + "。" : "") + "再过 " + p.next + " 关开一片新地。</p>" + (me ? '<button class="btn btn-ghost btn-sm" data-act="feed"' + (p.bags && p.fert < 100 ? "" : " disabled") + ">施一袋肥料（有 " + p.bags + " 袋）</button>" : '<p class="note">家长账号只能看，不能替孩子操作。</p>') + "</div>" +
    '<div class="card"><div class="card-h"><h3>成长记录</h3></div><div class="hist">' + (p.hist.length ? p.hist.map(histLine).join("") : A.emptyBox("订正过关后会有记录", "tree")) + "</div></div></div>";
}
function fillField() {
  var f = $("field"), p = st.plot; if (!f || !p) return; var W = f.clientWidth, n = p.lands, col = n === 1 ? 1 : n <= 4 ? 2 : n <= 9 || W < 560 ? 3 : n <= 16 ? 4 : 5, w = Math.min(n === 1 ? 300 : 250, W / col * .96);
  var h = ""; for (var i = 0; i < n; i++) h += '<button class="spot" data-spot="' + i + '" aria-label="' + (p.tiles[i] ? R.tree(p.tiles[i].sp).name : "空地") + '">' + tile(p, i, w) + "</button>"; f.style.maxWidth = col * (w + 10) + "px"; f.innerHTML = h;
}
function pic(id, k, box, cls) { var t = R.tree(id), s = t.st[k], z = Math.min(box / s[1], box / s[2]); return '<i class="pic ' + (cls || "") + '" style="width:' + s[1] * z + "px;height:" + s[2] * z + "px;background:url(assets/forest/p" + t.id + ".webp) " + -s[0] * z + "px 0/" + t.w * z + 'px auto no-repeat"></i>'; }
function tierOf(t) { return t.price < 30 ? 0 : t.price < 50 ? 1 : t.price < 90 ? 2 : t.price < 150 ? 3 : 4; }
function shopView(p) {
  var tabs = [[-1, "全部"]].concat(C.tiers.map(function (t, i) { return [i, t]; })).concat([[9, "土地"], [8, "肥料"]]), h = "";
  if (st.tier === 9) h = C.lands.map(function (l) { return '<button class="good" data-land="' + l.id + '"><span class="pb"><img src="assets/forest/l' + l.no + '.webp" alt=""></span><b>' + l.name + "</b><small>" + (p.skin === l.id ? "正在用" : p.skins[l.id] ? "已有" : '<i class="gc"></i>' + l.price) + "</small></button>"; }).join("");
  else if (st.tier === 8) h = '<button class="good" data-fert="1"><span class="pb sack">肥</span><b>肥料</b><small><i class="gc"></i>' + C.fert + "</small></button>";
  else h = C.trees.filter(function (t) { return st.tier < 0 || tierOf(t) === st.tier; }).map(function (t) { return '<button class="good' + (p.coins < t.price ? " poor" : "") + '" data-tree="' + t.id + '"><span class="pb" data-pic="' + t.id + '"></span><b>' + t.name + '</b><small><i class="gc"></i>' + t.price + "</small></button>"; }).join("");
  return pickBar("tier", tabs, st.tier) + '<div class="goods">' + h + "</div>";
}
function bagView(p) {
  var g = p.gifts.map(function (x) { return '<button class="good gift" data-gift="' + esc(x[0]) + '"><span class="pb gb"><i></i></span><b>' + esc(x[3]) + "</b><small>点一下拆开</small></button>"; }).join(""), t = Object.keys(p.stock).map(function (k) { return '<button class="good" data-seed="' + k + '"><span class="pb" data-pic="' + k + '"></span><b>' + R.tree(k).name + "</b><small>× " + p.stock[k] + "</small></button>"; }).join(""), f = p.bags ? '<button class="good" data-act="feed"><span class="pb sack">肥</span><b>肥料</b><small>× ' + p.bags + "，点一下施肥</small></button>" : "", l = C.lands.filter(function (l) { return p.skins[l.id]; }).map(function (l) { return '<button class="good" data-land="' + l.id + '"><span class="pb"><img src="assets/forest/l' + l.no + '.webp" alt=""></span><b>' + l.name + "</b><small>" + (p.skin === l.id ? "正在用" : "点一下换上") + "</small></button>"; }).join("");
  return (g ? '<div class="section-title">礼包</div><div class="goods">' + g + "</div>" : "") + '<div class="section-title">树苗和肥料</div>' + (t || f ? '<div class="goods">' + t + f + "</div>" : '<div class="card">' + A.emptyBox("还没有树苗，去商店看看", "box") + "</div>") + '<div class="section-title">土地</div><div class="goods">' + l + "</div>";
}
var eye = window.IntersectionObserver && new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { eye.unobserve(e.target); e.target.innerHTML = pic(e.target.getAttribute("data-pic"), 3, 104); } }); }, { rootMargin: "300px" });
function lazyPics(root) { root.querySelectorAll("[data-pic]").forEach(function (x) { if (eye) eye.observe(x); else x.innerHTML = pic(x.getAttribute("data-pic"), 3, 104); }); }

/* ---------- 弹窗和操作 ---------- */
function sheet(h) { $("sheetBox").innerHTML = '<button class="x" data-close aria-label="关闭">' + A.icon("x") + "</button>" + h; $("sheet").classList.remove("hidden"); lazyPics($("sheetBox")); }
function shut() { $("sheet").classList.add("hidden"); }
async function act(kind, val, at, say) {
  if (st.busy) return false; st.busy = true; document.body.classList.add("busy");
  try { st.plot = (await A.api("act", { kind: kind, val: val, at: at })).plot; if (say) A.toast(say); A.render(); return true; }
  catch (e) { if (e.code === "login") return A.logout(); A.toast(e.message); return false; } finally { st.busy = false; document.body.classList.remove("busy"); }
}
async function pull() { if (A.S.mode !== "student") return; try { var p = (await A.api("forest")).plot, old = JSON.stringify(st.plot); st.plot = p; st.plotErr = ""; if (old !== JSON.stringify(p)) { if (A.S.view === "forest" && $("sheet").classList.contains("hidden")) A.render(); else if ($("homeForest")) $("homeForest").innerHTML = homeForest(); } } catch (e) { if (!st.plot) { st.plotErr = e.message; if (A.S.view === "forest") A.render(); } } }
function treeSheet(id) { var t = R.tree(id), p = st.plot, left = Math.max(0, p.coins) - t.price; sheet('<div class="stages">' + [0, 1, 2, 3].map(function (k) { return "<div>" + pic(id, k, 76) + "<span>" + R.STAGES[k] + "</span></div>"; }).join("") + '</div><span class="pill">' + C.tiers[tierOf(t)] + "</span><h3>" + t.name + '</h3><p class="say">' + esc(t.text) + '。大约过关 10 项长成大树。</p><div class="price"><b class="num"><i class="gc"></i>' + t.price + "</b><span>" + (left >= 0 ? "买完剩 " + left : "还差 " + -left + " 金币") + '</span></div><button class="btn btn-dark btn-block" data-do="buyplant" data-v="' + id + '"' + (left < 0 || !p.empty.length ? " disabled" : "") + ">" + (p.empty.length ? "买下，马上种" : "没有空地了") + '</button><button class="btn btn-ghost btn-block" data-do="buy" data-v="' + id + '"' + (left < 0 ? " disabled" : "") + ">买下，存进仓库</button>"); }
function landSheet(id) { var l = R.landOf(id), p = st.plot, own = p.skins[id], left = Math.max(0, p.coins) - l.price; if (p.skin === id) { A.toast("正在用这种土地"); return; } sheet('<img class="lp" src="assets/forest/l' + l.no + '.webp" alt=""><h3>' + l.name + '</h3><p class="say">' + esc(l.text) + "。所有土地一起换，以后新开的地也一样。</p>" + (own ? '<button class="btn btn-dark btn-block" data-do="use" data-v="' + id + '">整片换上</button>' : '<div class="price"><b class="num"><i class="gc"></i>' + l.price + "</b><span>" + (left >= 0 ? "买完剩 " + left : "还差 " + -left + " 金币") + '</span></div><button class="btn btn-dark btn-block" data-do="skin" data-v="' + id + '"' + (left < 0 ? " disabled" : "") + '>买下，整片换上</button><button class="btn btn-ghost btn-block" data-do="keep" data-v="' + id + '"' + (left < 0 ? " disabled" : "") + ">买下，存进仓库</button>")); }
function spotSheet(i) {
  var p = st.plot, t = p.tiles[i]; if (t) { var k = R.stage(t.grow), q = R.tree(t.sp); sheet('<div class="one">' + pic(t.sp, k, 170) + "</div><h3>" + q.name + '</h3><p class="say">' + esc(q.text) + "。" + (t.dead ? "现在枯了，再过关 " + (2 - p.revive) + " 项会重新发芽。" : t.grow >= 100 ? "已经长成，不会再枯。" : "现在是" + R.STAGES[k] + "。") + "</p>" + gauge("成长", Math.round(t.grow), "var(--sage)")); return; }
  if (A.S.me.role !== "student") return; var ks = Object.keys(p.stock); sheet("<h3>种一棵树</h3>" + (ks.length ? '<p class="say">选一棵仓库里的树苗种在这片地上。</p><div class="goods">' + ks.map(function (k) { return '<button class="good" data-do="plant" data-v="' + k + '" data-at="' + i + '"><span class="pb" data-pic="' + k + '"></span><b>' + R.tree(k).name + "</b><small>× " + p.stock[k] + "</small></button>"; }).join("") + "</div>" : '<p class="say">仓库里还没有树苗。</p><button class="btn btn-dark btn-block" data-toshop>去商店买一棵</button>'));
}
async function openGift(id) {
  var g = st.plot.gifts.find(function (x) { return x[0] === id; }); if (!g) return; if (!await act("gift", id)) return;
  sheet('<div class="burst">' + Array.apply(null, { length: 14 }).map(function (_, i) { return '<i style="--a:' + i * 25.7 + "deg;--c:" + ["#f5d547", "#ef8a6c", "#7f9a6b", "#9d9bf0"][i % 4] + '"></i>'; }).join("") + (g[6] ? pic(g[6], 3, 150, "pop") : '<i class="gc huge pop"></i>') + "</div><h3>" + esc(g[3]) + '</h3><p class="say">' + esc(g[4]) + '</p><div class="tags mid">' + (g[5] ? '<span class="pill y">金币 +' + g[5] + "</span>" : "") + (g[6] ? '<span class="pill y">' + R.tree(g[6]).name + "树苗一棵</span>" : "") + (g[7] ? '<span class="pill y">肥料 ' + g[7] + " 袋</span>" : "") + "</div>" + (g[8].length ? '<div class="hist">' + g[8].map(function (r) { return '<div class="hl"><b>' + esc(r[0]) + "</b><span>" + esc(r[1]) + '</span><i class="num">' + esc(r[2]) + "</i></div>"; }).join("") + "</div>" : "") + '<button class="btn btn-dark btn-block" data-close>收下</button>');
}
function account() { var d = A.S.me; sheet("<h3>" + esc(d.name) + "　" + (d.role === "parent" ? "家长账号" : "学生账号") + '</h3><form id="pwForm"><div class="field"><label for="op">原来的密码</label><input class="input" type="password" id="op" autocomplete="current-password"></div><div class="field"><label for="n1">新密码</label><input class="input" type="password" id="n1" placeholder="6 位以上" autocomplete="new-password"></div><div class="field"><label for="n2">再输一次</label><input class="input" type="password" id="n2" autocomplete="new-password"></div><div class="err" id="pwErr"></div><button class="btn btn-dark btn-block" type="submit">改密码</button></form><button class="btn btn-ghost btn-block" data-out>退出登录</button>');
  $("pwForm").onsubmit = async function (e) { e.preventDefault(); var er = $("pwErr"); if ($("n1").value !== $("n2").value) { er.textContent = "两次输入的不一样"; return; } try { var keep = !!localStorage.getItem("fam"); A.keepToken((await A.api("password", { old: $("op").value, pw: $("n1").value, keep: keep })).token, keep); shut(); A.toast("密码改好了，其他设备要重新登录"); } catch (x) { er.textContent = x.message; } }; }

/* ================= 点击 ================= */
document.addEventListener("click", async function (e) {
  if (!A || A.S.mode !== "student") return; var t = e.target, f = function (a) { var x = t.closest("[" + a + "]"); return x && !x.disabled ? x.getAttribute(a) : null; }, v;
  if (t.id === "sheet" || t.closest("[data-close]")) { shut(); return; } if (t.closest("[data-out]")) { A.logout(); return; } if (t.closest("[data-toshop]")) { shut(); st.tab = "shop"; A.render(); return; }
  if ((v = f("data-hwgo")) != null) { st.hw = v; A.render(); return; }
  if ((v = f("data-pt") || f("data-exam")) != null) { var fromList = !!f("data-exam"); st.exam = v; A.render(); if (fromList) $("examDetail").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if ((v = f("data-subj")) != null) { st.subj = v; var far = !t.closest(".pick"); A.render(); if (far) window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  var m = { "data-by": "by", "data-only": "only", "data-hw": "hw", "data-ftab": "tab" }; for (var k in m) if ((v = f(k)) != null) { st[m[k]] = v; A.render(); return; }
  if ((v = f("data-tier")) != null) { st.tier = +v; A.render(); return; } if ((v = f("data-spot")) != null) { spotSheet(+v); return; }
  if ((v = f("data-tree")) != null) { treeSheet(v); return; } if ((v = f("data-land")) != null) { landSheet(v); return; } if ((v = f("data-gift")) != null) { openGift(v); return; }
  if ((v = f("data-seed")) != null) { if (!st.plot.empty.length) A.toast("没有空地了，再过 " + st.plot.next + " 关开一片新地"); else if (await act("plant", v, null, "种下了" + R.tree(v).name)) { st.tab = "land"; A.render(); } return; }
  if (f("data-fert")) { sheet('<h3>肥料</h3><p class="say">施一袋，肥力加 40。肥力到 60 以后，小树都长得快一半。</p><div class="price"><b class="num"><i class="gc"></i>' + C.fert + '</b></div><button class="btn btn-dark btn-block" data-do="bag"' + (st.plot.coins < C.fert ? " disabled" : "") + ">买一袋</button>"); return; }
  if (f("data-act") === "feed") { act("feed", "", null, "施好了，土地更肥了"); return; }
  var b = t.closest("[data-do]"); if (b && !b.disabled) { var kind = b.getAttribute("data-do"), id = b.getAttribute("data-v") || "", at = b.getAttribute("data-at"); if (await act(kind, id, at, { buyplant: "种下了" + R.tree(id).name, buy: "放进仓库了", plant: "种下了" + R.tree(id).name, bag: "买好了，在仓库里", skin: "土地换好了", keep: "放进仓库了", use: "土地换好了" }[kind])) { shut(); if (["buyplant", "plant", "skin", "use"].indexOf(kind) >= 0) { st.tab = "land"; A.render(); } } }
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") shut(); });
document.addEventListener("pointermove", hover); document.addEventListener("pointerdown", hover);
function hover(e) { var b = $("trend"), t = b && b.querySelector(".tip"); if (!t) return; var h = e.target.closest && e.target.closest("[data-pt]"); if (!h || e.pointerType === "touch") { t.classList.add("hidden"); return; } var x = +h.getAttribute("data-x"), y = +h.getAttribute("data-y"), W = b.clientWidth; t.innerHTML = tipHTML(A.S.me, A.S.me.exams.find(function (q) { return q.id === h.getAttribute("data-pt"); })); t.classList.remove("hidden"); t.style.left = Math.min(W - t.offsetWidth, Math.max(0, x > W / 2 ? x - t.offsetWidth - 14 : x + 14)) + "px"; t.style.top = Math.max(0, y - 40) + "px"; }
function after(view, d) { if (view === "exams" && $("trend")) $("trend").innerHTML = trend(d, st.subj, st.by, $("trend").clientWidth); if (view === "forest") { fillField(); lazyPics($("view")); } }
var rz; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { if (A && A.S.mode === "student") after(A.S.view, A.S.me); }, 150); });
window.Family = { home: home, exams: exams, homework: homework, forest: forest, after: after, pull: pull, account: account, use: function (a) { A = a; } };
})();
