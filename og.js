// 使い方: node og.js  →  SNS 用の画像（1200x630）とアイコンを Chrome で作る。node build.js が毎回これを呼ぶ（足りない・変わった画像だけ作る）
//   src/og/{lang}.png              言語ごとのトップページ
//   src/og/svc/{lang}/{id}.jpg     サービスの個別ページ（名前・もらえるもの・目安）
//   src/og/essay/{lang}/{id}.jpg   エッセイ（題・要約）
//   src/og/guide/{lang}/{id}.jpg   サービスの完全ガイド（題・最終更新日）。就業者負担軽減支援金のページ（WRP）と国の給付金の一覧（JB）も同じ形
//   src/og/shindan/{lang}/index.jpg, {type}.jpg   タダ飯診断（入口と、タイプごとの結果カード）
//   src/og/calc/{lang}/index.jpg   BI計算機（題・説明・国の名前）
//   src/og/calc/{lang}/map.jpg     世界地図（/calc/map/。題・小さな地図・凡例。地図を載せたエッセイも同じ形）
//   src/og/calc/{lang}/{国}-{all|adults|kids}-{金額}.jpg   BI計算機の結果カード（国 × 配る相手 × プリセット金額。src/worker.js が差し替える）
//   src/og/news/{lang}/index.jpg   ベーシックインカム・ニュース（題・説明・最新の週の更新日と国）
//   src/og/pilots/{lang}/us.jpg    アメリカの保証所得パイロットの一覧（題・説明・件数・州の数・評価のある件数）
//   src/og/aid/{lang}/{world|us|jp|tokens}.jpg   AIの利益の山分け計算機（結果のカード。world は入口のページにも使う）
//   src/og/hh/{lang}/index.jpg, {big-gain|gain|even|loss|big-loss}.jpg   わが家のBI計算機（入口と、結果の区分ごとのカード。src/worker.js が ?r= で差し替える）
//   src/og/rank/{lang}/index.jpg   換金しやすさランキング（題と、いちばん上のグループの上位5つ）
//   src/static/apple-touch-icon.png, favicon.ico, favicon-32.png   src/static/favicon.svg から
// 中身（HTML とフォント）が前回と同じ画像は作り直さない（src/og/manifest.json に指紋を記録）。全部作り直すときは OG_FORCE=1
// Chrome の場所は環境変数 CHROME で変えられる
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const { LANGS, SERVICES, T, CATS, ESSAYS, GUIDES = [], QUIZ, CALC, BI_NEWS = [], BI_NEWS_REGIONS = {}, TIMELINE = [], WRP, JB } = require('./src/data.js');
const { PART, PARTS } = require('./src/partial');
const { servicesFor } = require('./src/shindan.js');
const { ranking: rankingOf, MAX: RANK_MAX } = require('./src/ranking.js');

const CHROME = process.env.CHROME || '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary';
const OUT = path.join(__dirname, 'src/og');
const FONTS = {
  ja: 'family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700',
  en: 'family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700',
  es: 'family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700',
  de: 'family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700',
  zh: 'family=Noto+Sans+SC:wght@700;900',
  hi: 'family=Noto+Sans+Devanagari:wght@700',
  ar: 'family=Noto+Kufi+Arabic:wght@700&family=Noto+Sans+Arabic:wght@700',
};
const FACE = {
  ja: '"Dela Gothic One"', en: '"Dela Gothic One"', es: '"Dela Gothic One"', de: '"Dela Gothic One"',
  zh: '"Noto Sans SC"', hi: '"Noto Sans Devanagari"', ar: '"Noto Kufi Arabic"',
};
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const esc = escHtml;
const live = SERVICES.filter(s => s.ref || s.noRef);

// フォントは画面に出る文字だけのサブセット（Google Fonts の text=）を先に取ってきて data: URI で埋め込む。
// ヘッドレス Chrome でリモートのフォントを読ませると、読み込みが間に合わず代わりのフォントで撮れてしまうことがあるため
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const curl = (url, enc) => execFileSync('curl', ['-sfL', '--retry', '3', '-A', UA, url], { encoding: enc, maxBuffer: 64 << 20 });
const GBREVE = 'https://fonts.gstatic.com/l/font?kit=o-0bIpQlx3QUlC5A4PNB6Ryti20_6n1iPHjc1azXvFujBSg6T775xg&skey=2b960fe17823056f&v=v42';
const dataUri = url => `data:font/woff2;base64,${curl(url).toString('base64')}`;
function inlineFonts(lang, text) {
  const chars = [...new Set(text)].join('');
  const css = curl(`https://fonts.googleapis.com/css2?${FONTS[lang]}&text=${encodeURIComponent(chars)}&display=block`, 'utf8');
  const urls = [...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [])];
  if (!urls.length) throw new Error(`no font urls for ${lang}`);
  let out = css;
  for (const u of urls) out = out.split(u).join(dataUri(u));
  return out + `\n@font-face{font-family:"GBreve";src:url(${dataUri(GBREVE)}) format("woff2");unicode-range:U+011E;font-display:block}`;
}

