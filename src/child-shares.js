// 「生まれたときの贈り物は、18歳でいくら？ 月にするといくら？」（/calc/child-shares/、ja と en だけ）
// CLIENT はブラウザで動く ES5 のコードで、build.js も同じコードを vm で動かして最初の HTML と照合に使う。金額・株価・為替は data/child-shares-2026.json（D に入る）。ここには書かない
//   18歳のときの額 = 贈り物 × (1 + 年率/100)^18、月あたり = 贈り物 ÷ (18×12)
// 年率の初めの値は 0%（予想に見える数字を置かない）。シェアの文は結果と年率だけ。URL には何も入れない
const vm = require('vm');

const CLIENT = String.raw`
var LIMR = [-20, 20], MAXA = 1000000000;
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fill(t, o) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in o ? o[k] : m; }); }
function grp(s) { var p = String(s).split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return p.join('.'); }
function dol(n) { return n > 0 && n < 0.01 ? L.lt + '$0.01' : '$' + grp(n < 1000 ? n.toFixed(2).replace(/\.00$/, '') : Math.round(n)); }
function yen(n) { var v = n > 0 && n < 0.1 ? null : n < 10 ? Math.round(n * 10) / 10 : Math.round(n); return v === null ? L.ltYen : fill(L.yen, { n: grp(v) }); }
function main(n) { return D.jpy ? yen(n * D.fx) : dol(n); }
function sub(n) { return D.jpy ? dol(n) : yen(n * D.fx); }
function gift(s) { return s.g === 'own' ? s.a / (D.jpy ? D.fx : 1) : D.gifts[s.g]; }
function calc(s) {
  var g = gift(s), v = g * Math.pow(1 + s.r / 100, D.years), bi = s.b / (D.jpy ? D.fx : 1);
  return { gift: g, value: v, month: g / (D.years * 12), months: bi > 0 ? v / bi : null };
}
function pct(r) { return (r < 0 ? '−' : r > 0 ? '+' : '') + Math.abs(r) + '%'; }
function mon(n) { return n === null ? '—' : n > 0 && n < 0.1 ? L.monLt : (Math.round(n * 10) === 10 ? L.mon1 : fill(L.mon, { n: grp(n < 100 ? Math.round(n * 10) / 10 : Math.round(n)) })); }
function shareText(s) { var c = calc(s); return fill(L.shareT, { v: main(c.value), m: main(c.month), r: pct(s.r) }); }
function chip(s, k, t, h) { return '<label class="cx-chip"><input type="radio" name="g" value="' + k + '"' + (s.g === k ? ' checked' : '') + '><span>' + esc(t) + (h ? '<small>' + esc(h) + '</small>' : '') + '</span></label>'; }
function num(name, label, v, step, unit) {
  return '<label class="cx-own"><span class="cx-own-l">' + esc(label) + '</span><span class="cx-own-in"><input class="cx-num" name="' + name + '" type="number" inputmode="decimal" autocomplete="off" min="0" step="' + step + '" value="' + v + '"><span class="cx-cur">' + esc(L.unit) + '</span></span></label>';
}
function controls(s) {
  return '<fieldset class="cx-f"><legend>' + esc(L.giftH) + '</legend><div class="cx-chips cs-g">' + chip(s, 'spacex', L.gSpacex, main(D.gifts.spacex)) + chip(s, 'seed', L.gSeed, main(D.gifts.seed)) + chip(s, 'dell', L.gDell, main(D.gifts.dell)) + chip(s, 'own', L.gOwn, '') + '</div>'
    + (s.g === 'own' ? num('a', L.ownL, s.a, D.step, L.unit) : '') + '</fieldset>'
    + '<fieldset class="cx-f"><legend>' + esc(L.rateH) + '</legend><div class="hh-sts"><div class="hh-st"><span class="hh-st-l" id="csR">' + esc(L.rateL) + '<small>' + esc(L.rateS) + '</small></span><span class="hh-st-c" role="group" aria-labelledby="csR">'
    + '<button type="button" class="hh-sb" data-d="-1" aria-label="' + esc(L.minus) + '"' + (s.r <= LIMR[0] ? ' disabled' : '') + '>−</button><output class="hh-sv cs-r">' + pct(s.r) + '</output><button type="button" class="hh-sb" data-d="1" aria-label="' + esc(L.plus) + '"' + (s.r >= LIMR[1] ? ' disabled' : '') + '>+</button></span></div></div><p class="hh-note">' + esc(L.rateN) + '</p></fieldset>'
    + '<fieldset class="cx-f"><legend>' + esc(L.biH) + '</legend>' + num('b', L.biL, s.b, D.step) + '<p class="hh-note">' + esc(L.biN) + '</p></fieldset>';
}
function top(s) {
  var c = calc(s);
  return '<p class="eyebrow">' + esc(fill(L.topEb, { r: pct(s.r) })) + '</p><p class="cx-total">' + esc(main(c.value)) + '</p><p class="cs-sp">' + esc(fill(L.topS, { m: main(c.month) })) + '</p>';
}
function row(label, note, v, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(label) + '<small>' + esc(note) + '</small></dt><dd>' + esc(v) + '</dd></div>'; }
function result(s) {
  var c = calc(s);
  return '<h2 class="cs-h">' + esc(L.resH) + '</h2><dl class="hh-brk">' + row(L.r1, sub(c.gift), main(c.gift)) + row(L.r2, D.years * 12 + L.r2S + sub(c.month), fill(L.per, { n: main(c.month) })) + row(fill(L.r3, { r: pct(s.r) }), sub(c.value), main(c.value), 'net') + row(fill(L.r4, { b: main(s.b / (D.jpy ? D.fx : 1)) }), L.r4S, mon(c.months)) + '</dl><p class="hh-now">' + esc(L.resN) + '</p>';
}
`;

