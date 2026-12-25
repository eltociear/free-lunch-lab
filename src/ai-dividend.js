// AIの利益の山分け計算機（/calc/ai-dividend/）。CLIENT はブラウザで動く ES5 のコードで、build.js も同じコードを vm で動かして最初の HTML・表・カードの文字を作る。
// 数字は build.js が D に入れて渡す（このファイルに金額は書かない）: 9社の純利益（data/ai-profits-2026.json、src/ai-profits.js の合計）、トークンの量と定価（data/ai-tokens-2026.json）、
// 国の人口・為替・基準の月額（計算機と同じ CALC_WORLD）、世界の人口（data/billionaires-2026.json）。
//
//   利益:     1人あたり年額 = 純利益の合計 × 何倍になったら（仮定） × 配る割合 ÷ 人数
//   トークン: 1人あたりのトークン = 800京 × 配る割合 ÷ 人数、年額 = その数 × 選んだモデルの出力の定価
//   くらべる相手: 国は計算機の基準の月額、世界は1日3.00ドルの貧困ラインを全員に配るときの1人あたりの平均
// お金と数の書き方（money, usd, nf など）は src/calc.js の CLIENT のものを使う
const vm = require('vm');
const calcJs = require('./calc.js');

const CLIENT = String.raw`
var PRESETS = { world: { w: 'world', b: 'p', p: 100, g: 1, x: 0 }, us: { w: 'us', b: 'p', p: 100, g: 1, x: 0 }, jp: { w: 'jp', b: 'p', p: 100, g: 1, x: 0 }, tokens: { w: 'world', b: 't', p: 100, g: 1, x: 0 } };
var GROW = [1, 2, 5, 10, 100];
function A() { return L.aid; }
function iso(t) { t = String(t); return LANG === 'ar' && /[A-Za-z$€¥£]/.test(t) && t.charAt(0) !== '⁦' ? '⁦' + t + '⁩' : t; }
function sig3(n) { return Number(n.toPrecision(3)); }
function aidParse(q) {
  var p = parseInt(q.p, 10), g = +q.g, x = parseInt(q.x, 10);
  return { w: q.w === 'world' || (q.w && country(q.w)) ? q.w : 'world', b: q.b === 't' ? 't' : 'p', p: p >= 1 && p <= 100 ? p : 100, g: GROW.indexOf(g) >= 0 ? g : 1, x: x >= 0 && x < D.aid.models.length ? x : 0 };
}
function aidPreset(s) { for (var k in PRESETS) { var r = PRESETS[k]; if (r.w === s.w && r.b === s.b && r.p === s.p && (s.b === 't' ? r.x === s.x : r.g === s.g)) return k; } return ''; }
function aidQuery(s) { var r = aidPreset(s); return 'w=' + s.w + '&b=' + s.b + '&p=' + s.p + (s.b === 't' ? '&x=' + s.x : '&g=' + s.g) + (r ? '&r=' + r : ''); }
function aidCalc(s) {
  var c = s.w === 'world' ? null : country(s.w), n = c ? c.pop.all : D.aid.world, cur = c || country(D.defaults[LANG]);
  var each = s.b === 't' ? D.aid.tokens * s.p / 100 / n : 0;
  var year = s.b === 't' ? each * D.aid.models[s.x][1] / 1e6 : D.aid.net * s.g * s.p / 100 / n;
  var ref = c ? c.def * c.usd : D.aid.worldRef;
  return { c: c, n: n, cur: cur, each: each, year: year, month: year / 12, ref: ref, ratio: year / 12 / ref };
}
// ja は「1,650円」「260ドル」と書く（1万以上は calc.js と同じ「11万円」）
function cash(n, cur) { return LANG === 'ja' && n < 1e4 && (cur.currency === 'JPY' || cur.currency === 'USD') ? nf(n) + (cur.currency === 'JPY' ? '円' : 'ドル') : iso(money(n, cur)); }
function loc(usdN, cur) { return cash(sig3(usdN / cur.usd), cur); }
function dol(usdN) { return cash(sig3(usdN), { currency: 'USD', cur: (function () { var o = {}; o[LANG] = L.calcUsdCur; return o; })() }); }
function whoName(s) { var c = s.w === 'world' ? null : country(s.w); return c ? c.name[LANG] : A().world; }
function times(r) { return nf(sig3(r), { maximumSignificantDigits: r < 10 ? 2 : 3 }); }
function aidText(s) {
  var r = aidCalc(s), o = { who: whoName(s), m: loc(r.month, r.cur), y: loc(r.year, r.cur), p: s.p, g: nf(s.g), n: D.aid.n };
  return fill(s.b === 't' ? A().shareTok : s.g > 1 ? A().shareGrow : A().shareProfit, o);
}
function aidControls(s) {
  var ids = D.aid.chips, on = ids.indexOf(s.w) >= 0;
  var opts = D.groups.map(function (g) { return '<optgroup label="' + esc(g.label) + '">' + g.ids.map(function (id) { return '<option value="' + id + '"' + (id === s.w ? ' selected' : '') + '>' + esc(country(id).name[LANG]) + '</option>'; }).join('') + '</optgroup>'; }).join('');
  return '<fieldset class="cx-f"><legend>' + esc(A().whoL) + '</legend><div class="cx-chips">' + ids.map(function (id) { return chip('w', id, id === 'world' ? A().world : country(id).name[LANG], id === s.w); }).join('') + '</div>'
    + '<select class="cx-sel' + (on ? '' : ' on') + '" name="wsel" aria-label="' + esc(A().other) + '"><option value=""' + (on ? ' selected' : '') + '>' + esc(A().other) + '</option>' + opts + '</select></fieldset>'
    + '<fieldset class="cx-f"><legend>' + esc(A().basisL) + '</legend><div class="cx-chips">' + chip('b', 'p', fill(A().bProfit, { n: D.aid.n }), s.b === 'p') + chip('b', 't', A().bTok, s.b === 't') + '</div></fieldset>'
    + '<fieldset class="cx-f"><legend>' + esc(A().pctL) + '</legend><div class="aid-r"><input type="range" name="p" min="1" max="100" step="1" value="' + s.p + '" aria-label="' + esc(A().pctL) + '"><output id="aidP">' + s.p + '%</output></div></fieldset>'
    + (s.b === 't'
      ? '<fieldset class="cx-f"><legend>' + esc(A().modelL) + '</legend><div class="cx-chips">' + D.aid.models.map(function (m, i) { return chip('x', i, iso(m[0]) + ' (' + dol(m[1]) + ')', i === s.x); }).join('') + '</div><p class="hh-note">' + esc(A().modelN) + '</p></fieldset>'
      : '<fieldset class="cx-f"><legend>' + esc(A().growL) + ' <span class="aid-hy">' + esc(A().hypo) + '</span></legend><div class="cx-chips">' + GROW.map(function (g) { return chip('g', g, g === 1 ? A().now : '×' + nf(g), g === s.g); }).join('') + '</div><p class="hh-note">' + esc(A().growN) + '</p></fieldset>');
}
// 金額だけの帯: 入力の上に置き、入力を変えている間も画面に残る（position:sticky）
function aidTop(s) {
  var r = aidCalc(s);
  return '<p class="eyebrow">' + esc(fill(A().resEb, { who: whoName(s) })) + '</p>'
    + '<p class="cx-total">' + esc(fill(A().month, { n: loc(r.month, r.cur) })) + '</p>'
    + (s.b === 'p' && s.g > 1 ? '<p class="hh-bk hh-even">' + esc(fill(A().hypoRes, { g: nf(s.g) })) + '</p>' : '');
}
function aidResult(s) {
  var r = aidCalc(s), usdCur = r.cur.currency === 'USD';
  var f = s.b === 't' ? fill(A().fTok, { t: num(sig3(r.each)), m: iso(D.aid.models[s.x][0]), pr: dol(D.aid.models[s.x][1]) })
    : fill(A().fProfit, { t: dol(D.aid.net), g: s.g > 1 ? ' × ' + nf(s.g) : '', p: s.p, n: num(r.n) });
  var refM = loc(r.ref, r.cur);
  return '<p class="cx-usd">' + esc(fill(A().year, { n: loc(r.year, r.cur) }) + (usdCur ? '' : ' (' + fill(A().month, { n: dol(r.month) }) + ')')) + '</p>'
    + '<p class="cx-formula">' + esc(f) + '</p>'
    + '<p class="aid-cmp">' + esc(fill(r.c ? A().refCty : A().refWorld, { n: refM })) + '</p>'
    + '<span class="cx-bar" aria-hidden="true"><i style="width:' + Math.max(1, Math.min(100, r.ratio * 100)).toFixed(1) + '%"></i></span>'
    + '<p class="aid-cmp"><b>' + esc(Math.abs(r.ratio - 1) < 0.02 ? A().same : r.ratio >= 1 ? fill(A().over, { x: times(r.ratio) }) : fill(A().under, { p: pct(r.ratio), x: times(1 / r.ratio) })) + '</b></p>'
    + (s.b === 't' ? '<p class="hh-note">' + esc(A().warnTok) + '</p>' : r.c ? '<p class="hh-note">' + esc(fill(A().warnCty, { who: r.c.name[LANG] })) + '</p>' : '');
}
`;