function page(lang, withFonts = true) {
  const L = T[lang];
  const rtl = lang === 'ar';
  const chips = live.map(s => `<span>${esc(lang === 'ja' ? s.name : s.nameEn || s.name)}</span>`).join('');
  return `<!doctype html><html lang="${lang}"${rtl ? ' dir="rtl"' : ''}><head><meta charset="utf-8">
<style>
${(withFonts ? inlineFonts : (l, t) => `/* fonts ${FONTS[l]} ${t} */`)(lang, [L.brandPlain, L.tagline, L.h1.replace(/<[^>]+>/g, ''), chips.replace(/<[^>]+>/g, ''), ' ·zZ'].join(''))}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;display:flex;flex-direction:column;padding-bottom:${live.length > 16 ? 44 : 56}px!important;color:#EEF1FF;font-family:${FACE[lang]},sans-serif;position:relative;padding:64px 72px;
  background:radial-gradient(70% 90% at 88% 0%,#3B2A86 0%,transparent 60%),radial-gradient(60% 70% at 0% 100%,#0F3B5C 0%,transparent 60%),linear-gradient(180deg,#0A0F24,#121741)}
body::before{content:"";position:absolute;inset:0;background-image:radial-gradient(2px 2px at 30px 40px,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 150px 110px,#fff 50%,transparent 51%),radial-gradient(2px 2px at 260px 30px,#fff7d6 50%,transparent 51%),radial-gradient(1.5px 1.5px at 90px 200px,#cfd6ff 50%,transparent 51%);background-size:320px 240px;opacity:.8}
.moon{position:absolute;top:52px;${rtl ? 'left' : 'right'}:80px;width:190px;height:190px;border-radius:50%;box-shadow:inset -40px 22px 0 0 #FFE7A3;transform:rotate(-12deg);filter:drop-shadow(0 0 40px rgba(255,214,107,.5))}
.z{position:absolute;top:255px;${rtl ? 'left' : 'right'}:110px;font-family:"Dela Gothic One",sans-serif;color:#CFD6FF;font-size:44px;opacity:.85}
.z small{font-size:28px}
.brandname{color:#FFD66B}
.eyebrow{position:relative;max-width:820px;font-family:"Zen Kaku Gothic New",${FACE[lang]},sans-serif;font-weight:700;font-size:24px;color:#A9B2D8;letter-spacing:.04em}
h1{position:relative;font-weight:${/^(ja|en|es|de)$/.test(lang) ? 400 : 900};font-size:${lang === 'ja' ? 84 : lang === 'en' || lang === 'es' ? 76 : lang === 'de' ? 66 : rtl && live.length > 16 ? 60 : 70}px;line-height:${rtl || lang === 'hi' ? 1.4 : 1.15};margin-top:18px;max-width:${lang === 'ja' ? 820 : 900}px;text-shadow:0 6px 40px rgba(120,100,255,.4)}
h1 em{font-style:normal;background:linear-gradient(100deg,#FFD66B 10%,#6CF0B0 90%);-webkit-background-clip:text;background-clip:text;color:transparent}
.chips{position:relative;margin-top:auto;padding-top:16px;display:flex;flex-wrap:wrap;gap:${live.length > 22 ? 6 : live.length > 16 ? 8 : 10}px}
.chips span{font-family:"GBreve","Zen Kaku Gothic New","Noto Sans SC","Noto Sans Arabic",sans-serif;font-weight:700;font-size:${live.length > 22 ? 17 : live.length > 16 ? 19 : 22}px;color:#141A3A;background:#FFD66B;padding:${live.length > 22 ? '4px 12px' : live.length > 16 ? '5px 14px' : '6px 18px'};border-radius:999px}
</style></head><body>
<div class="moon"></div><div class="z"><small>z</small>Z</div>
<p class="eyebrow"><b class="brandname">${esc(L.brandPlain)}</b> · ${esc(L.tagline)}</p>
<h1>${L.h1}</h1>
<div class="chips">${chips}</div>
</body></html>`;
}

