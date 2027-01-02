// 「わが家は2027年、年いくら得？」（/calc/2027/、ja と en だけ）。支援金（年収ごと）＋食料品の消費税が 8% → 1% になる分。
// CLIENT はブラウザで動く ES5 のコードで、build.js も同じコードを vm で動かして最初の HTML・照合・カードの文字を作る。
// 支援金の計算は src/worker-relief.js の support()（支援金のガイドと同じ関数・同じデータ）。食料品の初期値は data/household-food-2025.json。金額と税率はこのファイルに書かない
//   食料品の節約 = 税込みの支出 × (いまの税率 − 下げたあとの税率) / (100 + いまの税率) × 月数（年度は12、暦年2027は4〜12月の9）
// 入力した年収や家族は URL・カード・計測に入れない。シェアの URL は ?r={合計を1万円単位に丸めた数} だけ
const vm = require('vm');
const { SUPPORT } = require('./worker-relief.js');

const CLIENT = SUPPORT + String.raw`
var LIM = { w: [0, 6], c: [0, 8], o: [0, 8] }, MAXF = 1000000, MAXI = 100000000;
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fill(t, o) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in o ? o[k] : m; }); }
function grp(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function yen(n) {
  if (!D.man) return '¥' + grp(n);
  var m = Math.floor(n / 10000), r = n % 10000;
  return (m ? grp(m) + '万' : '') + (r || !m ? grp(r) : '') + '円';
}
function r1000(n) { return Math.round(n / 1000) * 1000; }
function size(s) { return Math.max(1, s.w + s.c + s.o); }
function avgFood(s) { return D.food[Math.min(D.food.length, size(s)) - 1]; }
function food(s) { return s.f === null ? avgFood(s) : s.f; }
function calc(s) {
  // 特例加算の線（D.wallStart〜D.inEnd）の人は、社会保険料の答えがないと額が決まらないので、低い額と高い額の両方を出す
  var each = [], lo = 0, top = 0, i, k = s.k < s.w ? s.k : 0;
  for (i = 0; i < s.w; i++) {
    var c = i === k ? s.c : 0, q = ask(s, i), a = s.dep[i] ? 0 : support(s.inc[i], c, q && s.sp[i] === 'y'), b = q && !s.sp[i] ? support(s.inc[i], c, true) : a;
    each.push([a, b]); lo += a; top += b;
  }
  var m = food(s) * (D.rateNow - D.rateCut) / (100 + D.rateNow), fy = r1000(m * 12), cy = r1000(m * D.months);
  return { each: each, pay: lo, payHi: top, food: fy, food9: cy, total: lo + fy, totalHi: top + fy, cal: lo + cy, calHi: top + cy };
}
// 社会保険料をきく必要があるか（答えで額が変わる年収だけ。扶養されている配偶者は対象外なのできかない）
function ask(s, i) { return !s.dep[i] && support(s.inc[i], 0) !== support(s.inc[i], 0, true); }
function span(a, b) { return a === b ? yen(a) : fill(L.range, { a: yen(a), b: yen(b) }); }
// 幅のときは低い額を切り捨てて「◯以上」
function card(s) { var r = calc(s); return Math.min(D.top, r.total < r.totalHi ? Math.floor(r.total / 10000) : Math.round(r.total / 10000)); }
function about(n) { var k = Math.round(n / 10000); return fill(k < 1 ? L.under : k >= D.top ? L.over : L.about, { n: yen(Math.max(1, Math.min(D.top, k)) * 10000) }); }
function shareText(s) { var r = calc(s), k = card(s); return fill(L.shareT, { n: r.total < r.totalHi ? fill(L.over, { n: yen(k ? k * 10000 : r.total) }) : about(r.total) }); }
function stepper(f, label, v, hint) {
  return '<div class="hh-st"><span class="hh-st-l" id="h7L' + f + '">' + esc(label) + '<small>' + esc(hint) + '</small></span><span class="hh-st-c" role="group" aria-labelledby="h7L' + f + '">'
    + '<button type="button" class="hh-sb" data-f="' + f + '" data-d="-1" aria-label="' + esc(fill(L.minus, { what: label })) + '"' + (v <= LIM[f][0] ? ' disabled' : '') + '>−</button><output class="hh-sv">' + v + '</output>'
    + '<button type="button" class="hh-sb" data-f="' + f + '" data-d="1" aria-label="' + esc(fill(L.plus, { what: label })) + '"' + (v >= LIM[f][1] ? ' disabled' : '') + '>+</button></span></div>';
}
function num(name, label, v, step, unit) {
  return '<label class="cx-own"><span class="cx-own-l">' + esc(label) + '</span><span class="cx-own-in"><input class="cx-num" name="' + name + '" type="number" inputmode="decimal" autocomplete="off" min="0" step="' + step + '" value="' + v + '"><span class="cx-cur">' + esc(unit) + '</span></span></label>';
}
function question(s, i) {
  if (!ask(s, i)) return '';
  var n = { n: i + 1 };
  return '<div class="h7-q" role="radiogroup" aria-labelledby="h7P' + i + '"><p id="h7P' + i + '"><b>' + esc(fill(L.spQ, n)) + '</b></p><div class="cx-chips">'
    + [['y', L.spY], ['n', L.spN], ['', L.spU]].map(function (o) { return '<label class="cx-chip"><input type="radio" name="p' + i + '" value="' + o[0] + '"' + (o[0] === s.sp[i] ? ' checked' : '') + '><span>' + esc(o[1]) + '</span></label>'; }).join('')
    + '</div><p class="hh-note">' + esc(L.spH) + '</p></div>';
}
function controls(s) {
  var inc = '', who = '', i;
  for (i = 0; i < s.w; i++) {
    inc += num('i' + i, fill(L.payer, { n: i + 1 }), s.inc[i] / D.unit, D.step, L.incUnit)
      + '<label class="h7-dep"><input type="checkbox" name="d' + i + '"' + (s.dep[i] ? ' checked' : '') + '><span>' + esc(fill(L.dep3, { n: i + 1 })) + '</span></label><div id="h7Q' + i + '">' + question(s, i) + '</div>';
    who += '<label class="cx-chip"><input type="radio" name="k" value="' + i + '"' + (i === s.k ? ' checked' : '') + '><span>' + esc(fill(L.payer, { n: i + 1 })) + '</span></label>';
  }
  return '<fieldset class="cx-f"><legend>' + esc(L.famH) + '</legend><div class="hh-sts">' + stepper('w', L.w, s.w, L.wH) + stepper('c', L.c, s.c, L.cH) + stepper('o', L.o, s.o, L.oH) + '</div></fieldset>'
    + (s.w ? '<fieldset class="cx-f"><legend>' + esc(L.incH) + '</legend>' + inc + '<p class="hh-note">' + esc(L.incN) + '</p></fieldset>' : '')
    + (s.w > 1 && s.c ? '<fieldset class="cx-f"><legend>' + esc(L.depH) + '</legend><div class="cx-chips">' + who + '</div><p class="hh-note">' + esc(L.depN) + '</p></fieldset>' : '')
    + '<fieldset class="cx-f"><legend>' + esc(L.foodH) + '</legend>' + num('f', L.foodL, food(s), 1000, L.yen) + '<p class="hh-note" id="h7Avg">' + avgLine(s) + '</p><p class="hh-note">' + esc(L.foodN) + '</p></fieldset>';
}
function avgLine(s) {
  var n = size(s);
  return esc(fill(n >= D.food.length ? L.avgTop : L.avg, { n: Math.min(n, D.food.length), a: yen(avgFood(s)) })) + (s.f === null ? '' : ' <button type="button" class="h7-re" data-re="1">' + esc(L.avgBack) + '</button>');
}
// 入力の上に貼りつく帯: 合計と、その下に内訳
function top(s) {
  var r = calc(s);
  return '<p class="eyebrow">' + esc(L.topEb) + '</p><p class="cx-total">' + esc(fill(L.year, { n: span(r.total, r.totalHi) })) + '</p><p class="h7-sp">' + esc(fill(L.split, { a: span(r.pay, r.payHi), b: yen(r.food) })) + '</p>';
}
function row(label, sub, v, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(label) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</dt><dd>' + esc(v) + '</dd></div>'; }
function result(s) {
  var r = calc(s), sub = s.w ? r.each.map(function (a, i) { return fill(L.eachL, { n: i + 1, a: a[1] ? span(a[0], a[1]) : L.none }); }).join(' / ') : L.noW;
  return '<h2 class="h7-h">' + esc(L.resH) + '</h2><dl class="hh-brk">' + row(L.payL, sub, span(r.pay, r.payHi)) + row(L.saveL, fill(L.saveF, { f: yen(food(s)), d: D.rateNow - D.rateCut, b: 100 + D.rateNow }), fill(L.about, { n: yen(r.food) })) + row(L.fyL, L.fyS, fill(L.about, { n: span(r.total, r.totalHi) }), 'net') + '</dl>'
    + '<dl class="hh-brk h7-cal">' + row(L.calL, L.calS, fill(L.about, { n: span(r.cal, r.calHi) })) + '</dl>'
    + (r.payHi > r.pay ? '<p class="hh-now"><b>' + esc(L.rangeN) + '</b></p>' : '') + (s.c && s.dep[s.k] && r.payHi ? '<p class="hh-now"><b>' + esc(L.depW) + '</b></p>' : '') + (s.w ? '<p class="hh-now">' + esc(L.payN) + '</p>' : '') + '<p class="hh-now">' + esc(L.resN) + '</p>';
}
`;

