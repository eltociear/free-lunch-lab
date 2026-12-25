#!/usr/bin/env node
// ニュースの日に使う画像と X の文（日本語・英語）。サイトには載せない。使い方は README の「News-day images」
//   node scripts/news-image.js order|date|start [--out フォルダ]      就業者負担軽減支援金: 政令の公布 / 最初の支給日 / 支給の開始
//   node scripts/news-image.js earnings --company nvda [--out フォルダ]  AI企業の決算
//   … --sample を付けると、足りない所を「X月X日」にして SAMPLE の印を大きく入れる（リポジトリの中には書けない）
// 数字はデータファイル（data/worker-relief-2026.json、data/ai-profits-2026.json）からだけ取る。数字・日付・出典が1つでも欠けたら、何も書かずに止まる。
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const DATA = require('../src/data.js');
const { weighted } = require('../src/calc.js');
const { unicodeRange } = require('../fonts.js');
const CHROME = process.env.CHROME || '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary';
const args = process.argv.slice(2), kind = args[0], opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };
const SAMPLE = args.includes('--sample'), LANGS = ['ja', 'en'], SIZES = [['x', 1200, 675], ['note', 1280, 670]];
const TODAY = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), DAY = 864e5;
const stop = list => { console.error(`NOT RENDERED (${kind || 'no template'}):\n${list.map(x => `  - ${x}`).join('\n')}`); process.exit(1); };
if (!['order', 'date', 'start', 'earnings'].includes(kind)) stop(['choose one of: order, date, start, earnings']);
const outDir = path.resolve((opt('out') || path.join(os.homedir(), 'Desktop')).replace(/^~(?=\/|$)/, os.homedir()));
const real = p => { let q = p; while (!fs.existsSync(q)) q = path.dirname(q); return path.join(fs.realpathSync(q), path.relative(q, p)); };
const inRepo = !path.relative(fs.realpathSync(ROOT), real(outDir)).startsWith('..');
if (inRepo) stop(['the output folder is inside the repository; these images are not part of the site. Use --out with a folder outside it']);

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n = x => Number(x).toLocaleString('en-US');
const day = (iso, l) => { const [y, m, d] = iso.split('-').map(Number); const mon = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }); return l === 'ja' ? `${y}年${m}月${d ? `${d}日` : ''}` : `${d ? `${d} ` : ''}${mon} ${y}`; };
const miss = [];
const isDay = s => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s || '');
const host = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname : ''; } catch { return ''; } };