// ---- 指紋（同じなら作り直さない）
const MANIFEST = path.join(OUT, 'manifest.json');
let manifest = {};
try { manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch {}
const FORCE = !!process.env.OG_FORCE;
// OG_COMPARE=フォルダ: 別の環境（GitHub Actions の Linux）の Chrome で見本の画像を作り、src/og の画像と見た目が同じか調べるだけ（src/og は変えない）。違えば終了コード 3
const COMPARE = process.env.OG_COMPARE || '';
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const same = (rel, key) => manifest[rel] === key && fs.existsSync(path.join(OUT, rel));
const fresh = (rel, key) => !FORCE && !COMPARE && manifest[rel] === key && fs.existsSync(path.join(OUT, rel));

// ---- 個別ページ用: サイトと同じ自前のサブセット（src/fonts）を data: URI で埋め込む
const FDIR = path.join(__dirname, 'src/fonts');
const FMAN = JSON.parse(fs.readFileSync(path.join(FDIR, 'fonts.json'), 'utf8')).faces;
const BODY = { en: 'Zen Kaku Gothic New', ja: 'Zen Kaku Gothic New', es: 'Zen Kaku Gothic New', de: 'Zen Kaku Gothic New', zh: 'Noto Sans SC', hi: 'Noto Sans Devanagari', ar: 'Noto Sans Arabic' };
const DISP = { en: ['Dela Gothic One', 400], ja: ['Dela Gothic One', 400], es: ['Dela Gothic One', 400], de: ['Dela Gothic One', 400], zh: ['Noto Sans SC', 900], hi: ['Noto Sans Devanagari', 700], ar: ['Noto Kufi Arabic', 700] };
for (const l of PARTS) { BODY[l] = PART[l].fonts.body; DISP[l] = PART[l].fonts.og; }
const b64 = f => fs.readFileSync(path.join(FDIR, f)).toString('base64');
function siteFonts(lang) {
  const face = (key, fam, w) => (FMAN[key] || []).map(c => `@font-face{font-family:"${fam}";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${b64(c.file)}) format("woff2");unicode-range:${unicodeRange([...c.chars])}}`).join('\n');
  const [df, dw] = DISP[lang];
  return [
    face(`${lang}:body:700`, BODY[lang], 700),
    lang === 'hi' || (PART[lang] && !PART[lang].fonts.display) ? '' : face(`${lang}:display`, df, dw),
    face(`${lang}:dot`, 'DotGothic16', 400),
    face('logo', 'FLL Logo', 900),
    face(`${lang}:ava`, 'Dela Gothic One', 400),
  ].join('\n');
}
const { unicodeRange } = require('./fonts.js');
const CAT_COLOR = { 'crypto-bi': '#9B82FF', 'ai-agent': '#22B8CF', app: '#3FCF92', pointsite: '#F59A3C', career: '#EE6A93', exchange: '#5B97F0', finance: '#2BC0C0' };
const SKY = `background:radial-gradient(70% 90% at 88% 0%,#3B2A86 0%,transparent 60%),radial-gradient(60% 70% at 0% 100%,#0F3B5C 0%,transparent 60%),linear-gradient(180deg,#0A0F24,#121741)`;
// .mid の中身が入りきらないと（overflow:hidden の）.desc などが縮められて、最後の行が途中で切れていた
// （はじめはヒンディー語で見つかり、どの言語でも起きていた）。縮ませずにはみ出させ、下の「全体が入るまで小さくする」に任せる
const NO_SHRINK = '.mid>*{flex-shrink:0}';
function frame(lang, cls, inner, fonts) {
  const L = T[lang];
  const rtl = lang === 'ar';
  const [df, dw] = DISP[lang];
  const dot = lang === 'ja' || lang === 'en';
  return `<!doctype html><html lang="${lang}"${rtl ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><style>
${fonts === undefined ? siteFonts(lang) : fonts}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;display:flex;flex-direction:column;padding:56px 72px 52px;color:#EEF1FF;font-family:"${BODY[lang]}",sans-serif;font-weight:700;${SKY}}
body::before{content:"";position:absolute;inset:0;background-image:radial-gradient(2px 2px at 30px 40px,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 150px 110px,#fff 50%,transparent 51%),radial-gradient(2px 2px at 260px 30px,#fff7d6 50%,transparent 51%),radial-gradient(1.5px 1.5px at 90px 200px,#cfd6ff 50%,transparent 51%);background-size:320px 240px;opacity:.75}
.moon{position:absolute;top:46px;${rtl ? 'left' : 'right'}:70px;width:150px;height:150px;border-radius:50%;box-shadow:inset -32px 18px 0 0 #FFE7A3;transform:rotate(-12deg);filter:drop-shadow(0 0 36px rgba(255,214,107,.5));opacity:.95}
.top{position:relative;display:flex;align-items:center;gap:14px;font-size:26px;color:#A9B2D8;max-width:860px}
.top b{font-family:"FLL Logo","${BODY[lang]}",sans-serif;font-weight:900;color:#FFD66B;font-size:30px}
.mid{position:relative;flex:1;display:flex;flex-direction:column;justify-content:center;gap:14px;padding-block:16px;overflow:hidden;max-width:${cls === 'essay' ? 1050 : 960}px;min-height:0}
.cat{align-self:flex-start;font-size:26px;color:var(--c);border:2px solid var(--c);border-radius:999px;padding:2px 18px}
h1{font-family:"${df}","${BODY[lang]}",sans-serif;font-weight:${dw};line-height:1.18;color:#fff;text-shadow:0 6px 40px rgba(120,100,255,.4);word-break:auto-phrase;text-wrap:balance}
h1 small{display:block;font-family:"${BODY[lang]}",sans-serif;font-weight:700;font-size:.42em;color:#A9B2D8;margin-top:6px;text-shadow:none}
.lbl{font-size:24px;color:#A9B2D8;letter-spacing:.06em}
.gain{font-family:${dot ? '"DotGothic16",' : ''}"${BODY[lang]}",sans-serif;font-weight:${dot ? 400 : 700};line-height:1.3;background:linear-gradient(100deg,#FFD66B 10%,#6CF0B0 90%);-webkit-background-clip:text;background-clip:text;color:transparent;word-break:auto-phrase;text-wrap:balance}
.desc{font-size:30px;line-height:1.6;color:#C9D0EE;font-weight:400;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.chips{position:relative;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.chips span{font-size:22px;padding:5px 16px;border-radius:999px;background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.22);color:#EEF1FF}
.chips .risk{background:#FF6E61;border-color:#FF6E61;color:#2A0B07}
.chips .loop{background:#173328;border-color:#5FD3A0;color:#6CF0B0}
.chips .meter i{display:inline-block;width:14px;height:14px;border-radius:3px;margin-inline-start:4px;background:rgba(255,255,255,.18)}
.chips .meter i.on{background:#6CF0B0}
.chips .site{margin-inline-start:auto;background:none;border:0;color:#A9B2D8;font-size:22px;padding:0}
${NO_SHRINK}
</style></head><body class="${cls}"><div class="moon"></div>
<p class="top"><b>${esc(L.brandPlain)}</b><span>${esc(L.tagline)}</span></p>
${inner}
<script>
// 長い文字は枠に収まるまで小さくする
const fits = [...document.querySelectorAll('[data-fit]')];
for (const el of fits) { const [max, min, h] = el.dataset.fit.split(',').map(Number); let size = max; el.style.fontSize = size + 'px'; while ((el.scrollHeight > h || el.scrollWidth > el.clientWidth + 1) && size > min) { size -= 2; el.style.fontSize = size + 'px'; } }
// 全体が下の目安の行にかぶるなら、見出しと本文を交互に少しずつ小さくする
const mid = document.querySelector('.mid');
for (let i = 0; i < 40 && mid.scrollHeight > mid.clientHeight + 1; i++) { const el = fits[i % fits.length]; const size = parseFloat(el.style.fontSize); if (size > 24) el.style.fontSize = (size - 2) + 'px'; }
</script></body></html>`;
}
const sName = (s, l) => (l === 'ja' ? s.name : s.nameEn || s.name);
function nameParts(name) { const m = name.match(/^(.+?)(?:（(.+)）| \((.+)\))$/); return m ? [m[1], m[2] || m[3]] : [name, '']; }
function svcHtml(s, lang) {
  const L = T[lang], d = s[lang] || s.en;
  const [nm, q] = nameParts(sName(s, lang));
  const meter = Array.from({ length: 5 }, (_, i) => `<i${i < s.ease ? ' class="on"' : ''}></i>`).join('');
  const region = s.onlyIn ? L['only_' + s.onlyIn] : s.global ? L.global : L.jp;
  const chips = [d.warning ? `<span class="risk">${esc(L.riskBadge)}</span>` : '', `<span class="${s.type === 'loop' ? 'loop' : ''}">${esc(s.type === 'loop' ? L.tagLoop : L.tagOnce)}</span>`, `<span class="meter">${esc(L.ease)}${meter}</span>`, `<span>${esc(region)}</span>`].join('');
  return frame(lang, 'svc', `<div class="mid" style="--c:${CAT_COLOR[s.cat] || '#93A8FF'}">
<p class="cat">${esc(CATS[lang][s.cat])}</p>
<h1 data-fit="92,48,230"><bdi>${esc(nm)}</bdi>${q ? `<small><bdi>${esc(q)}</bdi></small>` : ''}</h1>
<p class="lbl">${esc(L.hGain)}</p>
<p class="gain" data-fit="54,28,150">${esc(d.gain)}</p>
</div>
<div class="chips">${chips}</div>`);
}
function essayHtml(e, lang) {
  const L = T[lang];
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(e.kind === 'opinion' ? L.essayOpLabel : L.ebEssay)}</p>
<h1 data-fit="72,40,250">${esc(e.title[lang] || e.title.en)}</h1>
<p class="desc">${esc(e.desc[lang] || e.desc.en)}</p>
</div>
<div class="chips"><span>${esc(L.essayBy)}</span></div>${e.kind === 'opinion' ? OP_REFIT : ''}`);
}
// 論考（kind: opinion）のカードだけ: 共通の data-fit はフォントが届く前に測るので、届いてから見出しと要約を測り直す（ほかのカードの HTML は変えない）
const OP_REFIT = `<script>document.fonts.ready.then(() => { const fs = [...document.querySelectorAll('[data-fit]')], m = document.querySelector('.mid'); for (const el of fs) { const [max, min, h] = el.dataset.fit.split(',').map(Number); let size = max; el.style.fontSize = size + 'px'; while ((el.scrollHeight > h || el.scrollWidth > el.clientWidth + 1) && size > min) { size -= 2; el.style.fontSize = size + 'px'; } } for (let i = 0; i < 40 && m.scrollHeight > m.clientHeight + 1; i++) { const el = fs[i % fs.length]; const size = parseFloat(el.style.fontSize); if (size > 24) el.style.fontSize = (size - 2) + 'px'; } });</script>`;

// 世界地図のカード（/calc/map/ と、地図を載せたエッセイ）: 札・題と、小さな地図と凡例（区分ごとの国の数）
const mapJs = require('./src/map.js');
const MAP_ROWS = mapJs.rows(require('./src/calc-world.js').world(CALC));
const MAP_COUNTS = mapJs.counts(MAP_ROWS);
const MAP_SVG = mapJs.svg({ list: MAP_ROWS });
function mapHtml(lang, eb, title) {
  const L = T[lang];
  const leg = MAP_COUNTS.map((n, i) => `<li><i class="wm-sw b${i}"></i><span>${esc(L['mapBin' + i].replace(/\s*[（(].*$/, ''))}</span><b>${n}</b></li>`).join('');
  return frame(lang, 'essay', `<style>${mapJs.CSS}
.wmrow{display:flex;gap:28px;align-items:center;flex:none}
.wmap{width:500px;flex:none}
.wml{list-style:none;padding:0;display:grid;gap:6px;font-size:20px;line-height:1.3;color:#C9D0EE;min-width:0}
.wml li{display:flex;align-items:center;gap:12px;white-space:nowrap}
.wml b{color:#FFD66B;font-weight:700;margin-inline-start:auto;padding-inline-start:14px}
.wml .wm-sw{width:28px;height:18px;border-radius:4px;flex:none}
.wmh{font-size:20px;color:#A9B2D8;margin-bottom:4px}
</style><div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(eb)}</p>
<h1 data-fit="54,34,132">${esc(title)}</h1>
<div class="wmrow"><div class="wmap">${MAP_SVG}</div><div><p class="wmh">${esc(L.mapLegendH)}</p><ul class="wml">${leg}</ul></div></div>
</div>`);
}

// 完全ガイド: サービスのカテゴリ色の札・ガイドの題・要約・最終更新日
function guideHtml(g, lang) {
  const L = T[lang], G = g[lang];
  const s = live.find(x => x.id === g.svc);
  const date = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-Hans' : lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(g.updated + 'T00:00:00Z'));
  return frame(lang, 'essay', `<div class="mid" style="--c:${CAT_COLOR[s.cat] || '#93A8FF'}">
<p class="cat" style="--c:#FFD66B">${esc(L.guideEb)}</p>
<h1 data-fit="${lang === 'ja' || lang === 'zh' ? 62 : 52},36,230">${esc(G.title)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(G.desc)}</p>
</div>
<div class="chips"><span>${esc(G.h.updated)} ${esc(date)}</span><span>${esc(L.essayBy)}</span></div>`);
}

// 就業者負担軽減支援金のページ: 札・題・要約と、最終更新日・「2026年11月時点」
function wrpHtml(lang) {
  const L = T[lang], W = WRP[lang];
  const date = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-Hans' : lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(WRP.updated + 'T00:00:00Z'));
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(W.eb)}</p>
<h1 data-fit="${lang === 'ja' || lang === 'zh' ? 62 : 52},36,230">${esc(W.title)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(W.desc)}</p>
</div>
<div class="chips"><span>${esc(W.updatedL)} ${esc(date)}</span><span>${esc(L.essayBy)}</span></div>`);
}

// 国の給付金の一覧のページ: 札・題・要約と、最終更新日（WRP と同じ形）
function jbHtml(lang) {
  const L = T[lang], J = JB[lang];
  const date = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-Hans' : lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(JB.updated + 'T00:00:00Z'));
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(J.eb)}</p>
<h1 data-fit="${lang === 'ja' || lang === 'zh' ? 62 : 52},34,230">${esc(J.title)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(J.desc)}</p>
</div>
<div class="chips"><span>${esc(J.updatedL)} ${esc(date)}</span><span>${esc(L.essayBy)}</span></div>${OP_REFIT}`);
}

// タダ飯診断: 入口（題・説明）と、結果のタイプカード（タイプ名を大きく・説明・合うサービスの数）
function quizHtml(lang) {
  const L = T[lang];
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(L.shindanTitle)}</p>
<h1 data-fit="80,44,250">${esc(L.shindanH1)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(L.shindanDesc)}</p>
</div>
<div class="chips">${QUIZ.types.map(t => `<span>${esc(t.name[lang])}</span>`).join('')}</div>`);
}
// 結果カード（BI計算機の結果カードと同じ作り）。タイプ名は語の途中（Phone-in-a-drawer のハイフンなど）で折り返さず、入らなければ小さくする: 診断の名前・タイプ名を金色で大きく・説明の最初の1文・合うサービスの数と、右下に静かな「あなたは何型？」。
// 結果のページの og:image と、シェアされた /shindan/?r={type} の差し替え（src/worker.js）の両方で使う
const firstSentence = t => (String(t).match(/^.+?(?:[。！？]|[!?।؟.](?=\s|$))/u) || [t])[0].trim();
function quizTypeHtml(t, lang) {
  const L = T[lang];
  return frame(lang, 'essay', `<div class="mid">
<p class="lbl qx-who">${esc(L.shindanTitle)}</p>
<p class="qx-name" data-fit="${lang === 'ar' || lang === 'hi' ? '96,48,150' : '112,52,150'}"><bdi>${t.name[lang].split(' ').map(w => `<span class="w">${esc(w)}</span>`).join(' ')}</bdi></p>
<p class="desc qx-d" data-fit="32,22,110">${esc(firstSentence(t.desc[lang]))}</p>
</div>
<div class="chips"><span>${esc(L.shindanMatch.replace('{n}', servicesFor(t, live).length))}</span><span class="site">${esc(L.shindanYours)}</span></div>
<script>
// 下の共通の data-fit はフォントが届く前に測るので、届いてから名前の大きさだけ測り直す（og.js はこのあとで撮る）
document.fonts.ready.then(() => { const el = document.querySelector('.qx-name'), [max, min, h] = el.dataset.fit.split(',').map(Number); let size = Math.min(max, parseFloat(el.style.fontSize) || max); el.style.fontSize = size + 'px'; while ((el.scrollHeight > h || el.scrollWidth > el.clientWidth + 1) && size > min) { size -= 2; el.style.fontSize = size + 'px'; } });
</script>`)
    .replace('</style>', `.qx-who{letter-spacing:0;font-size:32px;color:#EEF1FF}.qx-name{font-family:"${DISP[lang][0]}","${BODY[lang]}",sans-serif;font-weight:${DISP[lang][1]};line-height:${lang === 'ar' || lang === 'hi' ? 1.45 : 1.18};color:#FFD66B;word-break:auto-phrase;text-wrap:balance;max-width:960px}.qx-name .w{white-space:nowrap}.qx-d{-webkit-line-clamp:2;color:#C9D0EE}.chips .site{font-size:26px;color:#EEF1FF}</style>`);
}