const BOOT = String.raw`
(function () {
  var g = function (i) { return document.getElementById(i); }, form = g('cs'), ctl = g('csCtl'), res = g('csRes'), tp = g('csTop'), box = g('csShare'), e = encodeURIComponent;
  var s = JSON.parse(JSON.stringify(D.def));
  function swap(t, a, b) { return t.split(a).join(b); }
  function draw(all) {
    if (all) {
      var a = document.activeElement, q = a && ctl.contains(a) ? (a.name ? '[name="' + a.name + '"]' + (a.type === 'radio' ? ':checked' : '') : a.getAttribute('data-d') ? '[data-d="' + a.getAttribute('data-d') + '"]' : '') : '';
      ctl.innerHTML = controls(s);
      var el = q && ctl.querySelector(q); if (el && el.disabled) el = el.parentNode.querySelector('.hh-sb:not([disabled])'); if (el) el.focus();
    }
    tp.innerHTML = top(s); res.innerHTML = result(s);
    var t0 = box.getAttribute('data-head'), t1 = shareText(s);
    [].forEach.call(box.querySelectorAll('a[href]'), function (x) { x.setAttribute('href', swap(x.getAttribute('href'), e(t0), e(t1))); });
    [].forEach.call(box.querySelectorAll('button'), function (b) { ['data-copy', 'data-native', 'data-text'].forEach(function (k) { var v = b.getAttribute(k); if (v) b.setAttribute(k, swap(v, t0, t1)); }); });
    box.setAttribute('data-head', t1);
  }
  ctl.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.hh-sb'); if (!b || b.disabled) return;
    s.r = Math.max(LIMR[0], Math.min(LIMR[1], s.r + (+b.getAttribute('data-d')))); draw(true);
  });
  form.addEventListener('input', function (ev) {
    var t = ev.target, v = t.value === '' ? 0 : parseFloat(t.value);
    if (t.name === 'g') { s.g = t.value; draw(true); return; }
    if (isNaN(v) || v < 0) return;
    if (t.name === 'a' || t.name === 'b') { s[t.name] = Math.min(MAXA, v); draw(false); }
  });
  draw(true);
})();
`;

function context(lang, D, L) {
  const ctx = vm.createContext({ D, L, LANG: lang });
  vm.runInContext(CLIENT, ctx);
  const call = (fn, ...a) => { ctx.__a = JSON.parse(JSON.stringify(a)); return JSON.parse(JSON.stringify(vm.runInContext(`${fn}.apply(null, __a)`, ctx))); };
  return Object.fromEntries(['calc', 'controls', 'top', 'result', 'shareText', 'main', 'sub'].map(k => [k, (...a) => call(k, ...a)]));
}