function relief() {
  const facts = Object.fromEntries(require('../data/worker-relief-2026.json').facts.map(f => [f.id, f]));
  const E = { order: ['cabinetOrderPublished', 'the day the Cabinet order was published'], date: ['firstPaymentDate', 'the first payment date'], start: ['paymentStarted', 'the day payments started'] }[kind];
  const f = facts[E[0]], order = facts.cabinetOrderPublished;
  // その日の事実: データファイルに、日付・状態・公式の出典・出典名・確認日・（支給は）どこの話かが揃っていること
  if (!f) miss.push(`data/worker-relief-2026.json has no fact "${E[0]}" (${E[1]})`);
  else {
    if (!(isDay(f.value) || (kind === 'date' && /^20\d\d-(0[1-9]|1[0-2])$/.test(f.value || '')))) miss.push(`${E[0]}.value must be the date (YYYY-MM-DD)`);
    if (f.status !== 'decided') miss.push(`${E[0]}.status is "${f.status}", not "decided"`);
    if (!/\.(go|lg)\.jp$/.test(host(f.source)) && !/(^|\.)city\.[a-z-]+\.[a-z]+\.jp$/.test(host(f.source))) miss.push(`${E[0]}.source must be an official page (go.jp, lg.jp or a city's site)`);
    if (!(f.sourceLabel && f.sourceLabel.ja && f.sourceLabel.en)) miss.push(`${E[0]}.sourceLabel needs ja and en`);
    if (!isDay(f.asOf) || Date.parse(TODAY) - Date.parse(f.asOf) > 3 * DAY || f.asOf > TODAY) miss.push(`${E[0]}.asOf must be a check made in the last 3 days`);
    if (kind !== 'date' && f.value > TODAY) miss.push(`${E[0]}: ${f.value} is still in the future`);
    if (kind !== 'order' && !(f.where && f.where.ja && f.where.en)) miss.push(`${E[0]}.where needs ja and en (which city, or the whole country): municipalities pay on different days`);
  }
  // 金額: 政令が出たあとは、政令の日より後に確かめ直した数字だけを使う。支給の開始は、政令の事実が無ければ作らない
  const amt = {};
  for (const id of ['fy2027MaxPerWorker', 'fy2027PerChild', 'fy2027Ceiling']) {
    const a = facts[id];
    if (!a || !(a.value > 0) || a.status !== 'decided' || !host(a.source) || !isDay(a.asOf)) { miss.push(`${id}: value, status, source or asOf is missing`); continue; }
    if (order && isDay(order.value) && a.asOf < order.value) miss.push(`${id} was last checked on ${a.asOf}, before the Cabinet order (${order.value}): check it against the order`);
    amt[id] = a.value;
  }
  if (kind === 'start' && !order) miss.push('no fact "cabinetOrderPublished": the final amounts are set by the order, so the start of payments cannot be announced without it');
  if (miss.length && !SAMPLE) stop(miss);
  if (Object.keys(amt).length < 3) stop(miss); // 見本でも、金額はデータファイルにあるものだけ
  const ok = f && !miss.length, D = l => (ok ? day(f.value, l) : l === 'ja' ? 'X月X日' : 'DAY MONTH');
  const W = l => (ok && f.where ? f.where[l] : l === 'ja' ? 'X市' : 'CITY');
  const src = l => (ok ? f.sourceLabel[l] : l === 'ja' ? '（公式の出典）' : '(official source)'), chk = l => (ok ? day(f.asOf, l) : D(l));
  const max = amt.fy2027MaxPerWorker, kid = amt.fy2027PerChild, top = amt.fy2027Ceiling;
  const yen = { ja: `${n(max)}円`, en: `¥${n(max)}` };
  const basis = l => (order || kind === 'order' ? '' : l === 'ja' ? '金額は2027年度予算の政府案' : 'Amounts are from the FY2027 budget plan');
  const amounts = { ja: `働く人に1人最大${n(max)}円、子ども1人につき${n(kid)}円を加算`, en: `Up to ¥${n(max)} per worker, plus ¥${n(kid)} per child` };
  const plus = { ja: `働く人1人あたり。子ども1人につき${n(kid)}円を加算`, en: `per worker, plus ¥${n(kid)} per child` };
  const limit = { ja: `子どもがいない人は、年収${top / 1e4}万円以上で0円（目安）`, en: `Without children: nothing from about ¥${(top / 1e6).toFixed(1)} million a year` };
  const url = l => `${DATA.SITE_URL}${l === 'ja' ? '/ja' : ''}/guides/worker-relief-payment/`;
  return { slug: `relief-${kind}`, url, src, chk, T: {
    order: {
      ja: { eb: '就業者負担軽減支援金', h: '政令が公布されました', big: `最大${yen.ja}`, sub: [plus.ja, `公布日：${D('ja')}`], tw: `就業者負担軽減支援金の政令が公布されました（${D('ja')}）\n\n${amounts.ja}\n${limit.ja}\n支給の日は市区町村ごとに決まります\n\n出典：${src('ja')}\n\n#就業者負担軽減支援金` },
      en: { eb: "Japan's relief payment for workers", h: 'The Cabinet order is out', big: `Up to ${yen.en}`, sub: [plus.en, `Published ${D('en')}`], tw: `Japan's Cabinet order for the workers' relief payment is out (${D('en')}).\n\n${amounts.en}.\n${limit.en}.\nPayment dates differ by municipality.\n\nSource: ${src('en')}\n\n#Japan` } },
    date: {
      ja: { eb: '就業者負担軽減支援金', h: `最初の支給日が決まりました：${W('ja')}`, big: D('ja'), sub: [amounts.ja, '支給日は市区町村によって違います'], tw: `就業者負担軽減支援金の最初の支給日が発表されました\n\n${W('ja')}：${D('ja')}\n\n${amounts.ja}\n${basis('ja') ? basis('ja') + '\n' : ''}支給日は市区町村によって違います\n\n出典：${src('ja')}\n\n#就業者負担軽減支援金` },
      en: { eb: "Japan's relief payment for workers", h: `First payment date: ${W('en')}`, big: D('en'), sub: [amounts.en, 'Dates differ by municipality'], tw: `The first payment date for Japan's relief payment to workers has been announced.\n\n${W('en')}: ${D('en')}\n\n${amounts.en}.\n${basis('en') ? basis('en') + '.\n' : ''}Dates differ by municipality.\n\nSource: ${src('en')}\n\n#Japan` } },
    start: {
      ja: { eb: '就業者負担軽減支援金', h: `支給が始まりました：${W('ja')}`, big: `最大${yen.ja}`, sub: [plus.ja, `開始日：${D('ja')}。支給日は市区町村によって違います`], tw: `就業者負担軽減支援金の支給が始まりました\n\n${W('ja')}：${D('ja')}から\n\n${amounts.ja}\n支給日は市区町村によって違います\n手数料やATMの操作を求める連絡は詐欺です\n\n出典：${src('ja')}\n\n#就業者負担軽減支援金` },
      en: { eb: "Japan's relief payment for workers", h: `Payments have started: ${W('en')}`, big: `Up to ${yen.en}`, sub: [plus.en, `From ${D('en')}. Dates differ by municipality`], tw: `Japan's relief payment to workers has started.\n\n${W('en')}: from ${D('en')}\n\n${amounts.en}.\nDates differ by municipality.\nAnyone asking for a fee is a scammer.\n\nSource: ${src('en')}\n\n#Japan` } },
  }[kind] };
}