// 換金しやすさランキング: 題（年と件数は build.js と同じく計算）と、いちばん上のグループの上位5つ（順位・名前・点数）。名前と点数はページにも出るので、サイトのサブセットで足りる
function rankHtml(lang) {
  const L = T[lang], R = rankingOf(live), newest = live.map(s => s.checked).sort().pop();
  const fill = t => String(t).replace(/\{(\w+)\}/g, (m, k) => ({ n: live.length, year: newest.slice(0, 4), max: RANK_MAX }[k] ?? m));
  const top = R.filter(x => x.tier === R[0].tier).slice(0, 5);
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#6CF0B0">${esc(L.rankEb)}</p>
<h1 data-fit="${lang === 'ja' || lang === 'zh' ? 64 : 56},36,260">${esc(fill(L.rankH1))}</h1>
</div>
<div class="chips">${top.map(x => `<span class="loop"><bdi>${x.rank}. ${esc(sName(x.s, lang).replace(/\s*[（(].*[)）]\s*$/, ''))}</bdi></span>`).join('')}</div>`);
}

// BI計算機: 題・説明と、選べる国の名前
function calcHtml(lang) {
  const L = T[lang];
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(L.calcTitle)}</p>
<h1 data-fit="80,44,250">${esc(L.calcH1)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(L.calcDesc)}</p>
</div>
<div class="chips">${CALC.countries.map(c => `<span>${esc(c.name[lang])}</span>`).join('')}</div>`);
}