const BOOT = String.raw`
(function () {
  var g = function (i) { return document.getElementById(i); }, form = g('h7'), ctl = g('h7Ctl'), res = g('h7Res'), tp = g('h7Top'), box = g('h7Share'), e = encodeURIComponent;
  var s = JSON.parse(JSON.stringify(D.def));
  function swap(t, a, b) { return t.split(a).join(b); }
  // 社会保険料の質問は、必要な年収のときだけ出す
  function quest(i) { var b = g('h7Q' + i), h = question(s, i); if (!!h !== !!b.firstChild) b.innerHTML = h; }
  function draw(all) {
    if (all) {
      var a = document.activeElement, q = a && ctl.contains(a) ? (a.name ? '[name="' + a.name + '"]' + (a.type === 'radio' ? ':checked' : '') : a.getAttribute('data-f') ? '[data-f="' + a.getAttribute('data-f') + '"][data-d="' + a.getAttribute('data-d') + '"]' : a.getAttribute('data-re') ? '[name="f"]' : '') : '';
      ctl.innerHTML = controls(s);
      var el = q && ctl.querySelector(q); if (el && el.disabled) el = el.parentNode.querySelector('.hh-sb:not([disabled])'); if (el) el.focus();
    }
    tp.innerHTML = top(s); res.innerHTML = result(s);
    // シェア: 文は丸めた合計だけ、URL は ?r=（同じ数）だけ
    var t0 = box.getAttribute('data-head'), t1 = shareText(s), r0 = 'r=' + box.getAttribute('data-r') + '&', r1 = 'r=' + card(s) + '&';
    [].forEach.call(box.querySelectorAll('a[href]'), function (x) { x.setAttribute('href', swap(swap(x.getAttribute('href'), e(t0), e(t1)), e(r0), e(r1))); });
    [].forEach.call(box.querySelectorAll('button'), function (b) { ['data-copy', 'data-native', 'data-text'].forEach(function (k) { var v = b.getAttribute(k); if (v) b.setAttribute(k, swap(swap(v, t0, t1), r0, r1)); }); });
    box.setAttribute('data-head', t1); box.setAttribute('data-r', card(s));
  }
  ctl.addEventListener('click', function (ev) {
    var t = ev.target; if (!t.closest) return;
    if (t.closest('[data-re]')) { s.f = null; draw(true); return; }
    var b = t.closest('.hh-sb'); if (!b || b.disabled) return;
    var f = b.getAttribute('data-f'); s[f] = Math.max(LIM[f][0], Math.min(LIM[f][1], s[f] + (+b.getAttribute('data-d'))));
    while (s.inc.length < s.w) s.inc.push(D.newInc);
    while (s.dep.length < s.w) { s.dep.push(0); s.sp.push(''); }
    if (s.k >= s.w) s.k = 0;
    draw(true);
  });
  form.addEventListener('input', function (ev) {
    var t = ev.target, v = t.value === '' ? 0 : parseFloat(t.value);
    if (t.name === 'k') { s.k = +t.value; draw(false); return; }
    if (/^p\d$/.test(t.name)) { s.sp[+t.name.slice(1)] = t.value; draw(false); return; }
    if (/^d\d$/.test(t.name)) { s.dep[+t.name.slice(1)] = t.checked ? 1 : 0; quest(+t.name.slice(1)); draw(false); return; }
    if (isNaN(v) || v < 0) return;
    if (t.name === 'f') { s.f = Math.min(MAXF, v); g('h7Avg').innerHTML = avgLine(s); draw(false); }
    else if (/^i\d$/.test(t.name)) { s.inc[+t.name.slice(1)] = Math.min(MAXI, v * D.unit); quest(+t.name.slice(1)); draw(false); }
  });
  draw(true);
})();
`;