function earnings() {
  const P = require('../data/ai-profits-2026.json'), id = opt('company'), c = P.companies.find(x => x.id === id);
  if (!c) stop([`--company must be one of: ${P.companies.map(x => x.id).join(', ')}`]);
  const q = c.quarters[c.quarters.length - 1];
  if (!q || !(typeof q.netIncomeUsdM === 'number') || !q.quarter || !isDay(q.periodEnd)) stop([`${id}: the last quarter has no net income, name or end date`]);
  if (c.quarters.length !== 4) miss.push(`${id}: ${c.quarters.length} quarters in the data (4 expected)`);
  if (q.derived) miss.push(`${id} ${q.quarter}: the figure is derived, not taken from a release`);
  if (!host(q.source)) miss.push(`${id} ${q.quarter}: no source URL`);
  if (P.pending && P.pending.company === id) miss.push(`${id}: ${P.pending.quarter} is still marked as pending`);
  if (Date.parse(TODAY) - Date.parse(q.periodEnd) > 80 * DAY) miss.push(`${id}: the last quarter in the data ended on ${q.periodEnd}, more than 80 days ago: add the new quarter first`);
  if (!isDay(P.retrieved) || P.retrieved <= q.periodEnd) miss.push('retrieved must be later than the end of the quarter');
  if (Date.parse(TODAY) - Date.parse(P.retrieved) > 7 * DAY) miss.push(`data/ai-profits-2026.json was last updated on ${P.retrieved}: more than 7 days ago, so this is not news`);
  const R = require('../src/ai-profits.js').result();
  if (!R || !(R.v.net > 0) || !(R.v.net100PP > 0)) stop(['the totals could not be computed']);
  if (miss.length && !SAMPLE) stop(miss);
  const net = q.netIncomeUsdM * 1e6, v = R.v, loss = net < 0, a = Math.abs(net);
  const usd = { ja: `${loss ? '−' : ''}${n(Math.round(a / 1e8))}億ドル`, en: `${loss ? '−' : ''}$${(a / 1e9).toFixed(1)} billion` };
  const pp = Math.round(v.net100PP), cn = v.n, oku = Math.round(v.net / 1e8), year = { ja: `${oku >= 1e4 ? `${Math.floor(oku / 1e4)}兆` : ''}${oku % 1e4 ? `${n(oku % 1e4)}億` : ''}ドル`, en: `$${(v.net / 1e12).toFixed(2)} trillion` };
  const name = c.name, end = l => day(q.periodEnd, l), what = { ja: loss ? '純損失' : '純利益', en: loss ? 'net loss' : 'net profit' };
  return { slug: `earnings-${id}`, url: l => `${DATA.SITE_URL}${l === 'ja' ? '/ja' : ''}/calc/ai-dividend/`, src: l => (l === 'ja' ? `${name}の決算発表` : `${name}'s earnings release`), chk: l => day(P.retrieved, l), T: {
    ja: { eb: 'AI企業の決算', h: `${name}の四半期の${what.ja}`, big: usd.ja, sub: [`${end('ja')}までの3か月（${q.quarter}）`, `AI関連${cn}社の直近1年の利益を世界の全員で割ると、1人${n(pp)}ドル`], tw: `${name}の四半期の${what.ja}：${usd.ja}\n（${end('ja')}までの3か月）\n\nAI関連${cn}社の直近1年の利益は合計${year.ja}\n世界の全員で割ると、1人${n(pp)}ドル\n\n出典：各社の決算発表。割り算は不労所得研究所\n\n#AI #ベーシックインカム` },
    en: { eb: 'AI company earnings', h: `${name}: quarterly ${what.en}`, big: usd.en, sub: [`Three months to ${end('en')} (${q.quarter})`, `One year of profit at ${cn} AI companies, split among everyone alive: $${n(pp)} each`], tw: `${name}'s quarterly ${what.en}: ${usd.en}\n(three months to ${end('en')})\n\n${cn} AI companies made ${year.en} in their last four quarters.\nSplit among everyone alive: $${n(pp)} each.\n\nSource: company filings; our division\n\n#AI #BasicIncome` } } };
}

