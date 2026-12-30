/* 订正森林的规则：和教室端 森林.cs 的 Rules 完全一致，网页和后台共用。改一边必须改另一边，再跑 测试/对照.py */
(function (root, f) { if (typeof module === "object" && module.exports) module.exports = f(require("./catalog.js")); else root.Rules = f(root.Catalog); })(typeof self !== "undefined" ? self : this, function (C) {
"use strict";
var PER_LAND = 3, STEP = [.5, .8, 1], GIFT = [10, 10, 20], byId = {}, landBy = {};
C.trees.forEach(function (t) { byId[t.id] = t; }); C.lands.forEach(function (l) { landBy[l.id] = l; });
function now(id) { return C.old[id] || id; }
function day(t) { return Math.floor((t + 28800) / 86400); }
function tree(id) { return byId[now(id)] || C.trees[0]; }
function landOf(id) { return landBy[now(id)] || C.lands[0]; }
function stage(g) { return g >= 100 ? 3 : g >= 60 ? 2 : g >= 30 ? 1 : 0; }
function each(p, f) { Object.keys(p.tiles).forEach(function (k) { f(p.tiles[k], +k); }); }
function isDead(p) { var d = false; each(p, function (t) { if (t.dead) d = true; }); return d; }

/* board：{weeks:[{title,items,rows:[[名字,[标记]]]}], forest:{old,open,ev}, gifts}；orders：[[编号,时间,名字,类型,值,价格]] */
function schoolDays(board, t) {          // 当天至少 3 人有进展才算上课日
  var who = {}, ev = board.forest.ev;
  Object.keys(ev).forEach(function (n) { ev[n].forEach(function (e) { var d = day(e[0]); (who[d] = who[d] || {})[n] = 1; }); });
  return Object.keys(who).map(Number).filter(function (d) { return Object.keys(who[d]).length >= 3 && d < day(t); }).sort(function (a, b) { return a - b; });
}
function compute(board, orders, t, name) {
  var log = board.forest; if (!log || !board.weeks.length) return null;
  var ev = log.ev[name] || [], hist = [], days = schoolDays(board, t);
  var p = { name: name, skin: "grass", water: 60, fert: 50, revive: 0, coins: 0, passed: 0, bags: 0, goal: "", tiles: { 0: { sp: "11", grow: 0, dead: false } }, stock: {}, skins: { grass: 1 }, taken: {}, gifts: [] };
  var mine = orders.filter(function (o) { return o[2] === name; }).sort(function (a, b) { return a[1] - b[1]; });
  var line = ev.map(function (e) { return { t: e[0], pri: 0, e: e }; })
    .concat(mine.map(function (o) { return { t: o[1], pri: o[3] === "plant" || o[3] === "feed" ? 2 : 1, o: o }; }))
    .concat(days.map(function (d) { return { t: (d + 1) * 86400 - 28801, pri: 3 }; }));
  line.sort(function (a, b) { return a.t - b.t || a.pri - b.pri; });
  line.forEach(function (x) {
    if (x.e) { rain(p, x.e); hist.push([x.t, x.e[1] === 1 ? "pass" : "try", x.e[2]]); return; }
    if (x.o) { apply(p, x.o); if (x.o[3] !== "pin" && x.o[3] !== "reset") hist.push([x.t, x.o[3], x.o[4], x.o[5]]); return; }
    var d = day(x.t); if (isDead(p) || ev.some(function (e) { return e[1] === 1 && day(e[0]) === d; })) return;
    var r = rate(log, ev, x.t); if (r >= 1) return;
    p.water -= r >= .8 ? 6 : r >= .5 ? 9 : 12; p.fert = Math.max(0, p.fert - 5); hist.push([x.t, "dry"]);
    if (p.water <= 0) { p.water = 0; p.revive = 0; var w = false; each(p, function (q) { if (q.grow < 100) { q.dead = true; w = true; } }); if (w) hist.push([x.t, "dead"]); }
  });
  board.weeks.forEach(function (w, i) { if (log.old.indexOf(w.title) < 0) week(p, w, i === 0); });
  p.gifts = (board.gifts || []).filter(function (g) { return g[1] === name && !p.taken[g[0]]; });
  var ks = Object.keys(p.tiles).map(Number);
  p.lands = Math.max(1 + Math.floor(p.passed / PER_LAND), ks.length ? Math.max.apply(null, ks) + 1 : 0);
  p.next = p.lands * PER_LAND - p.passed; p.dead = isDead(p); p.grown = ks.filter(function (k) { return p.tiles[k].grow >= 100; }).length;
  p.empty = []; for (var i = 0; i < p.lands; i++) if (!p.tiles[i]) p.empty.push(i);
  p.hist = hist.reverse().slice(0, 40);
  p.mood = p.dead ? "小树枯了。再过关 " + (2 - p.revive) + " 项，会重新发芽" : p.water < 15 ? "快要枯萎了，赶快订正一项" : p.water < 40 ? "有点缺水，订正过关就会下雨" : p.empty.length ? "有 " + p.empty.length + " 片空地，可以种树" : p.fert >= 60 ? "水分充足，土地肥沃，长得很快" : "长得很好";
  return p;
}
function rate(log, ev, t) {
  var due = 0, ok = 0;
  log.open.forEach(function (o, i) { if (o > 0 && o <= t && t - o < 14 * 86400) { due++; if (ev.some(function (e) { return e[1] === 1 && e[2] === i && e[0] <= t; })) ok++; } });
  return due ? ok / due : 1;
}
function week(p, w, cur) {
  var r = w.rows.find(function (q) { return q[0] === p.name; }); if (!r) return;
  var idx = []; for (var i = 0; i < Math.min(w.items.length, r[1].length); i++) if (cur || w.rows.filter(function (q) { return i < q[1].length && q[1][i] !== 0; }).length * 5 >= w.rows.length) idx.push(i);
  if (idx.length < 3) return;
  var ok = idx.filter(function (i) { return r[1][i] === 1; }).length;
  for (var k = 0; k < 3; k++) { var need = Math.ceil(idx.length * STEP[k] - 1e-9) - ok; if (need <= 0) p.coins += GIFT[k]; else if (cur && !p.goal) p.goal = "这周再过 " + need + " 关，奖 " + GIFT[k] + " 金币"; }
  if (cur && !p.goal) p.goal = "这周全部过关，奖励都拿到了";
}
function rain(p, e) {
  if (e[1] === 2) { p.coins += 2; if (!isDead(p)) p.water = Math.min(100, p.water + 8); return; }
  p.coins += 10; p.passed++;
  if (isDead(p)) { if (++p.revive >= 2) { p.water = 50; each(p, function (t) { if (t.dead) { t.dead = false; t.grow *= .5; } }); } return; }
  var up = p.fert >= 60 ? 15 : 10; each(p, function (t) { if (t.grow < 100) t.grow = Math.min(100, t.grow + up); });
  p.water = Math.min(100, p.water + 20); p.fert = Math.min(100, p.fert + 3);
}
function apply(p, o) {
  var v = o[4], c = o[5], id = now(v);
  switch (o[3]) {
    case "buy": p.coins -= c; p.stock[id] = (p.stock[id] || 0) + 1; break;
    case "plant": var a = v.split("@"), at = parseInt(a[1], 10); id = now(a[0]);
      if (p.stock[id] > 0 && !p.tiles[at]) { if (!--p.stock[id]) delete p.stock[id]; p.tiles[at] = { sp: id, grow: 0, dead: false }; } break;
    case "gift": var g = v.split("~"); if (g.length === 4 && !p.taken[g[0]]) { p.taken[g[0]] = 1; p.coins += +g[1]; p.bags += +g[3]; if (g[2]) { id = now(g[2]); p.stock[id] = (p.stock[id] || 0) + 1; } } break;
    case "bag": p.coins -= c; p.bags++; break;
    case "feed": if (p.bags > 0) { p.bags--; p.fert = Math.min(100, p.fert + 40); } break;
    case "skin": case "keep": if (!p.skins[id]) { p.skins[id] = 1; p.coins -= c; } if (o[3] === "skin") p.skin = id; break;
    case "use": if (p.skins[id]) p.skin = id; break;
  }
}
/* 学生的一次操作 → 要写下的记录 [[类型,值,价格]]；不允许就抛出原因。价格以目录为准，不信网页传来的数 */
function plan(p, kind, val, at) {
  function no(m) { var e = new Error(m); e.rule = true; throw e; }
  function pay(c) { if (p.coins < c) no("金币不够，还差 " + (c - Math.max(0, p.coins))); return c; }
  function spot() { if (!p.empty.length) no("没有空地了，再过 " + p.next + " 关开一片新地"); if (p.dead || p.water <= 0) no("土地太干了，先订正过关下场雨"); var i = at == null ? p.empty[0] : +at; if (p.empty.indexOf(i) < 0) no("这片地不能种"); return i; }
  val = String(val == null ? "" : val); var has = Object.prototype.hasOwnProperty;
  switch (kind) {
    case "buy": if (!has.call(byId, val)) no("没有这种树"); return [["buy", val, pay(byId[val].price)]];
    case "buyplant": if (!has.call(byId, val)) no("没有这种树"); var s = spot(); return [["buy", val, pay(byId[val].price)], ["plant", val + "@" + s, 0]];
    case "plant": if (!has.call(p.stock, val)) no("仓库里没有这棵树苗"); return [["plant", val + "@" + spot(), 0]];
    case "bag": return [["bag", "", pay(C.fert)]];
    case "feed": if (!p.bags) no("仓库里没有肥料"); if (p.fert >= 100) no("肥力已经满了"); return [["feed", "", 0]];
    case "skin": case "keep": if (!has.call(landBy, val)) no("没有这种土地"); if (p.skins[val]) no("已经有这种土地了"); return [[kind, val, pay(landBy[val].price)]];
    case "use": if (!has.call(landBy, val) || !p.skins[val]) no("还没有这种土地"); return [["use", val, 0]];
    case "gift": var g = p.gifts.find(function (x) { return x[0] === val; }); if (!g) no("这个礼包已经拆过了"); return [["gift", [g[0], g[5], g[6], g[7]].join("~"), 0]];
  }
  no("不能这样操作");
}
return { compute: compute, plan: plan, tree: tree, landOf: landOf, stage: stage, STAGES: ["萌芽期", "幼苗期", "生长期", "成熟期"], perLand: PER_LAND };
});