function context(lang, D, L) {
  const ctx = vm.createContext({ D, L, LANG: lang });
  vm.runInContext(CLIENT, ctx);
  const call = (fn, ...a) => { ctx.__a = JSON.parse(JSON.stringify(a)); return JSON.parse(JSON.stringify(vm.runInContext(`${fn}.apply(null, __a)`, ctx))); };
  return Object.fromEntries(['support', 'calc', 'ask', 'controls', 'top', 'result', 'card', 'about', 'shareText', 'yen', 'avgFood'].map(k => [k, (...a) => call(k, ...a)]));
}

const TEXT = {
  ja: {
    title: 'わが家は2027年、年いくら得？ 支援金と食料品の消費税1%を計算', short: '2027年の家計計算機', eb: '計算機 / 2027年', h1: 'わが家は2027年、年いくら得？',
    desc: '就業者負担軽減支援金（年収ごと）と、食料品の消費税が8%から1%に下がる分を足して、2027年度にあなたの家がいくら得するかの目安を計算します。食費の初期値は総務省の家計調査の平均。入力は送信されません。',
    intro: '働く人の年収と、家で食べる食料品の支出を入れると、「就業者負担軽減支援金」と「食料品の消費税が8%から1%に下がる分」の合計がわかります。',
    status: '確定した額ではありません。支援金の金額と年収の線は、これから政令で正式に決まります。',
    famH: '家族', w: '働いている大人', wH: '2026年に働いて収入があった人', c: '16歳未満の子ども', cH: '支援金の子どもの加算の対象', o: 'そのほかの家族', oH: '年金だけの人、16歳以上の子ども、働いていない大人',
    dep3: '{n}人目は、会社員や公務員に扶養されている配偶者（年金の第3号被保険者）', spQ: '{n}人目の2026年の社会保険料は、13万円を超えましたか？', spY: 'はい', spN: 'いいえ', spU: 'わからない', spH: '2026年分の源泉徴収票の「社会保険料等の金額」で確かめられます（iDeCoなどの掛金は除きます）。年収112万〜169万円の人は、13万円を超えると2万7,000円まで増えます。',
    range: '{a}〜{b}', rangeN: '幅で出しているのは、社会保険料が13万円を超えるかどうかで額が変わるためです。上の質問に答えると、1つの額になります。', depW: '子どもを扶養に入れている人が対象外なので、子どもの加算は入っていません。', payN: '支援金は、2026年の税と社会保険料の合計が1万円を超える人だけが対象です（年金を受け取っている人は、合計から年金の額を引いて比べます）。1万円以下なら0円です。',
    incH: '2026年の年収（税引き前の給与）', payer: '{n}人目', incUnit: '万円', yen: '円', incN: '給与を入れてください。年金は入れません。自営業の人は所得で判定するので、この計算は合いません（事業所得が20万円を超え、合計所得が340万円以下の人などが対象です）。',
    depH: '子どもを扶養に入れているのは？', depN: '子どもの加算は、子どもを扶養している人の支援金に付きます。その人の年収が上限を超えると、加算も減ります。',
    foodH: '食料品の支出', foodL: '家で食べる食料品と飲み物（月・税込み）', foodN: '酒類と外食は入れません（下がるのは、いま8%のものだけです）。飲食店の持ち帰りと宅配は8%なので、入れてください。',
    avg: '{n}人世帯の平均は月{a}（2025年の家計調査から、酒類と外食を除いた額）。', avgTop: '{n}人以上の世帯の平均は月{a}（2025年の家計調査から、酒類と外食を除いた額）。', avgBack: '平均に戻す',
    minus: '{what}を1人減らす', plus: '{what}を1人増やす',
    topEb: '2027年度の目安（2027年4月〜2028年3月）', year: '年 約{n}', split: '支援金 {a} ＋ 食料品 約{b}',
    resH: '内訳', payL: '就業者負担軽減支援金（年1回）', eachL: '{n}人目 {a}', none: '対象外', noW: '働いて得た収入がある人がいないと、支援金は出ません（子どもの加算も）', saveL: '食料品の消費税が8%→1%になる分', saveF: '月{f} × {d}/{b} × 12か月', fyL: '2027年度の合計', fyS: '2027年4月〜2028年3月の12か月', calL: '2027年の1月〜12月で見ると', calS: '減税は4〜12月の9か月分。支援金の最初の支給は2027年秋以降の予定です（2027年のうちに支給された場合）', resN: '食料品の分は、店が税率の下がった分をすべて値下げした場合の額です。値下げが小さければ、得も小さくなります。',
    about: '約{n}', under: '1万円未満', over: '{n}以上', shareT: '2027年度、わが家は{n}得する見込み（支援金＋食料品の消費税1%）。あなたの家は？', shareH: '合計だけをシェア（年収や家族は入りません）', noJs: 'JavaScript をオンにすると、あなたの家の数字で計算できます。下は、年収400万円と200万円の夫婦と16歳未満の子ども2人の例です。',
    privacy: '入力した内容は、この端末の中だけで計算します。送信も保存もせず、URLにも入りません。',
    diffH: 'ほかの計算機との違い', diff: ['このページ：2027年度に実際に始まる2つの制度で、年収に合わせていくら得するか。', '{支援金のガイドの計算機|/guides/worker-relief-payment/#wr-calc}：全員が最大額をもらえる場合の額だけを手早く。', '{わが家のBI計算機|/calc/household/}：もし毎月のベーシックインカムが始まったら、という仮定の計算。'],
    noteH: '計算のしかたと、入れていないもの',
    notes: ['支援金：年収56万円を超えると定額5,000円、119万円から増えて169万円で最大2万7,000円、280万円から減って480万円でゼロ。子どもの加算は1人5,000円です。[1] 線と線の間はまっすぐ結び、1,000円単位に切り上げました。[2] 減り方は、給与の額でそろえています。所得で計算すると、1人につき1,000円ほど多くなる年収があります。', '子どもがいる場合：減り始める年収と減り方は、子どもがいても同じです。[2] この計算だと子ども2人の上限は554万円になり、財務省の資料と合います。[1]', '社会保険料の質問：社会保険料の負担が13万円を超え、給与収入が112万〜169万円の人は、2万7,000円になるように加算されます。わからないときは、加算がない額とある額の両方を出します。[10]', '第3号被保険者（会社員や公務員に扶養されている配偶者）は、受け取れないと公式サイトが書いているので0円にします。[8]', '入れていない条件：税と社会保険料の合計から年金などの収入を引いた額が1万円を超えること（満たさないと対象外です）。自営業の人は、事業所得か業務による雑所得が20万円を超えることと、合計所得が340万円以下であること（子どもの数で上がります）で判定します。[9]', '食料品：税込みの支出 × 7/108。税込み108円の品が101円になる計算です。税率が1%になるのは2027年4月1日から2年間です。[2] 一定の定期購入や通信販売の契約は、4月以降も8%のままのことがあります。[3]', '食費の平均：家計調査（2025年平均）の「食料」から「酒類」と「外食」を引き、1,000円単位に丸めました。[4][5]', '家計調査と軽減税率のずれ：飲食店の持ち帰りと宅配は税率8%ですが、調査では「外食」に入るので、平均に含まれていません。学校給食も「外食」に入ります。逆に、税率10%のみりんは調査では調味料なので、平均に少し含まれています。[6][7]', '最初の支給は、内閣府の特設サイトによると2027年秋以降の予定で、日付はまだ出ていません。[8]'],
    srcH: '出典', srcs: ['財務省「令和9年度予算政府案」の資料：支援額のイメージ（2026年12月25日、PDF）', '内閣官房「飲食料品に係る消費税率の臨時的な引下げ及び就業者負担軽減支援金制度の導入に関する大綱」（PDF）', '国税庁 飲食料品に係る消費税率引下げのリーフレット（2026年12月、PDF）', '総務省統計局「家計調査」2025年 第3-1表 世帯人員別（二人以上の世帯、e-Stat）', '総務省統計局「家計調査」2025年 単身世帯 第2表（e-Stat）', '総務省統計局「家計調査」収支項目分類の内容例示（PDF）', '国税庁 タックスアンサー No.6102 消費税の軽減税率制度', '内閣府「就業者負担軽減支援金」特設サイト：よくあるご質問（2027年1月2日確認）', '内閣府「就業者負担軽減支援金」特設サイト：制度のご案内（2027年1月2日確認）', '内閣府「就業者負担軽減支援金」特設サイト：支給額・シミュレーター（2027年1月2日確認）'],
    ogLead: '2027年度、わが家は', ogMain: '年 {n} 得する見込み', ogSub: '支援金と、食料品の消費税1%の合計（目安）', ogYours: 'あなたの家は？', idxMain: '年いくら得？', cardT: 'わが家は2027年度、{n}得する見込み', cardD: '支援金と食料品の消費税1%の合計（目安）。あなたの家の額も計算できます。',
    now: '支援金と食料品の消費税1%で、わが家は年いくら得？', link: '年収と食費を入れて、2027年度の合計を計算する', from: '全員が最大額の場合の計算です。年収ごとの額と食料品の減税の合計は、{2027年の家計計算機|/calc/2027/}で計算できます。', hhFrom: 'このページは「もしベーシックインカムが始まったら」の計算です。2027年に実際に始まる支援金と減税の額は、{2027年の家計計算機|/calc/2027/}で計算できます。',
  },
  en: {
    title: 'Japan 2027: how much will your household gain a year? Relief payment and 1% food tax', short: 'Japan 2027 household calculator', eb: 'Calculator / Japan 2027', h1: 'Living in Japan: how much will your household gain in 2027?',
    desc: 'Add up Japan’s Worker Burden Relief Payment, by income, and the saving when the consumption tax on food falls from 8% to 1%. An estimate for fiscal 2027.',
    intro: 'Enter each worker’s salary and what you spend on food at home. You get the total of the Worker Burden Relief Payment and the saving from the consumption tax on food falling from 8% to 1%.',
    status: 'These are not final amounts. The payment and its income lines still have to be set by Cabinet order.',
    famH: 'Household', w: 'Working adults', wH: 'People who earned from work in 2026', c: 'Children under 16', cH: 'They count for the child add-on', o: 'Other members', oH: 'People living on a pension only, children of 16 or over, adults who do not work',
    dep3: 'Worker {n} is the dependent spouse of a company employee or public servant (category 3 insured)', spQ: 'Did worker {n} pay more than ¥130,000 in social insurance premiums in 2026?', spY: 'Yes', spN: 'No', spU: 'I don’t know', spH: 'Look at the 2026 withholding slip (gensen choshu hyo), box “社会保険料等の金額”, leaving out iDeCo and similar contributions. With a salary of ¥1.12 million to ¥1.69 million, premiums above ¥130,000 raise the payment to ¥27,000.',
    range: '{a} to {b}', rangeN: 'This is a range because the amount depends on whether social insurance premiums were above ¥130,000. Answer the question above to get one figure.', depW: 'The person who claims the children is not eligible, so the child add-on is not included.', payN: 'Only people whose 2026 taxes and social insurance premiums add up to more than ¥10,000 get the payment (if you receive a pension, subtract it first). At ¥10,000 or less it is zero.',
    incH: 'Salary in 2026, before tax', payer: 'Worker {n}', incUnit: 'yen', yen: 'yen', incN: 'Enter salary only, not pensions. If you are self-employed this estimate does not fit: you are judged on income after expenses (business income above ¥200,000 and total income of ¥3.4 million or less, among other conditions).',
    depH: 'Who claims the children as dependents?', depN: 'The child add-on goes to the person who claims the child. If that person earns too much, the add-on shrinks as well.',
    foodH: 'Food spending', foodL: 'Food and drink at home, per month, tax included', foodN: 'Leave out alcohol and eating out: only items taxed at 8% today get cheaper. Restaurant takeaway and delivery are taxed at 8%, so include them.',
    avg: 'Average for a household of {n}: {a} a month (2025 official survey, without alcohol and eating out).', avgTop: 'Average for a household of {n} or more: {a} a month (2025 official survey, without alcohol and eating out).', avgBack: 'Use the average',
    minus: 'One fewer: {what}', plus: 'One more: {what}',
    topEb: 'Estimate for fiscal 2027 (April 2027 to March 2028)', year: 'About {n} a year', split: 'Payment {a} + food about {b}',
    resH: 'How it adds up', payL: 'Worker Burden Relief Payment (once a year)', eachL: 'Worker {n}: {a}', none: 'not eligible', noW: 'Without anyone earning from work there is no payment, and no child add-on', saveL: 'Consumption tax on food, 8% to 1%', saveF: '{f} a month × {d}/{b} × 12 months', fyL: 'Total for fiscal 2027', fyS: '12 months, April 2027 to March 2028', calL: 'Counting calendar 2027 only', calS: 'Nine months of the tax cut, April to December. The first payment is planned for autumn 2027 or later; this assumes it arrives within 2027', resN: 'The food saving assumes shops pass on the whole tax cut. If prices fall by less, you save less.',
    about: 'about {n}', under: 'less than ¥10,000', over: '{n} or more', shareT: 'Japan, fiscal 2027: my household should gain {n} from the relief payment and the 1% food tax. Yours?', shareH: 'Share the total only (no income or family details)', noJs: 'Turn on JavaScript to use your own numbers. Below is a couple earning ¥4 million and ¥2 million with two children under 16.',
    privacy: 'Everything is worked out on this device. Nothing you enter is sent, stored or put in the URL.',
    diffH: 'How this differs from our other calculators', diff: ['This page: what your household gains in fiscal 2027 from two measures that are really starting, at your income.', '{The calculator in the relief payment guide|/guides/worker-relief-payment/#wr-calc}: a quick figure if everyone gets the maximum.', '{The household basic income calculator|/calc/household/}: a what-if, for a monthly basic income that does not exist yet.'],
    noteH: 'How it is calculated, and what is left out',
    notes: ['Payment: a flat ¥5,000 above ¥560,000 of salary, rising from ¥1.19 million to the maximum of ¥27,000 at ¥1.69 million, shrinking from ¥2.8 million to zero at ¥4.8 million. The child add-on is ¥5,000 each.[1] We draw straight lines between those points and round up to ¥1,000, as the outline prescribes.[2] The decrease is worked out on salary; on income after deductions, some salaries would get about ¥1,000 more per person.', 'With children: the point where the payment starts to shrink, and the rate, are the same with or without children.[2] That puts the limit with two children at ¥5.54 million, which matches the Finance Ministry’s paper.[1]', 'The question on premiums: people with more than ¥130,000 of social insurance premiums and a salary of ¥1.12 million to ¥1.69 million are topped up to ¥27,000. If you don’t know, we show the amount both without and with the top-up.[10]', 'Category 3 insured people (dependent spouses of company employees and public servants) count as zero, because the official site says they cannot receive the payment.[8]', 'Left out: the condition that taxes and premiums, minus pension income, exceed ¥10,000 (without it there is no payment). The self-employed qualify on business or work-related miscellaneous income above ¥200,000 and total income of ¥3.4 million or less, a limit that rises with children.[9]', 'Food: spending with tax × 7/108, so an item at ¥108 becomes ¥101. The 1% rate applies for two years from 1 April 2027.[2] Some subscription and mail-order contracts can stay at 8% after that date.[3]', 'Average spending: “food” minus “alcoholic beverages” and “eating out” in the 2025 Family Income and Expenditure Survey, rounded to ¥1,000.[4][5]', 'Where the survey and the reduced rate differ: restaurant takeaway and delivery are taxed at 8%, but the survey counts them as eating out, so the averages leave them out. School lunches also sit under eating out. The other way round, mirin is taxed at 10% but counted as a seasoning, so a little of it is included.[6][7]', 'The Cabinet Office’s official site plans the first payment for autumn 2027 or later and gives no date yet.[8]'],
    srcH: 'Sources', srcs: ['Ministry of Finance, fiscal 2027 budget proposal: chart of the payment (25 Dec 2026, PDF, in Japanese)', 'Cabinet Secretariat, outline of the food tax cut and the relief payment (PDF, in Japanese)', 'National Tax Agency leaflet on the rate cut for food (December 2026, PDF, in Japanese)', 'Statistics Bureau, Family Income and Expenditure Survey 2025, table 3-1, by household size (e-Stat, in Japanese)', 'Statistics Bureau, Family Income and Expenditure Survey 2025, one-person households, table 2 (e-Stat, in Japanese)', 'Statistics Bureau, examples of what each survey category contains (PDF, in Japanese)', 'National Tax Agency, Tax Answer No. 6102: the reduced consumption tax rate (in Japanese)', 'Cabinet Office, official site of the payment: FAQ (checked 2 Jan 2027, in Japanese)', 'Cabinet Office, official site of the payment: about the scheme (checked 2 Jan 2027, in Japanese)', 'Cabinet Office, official site of the payment: amounts and simulator (checked 2 Jan 2027, in Japanese)'],
    ogLead: 'Japan, fiscal 2027: my household', ogMain: 'should gain {n}', ogSub: 'Relief payment plus the 1% food tax (estimate)', ogYours: 'How about yours?', idxMain: 'How much will you gain?', cardT: 'Japan 2027: my household should gain {n}', cardD: 'Relief payment plus the 1% food tax, an estimate for fiscal 2027. Work out yours.',
    now: 'Living in Japan? What your household gains in 2027', link: 'Add your salary and food spending: your total for fiscal 2027', from: 'This assumes everyone gets the maximum. For the amount at your income plus the food tax cut, use the {Japan 2027 household calculator|/calc/2027/}.', hhFrom: 'This page is a what-if: a basic income that does not exist yet. For the payment and tax cut that really start in 2027, use the {Japan 2027 household calculator|/calc/2027/}.',
  },
};
const SOURCES = ['https://www.mof.go.jp/policy/budget/budger_workflow/budget/fy2027/seifuan2027/01.pdf', 'https://www.cas.go.jp/jp/seisaku/shouhizei_futankeigenshienkin/dai1/sanko2.pdf', 'https://www.nta.go.jp/taxes/shiraberu/zeimokubetsu/shohi/keigenzeiritsu/pdf/0026008-127_leaflet.pdf', 'https://www.e-stat.go.jp/stat-search/files?stat_infid=000040409532', 'https://www.e-stat.go.jp/stat-search/files?stat_infid=000040409816', 'https://www.stat.go.jp/data/kakei/2025np/pdf/fr8.pdf', 'https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6102.htm', 'https://futankeigen-shienkin.go.jp/faq.html', 'https://futankeigen-shienkin.go.jp/about.html', 'https://futankeigen-shienkin.go.jp/amount.html'];
module.exports = { CLIENT, BOOT, context, TEXT, SOURCES, LANGS: ['en', 'ja'], TOP: 30 };