// ベーシックインカム・ニュース: 題・説明と、最新の週の更新日・取り上げた国（日付と国名はページにも出るので、サイトのサブセットで足りる）
function newsHtml(lang) {
  const L = T[lang], b = BI_NEWS[0];
  const date = b && new Intl.DateTimeFormat(lang === 'zh' ? 'zh-Hans' : lang, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(b.updated + 'T00:00:00Z'));
  const regions = b ? [...new Set(b.items.map(x => x.region))].map(r => `<span>${esc(BI_NEWS_REGIONS[r][lang])}</span>`).join('') : '';
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(L.biNewsTitle)}</p>
<h1 data-fit="80,44,250">${esc(L.biNewsH1)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(L.biNewsDesc)}</p>
</div>
<div class="chips">${b ? `<span class="loop">${esc(L.biNewsUpdated.replace('{date}', date))}</span>` : ''}${regions}</div>`);
}

// アメリカの保証所得パイロット: 題・説明と、件数・州の数・評価が出ている件数（どれもページに出る文言なので、サイトのサブセットで足りる）
function usPilotsHtml(lang) {
  const L = T[lang], us = TIMELINE.filter(t => t.us), n = us.length;
  const fill = (t, v) => String(t).replace('{n}', v);
  const states = new Set(us.map(t => t.us.state).filter(s => s !== 'multi' && s !== 'DC')).size, evals = us.filter(t => t.us.eval).length;
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(L.ebTimeline)}</p>
<h1 data-fit="64,40,180">${esc(fill(L.usH1, n))}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(fill(L.usDesc, n))}</p>
</div>
<div class="chips"><span class="loop">${esc(fill(L.usStates, states))}</span><span>${esc(fill(L.usEvaluated, evals))}</span></div>`);
}

// BI計算機の結果カード（国 × 配る相手 × プリセット金額）: 国と相手・年の総額を大きく・式・予算と GDP との比。
// ?c=&w=&m= がこの組み合わせのとき、Worker（src/worker.js）が og:image をこの画像に差し替える
const calcJs = require('./src/calc.js');
const calcAbs = l => `${require('./src/data.js').SITE_URL}${l === 'en' ? '' : '/' + l}/calc/`;
// フォントは、サイトのサブセット（文字が増えるたびに変わり、735枚が全部作り直しになる）ではなく、
// その言語の全カードの文字だけを Google Fonts（text=）から1回取って埋め込む。指紋はフォントを入れる前の HTML で取るので、
// カードの中身が変わらないかぎり作り直さない
const CARD_FONTS = l => `family=${BODY[l].replace(/ /g, '+')}:wght@400;700&family=Zen+Kaku+Gothic+New:wght@900`;
const cardFontCache = {};
function cardFonts(lang) {
  if (cardFontCache[lang]) return cardFontCache[lang];
  const L = T[lang];
  const text = [L.brandPlain, L.tagline, L.calcResultEb, L.calcTitle, ' ·×%0123456789', ...calcCards[lang].flatMap(k => [k.place, k.who, k.total, k.formula, ...k.rows.flat()])].join('').replace(/\s/g, ' ');
  const chars = [...new Set(text)].join('');
  let css = curl(`https://fonts.googleapis.com/css2?${CARD_FONTS(lang)}&text=${encodeURIComponent(chars)}&display=block`, 'utf8');
  // ロゴ（.top b）は Zen Kaku Gothic New の 900 を "FLL Logo" という名前で使う
  css = css.replace(/@font-face\s*\{[^}]*\}/g, b => /font-weight:\s*900/.test(b) ? b.replace(/font-family:\s*'[^']+'/, "font-family: 'FLL Logo'") : b);
  for (const u of new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [])) css = css.split(u).join(dataUri(u));
  return (cardFontCache[lang] = css);
}
function calcCardHtml(k, lang, fonts = `/* ${CARD_FONTS(lang)} */`) {
  // Intl の数字にはノーブレークスペース（U+00A0 / U+202F）が入る。カードでは普通の空白にする
  const esc = s => escHtml(String(s).replace(/[\u00a0\u202f]/g, ' '));
  const L = T[lang];
  const rows = k.rows.length > 1 ? [k.rows[0], k.rows[k.rows.length - 1]] : k.rows;
  return frame(lang, 'essay', `<div class="mid">
<p class="lbl cxc-who"><bdi>${esc(k.place)}</bdi> · <bdi>${esc(k.who)}</bdi></p>
<div class="cxc-res"><p class="lbl cxc-eb">${esc(L.calcResultEb)}</p>
<p class="cxc-total" data-fit="${lang === 'ar' || lang === 'hi' ? '92,48,130' : '108,52,140'}"><bdi>${esc(k.total)}</bdi></p></div>
<p class="desc cxc-f" data-fit="30,22,100"><bdi>${esc(k.formula)}</bdi></p>
</div>
<div class="chips">${rows.map(r => `<span>${esc(r[0])} <b class="cxc-pct"><bdi>${esc(r[1])}</bdi></b></span>`).join('')}<span class="site">${esc(L.calcTitle)}</span></div>`, fonts)
    .replace('</style>', `.cxc-who{letter-spacing:0;font-size:32px;color:#EEF1FF}.cxc-eb{letter-spacing:0;font-size:22px}.cxc-res{display:grid;gap:2px}.cxc-total{font-family:"${BODY[lang]}",sans-serif;font-weight:700;line-height:1.15;color:#FFD66B;overflow-wrap:anywhere}.cxc-f{-webkit-line-clamp:2}.cxc-pct{color:#FFD66B;margin-inline-start:6px}</style>`);
}
const calcCards = Object.fromEntries(LANGS.map(l => [l, calcJs.cards(l, CALC, T[l], calcAbs(l))]));