const N = kind === 'earnings' ? earnings() : relief();
for (const l of LANGS) {
  const w = weighted(N.T[l].tw);
  if (w > 280) stop([`the ${l} text for X is ${w} weighted characters (280 allowed)`]);
  if (/undefined|NaN|null/.test(JSON.stringify([N.T[l], N.src(l), N.chk(l)]))) stop([`${l}: a value is missing in the text`]);
  if (!SAMPLE && /X月|X市|DAY MONTH|CITY|\(official/.test(JSON.stringify([N.T[l], N.src(l), N.chk(l)]))) stop([`${l}: a placeholder is left`]);
}

// ---- 画像。文字はサイトの自前フォント（src/fonts）。入っていない文字があれば止める
const FACES = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/fonts/fonts.json'), 'utf8')).faces;
function fonts(l, texts) {
  const css = [];
  for (const [key, fam, w, use] of [[`${l}:body:700`, 'Body', 700, texts.body], ['logo', 'Logo', 900, null]]) {
    const subs = FACES[key] || [], have = new Set(subs.flatMap(c => [...c.chars]));
    const lack = use ? [...new Set(use)].filter(ch => ch.trim() && !have.has(ch)) : [];
    if (lack.length) stop([`${l}: the site's fonts have no ${lack.join(' ')} (reword it, or let node build.js add the characters)`]);
    for (const c of subs) css.push(`@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'src/fonts', c.file)).toString('base64')}) format("woff2");unicode-range:${unicodeRange([...c.chars])}}`);
  }
  return css.join('\n');
}
function html(l, W, H) {
  const t = N.T[l], brand = DATA.T[l].brandPlain, foot = l === 'ja' ? `出典：${N.src(l)}（${N.chk(l)}に確認）` : `Source: ${N.src(l)} (checked ${N.chk(l)})`;
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><style>${fonts(l, { body: [t.eb, t.h, t.big, ...t.sub, foot].join('') })}
*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;overflow:hidden;position:relative;display:flex;flex-direction:column;padding:52px 76px 44px;color:#EEF1FF;font-family:Body,sans-serif;font-weight:700;background:radial-gradient(70% 90% at 88% 0%,#3B2A86 0%,transparent 60%),radial-gradient(60% 70% at 0% 100%,#0F3B5C 0%,transparent 60%),linear-gradient(180deg,#0A0F24,#121741)}
.moon{position:absolute;top:42px;right:72px;width:130px;height:130px;border-radius:50%;box-shadow:inset -28px 16px 0 0 #FFE7A3;transform:rotate(-12deg)}
.top{display:flex;align-items:center;gap:18px;font-size:28px;color:#C9D0EE}.top b{font-family:Logo,Body,sans-serif;font-weight:900;color:#FFD66B;font-size:32px}
.mid{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:14px}
h1{font-weight:700;line-height:1.25;max-width:940px;word-break:auto-phrase;text-wrap:balance}
.big{font-size:132px;line-height:1.15;color:#FFD66B;white-space:nowrap;width:fit-content;max-width:100%}
.sub{font-size:32px;line-height:1.5;color:#EEF1FF;word-break:auto-phrase;text-wrap:balance}.sub+.sub{color:#C9D0EE}
.foot{font-size:24px;color:#C9D0EE;border-top:2px solid rgba(255,255,255,.2);padding-top:14px}
.s{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}.s span{font:900 230px/1 Helvetica,Arial,sans-serif;letter-spacing:.04em;color:rgba(255,90,80,.5);transform:rotate(-20deg);white-space:nowrap}
.s2{position:absolute;left:0;right:0;top:0;background:#FF6E61;color:#1c0503;font:700 22px/34px Helvetica,Arial,sans-serif;text-align:center}
</style></head><body><div class="moon"></div><p class="top"><b>${esc(brand)}</b><span>${esc(t.eb)}</span></p>
<div class="mid"><h1 data-fit="54,30,140">${esc(t.h)}</h1><p class="big" data-fit="132,60,170">${esc(t.big)}</p>${t.sub.map(x => `<p class="sub">${esc(x)}</p>`).join('')}</div>
<p class="foot">${esc(foot)}</p>${SAMPLE ? '<div class="s"><span>SAMPLE</span></div><div class="s2">SAMPLE - NOT REAL NEWS - DO NOT POST</div>' : ''}
<script>for(const e of document.querySelectorAll('[data-fit]')){let[m,a,h]=e.dataset.fit.split(',').map(Number);e.style.fontSize=m+'px';while((e.scrollHeight>h||e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>${W}-70)&&m>a){m-=2;e.style.fontSize=m+'px'}}
document.fonts.ready.then(()=>{const M=document.querySelector('.mid');document.title=M.scrollHeight>M.clientHeight+1?'overflow':'ok'})</script></body></html>`;
}
async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'news-img-')), made = [];
  const proc = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${path.join(tmp, 'profile')}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const wsUrl = await new Promise((ok, ng) => { let b = ''; setTimeout(() => ng(new Error('Chrome did not start')), 30000).unref(); proc.on('error', ng); proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
    const target = (await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json()).find(t => t.type === 'page');
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = ng; });
    let id = 0; const wait = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
    const send = (method, params = {}) => new Promise((ok, ng) => { wait.set(++id, m => (m.error ? ng(new Error(m.error.message)) : ok(m.result))); ws.send(JSON.stringify({ id, method, params })); });
    const shots = [];
    for (const l of LANGS) for (const [k, W, H] of SIZES) {
      const f = path.join(tmp, 'p.html'); fs.writeFileSync(f, html(l, W, H));
      await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: `file://${f}?${id}` });
      let state = '';
      for (let i = 0; i < 100 && !/^(ok|overflow)$/.test(state); i++) { await new Promise(r => setTimeout(r, 100)); state = (await send('Runtime.evaluate', { expression: 'document.readyState==="complete"?document.title:""', returnByValue: true })).result.value; }
      if (state !== 'ok') throw new Error(`${l} ${k}: ${state || 'the page did not load'}`);
      shots.push([`${SAMPLE ? 'SAMPLE-' : ''}${N.slug}-${l}-${k}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')]);
    }
    ws.close();
    // 全部できてから書く（途中で止まったら1枚も残さない）
    fs.mkdirSync(outDir, { recursive: true });
    for (const [f, b] of shots) { fs.writeFileSync(path.join(outDir, f), b); made.push(path.join(outDir, f)); }
    const text = LANGS.map(l => `■ X（${l}・${weighted(N.T[l].tw)}/280）\n${SAMPLE ? '【SAMPLE】\n' : ''}${N.T[l].tw}\n\n■ Reply（${l}）\n${N.url(l)}?s=NEW_TAG`).join('\n\n----\n\n');
    const tf = path.join(outDir, `${SAMPLE ? 'SAMPLE-' : ''}${N.slug}-x.txt`); fs.writeFileSync(tf, text + '\n'); made.push(tf);
  } finally { proc.kill(); await new Promise(r => setTimeout(r, 300)); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
  if (SAMPLE && miss.length) console.log(`sample only; a real image would be refused:\n${miss.map(x => `  - ${x}`).join('\n')}`);
  console.log(made.join('\n'));
}
main().catch(e => { console.error(`NOT RENDERED: ${e.message}`); process.exit(1); });