const BOOT = String.raw`
(function () {
  var form = document.getElementById('aid'), ctl = document.getElementById('aidCtl'), res = document.getElementById('aidRes'), top = document.getElementById('aidTop'), box = document.getElementById('aidShare');
  var q = {}; location.search.replace(/^\?/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) try { q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } catch (e) {} });
  var s = aidParse(q), mark = /^[\w-]{1,32}$/.test(q.s || '') ? q.s : '', e = encodeURIComponent;
  function swap(t, was, now) { return t.split(was).join(now); }
  function draw(all, quiet) {
    if (all) { var a = document.activeElement, n = a && ctl.contains(a) ? a.name : ''; ctl.innerHTML = aidControls(s); if (n) { var el = ctl.querySelector('[name="' + n + '"]:checked') || ctl.querySelector('[name="' + n + '"]'); if (el) el.focus(); } }
    else { var o = document.getElementById('aidP'); if (o) o.textContent = s.p + '%'; }
    top.innerHTML = aidTop(s); res.innerHTML = aidResult(s);
    if (!quiet) try { history.replaceState(null, '', location.pathname + '?' + aidQuery(s) + (mark ? '&s=' + mark : '') + location.hash); } catch (x) {}
    // シェアの文と URL を、いまの結果に合わせる
    var t0 = box.getAttribute('data-head'), t1 = aidText(s), q0 = box.getAttribute('data-q'), q1 = aidQuery(s);
    [].forEach.call(box.querySelectorAll('a[href]'), function (x) { x.setAttribute('href', swap(swap(x.getAttribute('href'), e(t0), e(t1)), e(q0), e(q1))); });
    [].forEach.call(box.querySelectorAll('button'), function (b) { ['data-copy', 'data-native', 'data-text'].forEach(function (k) { var v = b.getAttribute(k); if (v) b.setAttribute(k, swap(swap(v, t0, t1), q0, q1)); }); });
    box.setAttribute('data-head', t1); box.setAttribute('data-q', q1);
  }
  form.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t.name === 'p') return;
    if (t.name === 'wsel') { if (t.value) s.w = t.value; else if (D.aid.chips.indexOf(s.w) < 0) s.w = 'world'; }
    else if (t.name === 'w') s.w = t.value;
    else if (t.name === 'b') s.b = t.value;
    else if (t.name === 'g') s.g = +t.value;
    else if (t.name === 'x') s.x = +t.value;
    draw(true);
  });
  form.addEventListener('input', function (ev) { if (ev.target.name === 'p') { s.p = +ev.target.value; draw(false); } });
  draw(true, !/[?&](w|b|p|g|x)=/.test(location.search));
})();
`;

// extra: 一部対応の言語（src/partial/）の書き方の上書き
function context(lang, D, L, extra = '') {
  const ctx = vm.createContext({ D, L, LANG: lang, LOC: calcJs.LOCALE[lang], PAGE_C: null });
  vm.runInContext(calcJs.CLIENT + CLIENT + extra, ctx);
  const call = (fn, ...args) => { ctx.__a = JSON.parse(JSON.stringify(args)); const v = vm.runInContext(`${fn}.apply(null, __a)`, ctx); return v === undefined ? v : JSON.parse(JSON.stringify(v)); };
  return { presets: JSON.parse(vm.runInContext('JSON.stringify(PRESETS)', ctx)), parse: q => call('aidParse', q), query: s => call('aidQuery', s), calc: s => call('aidCalc', s), controls: s => call('aidControls', s), top: s => call('aidTop', s), result: s => call('aidResult', s), text: s => call('aidText', s), who: s => call('whoName', s),
    loc: (n, id) => { ctx.__n = n; ctx.__i = id; return vm.runInContext('loc(__n, country(__i))', ctx); }, dol: n => call('dol', n), num: n => call('num', n), pct: n => call('pct', n), times: n => call('times', n) };
}
module.exports = { CLIENT, BOOT, context };