// わが家のBI計算機: 入口（題・説明・区分の名前）と、結果の区分ごとのカード（「ベーシックインカムで、わが家は」・区分の名前を大きく・目安の幅）。
// 字はどれも T の文言なので、サイトのサブセットで足りる
const HH_BUCKETS = require('./src/household.js').BUCKETS;
function hhIndexHtml(lang) {
  const L = T[lang];
  return frame(lang, 'essay', `<div class="mid">
<p class="cat" style="--c:#FFD66B">${esc(L.hhTitle)}</p>
<h1 data-fit="76,42,250">${esc(L.hhH1)}</h1>
<p class="desc" style="-webkit-line-clamp:2" data-fit="30,22,110">${esc(L.hhDesc)}</p>
</div>
<div class="chips">${HH_BUCKETS.map(([b, k]) => `<span class="${b.includes('loss') ? 'risk' : b === 'even' ? '' : 'loop'}">${esc(L['hhB_' + k])}</span>`).join('')}</div>`);
}
function hhBucketHtml(lang, b, k) {
  const L = T[lang], neg = b.includes('loss');
  return frame(lang, 'essay', `<div class="mid">
<p class="lbl hhc-lead">${esc(L.hhOgLead)}</p>
<p class="hhc-b" data-fit="${lang === 'ar' || lang === 'hi' ? '112,48,170' : '132,52,180'}"><bdi>${esc(L['hhB_' + k])}</bdi></p>
<p class="desc hhc-s" data-fit="34,22,100">${esc(L['hhBs_' + k])}</p>
</div>
<div class="chips"><span>${esc(L.hhCardNote)}</span><span class="site">${esc(L.hhYours)}</span></div>`)
    .replace('</style>', `.hhc-lead{letter-spacing:0;font-size:34px;color:#EEF1FF}.hhc-b{font-family:"${BODY[lang]}",sans-serif;font-weight:700;line-height:1.2;color:${neg ? '#FF8A7A' : b === 'even' ? '#EEF1FF' : '#FFD66B'};word-break:auto-phrase;text-wrap:balance}.hhc-s{-webkit-line-clamp:2;color:#C9D0EE}.chips .site{font-size:26px;color:#FFD66B}</style>`);
}

// AIの利益の山分け計算機の結果カード（文字は build.js が書く src/ai-dividend-cards.json）
const AID_CARDS = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/ai-dividend-cards.json'), 'utf8'));
function aidHtml(lang, k) {
  const [, , lead, main, sub] = AID_CARDS[lang][k].map(t => t.replace(/\u00a0/g, ' ')), A = T[lang].aid;
  return frame(lang, 'essay', `<div class="mid">
<p class="lbl hhc-lead">${esc(lead)}</p>
<p class="hhc-b" data-fit="${lang === 'ar' || lang === 'hi' ? '104,44,170' : '122,46,180'}"><bdi>${esc(main)}</bdi></p>
<p class="desc hhc-s" data-fit="32,22,100">${esc(sub)}</p>
</div>
<div class="chips"><span>${esc(A.short)}</span><span class="site">${esc(A.yours)}</span></div>`)
    .replace('</style>', `.hhc-lead{letter-spacing:0;font-size:36px;color:#EEF1FF}.hhc-b{font-family:"${BODY[lang]}",sans-serif;font-weight:700;line-height:1.2;color:#FFD66B;word-break:auto-phrase;text-wrap:balance}.hhc-s{-webkit-line-clamp:2;color:#C9D0EE}.chips .site{font-size:26px;color:#FFD66B}</style>`);
}

// ---- Chrome（DevTools プロトコル）を1回だけ起動して全部撮る
async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'og-prof-'));
  const { spawn } = require('child_process');
  const proc = spawn(CHROME, ['--headless=new', ...(process.env.CI ? ['--no-sandbox'] : []), '--hide-scrollbars', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((ok, ng) => { let b = ''; const t = setTimeout(() => ng(new Error('Chrome did not start')), 30000); proc.on('exit', c => { clearTimeout(t); ng(new Error(`Chrome exited (${c})`)); }); proc.on('error', e => { clearTimeout(t); ng(e); }); proc.stderr.on('data', d => { b += d; const m = b.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); ok(m[1]); } }); });
  const port = new URL(wsUrl).port;
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = ng; });
  let id = 0; const pending = new Map(), waiters = [];
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const [ok, ng] = pending.get(m.id); pending.delete(m.id); m.error ? ng(new Error(m.error.message)) : ok(m.result); } else if (m.method) for (const w of waiters.splice(0)) w.method === m.method ? w.ok(m.params) : waiters.push(w); };
  const send = (method, params = {}) => new Promise((ok, ng) => { pending.set(++id, [ok, ng]); ws.send(JSON.stringify({ id, method, params })); });
  const once = method => Promise.race([new Promise(ok => waiters.push({ method, ok })), new Promise((_, ng) => setTimeout(() => ng(new Error('timeout ' + method)), 60000).unref())]);
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  return { send, once, close: () => { ws.close(); proc.kill(); try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} } };
}
async function shoot(cdp, html, file, format, quality = 82) {
  const tmpFile = path.join(tmp, 'p.html');
  fs.writeFileSync(tmpFile, html);
  const loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url: 'file://' + tmpFile });
  await loaded;
  const { result } = await cdp.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `document.fonts.ready.then(()=>[...document.fonts].filter(f=>f.status==='error').length)` });
  if (result.value) throw new Error(`${file}: ${result.value} font(s) failed`);
  const r = await cdp.send('Page.captureScreenshot', format === 'png' ? { format: 'png' } : { format: 'jpeg', quality });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}

// ---- アイコン: favicon.svg から apple-touch-icon（180px）と favicon.ico（32/16px の PNG 入り）
const STATIC = path.join(__dirname, 'src/static');
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(([size, buf], i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size, o); head.writeUInt8(size, o + 1); head.writeUInt8(0, o + 2); head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(buf.length, o + 8); head.writeUInt32LE(off, o + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p[1])]);
}
async function icons(cdp) {
  const svg = fs.readFileSync(path.join(STATIC, 'favicon.svg'), 'utf8');
  const key = hash(svg);
  if (!FORCE && manifest['static/icons'] === key && fs.existsSync(path.join(STATIC, 'favicon.ico'))) return;
  const shot = async size => {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const f = path.join(tmp, 'i.html');
    fs.writeFileSync(f, `<!doctype html><style>*{margin:0}html,body{width:${size}px;height:${size}px;overflow:hidden;background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src="data:image/svg+xml;base64,${Buffer.from(size >= 64 ? svg.replace(/rx="\d+"/, 'rx="0"') : svg).toString('base64')}">`);
    const loaded = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: 'file://' + f });
    await loaded;
    const r = await cdp.send('Page.captureScreenshot', { format: 'png', omitBackground: true });
    return Buffer.from(r.data, 'base64');
  };
  const touch = await shot(180), p32 = await shot(32), p16 = await shot(16);
  fs.writeFileSync(path.join(STATIC, 'apple-touch-icon.png'), touch);
  fs.writeFileSync(path.join(STATIC, 'favicon-32.png'), p32);
  fs.writeFileSync(path.join(STATIC, 'favicon.ico'), ico([[32, p32], [16, p16]]));
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', {});
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  manifest['static/icons'] = key;
  console.log('static/apple-touch-icon.png, favicon.ico, favicon-32.png');
}