const TEXT = {
  ja: {
    title: '生まれたときの贈り物は、18歳でいくら？ 月にすると？ SpaceX株2株で計算', short: '生まれたときの贈り物の計算機', eb: '計算機 / 子どもと株', h1: '生まれたときの贈り物は、18歳でいくら？ 月にすると？',
    desc: '米国の子どもの口座に届いたSpaceX株2株（303.54ドル）や政府の1,000ドルを、18年でならすと月いくらかを計算します。増え方は0%やマイナスも自分で選べます。予想ではなく、かけ算と割り算です。入力は送信されません。',
    intro: '子どもが生まれたときに一度だけもらうお金や株を、18歳になるまでの216か月でならします。毎月のベーシックインカムなら何か月分かもわかります。',
    status: '予想でも、投資の助言でもありません。選んだ数字をそのまま計算するだけです。株の値段は上がることも下がることもあります。',
    giftH: '贈り物', gSpacex: 'SpaceX株2株', gSeed: '政府の1,000ドル', gDell: 'デル夫妻の250ドル', gOwn: '自分で決める', ownL: '生まれたときの金額', unit: '円',
    rateH: '1年ごとの増え方', rateL: '年率', rateS: '18年間、毎年同じと仮定', rateN: '初めは0%です。0%は予想ではなく、値動きを考えない計算です。',
    minus: '年率を1ポイント下げる', plus: '年率を1ポイント上げる',
    biH: 'くらべる毎月のベーシックインカム', biL: '1か月の金額', biN: '初めの1万円は区切りのよい数字で、実際の制度や提案の額ではありません。',
    topEb: '18歳のときの額（年率{r}で計算）', topS: '贈り物を18年でならすと、月{m}',
    resH: '計算の結果', r1: '生まれたときの贈り物', r2: '18年でならした額', r2S: 'か月で割った額。', per: '月{n}', r3: '18歳のときの額（年率{r}）', r4: '月{b}のベーシックインカムなら', r4S: '18歳のときの額 ÷ 毎月の額', resN: '税金、手数料、物価の上昇は入れていません。',
    yen: '{n}円', ltYen: '0.1円未満', lt: '<', mon: '{n}か月分', mon1: '1か月分', monLt: '0.1か月分未満', shareT: '子どもが生まれたときの贈り物。18年でならすと月{m}、18歳のときは{v}（年率{r}と仮定した計算で、予想ではありません）', shareH: 'シェア（文に入るのは、計算の結果と年率だけです）', noJs: 'JavaScript をオンにすると、金額や年率を変えられます。下は、SpaceX株2株を年率0%で計算した例です。',
    privacy: '計算はこの端末の中だけで行います。入力は送信も保存もせず、URLにも入りません。',
    noteH: '計算のしかた', notes: ['18歳のときの額 = 贈り物 ×（1＋年率）を18回かけたもの。月あたり = 贈り物 ÷ 216か月。', 'SpaceX株2株は、2026年12月21日の終値151.77ドルの2倍で303.54ドルです。[1]', '1,000ドルは、2025〜2028年に生まれた米国籍の子どもに政府が一度だけ出すお金です。申し込みが必要です。[2]', '250ドルは、マイケル・デルとスーザン・デルが2,500万の口座に寄付した1口座あたりの額です。[3]', '円の額は、1ドル161.67円で換算しました。米連邦準備制度理事会（FRB）が公表した2026年12月18日のレートです。[4]', '口座のお金は原則として、18歳になる年の1月1日まで引き出せません。[5]'],
    moreH: '背景を読む', more: ['{SpaceX株が届いた口座と、まだ届いていない口座|/essays/spacex-shares-trump-accounts/}', '{わが家のBI計算機|/calc/household/}：毎月のベーシックインカムが始まったら、家計はどう変わるか'],
    srcH: '出典', srcs: ['CBSニュース：SpaceX株の入金と終値（2026年12月21日、英語）', '米内国歳入庁（IRS）：トランプ口座のよくある質問（英語）', 'CBSニュース：マイケル・デルの寄付（2026年12月1日、英語）', '米連邦準備制度理事会：外国為替レート H.10（2026年12月21日公表、英語）', '米内国歳入庁（IRS）：トランプ口座の指針（英語）'],
    ogLead: 'SpaceX株2株を、18年でならすと', ogMain: '月{m}', ogSub: '{g}を216か月で割った額。値動きは考えない計算です', ogYours: '自分の数字で計算',
    now: '生まれたときの株2株、18年でならすと月いくら？',
  },
  en: {
    title: 'What is a gift at birth worth at 18, and per month? Two SpaceX shares and more', short: 'Gift-at-birth calculator', eb: 'Calculator / Children and shares', h1: 'What is a gift at birth worth at 18, and what is that per month?',
    desc: 'Spread two SpaceX shares ($303.54), the $1,000 US government seed or your own amount over 18 years. Pick any yearly rate, including zero and negative. Arithmetic, not a forecast. Nothing you enter is sent.',
    intro: 'Take money or shares a child gets once, at birth, and spread them over the 216 months to age 18. You also see how many months of a monthly basic income they would equal.',
    status: 'This is not a forecast and not investment advice. It only multiplies and divides the numbers you pick. Shares can go up or down.',
    giftH: 'The gift', gSpacex: '2 SpaceX shares', gSeed: 'US government seed', gDell: 'Dell gift', gOwn: 'My own amount', ownL: 'Amount at birth', unit: 'US$',
    rateH: 'Change per year', rateL: 'Yearly rate', rateS: 'Assumed equal for all 18 years', rateN: 'It starts at 0%. That is not a prediction: it leaves price changes out.',
    minus: 'Lower the yearly rate by 1 point', plus: 'Raise the yearly rate by 1 point',
    biH: 'A monthly basic income to compare with', biL: 'Amount per month', biN: 'The starting $100 is just a round number, not a real program or proposal.',
    topEb: 'At age 18, at {r} a year', topS: 'The gift spread over 18 years: {m} a month',
    resH: 'The result', r1: 'Gift at birth', r2: 'Spread over 18 years', r2S: ' months. ', per: '{n} a month', r3: 'At age 18, at {r} a year', r4: 'As a basic income of {b} a month', r4S: 'Amount at 18 ÷ monthly amount', resN: 'Taxes, fees and inflation are left out.',
    yen: '¥{n}', ltYen: '<¥0.1', lt: '<', mon: '{n} months', mon1: '1 month', monLt: 'less than 0.1 months', shareT: 'A gift at birth: {m} a month if you spread it over 18 years, {v} at age 18 (assuming {r} a year; arithmetic, not a forecast).', shareH: 'Share it (the text has only the result and the rate)', noJs: 'Turn on JavaScript to change the amount and the rate. Below: two SpaceX shares at 0% a year.',
    privacy: 'Everything is worked out on this device. Nothing you enter is sent, stored or put in the URL.',
    noteH: 'How it is calculated', notes: ['Amount at 18 = gift × (1 + yearly rate), multiplied 18 times. Per month = gift ÷ 216 months.', 'Two SpaceX shares are twice the closing price of $151.77 on 21 December 2026: $303.54.[1]', 'The $1,000 is a one-time US government payment for US citizens born from 2025 to 2028. It has to be requested.[2]', 'The $250 is what Michael and Susan Dell gave to each of 25 million accounts.[3]', 'Yen amounts use ¥161.67 to the dollar, the Federal Reserve’s rate for 18 December 2026.[4]', 'Money in a Trump Account generally cannot be withdrawn before 1 January of the year the child turns 18.[5]'],
    moreH: 'Read the background', more: ['{Which accounts received SpaceX shares, and which have not|/essays/spacex-shares-trump-accounts/}', '{Household basic income calculator|/calc/household/}: what a monthly basic income would change for your household'],
    srcH: 'Sources', srcs: ['CBS News: SpaceX shares deposited, with the closing price (21 Dec 2026)', 'IRS: Trump Accounts, frequently asked questions', 'CBS News: Michael Dell’s donation (1 Dec 2026)', 'Federal Reserve Board: foreign exchange rates, H.10 (released 21 Dec 2026)', 'IRS: guidance on Trump Accounts'],
    ogLead: 'Two SpaceX shares, spread over 18 years', ogMain: '{m} a month', ogSub: '{g} divided by 216 months, leaving price changes out', ogYours: 'Try your own numbers',
    now: 'Two shares at birth: how much is that per month to age 18?',
  },
};
const SOURCES = ['https://www.cbsnews.com/news/spacex-elon-musk-shares-hit-trump-accounts/', 'https://www.irs.gov/faqs/trump-accounts-frequently-asked-questions', 'https://www.cbsnews.com/news/trump-accounts-unclaimed-michael-dell/', 'https://www.federalreserve.gov/releases/h10/current/', 'https://www.irs.gov/newsroom/treasury-irs-issue-guidance-on-trump-accounts-established-under-the-working-families-tax-cuts-notice-announces-upcoming-regulations'];
// D（ブラウザに渡すデータ）は data/child-shares-2026.json から作る
const F = require('../data/child-shares-2026.json');
const gifts = { spacex: F.spacex.shares * F.spacex.close, seed: F.seed.usd, dell: F.dell.usd };
const DATA = Object.fromEntries(['en', 'ja'].map(l => [l, { jpy: l === 'ja' ? 1 : 0, fx: F.fx.jpyPerUsd, years: F.years, gifts, step: l === 'ja' ? 1000 : 10, def: { g: 'spacex', a: l === 'ja' ? 100000 : 500, r: 0, b: l === 'ja' ? 10000 : 100 } }]));
const CTX = Object.fromEntries(['en', 'ja'].map(l => [l, context(l, DATA[l], TEXT[l])]));
// カードの文字（og.js）
const card = l => { const c = CTX[l].calc(DATA[l].def), M = TEXT[l], o = { m: CTX[l].main(c.month), g: CTX[l].main(c.gift) }; return [M.ogLead, M.ogMain, M.ogSub].map(t => t.replace(/\{(\w)\}/g, (_, k) => o[k])); };
module.exports = { CLIENT, BOOT, TEXT, SOURCES, DATA, CTX, F, card, LANGS: ['en', 'ja'] };