// ---- 作る必要のある画像を先に数える（全部そろっていれば Chrome も起動しない）
const saveManifest = () => fs.writeFileSync(MANIFEST, JSON.stringify(Object.fromEntries(Object.keys(manifest).sort().map(k => [k, manifest[k]])), null, 1) + '\n');
const ONLY = process.env.OG_LANGS ? process.env.OG_LANGS.split(',') : LANGS;
const todo = [];
let kept = 0;
for (const lang of ONLY) {
  // トップページ（Google Fonts のサブセットを埋め込む従来の画像）
  // 指紋はフォントを取りに行く前の HTML で取る（変わっていなければネットワークも使わない）
  const homeRel = `${lang}.png`, homeKey = hash(page(lang, false));
  if (fresh(homeRel, homeKey)) kept++; else todo.push({ rel: homeRel, key: homeKey, mk: () => page(lang), format: 'png' });
  for (const s of live) { const html = svcHtml(s, lang); const rel = `svc/${lang}/${s.id}.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  for (const e of ESSAYS) { const html = (e.blocks[lang] || e.blocks.en).some(b => b[0] === 'm') ? mapHtml(lang, T[lang].ebEssay, e.title[lang] || e.title.en) : essayHtml(e, lang); const rel = `essay/${lang}/${e.id}.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  for (const [rel, html] of [[`shindan/${lang}/index.jpg`, quizHtml(lang)], ...QUIZ.types.map(t => [`shindan/${lang}/${t.id}.jpg`, quizTypeHtml(t, lang)])]) { const key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = newsHtml(lang), rel = `news/${lang}/index.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = usPilotsHtml(lang), rel = `pilots/${lang}/us.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  for (const [rel, html] of [[`hh/${lang}/index.jpg`, hhIndexHtml(lang)], ...HH_BUCKETS.map(([b, k]) => [`hh/${lang}/${b}.jpg`, hhBucketHtml(lang, b, k)])]) { const key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const H = require('./src/ai-hub.js').TEXT[lang], html = essayHtml({ title: { [lang]: H.title }, desc: { [lang]: H.desc } }, lang).replace(`>${esc(T[lang].ebEssay)}</p>`, `>${esc(H.eb)}</p>`), rel = `hub/${lang}/ai.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  for (const k of Object.keys(AID_CARDS[lang])) { const html = aidHtml(lang, k), rel = `aid/${lang}/${k}.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = rankHtml(lang), rel = `rank/${lang}/index.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = calcHtml(lang), rel = `calc/${lang}/index.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = mapHtml(lang, T[lang].calcTitle, T[lang].mapH1), rel = `calc/${lang}/map.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  for (const k of calcCards[lang]) { const rel = `calc/${lang}/${k.id}.jpg`, key = hash(calcCardHtml(k, lang)); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => calcCardHtml(k, lang, cardFonts(lang)), format: 'jpeg', quality: 72 }); }
  for (const g of GUIDES) { const html = guideHtml(g, lang); const rel = `guide/${lang}/${g.id}.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = wrpHtml(lang), rel = `guide/${lang}/${WRP.id}.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
  { const html = jbHtml(lang), rel = `guide/${lang}/${JB.id}.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
}
// 市の給付金（/ja/city/、ja だけ）: 一覧と市ごと
if (ONLY.includes('ja')) {
  const CBD = require('./data/city-benefits.json');
  const cityHtml = (main, sub) => frame('ja', 'essay', `<div class="mid"><p class="lbl hhc-lead">いま申請できるものと期限</p><p class="hhc-b" data-fit="110,46,260"><bdi>${esc(main)}</bdi></p><p class="desc hhc-s" data-fit="32,22,100">${esc(sub)}</p></div><div class="chips"><span>市の公式サイトで確認</span></div>`)
    .replace('</style>', `.hhc-lead{letter-spacing:0;font-size:36px;color:#EEF1FF}.hhc-b{font-family:"${BODY.ja}",sans-serif;font-weight:700;line-height:1.25;color:#FFD66B;word-break:auto-phrase;text-wrap:balance}.hhc-s{-webkit-line-clamp:2;color:#C9D0EE}</style>`);
  for (const [rel, html] of [['city/ja/index.jpg', cityHtml('市の給付金・補助', '20の政令指定都市。金額・対象・期限・問い合わせ先')], ...CBD.cities.map(c => [`city/ja/${c.slug}.jpg`, cityHtml(`${c.name}の給付金・補助`, '金額・対象・期限・問い合わせ先')])]) { const key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
}
// ja だけのページ: お金のカレンダーと、住民税非課税世帯の給付金
if (ONLY.includes('ja')) {
  const html2 = (lead, main, sub, chip) => frame('ja', 'essay', `<div class="mid"><p class="lbl hhc-lead">${esc(lead)}</p><p class="hhc-b" data-fit="104,46,260"><bdi>${esc(main)}</bdi></p><p class="desc hhc-s" data-fit="32,22,100">${esc(sub)}</p></div><div class="chips"><span>${esc(chip)}</span></div>`)
    .replace('</style>', `.hhc-lead{letter-spacing:0;font-size:36px;color:#EEF1FF}.hhc-b{font-family:"${BODY.ja}",sans-serif;font-weight:700;line-height:1.25;color:#FFD66B;word-break:auto-phrase;text-wrap:balance}.hhc-s{-webkit-line-clamp:2;color:#C9D0EE}</style>`);
  for (const [rel, html] of [['jpage/ja/money-calendar.jpg', html2('いつ入る、何をいつまでに', '2027年のお金のカレンダー', '年金・児童手当の支給月、確定申告、食料品の消費税1%、支援金', '出典つき')], ['jpage/ja/hikazei.jpg', html2('2027年にある？', '住民税非課税世帯の給付金', 'いま使える国の支援と、自分が非課税かの確かめ方', '公式サイトで確認')]]) { const key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
}
// 2027年の家計計算機（/calc/2027/、ja と en）: 入口と、合計だけの結果カード（文字は build.js が書く src/home-2027-cards.json）
const H27 = require('./src/home-2027.js'), H27_CARDS = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/home-2027-cards.json'), 'utf8'));
for (const lang of ONLY.filter(l => H27.LANGS.includes(l))) {
  const M = H27.TEXT[lang], card = (lead, main, sub, site) => frame(lang, 'essay', `<div class="mid">
<p class="lbl hhc-lead">${esc(lead)}</p>
<p class="hhc-b" data-fit="122,46,180"><bdi>${esc(main)}</bdi></p>
<p class="desc hhc-s" data-fit="32,22,100">${esc(sub)}</p>
</div>
<div class="chips"><span>${esc(M.short)}</span><span class="site">${esc(site)}</span></div>`)
    .replace('</style>', `.hhc-lead{letter-spacing:0;font-size:36px;color:#EEF1FF}.hhc-b{font-family:"${BODY[lang]}",sans-serif;font-weight:700;line-height:1.2;color:#FFD66B;word-break:auto-phrase;text-wrap:balance}.hhc-s{-webkit-line-clamp:2;color:#C9D0EE}.chips .site{font-size:26px;color:#FFD66B}</style>`);
  const list = [[`h27/${lang}/index.jpg`, card(M.ogLead, M.idxMain, M.ogSub, M.ogYours)], ...Object.entries(H27_CARDS[lang]).map(([k, c]) => [`h27/${lang}/${k}.jpg`, card(c[2], c[3], c[4], M.ogYours)])];
  for (const [rel, html] of list) { const key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
}
// 生まれたときの贈り物の計算機（/calc/child-shares/、ja と en）: 入口のカード1枚（数字は data/child-shares-2026.json から）
const CS = require('./src/child-shares.js');
for (const lang of ONLY.filter(l => CS.LANGS.includes(l))) {
  const M = CS.TEXT[lang], [lead, main, sub] = CS.card(lang), html = frame(lang, 'essay', `<div class="mid">
<p class="lbl hhc-lead">${esc(lead)}</p>
<p class="hhc-b" data-fit="150,46,200"><bdi>${esc(main)}</bdi></p>
<p class="desc hhc-s" data-fit="32,22,100">${esc(sub)}</p>
</div>
<div class="chips"><span>${esc(M.short)}</span><span class="site">${esc(M.ogYours)}</span></div>`)
    .replace('</style>', `.hhc-lead{letter-spacing:0;font-size:36px;color:#EEF1FF}.hhc-b{font-family:"${BODY[lang]}",sans-serif;font-weight:700;line-height:1.2;color:#FFD66B}.hhc-s{-webkit-line-clamp:2;color:#C9D0EE}.chips .site{font-size:26px;color:#FFD66B}</style>`);
  const rel = `cs/${lang}/index.jpg`, key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' });
}
// 一部のページだけがある言語: 入口・計算機の結果・その言語だけのページ
for (const lang of PARTS) {
  const P = PART[lang], card = (t, d, eb) => essayHtml({ title: { [lang]: t }, desc: { [lang]: d } }, lang).replace(/(<p class="cat"[^>]*>)[^<]*/, `$1${esc(eb)}`).replace('</style>', `${P.fonts.ogCss || ''}</style>`).replace('</body>', OP_REFIT + '</body>');
  const list = [[`hub/${lang}/ai.jpg`, card(P.hub.title, P.hub.desc, P.hub.eb)], [`own/${lang}/index.jpg`, card(P.page.title, P.page.desc, P.page.eb)], ...Object.keys(AID_CARDS[lang]).map(k => [`aid/${lang}/${k}.jpg`, aidHtml(lang, k).replace('</style>', `${P.fonts.ogCss || ''}</style>`)])];
  for (const [rel, html] of list) { const key = hash(html); if (fresh(rel, key)) kept++; else todo.push({ rel, key, mk: () => html, format: 'jpeg' }); }
}
// 見本: 書体と文字の向きがちがう言語・種類から。中身が src/og と同じ版（指紋が一致）のものだけくらべる
async function compare() {
  const pick = [/^guide\/ja\/worker-relief/, /^guide\/ar\/worker-relief/, /^essay\/en\//, /^svc\/hi\//, /^calc\/zh\/index/, /^calc\/ja\/(?!index|map)/, /^shindan\/ja\/index/];
  const items = pick.map(re => todo.find(t => re.test(t.rel) && same(t.rel, t.key))).filter(Boolean);
  if (items.length < 4) { console.warn(`og compare: only ${items.length} comparable image(s)`); process.exit(3); }
  const cdp = await launch(); let bad = 0;
  try {
    for (const { rel, mk, format, quality } of items) {
      const file = path.join(COMPARE, rel.replace(/\//g, '-'));
      await shoot(cdp, mk(), file, format, quality);
      fs.copyFileSync(path.join(OUT, rel), file.replace(/(\.\w+)$/, '-committed$1'));
      const uri = f => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
      // 画素ごとの明るさの差が 40/255 をこえる割合（文字のふちのにじみでは小さく、書体・折り返し・位置が違えば大きい）
      const expression = `Promise.all(${JSON.stringify([uri(file), uri(path.join(OUT, rel))])}.map(u=>new Promise((ok,ng)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);ok([i.width,i.height,x.getImageData(0,0,i.width,i.height).data])};i.onerror=ng;i.src=u}))).then(([a,b])=>{if(a[0]!==b[0]||a[1]!==b[1])return 1;let n=0;const A=a[2],B=b[2];for(let k=0;k<A.length;k+=4)if(Math.abs((A[k]+A[k+1]+A[k+2])-(B[k]+B[k+1]+B[k+2]))>120)n++;return n/(A.length/4)})`;
      const { result } = await cdp.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression });
      const off = typeof result.value === 'number' ? result.value : 1, ok = off <= 0.01;
      if (!ok) bad++;
      console.log(`og compare: ${rel} ${(off * 100).toFixed(2)}% of pixels differ${ok ? '' : ' (visibly different)'}`);
    }
  } finally { cdp.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  process.exit(bad ? 3 : 0);
}
const iconsFresh = () => !FORCE && manifest['static/icons'] === hash(fs.readFileSync(path.join(STATIC, 'favicon.svg'), 'utf8')) && fs.existsSync(path.join(STATIC, 'favicon.ico'));
if (!COMPARE && !todo.length && iconsFresh()) { console.log(`og: 0 made, ${kept} unchanged`); process.exit(0); }
// Chrome が無い環境（寄稿者など）では作らずに終わる。build.js はこの終了コード 2 ではやり直さない
if (!fs.existsSync(CHROME)) { console.warn(`og: ${todo.length} image(s) to make, but Chrome was not found at ${CHROME} (set CHROME=...)`); process.exit(2); }

fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-'));
(async () => {
  if (COMPARE) return compare();
  const cdp = await launch();
  let made = 0;
  try {
    await icons(cdp);
    saveManifest();
    for (const { rel, key, mk, format, quality } of todo) {
      await shoot(cdp, mk(), path.join(OUT, rel), format, quality);
      // 1枚ごとに指紋を書く（途中で失敗しても、次は続きから）
      manifest[rel] = key; made++; saveManifest();
      if (format === 'png') console.log('og/' + rel); else if (made % 20 === 0) console.log(`... ${made} images`);
    }
    console.log(`og: ${made} made, ${kept} unchanged`);
  } finally {
    cdp.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
