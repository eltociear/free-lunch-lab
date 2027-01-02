// 使い方: node build.js  →  public/ に全言語の一覧ページ（/ と /{lang}/）、サービスごとの個別ページ（services/{id}/）、sitemap.xml, robots.txt を生成
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { SITE_URL, LANGS, DEFAULT_LANG, SERVICES, PICKS, NEWS, CATS, T, ORGS, ORG_GROUPS, ORG_REGIONS, ORG_PREVIEW, GRAVE, VERIFY, VERIFY_ORDER, TIMELINE, ESSAYS, OSS_GROUPS, OSS_PREVIEW, OPEN_DATA, DATASETS = [], GUIDES = [], QUIZ, CALC, BI_NEWS = [], BI_NEWS_REGIONS = {}, HOUSEHOLD, CORRECTIONS = [], WRP, JB } = require('./src/data.js');
const HUB = require('./src/ai-hub.js');
// 一部のページだけがある言語（src/partial/）。LANGS のループには入らない
const { PART, PARTS, partMissing } = require('./src/partial');
const H27 = require('./src/home-2027.js'); // /calc/2027/（ja と en だけ）
const CS = require('./src/child-shares.js'); // /calc/child-shares/（ja と en だけ）
const { servicesFor } = require('./src/shindan.js');
const { ranking: rankingOf, TIERS: RANK_TIERS, POINTS: RANK_POINTS, MAX: RANK_MAX, FRESH_MONTHS: RANK_FRESH_MONTHS } = require('./src/ranking.js');
const calcJs = require('./src/calc.js');
const { execFileSync } = require('child_process');
// オープンソース一覧のスター数・最終コミット日などを取りに行く（失敗してもキャッシュで続ける。OSS_OFFLINE=1 で取得しない）
try { execFileSync(process.execPath, [path.join(__dirname, 'oss-fetch.js')], { stdio: 'inherit', timeout: 120000 }); } catch (e) { console.warn('open-source metadata: fetch failed, using cache'); }
const { ossProjects, DORMANT_MONTHS } = require('./src/oss.js');
const { badgeFiles, LABEL: BADGE_LABEL } = require('./src/badge.js');
const { projects: OSSP, fetchedOn: ossFetchedOn } = ossProjects();

const OUT = path.join(__dirname, 'public');
const template = fs.readFileSync(path.join(__dirname, 'src/template.html'), 'utf8');
const LANG_NAMES = { en: 'EN', ja: '日本語', zh: '中文', hi: 'हिन्दी', es: 'Español', de: 'Deutsch', ar: 'العربية' };
const LANG_TAG = { en: 'en', ja: 'ja', zh: 'zh-Hans', hi: 'hi', es: 'es', de: 'de', ar: 'ar' }; // html lang / hreflang
const OG_LOCALE = { en: 'en_US', ja: 'ja_JP', zh: 'zh_CN', hi: 'hi_IN', es: 'es_ES', de: 'de_DE', ar: 'ar_AR' };
const RTL = new Set(['ar']);
// フォントは自前で配る（fonts.js）。見出しは Dela Gothic One（zh/hi/ar はその言語の太字）、数字は DotGothic16、本文は言語ごと、ロゴは Zen Kaku Gothic New 900
const { ensureFonts, fontFaceCss, FONT_DIR } = require('./fonts.js');
const { contentHash } = require('./content-hash.js');
const BODY_DISPLAY = { en: 'block', es: 'block', de: 'block' };
const BODY_FONT = { en: 'Zen Kaku Gothic New', ja: 'Zen Kaku Gothic New', es: 'Zen Kaku Gothic New', de: 'Zen Kaku Gothic New', zh: 'Noto Sans SC', hi: 'Noto Sans Devanagari', ar: 'Noto Sans Arabic' };
// 見出しの書体。hi は本文と同じ書体の 700 を使うので別に持たない。日本語は全角で字幅が代わりの書体と同じなので swap。
// ar の見出しは字幅で行数が変わりやすいので optional（間に合わなければ差し替えない＝ずれない）。
// 英字の言語（en/es/de）は代わりの書体との字幅の差で段落ごと動くので、小さいサブセットを先読みして block（届くまで文字を出さない、最長3秒）
const DISPLAY_FONT = { en: ['Dela Gothic One', 400, 'block'], ja: ['Dela Gothic One', 400, 'swap'], es: ['Dela Gothic One', 400, 'block'], de: ['Dela Gothic One', 400, 'block'], zh: ['Noto Sans SC', 900, 'swap'], ar: ['Noto Kufi Arabic', 700, 'optional'] };
// 言語メニュー（🌐 日本語 ▾）。JS がなくても details で開閉できる
const LANG_LABEL = { ...LANG_NAMES, en: 'English' };
for (const [l, P] of Object.entries(PART)) { LANG_TAG[l] = P.tag; OG_LOCALE[l] = P.og; LANG_LABEL[l] = P.label; BODY_FONT[l] = P.fonts.body; if (P.fonts.block) BODY_DISPLAY[l] = P.fonts.block; if (P.fonts.display) DISPLAY_FONT[l] = P.fonts.display; }
// そのページがある言語: 7 言語と、そのパスのページがある一部対応の言語
// pathFor.only があるページは、そこに書いた言語だけ（/calc/2027/ は ja と en、市の給付金のページは ja だけ）
const langsOf = pathFor => pathFor.only || [...LANGS, ...PARTS.filter(l => PART[l].paths.has(pathFor(l)))];
const GLOBE = '<svg class="globe" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-9 9h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/></svg>';
function langMenu(lang, pathFor, langs = langsOf(pathFor)) {
  if (langs.length < 2) return '';
  const L = T[lang];
  const links = langs.map(l => `<a href="${pathFor(l)}" hreflang="${LANG_TAG[l]}" lang="${LANG_TAG[l]}"${RTL.has(l) ? ' dir="rtl"' : ''}${l === lang ? ' aria-current="page"' : ''}>${LANG_LABEL[l]}</a>`).join('');
  return `<details class="lm"><summary>${GLOBE}<span class="vh">${esc(L.langLabel)}: </span><span class="lm-name">${LANG_LABEL[lang]}</span></summary><div class="lang" role="group" aria-label="${esc(L.langLabel)}">${links}</div></details>`;
}
// 言語メニューの外を押すか Esc で閉じる
const MENU_JS = `<script>(function(){function close(f,k){document.querySelectorAll('details.lm[open]').forEach(function(d){if(d===k)return;d.removeAttribute('open');if(f)d.querySelector('summary').focus()})}document.addEventListener('click',function(e){var a=e.target.closest('.hm a');close(false,a?null:e.target.closest('details.lm'))});document.addEventListener('keydown',function(e){if(e.key==='Escape')close(true)})})()</script>`;
// ヘッダーの行き先（全ページ共通）: 給付金・計算機・AI・エッセイ・アプリ一覧・FAQ。印 nav-… で数える（?s= は書き出すときに data-s へ移る。moveMarks）。
// 広い画面は横並び（.nav）、狭い画面はメニュー（details なので JS なしでも開く）。どちらか一方だけが表示される
const NAV = [['ben', l => `${urlPath(l)}guides/${JB.id}/`], ['calc', l => `${urlPath(l)}calc/`], ['ai', l => `${urlPath(l)}ai/`], ['essays', l => `${urlPath(l)}essays/`], ['apps', l => urlPath(l), '#list'], ['faq', l => urlPath(l), '#faq']];
function navMenu(lang, here) {
  if (PART[lang]) {
    const P = PART[lang], links = P.nav.map(([k, href, t]) => `<a href="${href}?s=nav-${k}"${here === href ? ' aria-current="page"' : ''}>${esc(t)}</a>`).join('');
    return `<nav class="nav" aria-label="${esc(P.menu)}">${links}</nav><details class="lm hm"><summary>${esc(P.menu)}</summary><nav class="lang" aria-label="${esc(P.menu)}">${links}</nav></details>`;
  }
  const L = T[lang], [menu, ...names] = L.navM;
  if (names.length !== NAV.length) throw new Error(`${lang}.navM: ${NAV.length + 1} labels needed`);
  const links = NAV.map(([k, f, hash = ''], i) => { const to = f(lang); return `<a href="${hash && here === to ? hash : `${to}?s=nav-${k}${hash}`}"${!hash && (here === to || here.startsWith(to)) ? ` aria-current="${here === to ? 'page' : 'true'}"` : ''}>${esc(names[i])}</a>`; }).join('');
  return `<nav class="nav" aria-label="${esc(menu)}">${links}</nav><details class="lm hm"><summary>${esc(menu)}</summary><nav class="lang" aria-label="${esc(menu)}">${links}</nav></details>`;
}

const live = SERVICES.filter(s => s.ref || s.noRef); // 紹介リンクがあるもの（と紹介制度のない noRef）だけ表示
// 表示するサービスには「最終確認月」（checked: "YYYY-MM"）が必須
for (const s of live) if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s.checked || '')) throw new Error(`${s.id}: checked ("YYYY-MM") is missing or invalid`);
// 説明が長くなりすぎないように、ja の文字数が目安を超えたら警告する（ビルドは止めない）
const TEXT_LIMITS = { note: 150, caution: 200, need: 100, warning: 120 };
const tooLong = SERVICES.flatMap(s => Object.entries(TEXT_LIMITS).filter(([k, max]) => ((s.ja || {})[k] || '').length > max).map(([k, max]) => `${s.id}.ja.${k} (${s.ja[k].length} > ${max})`));
if (tooLong.length) console.warn(`WARNING: service text over the length guideline: ${tooLong.join(', ')}`);
// 終了日を過ぎた特典・募集が残っていないか（日本時間。警告だけ）。サービスとガイドの offerEnds（YYYY-MM-DD）と、ja / en の本文にある「M月D日まで」「by Oct 30」「2026年10月の内容」を見る
{
  const jst = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const p2 = n => String(n).padStart(2, '0'), old = [];
  const datesIn = (t, y) => [
    ...[...t.matchAll(/(?:(20\d\d)年)?(\d{1,2})月(\d{1,2})日まで/g)].map(m => `${m[1] || y}-${p2(m[2])}-${p2(m[3])}`),
    ...[...t.matchAll(/\b(?:by|until|through|before) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{1,2})(?:,? (20\d\d))?/gi)].map(m => `${m[3] || y}-${p2(MON.indexOf(m[1].toLowerCase()) + 1)}-${p2(m[2])}`),
    ...[...t.matchAll(/\b(?:by|until|through|before) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?: (20\d\d))?/gi)].map(m => `${m[3] || y}-${p2(MON.indexOf(m[2].toLowerCase()) + 1)}-${p2(m[1])}`),
    ...[...t.matchAll(/(20\d\d)年(\d{1,2})月(?:の内容|は[^。]*キャンペーン)/g)].map(m => `${m[1]}-${p2(m[2])}-31`),
  ];
  for (const s of [...SERVICES, ...GUIDES]) {
    if (s.offerEnds !== undefined && !/^20\d\d-\d\d-\d\d$/.test(s.offerEnds)) throw new Error(`${s.id}: offerEnds must be YYYY-MM-DD`);
    if (s.offerEnds && s.offerEnds < jst) old.push(`${s.id} (offerEnds ${s.offerEnds})`);
    if (s.official === undefined) continue; // 本文の日付を見るのはサービスだけ（ガイドは年表に過去の日付がある）
    for (const l of ['ja', 'en']) for (const k of ['gain', 'note', 'need']) for (const e of datesIn((s[l] || {})[k] || '', (s.checked || jst).slice(0, 4))) if (e < jst) old.push(`${s.id}.${l}.${k} (${e})`);
  }
  if (old.length) console.warn(`WARNING: offers past their end date, check the official page and update or remove them in all languages: ${old.join(', ')}`);
}
// 確認月を言語に合わせて表示（en は Oct 2026、ほかは各言語の月名）
function checkedLine(s, lang) {
  const [y, m] = s.checked.split('-').map(Number);
  const date = new Intl.DateTimeFormat(LANG_TAG[lang], { year: 'numeric', month: lang === 'en' ? 'short' : 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
  return `<p class="checked"><time datetime="${s.checked}">${esc(T[lang].checkedOn.replace('{date}', date))}</time></p>`;
}
const urlPath = l => (l === DEFAULT_LANG ? '/' : `/${l}/`);
const abs = l => SITE_URL + urlPath(l);
// サービスごとの個別ページ: /services/{id}/（英語）と /{lang}/services/{id}/
const svcPath = (l, s) => `${urlPath(l)}services/${s.id}/`;
const svcAbs = (l, s) => SITE_URL + svcPath(l, s);
// UBIの団体・プロジェクト: /organizations/ と /{lang}/organizations/
const orgPath = l => `${urlPath(l)}organizations/`;
const orgAbs = l => SITE_URL + orgPath(l);
// 終了したサービスの墓場: /graveyard/ と /{lang}/graveyard/
const gravePath = l => `${urlPath(l)}graveyard/`;
const graveAbs = l => SITE_URL + gravePath(l);
// RSS フィード: /feed.xml と /{lang}/feed.xml
const feedPath = l => `${urlPath(l)}feed.xml`;
const feedAbs = l => SITE_URL + feedPath(l);
// エッセイ: /essays/ と /essays/{id}/（言語ごとに接頭辞）
const essaysPath = l => `${urlPath(l)}essays/`;
const essaysAbs = l => SITE_URL + essaysPath(l);
const essayPath = (l, e) => `${essaysPath(l)}${e.id}/`;
const essayAbs = (l, e) => SITE_URL + essayPath(l, e);
// エッセイ本文の {文字|/path/} はサイト内リンク（言語の接頭辞は自動で付く）。/essays/{id}/ への参照と related は実在を確かめる
const ESSAY_LINK = /\{([^{}|]+)\|(\/[^{}\s]*)\}/g;
const ESSAY_KEYS = ['essaysTitle', 'essaysDesc', 'essayBy', 'essayUpdated', 'essayOpinion', 'essayOpLabel', 'essayOpNote', 'essaySources', 'essayPublished', 'essayRelated', 'essayRelatedH', 'essayToc', 'essayRead', 'essayBack'];
for (const k of ['essayRelatedH', 'essayToc', 'essayRead', 'essayBack', 'essayTableHint', 'backHome', 'backQuiz', 'backSvc', 'backVerify', 'embedPrivacy']) if (/[\u3000-\u9fff\u2066-\u2069]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
for (const l of LANGS) for (const k of ESSAY_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
// kind: 'opinion' は論考（結論が筆者の意見のエッセイ）。見出しの上に札、署名の下に一行の注、一覧にも札を出す。ほかのエッセイは「数字だけ、主張なし」
for (const e of ESSAYS) if (e.kind !== undefined && e.kind !== 'opinion') throw new Error(`essay ${e.id}: unknown kind ${e.kind}`);
// データエッセイ = 論考でも意見の段落（o）もないもの（/about/ とトップの「新しいエッセイ」の札）
const essayHasOp = e => e.blocks.en.some(([k]) => k === 'o');
const opKind = (lang, e) => e.kind === 'opinion' ? `<span class="es-kind">${esc(T[lang].essayOpLabel)}</span>` : '';
// related（エッセイ）と essays（サービス・年表）は id の文字列か配列。どちらも実在するエッセイの配列にそろえる
const essayList = v => [].concat(v || []).map(id => ESSAYS.find(x => x.id === id));
// エッセイと BI計算機の国のページ（/calc/{id}/）・アメリカの保証所得実験の一覧（/pilots/us/）の対応。国のページからはこの逆向きでエッセイへ
const ESSAY_DATA = {
  'india-basic-income-madhya-pradesh-ladli-behna': { calc: ['in'] },
  'china-childcare-subsidy-basic-income': { calc: ['cn'] },
  'generative-ai-creative-work-basic-income': { calc: ['jp', 'us', 'gb'] },
  'generative-ai-jobs-basic-income': { calc: ['jp', 'us'] },
  'refundable-tax-credit-vs-basic-income': { calc: ['jp', 'us'] },
  'finland-basic-income-experiment': { calc: ['fi'] },
  'takenaka-70000-yen-basic-income': { calc: ['jp'] },
  'openresearch-cash-study': { calc: ['us'], pilots: true },
  'japan-special-cash-payment': { calc: ['jp'] },
  'nesara-gesara-basic-income': { calc: ['us'] },
  'your-own-basic-income': { calc: ['jp'] },
  'thailand-digital-wallet': { calc: ['th'] },
  'use-to-own': { calc: ['jp'] },
  'universal-high-income': { calc: ['us'] },
  'basic-income-world-map': { calc: ['jp', 'us', 'in', 'ng', 'br', 'sa'] },
  'does-cash-make-people-stop-working': { calc: ['us', 'ca', 'fi', 'ke', 'ir'], pilots: true },
  'billionaire-wealth-per-person': { calc: ['us', 'cn', 'in', 'de', 'jp', 'hk'] },
  'germany-merz-basic-income-cost': { calc: ['de'] },
  'japan-basic-income-cost': { calc: ['jp'] },
  'ai-unemployment-basic-income': { calc: ['jp'] },
  'us-basic-income-cost': { calc: ['us'], pilots: true },
  'ai-company-profits-per-person': { calc: ['us', 'jp'] },
  'basic-income-inflation': { calc: ['jp', 'us', 'ke'], pilots: true },
  'traditional-crafts-basic-income': { calc: ['jp', 'ie'] },
  'lottery-winners-keep-working': { calc: ['us', 'se', 'nl', 'jp'] },
  'cash-transfers-alcohol-gambling': { calc: ['us', 'ke', 'ca', 'jp'], pilots: true },
  'ireland-basic-income-arts-lottery': { calc: ['ie', 'fi'] },
  'japan-uniform-payment-vs-targeted': { calc: ['jp'] },
  'support-payment-100000-yen-vs-basic-income': { calc: ['jp', 'fi'] },
};
for (const id of Object.keys(ESSAY_DATA)) if (!ESSAYS.some(x => x.id === id)) throw new Error(`ESSAY_DATA: unknown essay ${id}`);
const relatedLinks = (lang, list) => list.length ? `<p class="related">${esc(T[lang].essayRelated)}: ${list.map(x => `<a href="${essayPath(lang, x)}">${esc(x.title[lang] || x.title.en)}</a>`).join(' · ')}</p>` : '';
for (const s of SERVICES) for (const id of [].concat(s.essays || [])) if (!ESSAYS.some(x => x.id === id)) throw new Error(`${s.id}: unknown essay ${id}`);
for (const i of TIMELINE) for (const id of [].concat(i.essays || [])) if (!ESSAYS.some(x => x.id === id)) throw new Error(`timeline ${i.id}: unknown essay ${id}`);
for (const e of ESSAYS) {
  for (const l of LANGS) for (const f of ['title', 'desc', 'blocks']) if (!e[f][l]) throw new Error(`${e.id}: missing ${f}.${l}`);
  for (const id of [].concat(e.related || [])) if (!ESSAYS.some(x => x.id === id)) throw new Error(`${e.id}: unknown related essay ${id}`);
  for (const l of LANGS) for (const [, t] of e.blocks[l]) for (const [, , href] of t.matchAll(ESSAY_LINK)) {
    const m = href.match(/^\/essays\/([^/]+)\//);
    if (m && !ESSAYS.some(x => x.id === m[1])) throw new Error(`${e.id}.${l}: link to unknown essay ${href}`);
  }
}
// サービスの完全ガイド: /guides/{id}/（言語ごとに接頭辞）。全言語の本文と、表示中のサービスが必要
const guidePath = (l, g) => `${urlPath(l)}guides/${g.id}/`;
const guideAbs = (l, g) => SITE_URL + guidePath(l, g);
for (const l of LANGS) for (const k of ['guideEb', 'guideRead']) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
const GUIDE_FIELDS = ['title', 'short', 'desc', 'h', 'lead', 'glance', 'suits', 'notSuits', 'steps', 'howAfter', 'can', 'cannot', 'rightsNote', 'timeline', 'faq', 'pros', 'risks', 'ctaText'];
for (const g of GUIDES) {
  if (!live.some(x => x.id === g.svc)) throw new Error(`guide ${g.id}: unknown or hidden service ${g.svc}`);
  if (g.essay && !ESSAYS.some(e => e.id === g.essay)) throw new Error(`guide ${g.id}: unknown essay ${g.essay}`);
  if (!/^\d{4}-\d\d-\d\d$/.test(g.updated || '') || !g.log || !g.log.length) throw new Error(`guide ${g.id}: needs updated (YYYY-MM-DD) and a log`);
  for (const l of LANGS) {
    if (!g[l]) throw new Error(`guide ${g.id}: missing ${l}`);
    for (const f of GUIDE_FIELDS) if (!g[l][f]) throw new Error(`guide ${g.id}: missing ${l}.${f}`);
    for (const x of g.log) if (!x[l]) throw new Error(`guide ${g.id}: log ${x.date} missing ${l}`);
    const refs = JSON.stringify(g[l]).match(/\[(\d+)\]/g) || [];
    for (const r of refs) if (!g.sources.some(x => `[${x.n}]` === r)) throw new Error(`guide ${g.id}.${l}: unknown source ${r}`);
  }
}
// タダ飯診断: /shindan/（質問）と /shindan/{type}/（結果）。結果のサービスは src/shindan.js の条件で live から毎回選ぶ
const qzPath = l => `${urlPath(l)}shindan/`;
const qzAbs = l => SITE_URL + qzPath(l);
const qzTypePath = (l, t) => `${qzPath(l)}${t.id}/`;
const qzTypeAbs = (l, t) => SITE_URL + qzTypePath(l, t);
// 結果のシェア用 URL: その結果のページ（/shindan/{type}/?s=share-quiz-{type}、X 以外は share-quiz-{type}-{経路}: line / wa / tg / copy / native）。
// 結果のページの og:image はもともとそのタイプのカード（src/og/shindan/{lang}/{type}.jpg）。シェアから来た人には、ページの JS が「友だちの結果」の1行と診断へのボタンを出す。
// 前の形（診断の入口 /shindan/?r={type}&s=…）のリンクも、src/worker.js がカードに差し替えるので、そのまま使える
const qzShareAbs = (l, t, ch = '') => `${qzTypeAbs(l, t)}?s=share-quiz-${t.id}${ch && ch !== 'x' ? `-${ch}` : ''}`;
// 差し替える og:title。一人称の結果の文に、診断の名前（文に入っていなければ）かサイト名を足す
const qzShareTitle = (l, t) => { const x = T[l].shindanShareText.replace('{type}', t.name[l]); return `${x} | ${x.includes(T[l].shindanTitle) ? T[l].brandPlain : T[l].shindanTitle}`; };
const QZ_KEYS = ['shindanTitle', 'shindanH1', 'shindanDesc', 'shindanIntro', 'shindanQ', 'shindanBack', 'shindanEb', 'shindanYouAre', 'shindanMatch', 'shindanShareX', 'shindanShareText', 'shindanTag', 'shindanYours', 'shindanFriend', 'shindanRetry', 'shindanOthers', 'shindanHome', 'shindanAll', 'shindanNote', 'shindanCardQ', 'shindanCardSub', 'shindanCardBtn'];
// 診断への入口のカード（トップのヒーローとエッセイの終わり）。?s= でどこから押されたかを数える。canonical はクエリなしのまま
const qzCard = (lang, src) => { const L = T[lang]; return `<div class="qzc"><div class="qzc-t"><p class="qzc-e">${esc(L.shindanTitle)}</p><p class="qzc-q">${esc(L.shindanCardQ)}</p><p class="qzc-s">${esc(L.shindanCardSub)}</p></div><a class="btn solid" href="${qzPath(lang)}?s=${src}">${esc(L.shindanCardBtn)}</a></div>`; };
for (const l of LANGS) for (const k of QZ_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
// 結果のページのシェアまわりの文（シェアの文・ボタン・友だちの結果の1行・診断へのボタン）は、hi は CJK と isolate の字なし、ar はラテン文字と数字を LRI/PDI の中だけに（{type} などの差し込みは除く）
const QZ_SHARE_KEYS = ['shindanShareText', 'shindanShareX', 'shindanFriend', 'shindanCardBtn', 'shindanRetry', 'shindanEb', 'shindanYouAre'];
for (const k of QZ_SHARE_KEYS) if (/[\u3000-\u9fff\uff00-\uffef\u2066-\u2069]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
for (const k of QZ_SHARE_KEYS) if (/[A-Za-z0-9]/.test(T.ar[k].replace(/\{\w+\}/g, '').replace(/\u2066[^\u2069]*\u2069/g, ''))) throw new Error(`ar.${k}: Latin letters or digits outside LRI/PDI`);
for (const l of LANGS) for (const q of QUIZ.questions) { if (!q.q[l]) throw new Error(`quiz ${q.id}: missing q.${l}`); for (const a of q.a) { if (!a.t[l]) throw new Error(`quiz ${q.id}: missing answer ${l}`); for (const k of Object.keys(a.s)) if (!QUIZ.types.some(t => t.id === k)) throw new Error(`quiz ${q.id}: unknown type ${k}`); } }
for (const t of QUIZ.types) { for (const l of LANGS) for (const f of ['name', 'desc']) if (!t[f][l]) throw new Error(`quiz type ${t.id}: missing ${f}.${l}`); if (!servicesFor(t, live).length) throw new Error(`quiz type ${t.id}: no matching services`); }
// BI計算機: /calc/。数字は CALC（data.js）、計算と描画は src/calc.js（ブラウザと同じコード）
const calcPath = l => `${urlPath(l)}calc/`;
const calcAbs = l => SITE_URL + calcPath(l);
const CALC_KEYS = ['calcOther', 'calcCmpGovExp', 'calcCmpGovRev', 'calcCmpGovTax', 'calcUsd', 'calcUsdCur', 'calcMoneyPlain', 'calcCtyLink', 'calcTitle', 'calcH1', 'calcDesc', 'calcIntro', 'calcCountry', 'calcWho', 'calcWhoAll', 'calcWhoAdults', 'calcWhoKids', 'calcAmount', 'calcCustom', 'calcResultEb', 'calcFormula', 'calcPeople', 'calcCmpH', 'calcCmpBudget', 'calcCmpSocial', 'calcCmpTax', 'calcCmpGdp', 'calcShareX', 'calcShare', 'calcAsk', 'calcTag', 'copyLink', 'linkCopied', 'calcShareAll', 'calcShareAdults', 'calcShareKids', 'calcNoteH', 'calcNote', 'calcMore', 'calcSources', 'calcSrcPop', 'calcSrcBudget', 'calcSrcGdp', 'calcHome', 'calcUnits', 'calcMoney', 'embedCredit'];
for (const l of LANGS) for (const k of CALC_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const l of LANGS) if (!CALC.countries.some(c => c.id === CALC.defaults[l])) throw new Error(`calc: no default country for ${l}`);
for (const c of CALC.countries) {
  for (const l of LANGS) for (const f of ['name', 'cur']) if (!c[f][l]) throw new Error(`calc ${c.id}: missing ${f}.${l}`);
  const p = c.pop || {};
  if (!(p.all > 0 && p.adults > 0 && p.kids > 0 && p.adults + p.kids <= p.all && p.adultAge && p.kidAge)) throw new Error(`calc ${c.id}: bad pop`);
  if (!(c.gdp && c.gdp.value > 0 && c.gdp.year)) throw new Error(`calc ${c.id}: bad gdp`);
  if (!c.presets.includes(c.def)) throw new Error(`calc ${c.id}: def not in presets`);
  for (const k of [p.src, c.gdp.src, c.budget && c.budget.src].filter(Boolean)) if (!CALC.sources[k] || !CALC.sources[k].url || !CALC.sources[k].year) throw new Error(`calc ${c.id}: unknown source ${k}`);
}
// 結果カード（国 × 配る相手 × プリセット金額）の文字と X に入れる文。X の上限（重み付き280字、CJK は2・URL は23）に収まるか確かめる
const CALC_CARDS = Object.fromEntries(LANGS.map(l => [l, calcJs.cards(l, CALC, T[l], calcAbs(l))]));
for (const l of LANGS) for (const k of CALC_CARDS[l]) { const n = calcJs.weighted(k.text); if (n > 280) throw new Error(`calc share text too long (${l} ${k.id}: ${n})`); }
// ---- 全部の国（src/calc-world.js）: 7 か国（CALC）+ World Bank の国。国のページ /calc/{国}/ と一覧 /calc/countries/
// 結果カード（OG 画像）は 7 か国の CALC だけから作る（上の CALC_CARDS）。ほかの国のシェアは計算機のふつうの画像になる
const calcWorld = require('./src/calc-world.js');
const WB = calcWorld.WB;
const CALC_WORLD = calcWorld.world(CALC);
const calcCtyPath = (l, c) => `${calcPath(l)}${c.id}/`;
const calcCtyAbs = (l, c) => SITE_URL + calcCtyPath(l, c);
const calcIdxPath = l => `${calcPath(l)}countries/`;
const calcIdxAbs = l => SITE_URL + calcIdxPath(l);
// 埋め込み用の計算機（/embed/calc/、noindex）と、その使い方・ライセンスのページ（/embed/）
const embedPath = l => `${urlPath(l)}embed/`;
const embedAbs = l => SITE_URL + embedPath(l);
const embedCalcPath = l => `${embedPath(l)}calc/`;
const embedCode = (l, c) => `<iframe src="${SITE_URL}${embedCalcPath(l)}${c ? `?c=${c.id}` : ''}" title="${T[l].calcTitle.replace(/[\u2066-\u2069"]/g, '')} – Free Lunch Lab" width="100%" height="640" style="border:0;max-width:700px" loading="lazy"></iframe>`;
const CALC_SOURCES = {
  ...CALC.sources,
  wbPop: { year: String(WB.countries[0].pop.year), url: 'https://data.worldbank.org/indicator/SP.POP.TOTL' },
  wbGdpAll: { year: String(WB.countries[0].gdp.year), url: 'https://data.worldbank.org/indicator/NY.GDP.MKTP.CN' },
};
const CALC_PAGE_KEYS = ['calcRegion_EAS', 'calcRegion_ECS', 'calcRegion_LCN', 'calcRegion_MEA', 'calcRegion_NAC', 'calcRegion_SAS', 'calcRegion_SSF', 'calcIdxLink', 'calcIdxCrumb', 'calcCtyTitle', 'calcCtyH1', 'calcCtyDesc', 'calcCtyFactsH', 'calcCtyAbout', 'calcCtyPop', 'calcCtyCost', 'calcCtyGov', 'calcCtyGovExp', 'calcCtyGovRev', 'calcCtyGovTax', 'calcCtyBudget', 'calcCtyNoGov', 'calcCtyGroups', 'calcCtyDefPpp', 'calcCtyDefFx', 'calcCtyDefCur', 'calcCtyNear', 'calcSrcWbPop', 'calcSrcWbGdp', 'calcSrcWbGov', 'calcSrcWbPpp', 'calcSrcWbLine', 'calcSrcWbNote', 'calcSrcGov', 'calcSrcLine', 'calcSrcOther', 'calcIdxTitle', 'calcIdxDesc', 'calcIdxIntro', 'calcIdxCountry', 'calcIdxRegion', 'calcIdxPop', 'calcIdxGdp', 'calcIdxAmount', 'calcIdxPct', 'calcIdxFilter', 'calcIdxNote', 'calcIdxData'];
for (const l of LANGS) for (const k of CALC_PAGE_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
{
  const seen = new Set();
  for (const c of CALC_WORLD) {
    if (!/^[a-z]{2}$/.test(c.id) || c.id === 'countries' || seen.has(c.id)) throw new Error(`calc world: bad or duplicate id ${c.id}`);
    seen.add(c.id);
    for (const l of LANGS) for (const f of ['name', 'cur']) if (!c[f][l]) throw new Error(`calc ${c.id}: missing ${f}.${l}`);
    if (!calcWorld.REGIONS.includes(c.region)) throw new Error(`calc ${c.id}: unknown region ${c.region}`);
    const p = c.pop;
    if (!(p.all > 0 && p.adults > 0 && p.kids > 0 && p.adults + p.kids <= p.all)) throw new Error(`calc ${c.id}: bad pop`);
    if (!(c.gdp.value > 0 && c.usd > 0 && c.def > 0 && c.presets.includes(c.def) && c.line.monthly > 0)) throw new Error(`calc ${c.id}: bad gdp, default or poverty line`);
    try { new Intl.NumberFormat('en', { style: 'currency', currency: c.currency }); } catch { throw new Error(`calc ${c.id}: bad currency ${c.currency}`); }
    // hi に CJK、どの言語にも制御文字が紛れ込んでいないか
    if (/[\u3000-\u9fff]/.test(c.name.hi + c.cur.hi)) throw new Error(`calc ${c.id}: CJK in hi name`);
  }
}
// ブラウザに渡す、言語ごとの国のデータ（/calc/app-{lang}.js にまとめ、どのページも同じファイルを読む）
const sig = (x, n = 6) => Number(x.toPrecision(n));
function calcClientData(l) {
  const col = new Intl.Collator(LANG_TAG[l]);
  const one = (o, k) => (o && o[l] ? { [k]: { [l]: o[l] } } : {});
  return {
    defaults: CALC.defaults, base: calcPath(l),
    sources: Object.fromEntries(Object.entries(CALC_SOURCES).map(([k, v]) => [k, { year: v.year }])),
    countries: CALC_WORLD.map(c => ({
      id: c.id, currency: c.currency, name: { [l]: c.name[l] }, cur: { [l]: c.cur[l] }, ...one(c.inName, 'inName'),
      ...(c.featured ? { featured: true } : {}), ...(c.plain ? { plain: true } : {}),
      presets: c.presets, def: c.def,
      pop: { all: c.pop.all, adults: c.pop.adults, adultAge: c.pop.adultAge, kids: c.pop.kids, kidAge: c.pop.kidAge },
      gdp: { value: c.gdp.value, year: c.gdp.year },
      ...(c.budget ? { budget: c.budget } : {}), ...(c.gov ? { gov: c.gov } : {}), usd: sig(c.usd),
    })),
    groups: calcWorld.REGIONS.map(r => ({ label: T[l]['calcRegion_' + r], ids: CALC_WORLD.filter(c => c.region === r).sort((a, b) => col.compare(a.name[l], b.name[l])).map(c => c.id) })),
  };
}
const CALC_DATA = Object.fromEntries(LANGS.map(l => [l, calcClientData(l)]));
const CALC_CTX = Object.fromEntries(LANGS.map(l => [l, calcJs.context(l, CALC_DATA[l], T[l])]));
const cfill = (t, o) => String(t).replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
const isoRtl = (lang, s) => (RTL.has(lang) && /[A-Za-z]/.test(s) ? `⁦${s}⁩` : s);
const ucf = (lang, s) => (['en', 'es', 'de'].includes(lang) ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const calcIn = (c, l) => (c.inName && c.inName[l]) || c.name[l];
const CALC_APP = Object.fromEntries(LANGS.map(l => {
  const L = T[l];
  const js = `var D=${JSON.stringify(CALC_DATA[l]).replace(/</g, '\\u003c')},L=${JSON.stringify(Object.fromEntries(CALC_KEYS.map(k => [k, L[k]]))).replace(/</g, '\\u003c')},LANG=${JSON.stringify(l)},LOC=${JSON.stringify(calcJs.LOCALE[l])};\n${calcJs.CLIENT}\n${calcJs.BOOT}`;
  return [l, { js, v: require('crypto').createHash('sha1').update(js).digest('hex').slice(0, 10) }];
}));
// ---- 世界地図（/calc/map/）: 全員に1日3.00ドルを1年配る費用が政府の税収の何％か（src/map.js）。エッセイの ['m', ''] の段落にも同じ地図を入れる
const mapJs = require('./src/map.js');
const MAP_ROWS = mapJs.rows(CALC_WORLD);
const MAP_COUNTS = mapJs.counts(MAP_ROWS);
const mapPath = l => `${calcPath(l)}map/`;
const mapAbs = l => SITE_URL + mapPath(l);
const MAP_KEYS = ['mapTitle', 'mapH1', 'mapDesc', 'mapIntro', 'mapCrumb', 'mapLink', 'mapLegendH', 'mapBin0', 'mapBin1', 'mapBin2', 'mapBin3', 'mapBin4', 'mapBin5', 'mapTipTax', 'mapTipRev', 'mapTipBudget', 'mapTipNone', 'mapTipOut', 'mapSvgLabel', 'mapTap', 'mapMethodH', 'mapM1', 'mapM2', 'mapM3', 'mapM4', 'mapTableH', 'mapColGdp', 'mapColTax', 'mapColYear', 'mapColBin', 'mapNoData', 'mapBudgetYear', 'mapData', 'mapEssay'];
for (const l of LANGS) for (const k of MAP_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const k of MAP_KEYS) if (/[　-鿿⁦-⁩]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
// 地図のある国（形か点）。データにない場所（台湾など）の名前は Intl.DisplayNames で
for (const s of [...mapJs.MAP.shapes, ...mapJs.MAP.dots]) if (!/^[a-z]{2}$/.test(s.id)) throw new Error(`world-map: bad id ${s.id}`);
// エッセイ（basic-income-world-map）の本文の数（区分ごとの国の数）は手で書いているので、データが変わったら知らせる
const MAP_ESSAY_COUNTS = [24, 35, 23, 18, 40, 71];
const mapDrift = MAP_COUNTS.join() !== MAP_ESSAY_COUNTS.join() ? `WARNING: world map band counts changed (${MAP_COUNTS.join('/')}, the essay basic-income-world-map says ${MAP_ESSAY_COUNTS.join('/')}); update the essay text and MAP_ESSAY_COUNTS` : '';
// エッセイ billionaire-wealth-per-person の国の表（en の 't' のうち 1列目が国の表）は、data/billionaires-2026.json（Forbes 2026 を国籍ごとに足したもの）と
// CALC_WORLD（人口・1日3.00ドルの月額・為替）から計算し直して、ずれたら知らせる（人数・資産・1人あたり・月数・毎年5％の割合）。ar はラテン文字を LRI/PDI で囲み、hi は CJK と isolate なし
const BILL = require('./data/billionaires-2026.json');
const billDrift = (() => {
  const e = ESSAYS.find(x => x.id === 'billionaire-wealth-per-person');
  if (!e) return '';
  for (const [k, t] of e.blocks.ar) if (k !== 't' && /[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`billionaire-wealth-per-person.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const [, t] of e.blocks.hi) if (/[　-鿿⁦-⁩]/.test(t)) throw new Error('billionaire-wealth-per-person.hi: CJK or isolate characters');
  const tbl = e.blocks.en.find(([k, t]) => k === 't' && t.startsWith('Country'));
  if (!tbl) return 'WARNING: billionaire-wealth-per-person: country table not found';
  const g = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cost = c => c.pop.all * c.line.monthly * 12 * c.usd;
  const bad = [];
  for (const r of tbl[1].split('\n').slice(2).map(x => x.split(' | '))) {
    const c = CALC_WORLD.find(x => x.name.en === r[0]);
    const b = c && BILL.countries.find(x => x.id === c.id);
    if (!b) { bad.push(r[0]); continue; }
    const w = b.netWorthBillionUsd * 1e9;
    const want = [r[0], g(b.billionaires), g(Math.round(b.netWorthBillionUsd)), g(Math.round(w / c.pop.all / 10) * 10), g(Math.round(w / cost(c) * 12)), `${Math.round(w * 0.05 / cost(c) * 100)}%`];
    if (want.join(' | ') !== r.join(' | ')) bad.push(`${r[0]} (now ${want.slice(1).join(' / ')})`);
  }
  return bad.length ? `WARNING: billionaire-wealth-per-person: the country table differs from data/billionaires-2026.json and the calculator data for ${bad.join(', ')}; update the essay (all languages)` : '';
})();
// エッセイ germany-merz-basic-income-cost の費用の表（各言語の最初の 't'）は、data/germany-2026.json（Destatis の人口・税収・GDP、連邦予算）と
// CALC_WORLD の de の貧困線（月額）から計算し直して、ずれたら知らせる（en は全列、ほかの言語は割合の3列）。ar はラテン文字を LRI/PDI で囲み、hi は CJK と isolate なし
const GER = require('./data/germany-2026.json');
const gerDrift = (() => {
  const e = ESSAYS.find(x => x.id === 'germany-merz-basic-income-cost');
  if (!e) return '';
  for (const [k, t] of e.blocks.ar) if (k !== 't' && /[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`germany-merz-basic-income-cost.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const [, t] of e.blocks.hi) if (/[\u3000-\u9fff\u2066-\u2069]/.test(t)) throw new Error('germany-merz-basic-income-cost.hi: CJK or isolate characters');
  const de = CALC_WORLD.find(x => x.id === 'de');
  const bad = [];
  const line = GER.levels.find(x => x.id === 'line');
  if (de.line.monthly !== line.monthly) bad.push(`poverty line is now €${de.line.monthly} a month (data/germany-2026.json says €${line.monthly})`);
  const g = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const pct = (c, v, d = 0) => `${(c / v * 100).toFixed(d)}%`;
  const want = GER.levels.map(l => { const c = GER.population.value * l.monthly * 12; return [`€${g(l.monthly)}`, `€${g(Math.round(c / 1e9))} billion`, pct(c, GER.taxRevenue.value), pct(c, GER.federalBudget.value), pct(c, GER.gdp.value, 1)]; });
  const rows = l => { const t = e.blocks[l].find(([k]) => k === 't'); return t ? t[1].split('\n').slice(1).map(r => r.split(' | ')) : []; };
  const en = rows('en');
  if (en.length !== want.length) bad.push('en: row count');
  en.forEach((r, i) => { const w = want[i]; if (!w) return; if (!r[0].startsWith(w[0]) || r.slice(1).join(' | ') !== w.slice(1).join(' | ')) bad.push(`en row ${i + 1} (now ${w.join(' / ')})`); });
  const digits = r => r.slice(2).map(c => c.replace(/\D/g, '')).join('/');
  for (const l of LANGS) if (l !== 'en') { const r = rows(l); if (r.length !== en.length || r.some((x, i) => digits(x) !== digits(en[i]))) bad.push(`${l} percentages differ from en`); }
  return bad.length ? `WARNING: germany-merz-basic-income-cost: the cost table differs from data/germany-2026.json and the calculator data: ${bad.join(', ')}; update the essay (all languages)` : '';
})();
// エッセイ japan-basic-income-cost の2つの表（各言語の 't'：5つの金額の費用、置き換えたあとの差し引き費用と消費税の何％分か）は、
// data/japan-2026.json（統計局の人口、財務省の税収・予算・消費税収、内閣府の GDP、社人研の社会保障給付費、置き換える給付）から計算し直して、
// ずれたら知らせる（en は全列、ほかの言語は数字の列）。人口は CALC の jp、貧困線は CALC_WORLD の jp、7万円は HOUSEHOLD.takenaka と同じか確かめる。
// ar はラテン文字を LRI/PDI で囲み（表と 'k' の箱は除く）、hi は CJK と isolate なし
const JPN = require('./data/japan-2026.json');
const jpnDrift = (() => {
  const e = ESSAYS.find(x => x.id === 'japan-basic-income-cost');
  if (!e) return '';
  for (const [k, t] of e.blocks.ar) if (k !== 't' && k !== 'k' && /[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/\u2066[^\u2069]*\u2069/g, ''))) throw new Error(`japan-basic-income-cost.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const [, t] of e.blocks.hi) if (/[\u3000-\u9fff\u2066-\u2069]/.test(t)) throw new Error('japan-basic-income-cost.hi: CJK or isolate characters');
  const bad = [];
  const jp = CALC.countries.find(x => x.id === 'jp'), jw = CALC_WORLD.find(x => x.id === 'jp');
  if (jp.pop.all !== JPN.population.value) bad.push(`CALC jp population is now ${jp.pop.all} (data/japan-2026.json says ${JPN.population.value})`);
  if (jp.pop.adults !== JPN.adults.value) bad.push(`CALC jp adults are now ${jp.pop.adults}`);
  const lv = id => JPN.levels.find(x => x.id === id);
  if (jw.line.monthly !== lv('line').monthly) bad.push(`poverty line is now ¥${jw.line.monthly} a month (data/japan-2026.json says ¥${lv('line').monthly})`);
  if (HOUSEHOLD.takenaka !== lv('takenaka').monthly) bad.push(`HOUSEHOLD.takenaka is now ¥${HOUSEHOLD.takenaka}`);
  const P = JPN.population.value, cost = m => P * m * 12;
  const g = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const tr = c => `¥${(c / 1e12).toFixed(1)} trillion`;
  const pct = (c, v, d = 0) => `${(c / v * 100).toFixed(d)}%`;
  const R = JPN.consumptionTaxRates, point = JPN.consumptionTax.value / (R.standardNational / R.standard) / R.standard;
  const pts = c => (c / point).toFixed(1);
  const want1 = JPN.levels.map(l => { const c = cost(l.monthly); return [`¥${g(l.monthly)}`, tr(c), pct(c, JPN.taxRevenue.value), pct(c, JPN.budget.value), pct(c, JPN.gdp.value, 1), pct(c, JPN.socialBenefits.value)]; });
  const off = Object.fromEntries(JPN.offsets.map(o => [o.id, o.value]));
  const nets = JPN.netLevels.map(id => cost(lv(id).monthly));
  const want2 = [[null, '–', ...nets.flatMap(c => [tr(c), pts(c)])],
    ...JPN.scenarios.map(sc => { const sv = sc.replace.reduce((a, k) => a + off[k], 0); return [null, tr(sv), ...nets.flatMap(c => [tr(c - sv), pts(c - sv)])]; })];
  const tables = l => e.blocks[l].filter(([k]) => k === 't').map(([, t]) => t.split('\n').slice(1).map(r => r.split(' | ')));
  const [en1, en2] = tables('en');
  [[en1, want1, 'cost'], [en2, want2, 'net cost']].forEach(([rows, want, name]) => {
    if (!rows || rows.length !== want.length) { bad.push(`en ${name} table: row count`); return; }
    rows.forEach((r, i) => { const w = want[i]; if ((w[0] && !r[0].startsWith(w[0])) || r.slice(1).join(' | ') !== w.slice(1).join(' | ')) bad.push(`en ${name} row ${i + 1} (now ${w.slice(w[0] ? 0 : 1).join(' / ')})`); });
  });
  const digits = r => r.slice(1).map(c => c.replace(/\D/g, '')).join('/');
  for (const l of LANGS) if (l !== 'en') {
    const t = tables(l);
    [en1, en2].forEach((en, j) => { const r = t[j] || []; if (r.length !== en.length || r.some((x, i) => digits(x) !== digits(en[i]))) bad.push(`${l} table ${j + 1} numbers differ from en`); });
  }
  return bad.length ? `WARNING: japan-basic-income-cost: the tables differ from data/japan-2026.json and the calculator data: ${bad.join(', ')}; update the essay (all languages)` : '';
})();
// エッセイ ai-company-profits-per-person の数字は、src/data.js を読んだときに src/ai-profits.js が data/ai-profits-2026.json から埋めている（{{aip.…}}）。
// ここでは en の会社の表の計算し直し、データの形（4四半期など）、本文の言い回しの前提、各言語が en と同じ数字のキーを使っているか、NVIDIA に左右される数字を
// 手で書いていないか、期限を過ぎた未発表の四半期を確かめて知らせる。ar はラテン文字を LRI/PDI で囲み、hi は CJK と isolate なし（違えば止める）
const aipDrift = require('./src/ai-profits.js').check(require('./src/data.js'), ESSAY_LINK);
// 論考 ai-unemployment-basic-income の数字: 日本の費用（月7万円・月1万円、税収に対する割合、児童手当を置き換えた月1万円の差し引き）は data/japan-2026.json から、
// 生活保護・捕捉率・ケースワーカーの標準数・実験の結果・基金などは data/ai-jobless-2026.json（出典と日付つき）から計算し、各言語の本文に同じ数字があるか確かめる
// （数字は区切りを除いた数字の並びで比べる）。AI企業の利益の月あたりの円は {{aip.…}} で埋めている。ar はラテン文字を LRI/PDI で囲み、hi は CJK と isolate なし
const AIJ = require('./data/ai-jobless-2026.json');
const aijDrift = (() => {
  const e = ESSAYS.find(x => x.id === AIJ.essay);
  if (!e) return '';
  for (const [k, t] of e.blocks.ar) if (k !== 't' && /[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/\u2066[^\u2069]*\u2069/g, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const t of [e.title.ar, e.desc.ar]) if (/[A-Za-z$]/.test(t.replace(/\u2066[^\u2069]*\u2069/g, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI in title/desc`);
  for (const t of [e.title.hi, e.desc.hi, ...e.blocks.hi.map(b => b[1])]) if (/[\u3000-\u9fff\u2066-\u2069]/.test(t)) throw new Error(`${e.id}.hi: CJK or isolate characters`);
  if (e.kind !== 'opinion') throw new Error(`${e.id}: kind must be 'opinion'`);
  const P = JPN.population.value, lv = id => JPN.levels.find(x => x.id === id).monthly, off = id => JPN.offsets.find(x => x.id === id).value;
  const c70 = P * lv('takenaka') * 12, c10 = P * lv('10k') * 12;
  const F = Object.fromEntries(AIJ.facts.map(f => [f.id, f]));
  const want = { cost70: (c70 / 1e12).toFixed(1), pct70: (c70 / JPN.taxRevenue.value * 100).toFixed(0), cost10: (c10 / 1e12).toFixed(1), pct10: (c10 / JPN.taxRevenue.value * 100).toFixed(0), net10: ((c10 - off('jidou')) / 1e12).toFixed(1),
    perMillion: String(1e6 / F.caseloadCity.value) };
  for (const f of AIJ.facts) for (const d of f.digits || []) want[`${f.id}:${d}`] = d;
  const bad = [];
  for (const l of LANGS) {
    const text = [e.desc[l], ...e.blocks[l].map(b => b[1])].join('\n').replace(/\[\d+\]/g, ' ').replace(/[\u2066-\u2069]/g, '');
    const nums = new Set((text.match(/\d[\d.,\u00a0\u202f]*\d|\d/g) || []).map(x => x.replace(/\D/g, '')));
    const miss = Object.entries(want).filter(([, v]) => !nums.has(String(v).replace(/\D/g, ''))).map(([k, v]) => `${k}=${v}`);
    if (miss.length) bad.push(`${l} lacks ${miss.join(', ')}`);
  }
  return bad.length ? `WARNING: ${e.id}: numbers differ from data/japan-2026.json and data/ai-jobless-2026.json: ${bad.join('; ')}; update the essay (all languages)` : '';
})();
// データエッセイ basic-income-inflation の数字: data/inflation-2026.json の事実ごとの digits（入れ子の配列はどれか1つ）が各言語の本文にあるか、
// 日本の月7万円・月1万円と国の税収、アメリカの全員に月1,000ドルと連邦の収入（data/japan-2026.json・data/us-2026.json）から計算した費用と割合、
// 2020年の10万円（12.67兆円）が月1万円1年分の何%か、アメリカの直接給付（9,310億ドル）が月1,000ドル1年分の何%かも確かめる。
// ar はラテン文字を LRI/PDI で囲み、hi は CJK と isolate なし。意見の段落（o）と kind は使わない（データエッセイ）
const INF = require('./data/inflation-2026.json');
const infDrift = (() => {
  const e = ESSAYS.find(x => x.id === INF.essay);
  if (!e) throw new Error(`inflation-2026.json: unknown essay ${INF.essay}`);
  if (e.kind || LANGS.some(l => e.blocks[l].some(([k]) => k === 'o'))) throw new Error(`${e.id}: a data essay has no kind and no opinion paragraphs`);
  for (const [k, t] of e.blocks.ar) if (k !== 't' && /[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const [k, t] of e.blocks.ar) if (k === 't' && /[A-Za-z$]/.test(t.replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI in a table`);
  for (const t of [e.title.ar, e.desc.ar]) if (/[A-Za-z$]/.test(t.replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI in title/desc`);
  for (const t of [e.title.hi, e.desc.hi, ...e.blocks.hi.map(b => b[1])]) if (/[　-鿿＀-￯⁦-⁩]/.test(t)) throw new Error(`${e.id}.hi: CJK or isolate characters`);
  for (const f of INF.facts) if (!f.source || !f.asOf || !(f.date || f.year || f.period || f.note)) throw new Error(`inflation-2026.json ${f.id}: needs a source, asOf and a date or note`);
  const F = Object.fromEntries(INF.facts.map(f => [f.id, f]));
  const P = JPN.population.value, lv = id => JPN.levels.find(x => x.id === id).monthly;
  const US26 = require('./data/us-2026.json');
  const c70 = P * lv('takenaka') * 12, c10 = P * lv('10k') * 12, u1000 = US26.population.value * 1000 * 12;
  const want = { jpCost70: [(c70 / 1e12).toFixed(1)], jpPct70: [(c70 / JPN.taxRevenue.value * 100).toFixed(0)], jpCost10: [(c10 / 1e12).toFixed(1)],
    jpPaymentShare: [(F.jpPayment.value / c10 * 100).toFixed(0)], usCost1000: [(u1000 / 1e12).toFixed(2)], usPct1000: [(u1000 / US26.revenue.value * 100).toFixed(0)], usDirectShare: [(F.usDirect.value / u1000 * 100).toFixed(0)],
    countries: [String(CALC_WORLD.length)] };
  for (const f of INF.facts) for (const d of f.digits || []) want[`${f.id}:${[].concat(d)[0]}`] = [].concat(d);
  const bad = [];
  for (const l of LANGS) {
    const text = [e.desc[l], ...e.blocks[l].map(b => b[1])].join('\n').replace(/\[\d+\]/g, ' ').replace(/[⁦-⁩]/g, '');
    const nums = new Set((text.match(/\d[\d.,  ]*\d|\d/g) || []).map(x => x.replace(/\D/g, '')));
    const miss = Object.entries(want).filter(([, alts]) => !alts.some(v => nums.has(String(v).replace(/\D/g, '')))).map(([k, v]) => `${k}=${v[0]}`);
    if (miss.length) bad.push(`${l} lacks ${miss.join(', ')}`);
  }
  return bad.length ? `WARNING: ${e.id}: numbers differ from data/inflation-2026.json, data/japan-2026.json or data/us-2026.json: ${bad.join('; ')}; update the essay (all languages)` : '';
})();
// データエッセイ共通の確かめ（basic-income-inflation と同じ決まり）: data/{file} の essay のエッセイが kind も意見の段落（o）も持たないこと、
// ar はラテン文字と $ € を LRI/PDI の中だけに、hi は CJK と isolate なし、事実ごとに source・asOf・日付か注、
// 各言語の本文と desc に、事実ごとの digits（入れ子の配列はどれか1つ）と、want(F) で計算し直した数字（同じくどれか1つ）があること
function dataEssayDrift(file, want) {
  const D = require(`./data/${file}`);
  const e = ESSAYS.find(x => x.id === D.essay);
  if (!e) throw new Error(`${file}: unknown essay ${D.essay}`);
  if (e.kind || LANGS.some(l => e.blocks[l].some(([k]) => k === 'o'))) throw new Error(`${e.id}: a data essay has no kind and no opinion paragraphs`);
  const lat = /[A-Za-z$€]/, iso = /⁦[^⁩]*⁩/g;
  for (const [k, t] of e.blocks.ar) if (k !== 'k' && lat.test((k === 't' ? t : t.replace(ESSAY_LINK, '$1')).replace(iso, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const t of [e.title.ar, e.desc.ar]) if (lat.test(t.replace(iso, ''))) throw new Error(`${e.id}.ar: Latin text outside LRI/PDI in title/desc`);
  for (const t of [e.title.hi, e.desc.hi, ...e.blocks.hi.map(b => b[1])]) if (/[　-鿿＀-￯⁦-⁩]/.test(t)) throw new Error(`${e.id}.hi: CJK or isolate characters`);
  for (const f of D.facts) if (!f.source || !f.asOf || !(f.date || f.year || f.period || f.note)) throw new Error(`${file} ${f.id}: needs a source, asOf and a date or note`);
  const F = Object.fromEntries(D.facts.map(f => [f.id, f]));
  const W = Object.fromEntries(Object.entries(want(F)).map(([k, v]) => [k, [].concat(v).map(String)]));
  for (const f of D.facts) for (const d of f.digits || []) W[`${f.id}:${[].concat(d)[0]}`] = [].concat(d).map(String);
  const bad = [];
  for (const l of LANGS) {
    const text = [e.desc[l], ...e.blocks[l].map(b => b[1])].join('\n').replace(/\[\d+\]/g, ' ').replace(/[⁦-⁩]/g, '');
    const nums = new Set((text.match(/\d[\d.,  ]*\d|\d/g) || []).map(x => x.replace(/\D/g, '')));
    const miss = Object.entries(W).filter(([, alts]) => !alts.some(v => nums.has(v.replace(/\D/g, '')))).map(([k, v]) => `${k}=${v[0]}`);
    if (miss.length) bad.push(`${l} lacks ${miss.join(', ')}`);
  }
  return bad.length ? `WARNING: ${e.id}: numbers differ from data/${file}: ${bad.join('; ')}; update the essay (all languages)` : '';
}
// データエッセイ traditional-crafts-basic-income: data/crafts-2026.json の digits に加えて、最低賃金×月173.8時間、12万円を173.8時間で割った時給、
// 12万円に月1万円・月7万円を足した額、2022年度の従業員がピークの何%か、全員に月1万円・月7万円の費用と税収に対する割合（data/japan-2026.json）、
// 予算を従業員で割った額、従業員に月7万円を配った額とその予算の何倍か、アイルランドの週325ユーロの1年分と当選の確率を計算し直して確かめる
const CRAFTS = require('./data/crafts-2026.json');
const craftsDrift = dataEssayDrift('crafts-2026.json', F => {
  const P = JPN.population.value, lv = id => JPN.levels.find(x => x.id === id).monthly, hook = CRAFTS.hook.value;
  const c70 = P * lv('takenaka') * 12, c10 = P * lv('10k') * 12, staff = F.workers2022.value, bi70 = staff * lv('takenaka') * 12;
  return { mwMonthly: Math.round(F.minWage.value * F.hours.value), hookHourly: Math.round(hook / F.hours.value),
    hook10: [hook + lv('10k'), (hook + lv('10k')) / 1e4], hook70: [hook + lv('takenaka'), (hook + lv('takenaka')) / 1e4],
    peakShare: (staff / F.peakWorkers.value * 100).toFixed(0), cost10: (c10 / 1e12).toFixed(1), cost70: (c70 / 1e12).toFixed(1), pct70: (c70 / JPN.taxRevenue.value * 100).toFixed(0),
    perWorker: Math.round(F.budget.value / staff), craftBi70: [(bi70 / 1e8).toFixed(0), String(Math.round(bi70 / 1e8) * 100)], craftBiTimes: (bi70 / F.budget.value).toFixed(0),
    biaYear: F.biaPilot.value * 52, biaOdds: (2000 / F.biaApplicants.value * 100).toFixed(0) };
});
// データエッセイ lottery-winners-keep-working: data/lottery-2026.json の digits に加えて、月7万円の1年分と40年分、月1,000ドルの1年分、
// 全員に月7万円（日本）と月1,000ドル（アメリカ）の費用（data/japan-2026.json・data/us-2026.json）と、スウェーデンの100万クローナの1.1%を計算し直して確かめる
const lotteryDrift = dataEssayDrift('lottery-2026.json', F => {
  const lv = id => JPN.levels.find(x => x.id === id).monthly, US26 = require('./data/us-2026.json');
  const y70 = lv('takenaka') * 12;
  return { jp70Year: [y70, y70 / 1e4], jp70Forty: [(y70 * 40 / 1e6).toFixed(1), y70 * 40 / 1e4], us1000Year: 1000 * 12,
    jpCost70: (JPN.population.value * y70 / 1e12).toFixed(1), usCost1000: (US26.population.value * 1000 * 12 / 1e12).toFixed(2),
    seKronor: Math.round(1e6 * F.seEarn.value / 100) };
});
// データエッセイ cash-transfers-alcohol-gambling: data/temptation-2026.json の digits に加えて、ストックトン（月500ドル×24か月）と OpenResearch（月1,000ドル×36か月）の合計、
// OpenResearch の給付額に対する酒・たばこ・大麻・ギャンブルの増加の割合、ケニアの支出の伸び（%）、SEED のカードで追えた割合、
// 月7万円の1年分と全員に月7万円（日本）・月1,000ドル（アメリカ）の費用（data/japan-2026.json・data/us-2026.json）を計算し直して確かめる
const temptationDrift = dataEssayDrift('temptation-2026.json', F => {
  const lv = id => JPN.levels.find(x => x.id === id).monthly, US26 = require('./data/us-2026.json');
  const y70 = lv('takenaka') * 12;
  return { seedTotal: F.seed.value * 24, orTotal: F.orDesign.value * 36, orViceShare: [(F.orVice.value / F.orDesign.value * 100).toFixed(1), Math.round(F.orVice.value / F.orDesign.value * 100)],
    hsRise: Math.round(F.hsSpend.value / F.hsSpend.control * 100), seedCard: 100 - F.seedShares.offCard,
    jp70Year: [y70, y70 / 1e4], jpCost70: (JPN.population.value * y70 / 1e12).toFixed(1), usCost1000: (US26.population.value * 1000 * 12 / 1e12).toFixed(2) };
});
// データエッセイ ireland-basic-income-arts-lottery: data/ireland-bia-2026.json の digits に加えて、週325ユーロの1年分・3年分、2,000人分の1年の費用、
// 1回の募集で枠に入る確率（応募10,030件が全員資格ありのとき・試行と同じ8,206人のとき）、3回の募集での確率（各回同じ人数・独立・受給者は次の回に応募できないという公式のルール）、
// 残りの枠の数、応募者全員（10,030人・8,206人）に払う費用と2027年度予算の何倍かを計算し直して確かめる
const biaDrift = dataEssayDrift('ireland-bia-2026.json', F => {
  const yr = F.biaPilot.value * 52, apps = F.biaApps.value, elig = F.biaPilot.eligible, places = F.biaPilot.places, b27 = F.biaBudget2027.value;
  // 3回の募集: 一度も選ばれない (1-p)^3、少なくとも1回 1-(1-p)^3、2回は1回目と3回目だけ p^2、ちょうど1回はその残り、3回ともはルールのもとで0（ルールがなければ p^3）
  const sc = (tag, p) => { const q = 1 - p; return { [`${tag}Never`]: (q ** 3 * 100).toFixed(0), [`${tag}AtLeast`]: ((1 - q ** 3) * 100).toFixed(0), [`${tag}Once`]: ((1 - q ** 3 - p * p) * 100).toFixed(0), [`${tag}Twice`]: (p * p * 100).toFixed(1), [`${tag}AllNoRule`]: (p ** 3 * 100).toFixed(1) }; };
  return { biaYear: yr, bia3Years: yr * 3, cohortCost: [(places * yr / 1e6).toFixed(1), places * yr / 1e4], oddsApps: (places / apps * 100).toFixed(1), oddsPilot: (places / elig * 100).toFixed(1),
    ...sc('apps', places / apps), ...sc('pilot', places / elig), left: places - F.biaNotified.value[0] - F.biaSecond.value,
    allApps: [(apps * yr / 1e6).toFixed(1), (apps * yr / 1e8).toFixed(3)], allAppsX: (apps * yr / b27).toFixed(1),
    allPilot: [(elig * yr / 1e6).toFixed(1), (elig * yr / 1e8).toFixed(3)], allPilotX: (elig * yr / b27).toFixed(1) };
});
// データエッセイ japan-uniform-payment-vs-targeted: data/japan-payments-2026.json の digits に加えて、報道された本格導入後の年2.7兆円を全員（統計局の2026年6月1日の確定値）で割った
// 1人あたりの年額・月額、いま全員に10万円を配る費用とそれが年2.7兆円の何年分か、2020年に払った12.67兆円が年2.7兆円・10月の参考案（年6,000億円）の何年分か、
// 2020年の事務費が予算の何%か、定額減税の減収が2020年の給付の何%か、10万円・4万円が支援金の最大額（2.5万円）の何年分かを計算し直して確かめる。
// 支援金の数字（wrp のある事実）は data/worker-relief-2026.json と値・出典が同じか、2020年の給付額は inflation-2026.json の jpPayment と同じか確かめる
const payDrift = (() => {
  const P = require('./data/japan-payments-2026.json'), W = Object.fromEntries(require('./data/worker-relief-2026.json').facts.map(f => [f.id, f]));
  const off = P.facts.filter(f => f.wrp && (!W[f.wrp] || JSON.stringify(W[f.wrp].value) !== JSON.stringify(f.value) || W[f.wrp].source !== f.source || W[f.wrp].status !== f.status)).map(f => f.id);
  if (P.facts.find(f => f.id === 'scpPaid').value !== INF.facts.find(f => f.id === 'jpPayment').value) off.push('scpPaid (inflation-2026.json jpPayment)');
  const w = dataEssayDrift('japan-payments-2026.json', F => {
    const pop = F.population.value, full = F.wrpFullCost.value, now = pop * F.scpDesign.value, paid = F.scpPaid.value;
    return { perYear: Math.round(full / pop), perMonth: Math.round(full / pop / 12), uniformNow: [(now / 1e12).toFixed(2), String(Math.round(now / 1e8) % 1e4)],
      yearsNow: (now / full).toFixed(1), paidVsFull: (paid / full).toFixed(1), paidVsOct: (paid / F.wrpOctTotal.value).toFixed(0),
      adminShare: (F.scpDesign.admin / F.scpDesign.budget * 100).toFixed(1), flatVsPaid: (F.flatCutCost.value / paid * 100).toFixed(0),
      maxYears: F.scpDesign.value / F.wrpMax.value, flatVsMax: (F.flatCut.value / F.wrpMax.value).toFixed(1) };
  });
  return [off.length ? `WARNING: data/japan-payments-2026.json: ${off.join(', ')} differ from data/worker-relief-2026.json or inflation-2026.json; update the data file and the essay` : '', w].filter(Boolean).join('\n');
})();
// データエッセイ support-payment-100000-yen-vs-basic-income: data/support-payment-2026.json の digits に加えて、年10万円の月額、1人10万円と子ども4万円から計算した
// 共働きの夫婦と子ども2人の最大（報道の28万円と違えば警告）とその月額、本格導入の額が先行実施（2.5万円・5,000円・6万円）の何倍か、年金生活者支援給付金の年額と月8,333円がその何倍か、
// 3,400万人が人口の何%か、3,400万人が全員最大額を受け取ったときの額、全員に年10万円の費用と年2.7兆円の何年分か、全員に月1万円の費用と月8,333円がその何%か、フィンランドの年額を計算し直して確かめる。
// 支援金の数字（wrp のある事実）は data/worker-relief-2026.json と値・出典・status が同じか、人口と2020年の給付は japan-payments-2026.json と同じか確かめる
const spDrift = (() => {
  const S = require('./data/support-payment-2026.json'), W = Object.fromEntries(require('./data/worker-relief-2026.json').facts.map(f => [f.id, f]));
  const PF = Object.fromEntries(require('./data/japan-payments-2026.json').facts.map(f => [f.id, f]));
  const off = S.facts.filter(f => f.wrp && (!W[f.wrp] || JSON.stringify(W[f.wrp].value) !== JSON.stringify(f.value) || W[f.wrp].source !== f.source || W[f.wrp].status !== f.status)).map(f => f.id);
  const F0 = Object.fromEntries(S.facts.map(f => [f.id, f]));
  if (F0.population.value !== PF.population.value) off.push('population (japan-payments-2026.json)');
  if (F0.scp2020.value !== PF.scpDesign.value || F0.scp2020.paid !== PF.scpPaid.value) off.push('scp2020 (japan-payments-2026.json scpDesign/scpPaid)');
  if (2 * F0.fullMax.value + 2 * F0.fullChild.value !== F0.fullCouple.value) off.push(`fullCouple (2 x fullMax + 2 x fullChild = ${2 * F0.fullMax.value + 2 * F0.fullChild.value})`);
  const w = dataEssayDrift('support-payment-2026.json', F => {
    const pop = F.population.value, max = F.fullMax.value, mo = max / 12, couple = 2 * max + 2 * F.fullChild.value, all = pop * max, bi10 = pop * 10000 * 12, ppl = F.fullPeople.value;
    return { monthly: Math.round(mo), coupleMonthly: Math.round(couple / 12), maxX: max / F.wrpMax.value, childX: F.fullChild.value / F.wrpChild.value, coupleX: (couple / F.wrpCouple.value).toFixed(1),
      pensionYear: F.pensionSupport.value * 12, pensionX: (mo / F.pensionSupport.value).toFixed(1), peopleShare: (ppl / pop * 100).toFixed(0), peopleMax: (ppl * max / 1e12).toFixed(1),
      allResidents: (all / 1e12).toFixed(2), allVsFull: (all / F.wrpFullCost.value).toFixed(1), bi10k: (bi10 / 1e12).toFixed(1), biShare: (mo / 10000 * 100).toFixed(0), finlandYear: F.finland.value * 12 };
  });
  return [off.length ? `WARNING: data/support-payment-2026.json: ${off.join(', ')} differ from data/worker-relief-2026.json or japan-payments-2026.json; update the data file and the essay` : '', w].filter(Boolean).join('\n');
})();
// データエッセイ altman-trillion-ai-tokens: 1人あたりのトークン（800京÷80億）、1日あたり、定価での年額と月額、モデル間の値段の差、発言の数とのずれ、OpenResearch の年額を計算し直して確かめる
const atDrift = dataEssayDrift('ai-tokens-2026.json', F => {
  const each = F.sharedTokens.value / F.worldPeople.value, cost = k => F[k].value * each / 1e6;
  if (F.marketTokens.value + F.sharedTokens.value !== F.worldTokens.value) throw new Error('ai-tokens-2026.json: market + shared is not the world total');
  return { each: [each / 1e9, each / 1e8, each / 1e6], daily: (each / 365 / 1e4).toFixed(0), off: F.statedPerPerson.value / each, spread: F.priceAstra.value / F.priceLuna.value,
    ...Object.fromEntries(['priceLuna', 'priceTerra', 'priceSol', 'priceAstra'].flatMap(k => [[`${k}Year`, cost(k)], [`${k}Month`, Math.round(cost(k) / 12)]])),
    openResearchYear: [F.openResearchMonthly.value * 12, F.openResearchMonthly.value * 12 % 10000] };
});
const mapRegionName = (lang, id) => { const c = CALC_WORLD.find(x => x.id === id); if (c) return c.name[lang]; try { return new Intl.DisplayNames([LANG_TAG[lang]], { type: 'region' }).of(id.toUpperCase()); } catch { return id.toUpperCase(); } };
const mapYear = (lang, r) => (r.base ? (r.base.year ? String(r.base.year) : T[lang].mapBudgetYear) : '');
function mapTip(lang, r, id) {
  const L = T[lang], X = CALC_CTX[lang];
  const country = mapRegionName(lang, id);
  if (!r) return cfill(L.mapTipOut, { country });
  const o = { country, gdp: X.pct(r.gdp), tax: r.tax == null ? '' : X.pct(r.tax), year: mapYear(lang, r) };
  return cfill(r.base ? L[{ tax: 'mapTipTax', rev: 'mapTipRev', budget: 'mapTipBudget' }[r.base.k]] : L.mapTipNone, o);
}
const mapBinShort = (lang, i) => T[lang]['mapBin' + i].replace(/\s*[（(].*$/, '');
const mapLegend = lang => `<div class="wm-leg"><p class="wm-leg-h" id="wmLegH">${esc(T[lang].mapLegendH)}</p><ul aria-labelledby="wmLegH">${MAP_COUNTS.map((n, i) => `<li><span class="wm-sw b${i}" aria-hidden="true"></span><span>${esc(T[lang]['mapBin' + i])}</span><span class="dot">${n}</span></li>`).join('')}</ul></div>`;
// 地図と凡例。ページでは国ごとに <title>（名前と％）が付き、タップ・ホバーで下の行にも同じ文を出す
const mapFigure = (lang, { link = false } = {}) => `<figure class="wmap" id="wmap"><div class="wm-svg">${mapJs.svg({ list: MAP_ROWS, tip: (r, id) => mapTip(lang, r, id), label: T[lang].mapSvgLabel, cls: 'wm-i' })}</div>
<p class="wm-tip" id="wmTip" aria-live="polite">${esc(T[lang].mapTap)}</p>
<figcaption>${mapLegend(lang)}${link ? `<p class="wm-more"><a href="${mapPath(lang)}">${esc(T[lang].mapLink)} ${RTL.has(lang) ? '←' : '→'}</a></p>` : ''}</figcaption></figure>`;
const MAP_CSS = `<style>${mapJs.CSS}
.wmap{margin:20px 0 8px;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--surface)}
.wm-svg{overflow:hidden}
.wmap .wm-i path,.wmap .wm-i circle{cursor:pointer}
.wm-tip{margin-top:8px;min-height:1.5em;font-size:.875rem;color:var(--muted)}
.wm-leg{margin-top:10px}
.wm-leg-h{font-size:.8125rem;font-weight:700;color:var(--ink)}
.wm-leg ul{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.8125rem;color:var(--muted)}
.wm-leg li{display:flex;align-items:center;gap:6px}
.wm-leg .dot{color:var(--ink)}
.wm-more{margin-top:10px;font-size:.875rem}
.essay-body .wmap figcaption p{margin:0}
.wm-band{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.wm-m p+p{margin-top:10px}
.cx-tbl .muted{color:var(--muted)}
@media (max-width:640px){.wmap{padding:8px;margin-inline:-4px}}
</style>`;
// タップ・ホバーで国の文（<title>）を下の行に出す。地図の国を押すとその国の計算機のページへ（表にも同じリンクがある）
const mapScript = lang => `<script>(function(){var f=document.getElementById('wmap');if(!f)return;var t=document.getElementById('wmTip'),d=t.textContent,on=null,base=${JSON.stringify(calcPath(lang))},ids=${JSON.stringify(CALC_WORLD.map(c => c.id).join(' '))}.split(' ');
function show(e){var x=e.target.closest?e.target.closest('[data-id]'):null;if(!x)return;var s=x.querySelector('title');if(on)on.classList.remove('on');on=x;x.classList.add('on');t.textContent=s?s.textContent:d}
f.addEventListener('pointerover',show);f.addEventListener('click',function(e){var x=e.target.closest?e.target.closest('[data-id]'):null;if(!x)return;var id=x.getAttribute('data-id');if(e.pointerType==='mouse'&&ids.indexOf(id)>=0)location.href=base+id+'/';else show(e)})})()</script>`;
// サービスのカード・個別ページ・エッセイから、そのサービスのガイドへ
const guideOf = s => GUIDES.find(g => g.svc === s.id);
const guideLink = (lang, g, cls = 'g-link') => g ? `<p class="${cls}"><a href="${guidePath(lang, g)}">${esc(T[lang].guideRead.replace('{name}', g[lang].short))} ${RTL.has(lang) ? '←' : '→'}</a></p>` : '';
const longDate = (iso, lang) => new Intl.DateTimeFormat(LANG_TAG[lang], { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
// ベーシックインカム社会実験の年表: /timeline/ と /{lang}/timeline/
const tlPath = l => `${urlPath(l)}timeline/`;
const tlAbs = l => SITE_URL + tlPath(l);
// アメリカの保証所得（guaranteed income）パイロット: 年表の項目のうち us を持つもの。一覧表は /pilots/us/（並べ替え・絞り込みは JS）、JSON は us-pilots.json
const usPath = l => `${urlPath(l)}pilots/us/`;
const usAbs = l => SITE_URL + usPath(l);
const US_FUNDERS = ['public', 'arpa', 'philanthropic'];
const US_TL = TIMELINE.filter(t => t.us);
// エッセイ us-basic-income-cost の2つの表（各言語の 't'：5つの金額の費用、置き換えたあとの差し引き費用と連邦収入に対する割合）は、
// data/us-2026.json（国勢調査局の人口、財務省の月次財政報告の収入・個人所得税・支出・各制度の支出、BEA の GDP）から計算し直して、
// ずれたら知らせる（en は全列、ほかの言語は数字の列）。貧困線は CALC_WORLD の us、パイロットの件数・中央値は年表（US_TL）と同じか、
// 計算機の人口（国連）と GDP（世界銀行）が「前提と限界」の数字のままか確かめる。ar はラテン文字を LRI/PDI で囲み（表は除く）、hi は CJK と isolate なし
const USD = require('./data/us-2026.json');
const usDrift = (() => {
  const e = ESSAYS.find(x => x.id === 'us-basic-income-cost');
  if (!e) return '';
  for (const [k, t] of e.blocks.ar) if (k !== 't' && /[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`us-basic-income-cost.ar: Latin text outside LRI/PDI: ${t.slice(0, 60)}`);
  for (const [, t] of e.blocks.hi) if (/[　-鿿⁦-⁩]/.test(t)) throw new Error('us-basic-income-cost.hi: CJK or isolate characters');
  const bad = [];
  const us = CALC.countries.find(x => x.id === 'us'), uw = CALC_WORLD.find(x => x.id === 'us');
  const lv = id => USD.levels.find(x => x.id === id);
  if (uw.line.monthly !== lv('line').monthly) bad.push(`poverty line is now $${uw.line.monthly} a month (data/us-2026.json says $${lv('line').monthly})`);
  if ((us.pop.all / 1e6).toFixed(1) !== '347.3') bad.push(`CALC us population is now ${us.pop.all} (the essay says 347.3 million)`);
  if ((us.gdp.value / 1e12).toFixed(2) !== '30.77') bad.push(`CALC us GDP is now ${us.gdp.value} (the essay says $30.77 trillion)`);
  const m = US_TL.map(t => t.us.monthly).sort((a, b) => a - b), mo = US_TL.map(t => t.us.months).filter(Boolean).sort((a, b) => a - b);
  const med = a => a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
  const pl = { count: US_TL.length, medianMonthly: med(m), at500: m.filter(x => x === 500).length, at1000: m.filter(x => x === 1000).length, medianMonths: med(mo) };
  for (const [k, v] of Object.entries(pl)) if (USD.pilots[k] !== v) bad.push(`pilots.${k} is now ${v} (data/us-2026.json says ${USD.pilots[k]})`);
  const cost = l => (l.who === 'adults' ? USD.adults.value : USD.population.value) * l.monthly * 12;
  const tr = c => `$${(c / 1e12).toFixed(2)} trillion`;
  const pct = (c, v, d = 0) => `${(c / v * 100).toFixed(d)}%`;
  const want1 = USD.levels.map(l => { const c = cost(l); return [`$${l.monthly.toLocaleString('en-US')}`, tr(c), pct(c, USD.revenue.value), pct(c, USD.incomeTax.value), pct(c, USD.outlays.value), pct(c, USD.gdp.value, 1)]; });
  const off = Object.fromEntries(USD.offsets.map(o => [o.id, o.value]));
  const nets = USD.netLevels.map(id => cost(lv(id)));
  const cell = c => `${tr(c)} (${pct(c, USD.revenue.value)})`;
  const want2 = [[null, '–', ...nets.map(cell)],
    ...USD.scenarios.map(sc => { const sv = sc.replace.reduce((a, k) => a + off[k], 0); return [null, tr(sv), ...nets.map(c => cell(c - sv))]; })];
  const tables = l => e.blocks[l].filter(([k]) => k === 't').map(([, t]) => t.split('\n').slice(1).map(r => r.split(' | ')));
  const [en1, en2] = tables('en');
  [[en1, want1, 'cost'], [en2, want2, 'net cost']].forEach(([rows, want, name]) => {
    if (!rows || rows.length !== want.length) { bad.push(`en ${name} table: row count`); return; }
    rows.forEach((r, i) => { const w = want[i]; if ((w[0] && !r[0].startsWith(w[0])) || r.slice(1).join(' | ') !== w.slice(1).join(' | ')) bad.push(`en ${name} row ${i + 1} (now ${w.slice(w[0] ? 0 : 1).join(' / ')})`); });
  });
  const digits = r => r.slice(1).map(c => c.replace(/\D/g, '')).join('/');
  for (const l of LANGS) if (l !== 'en') {
    const t = tables(l);
    [en1, en2].forEach((en, j) => { const r = t[j] || []; if (r.length !== en.length || r.some((x, i) => digits(x) !== digits(en[i]))) bad.push(`${l} table ${j + 1} numbers differ from en`); });
  }
  return bad.length ? `WARNING: us-basic-income-cost: the tables differ from data/us-2026.json, the calculator data or the pilots list: ${bad.join(', ')}; update the essay (all languages)` : '';
})();
// エッセイ does-cash-make-people-stop-working の「対照群のある評価のうち、仕事についての結果」の分類（評価の要約 result を読んで分けたもの）。
// 図の件数（減った, 変化なし, 増えた）と本文の 18件・8/7/2/1 はここに合わせる。一覧から消えた試みや、図の件数とのずれは警告する
const WORK_PILOTS = {
  more: ['us-oakland-orf', 'us-cambridge-rise', 'us-arlington-guarantee', 'us-columbia-climb', 'la-tayportunity', 'us-durham-excel', 'us-denver-dbip', 'us-baltimore-byfsf'],
  none: ['stockton', 'us-shreveport-sgip', 'us-minneapolis-gbi', 'us-alameda-rise-up', 'us-longbeach-pledge', 'us-fresno-afcgi', 'us-louisville-yalift'],
  less: ['openresearch', 'us-compton-pledge'],
  shift: ['crny-artists'],
};
const workDrift = (() => {
  const bad = Object.values(WORK_PILOTS).flat().filter(id => { const t = US_TL.find(x => x.id === id); return !t || !t.us.eval || !t.us.control; });
  const w = (ESSAYS.find(e => e.id === 'does-cash-make-people-stop-working') || { blocks: { en: [] } }).blocks.en.find(([k]) => k === 'w');
  const row = w && w[1].split('\n').map(r => r.split(' | ')).find(c => (c[2] || '').includes(','));
  const want = [WORK_PILOTS.less.length, WORK_PILOTS.none.length, WORK_PILOTS.more.length].join();
  return [bad.length ? `WARNING: WORK_PILOTS lists pilots that are missing or have no evaluated control group: ${bad.join(', ')}` : '',
    row && row[2] !== want ? `WARNING: the work chart in does-cash-make-people-stop-working says ${row[2]}, WORK_PILOTS gives ${want}; update the essay` : ''].filter(Boolean).join('\n');
})();
const US_KEYS = ['usTitle', 'usH1', 'usDesc', 'usIntro', 'usCrumb', 'usLink', 'usColProgram', 'usColState', 'usColYears', 'usColMonthly', 'usColRecipients', 'usColEval', 'usYes', 'usNo', 'usFilter', 'usNote', 'usData', 'usStates', 'usEvaluated', 'tlFilterAll', 'tlFilterUs', 'tlFilterWorld', 'tlFilterLabel', 'tlFunding', 'tlFund_public', 'tlFund_arpa', 'tlFund_philanthropic', 'tlNoEval'];
for (const l of LANGS) for (const k of US_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
{
  const YM = /^\d{4}(-\d\d)?$/, seen = new Set();
  for (const t of TIMELINE) {
    if (!/^[a-z0-9-]+$/.test(t.id) || seen.has(t.id)) throw new Error(`timeline ${t.id}: id must be unique, lowercase a-z 0-9 -`);
    seen.add(t.id);
    for (const s of [t.source, t.source2, t.source3].filter(Boolean)) if (!/^https?:\/\//.test(s)) throw new Error(`timeline ${t.id}: bad source ${s}`);
    for (const f of ['place', 'who', 'paid', 'result']) for (const l of LANGS) if (typeof (t[f] || {})[l] !== 'string' || (f !== 'result' && !t[f][l])) throw new Error(`timeline ${t.id}: missing ${f}.${l}`);
    // ar はラテン文字（名前・$ の金額）を LRI/PDI で囲む。hi に CJK や isolate を入れない
    for (const f of ['place', 'who', 'paid', 'result']) {
      if (/[A-Za-z$]/.test(t[f].ar.replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`timeline ${t.id}: Latin text outside LRI/PDI in ${f}.ar`);
      if (/[　-鿿⁦-⁩]/.test(t[f].hi)) throw new Error(`timeline ${t.id}: CJK or isolate characters in ${f}.hi`);
    }
    if (!t.us) continue;
    const u = t.us, at = `timeline ${t.id} (us)`;
    if (!u.elig) throw new Error(`${at}: needs elig (eligibility, English)`);
    if (!u.city || !(/^[A-Z]{2}$/.test(u.state) || u.state === 'multi')) throw new Error(`${at}: needs city and a 2-letter state (or "multi")`);
    if (!YM.test(u.start) || (u.end !== null && !YM.test(u.end)) || (u.end && (u.end.length === u.start.length ? u.end < u.start : u.end.slice(0, 4) < u.start.slice(0, 4)))) throw new Error(`${at}: start/end must be YYYY or YYYY-MM (end null if ongoing)`);
    if (u.status !== undefined && !(u.status === 'unknown' && u.end === null)) throw new Error(`${at}: status may only be "unknown", with end null (end not confirmed and not known to be ongoing)`);
    if (u.endEstimated !== undefined && !(u.endEstimated === true && u.end)) throw new Error(`${at}: endEstimated must be true and needs an end`);
    for (const k of ['monthly', 'months']) if (!(u[k] > 0)) throw new Error(`${at}: ${k} must be a positive number`);
    if (!(u.recipients === null || u.recipients > 0)) throw new Error(`${at}: recipients must be a positive number or null (not stated)`);
    if (![true, false, null].includes(u.control)) throw new Error(`${at}: control must be true, false or null (not stated)`);
    if (!['people', 'households'].includes(u.unit)) throw new Error(`${at}: unit must be people or households`);
    if (!u.funders.length || u.funders.some(f => !US_FUNDERS.includes(f))) throw new Error(`${at}: funders must be from ${US_FUNDERS.join(', ')}`);
    if (u.eval && !(u.eval.by && u.eval.year && /^https?:\/\//.test(u.eval.url || ''))) throw new Error(`${at}: eval needs by, year and url`);
    if (!!u.eval !== !!t.result.en) throw new Error(`${at}: result text must be given exactly when eval is set`);
    if (t.years !== usYears(u)) throw new Error(`${at}: years should be ${usYears(u)}`);
  }
}
function usYears(u) { return `${u.start.slice(0, 4)}–${u.end ? (u.end.slice(0, 4) === u.start.slice(0, 4) ? '' : u.end.slice(0, 4)) : ''}`.replace(/–$/, u.end ? '' : '–'); }
// ベーシックインカム・ニュース（外部のニュースを毎週まとめる）: /news/ と /{lang}/news/、フィードは news/feed.xml。
// サイト自身の更新履歴（NEWS・トップの「更新情報」）とは別のデータ BI_NEWS。週ごとのまとまり（updated）の新しい順
const biNewsPath = l => `${urlPath(l)}news/`;
const biNewsAbs = l => SITE_URL + biNewsPath(l);
const biNewsFeedPath = l => `${biNewsPath(l)}feed.xml`;
const biNewsFeedAbs = l => SITE_URL + biNewsFeedPath(l);
const BI_NEWS_TAGS = ['pilot', 'policy', 'research', 'ai', 'other'];
const BI_NEWS_KEYS = ['biNewsTitle', 'biNewsH1', 'biNewsDesc', 'biNewsIntro', 'biNewsWeek', 'biNewsUpdated', 'biNewsSource', 'biNewsHome', 'biNewsFeed', ...BI_NEWS_TAGS.map(t => 'biNewsTag_' + t)];
for (const l of LANGS) for (const k of BI_NEWS_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const [k, r] of Object.entries(BI_NEWS_REGIONS)) for (const l of LANGS) if (!r[l]) throw new Error(`news region ${k}: missing ${l}`);
{
  const ISO = /^\d{4}-\d\d-\d\d$/, seen = new Set();
  BI_NEWS.forEach((b, i) => {
    if (!ISO.test(b.updated || '')) throw new Error(`news batch ${i}: updated must be YYYY-MM-DD`);
    if (i && !(b.updated < BI_NEWS[i - 1].updated)) throw new Error(`news batch ${b.updated}: batches must be newest first`);
    if (!b.items || !b.items.length) throw new Error(`news batch ${b.updated}: no items`);
    b.items.forEach((x, j) => {
      const at = `news ${x.id || `${b.updated}#${j}`}`;
      if (!/^[a-z0-9-]+$/.test(x.id || '') || seen.has(x.id)) throw new Error(`${at}: id must be unique, lowercase a-z 0-9 -`);
      seen.add(x.id);
      if (!ISO.test(x.date || '') || x.date > b.updated) throw new Error(`${at}: date must be YYYY-MM-DD and not after the batch's updated date`);
      if (j && x.date > b.items[j - 1].date) throw new Error(`${at}: items must be newest first within a batch`);
      if (!BI_NEWS_REGIONS[x.region]) throw new Error(`${at}: unknown region ${x.region} (add it to BI_NEWS_REGIONS)`);
      if (!BI_NEWS_TAGS.includes(x.tag)) throw new Error(`${at}: tag must be one of ${BI_NEWS_TAGS.join(', ')}`);
      if (!(x.sources || []).length || x.sources.some(s => !s.name || !/^https:\/\//.test(s.url || ''))) throw new Error(`${at}: needs sources [{ name, url (https) }]`);
      for (const l of LANGS) for (const f of ['title', 'summary']) if (!(x[f] || {})[l]) throw new Error(`${at}: missing ${f}.${l}`);
      for (const id of [].concat(x.timeline || [])) if (!TIMELINE.some(t => t.id === id)) throw new Error(`${at}: unknown timeline id ${id}`);
      for (const id of [].concat(x.essays || [])) if (!ESSAYS.some(e => e.id === id)) throw new Error(`${at}: unknown essay ${id}`);
    });
  });
  // 要約は1〜2文が目安。長すぎたら警告する（ビルドは止めない）
  const long = BI_NEWS.flatMap(b => b.items).filter(x => [...x.summary.ja].length > 160 || x.summary.en.length > 360).map(x => x.id);
  if (long.length) console.warn(`WARNING: news summary over the length guideline (ja 160 / en 360 chars): ${long.join(', ')}`);
}
const BI_NEWS_ITEMS = BI_NEWS.flatMap(b => b.items.map(x => ({ ...x, updated: b.updated })));
// 週の見出しは updated の日を含む週の月曜日
const weekOf = iso => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
// ベーシックインカムにかかわるオープンソースのコード: /open-source/ と /{lang}/open-source/
const ossPath = l => `${urlPath(l)}open-source/`;
const ossAbs = l => SITE_URL + ossPath(l);
// オープンデータのページ（サイトが配っているデータの一覧）
const dataPath = l => `${urlPath(l)}data/`;
const dataAbs = l => SITE_URL + dataPath(l);
// オープンソースのページは template.html を通らないので、UI 文字列がそろっているかここで確かめる
const OSS_KEYS = ['ossTitle', 'ossH1', 'ossDesc', 'ossIntro', 'ossSecH', 'ossSecP', 'ossSecBtn', 'ossLang', 'ossLicense', 'ossStars', 'ossLastCommit', 'ossDormant', 'ossDormantTip', 'ossArchived', 'ossEssay', 'ossFetched', 'ossUnknown'];
for (const l of LANGS) for (const k of OSS_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const p of OSSP) {
  if (!OSS_GROUPS.some(g => g.id === p.group)) throw new Error(`${p.id}: unknown group ${p.group}`);
  for (const l of LANGS) if (!p.desc[l]) throw new Error(`${p.id}: missing desc.${l}`);
  for (const l of LANGS) if (!OSS_GROUPS.find(g => g.id === p.group).name[l]) throw new Error(`${p.group}: missing name.${l}`);
}
// ベーシックインカム社会実験の公開データ（OPEN_DATA）。GitHub からは取らず、data.js に手で書いた内容だけで作る
const DATA_KEYS = ['dataH', 'dataIntro', 'dataToc', 'dataHome', 'dataCountry', 'dataYears', 'dataN', 'dataBy', 'dataArchive', 'dataLicense', 'dataIncludes', 'dataChecked', 'access_open', 'access_registration', 'access_restricted', 'access_openTip', 'access_registrationTip', 'access_restrictedTip'];
for (const l of LANGS) for (const k of DATA_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
const ACCESS = ['open', 'registration', 'restricted'];
for (const x of OPEN_DATA) {
  for (const k of ['id', 'by', 'archive', 'url', 'access', 'checked']) if (!x[k]) throw new Error(`data ${x.id}: missing ${k}`);
  if (!ACCESS.includes(x.access)) throw new Error(`data ${x.id}: unknown access ${x.access}`);
  for (const f of ['name', 'country', 'includes']) for (const l of LANGS) if (!x[f] || !x[f][l]) throw new Error(`data ${x.id}: missing ${f}.${l}`);
  if (OPEN_DATA.filter(y => y.id === x.id).length > 1) throw new Error(`data ${x.id}: duplicate id`);
}
// 掲載中のプロジェクト向けバッジ: /badge/ と /{lang}/badge/（SVG は /badge/*.svg に1つだけ）
const badgePath = l => `${urlPath(l)}badge/`;
const badgeAbs = l => SITE_URL + badgePath(l);
const BADGE_KEYS = ['badgeTitle', 'badgeH1', 'badgeDesc', 'badgeIntro', 'badgeNote', 'badgePreviewH', 'badgeFlat', 'badgeCard', 'badgeDark', 'badgeLight', 'badgeSvcH', 'badgeOssH', 'badgeOrgH', 'badgeCopied'];
for (const l of LANGS) for (const k of BADGE_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
const BADGES = badgeFiles();
const badgeImg = f => `${SITE_URL}/badge/${f}`;
// バッジのリンク先（そのプロジェクトのページか一覧のアンカー）。?ref=badge はアンカーより前に付ける
const withRef = u => { const i = u.indexOf('#'); return i < 0 ? `${u}?ref=badge` : `${u.slice(0, i)}?ref=badge${u.slice(i)}`; };
const badgeTarget = (kind, x, l) => withRef(kind === 'svc' ? svcAbs(l, x) : kind === 'oss' ? `${ossAbs(l)}#oss-${x.id}` : `${orgAbs(l)}#org-${x.id}`);
const badgeMd = url => `[![${BADGE_LABEL}](${badgeImg('listed.svg')})](${url})`;
const badgeHtml = url => `<a href="${url}"><img src="${badgeImg('listed-card.svg')}" alt="${BADGE_LABEL}" width="${BADGES['listed-card.svg'].width}" height="${BADGES['listed-card.svg'].height}"></a>`;
// 認証方法ごとのページ: /verify/{method}/。必須・任意あわせて2件以上あるものだけ作る
const verifyPath = (l, m) => `${urlPath(l)}verify/${m}/`;
const verifyAbs = (l, m) => SITE_URL + verifyPath(l, m);
const byMethod = m => ({
  req: live.filter(s => (s.verify || []).some(v => v.method === m && !v.optional)),
  opt: live.filter(s => (s.verify || []).some(v => v.method === m && v.optional)),
});
const verifyPages = VERIFY_ORDER.filter(m => { const b = byMethod(m); return b.req.length + b.opt.length >= 2; });
for (const s of live) for (const v of (s.verify || [])) if (!VERIFY[v.method]) throw new Error(`${s.id}: unknown verify method ${v.method}`);
// 認証方法の一覧: /verify/。トップの「認証方法で探す」と同じ verifyPages から作る。give は「差し出すもの」の1行
const verifyIdxPath = l => `${urlPath(l)}verify/`;
const verifyIdxAbs = l => SITE_URL + verifyIdxPath(l);
for (const l of LANGS) {
  for (const k of ['verifyIdxH1', 'verifyIdxIntro', 'verifyIdxGive', 'verifyIdxN', 'verifyIdxCrumb', 'verifyIdxNoteH', 'verifyIdxNote', 'verifyAll']) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
  for (const m of verifyPages) if (!(VERIFY[m].give || {})[l]) throw new Error(`missing VERIFY.${m}.give.${l}`);
}
// SNS 用の画像: 個別ページ・エッセイは og.js で作る src/og/svc|essay/{lang}/{id}.jpg（build の後半で呼ぶ）。
// ページにはいったん印（@@og:…@@）を入れておき、画像を作ったあとで URL にする。まだなければ言語のトップの画像を使う
const OG_DIR = path.join(__dirname, 'src/og');
const ogMissing = [];
const ogImage = rel => `@@og:${rel}@@`;
const ogResolve = html => html.replace(/@@og:([^@]+)@@/g, (m, rel) => { if (fs.existsSync(path.join(OG_DIR, rel))) return `${SITE_URL}/og/${rel}`; ogMissing.push(rel); return `${SITE_URL}/og/${rel.split('/')[1]}.png`; });
// ファビコン・ホーム画面アイコン・テーマ色（src/static/ をそのままサイトの直下へ）
const ICONS = `<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#0E1320">
<meta name="color-scheme" content="dark">`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function meter(n) {
  let h = '';
  for (let i = 0; i < 5; i++) h += i < n ? '<i class="on"></i>' : '<i></i>';
  return `<span class="meter" role="img" aria-label="${n}/5">${h}</span>`;
}

// 信頼の目安（換金・市場価格・運営元）。na は暗号資産でないので出さない
const SYM = { yes: '✓', partial: '△', no: '✗', unknown: '?' };
const TV = { yes: 'tYes', partial: 'tPartial', no: 'tNo', unknown: 'tUnknown' };
const colon = l => (l === 'ja' || l === 'zh' ? '：' : ': ');
function trust(s, lang) {
  if (!s.trust) return '';
  const L = T[lang];
  const items = [['cash', 'trustCash'], ['price', 'trustPrice'], ['operator', 'trustOp']]
    .filter(([k]) => s.trust[k] && s.trust[k] !== 'na')
    .map(([k, t]) => {
      const v = s.trust[k], mean = L[t + 'D'] + colon(lang) + L[TV[v]];
      return `<li class="t-${v}" title="${esc(mean)}"><span aria-hidden="true">${esc(L[t])}</span><b aria-hidden="true">${SYM[v]}</b><span class="vh">${esc(mean)}</span></li>`;
    });
  return `<ul class="trust" aria-label="${esc(L.trustLabel)}">${items.join('')}</ul>`;
}
function trustLegend(lang) {
  const L = T[lang];
  return `<span class="tr-leg"><span>${esc(L.trustLabel)}</span>${Object.keys(SYM).map(v => `<span><b class="t-${v}">${SYM[v]}</b> ${esc(L[TV[v]])}</span>`).join('')}</span>`;
}

// 追加から14日以内なら NEW
const NEW_MS = 14 * 864e5;
const isNew = s => s.added && Date.now() - Date.parse(s.added) < NEW_MS;

// 任意の contactRef: 紹介コードをサイトに載せず、X の DM で渡すサービス。各言語の contactRef 文中のハンドルを X のプロフィールへのリンクにする
for (const s of live.filter(x => x.contactRef)) {
  if (!s.contactRef.url || !s.contactRef.handle) throw new Error(`${s.id}: contactRef needs url and handle`);
  if (s.ref || s.code) throw new Error(`${s.id}: contactRef is for entries without a published referral`);
  for (const l of LANGS) if (!(s[l] && s[l].contactRef || '').includes(s.contactRef.handle)) throw new Error(`${s.id}: ${l}.contactRef must mention ${s.contactRef.handle}`);
}
function contactLine(s, lang) {
  const t = s.contactRef && (s[lang] || s.en).contactRef;
  if (!t) return '';
  const h = s.contactRef.handle;
  return `<p class="contact-ref">${t.split(h).map(esc).join(`<a href="${esc(s.contactRef.url)}" target="_blank" rel="noopener" dir="ltr">${esc(h)}</a>`)}</p>`;
}

// 申し込みボタン。codeOnly と noRef はリンク先が公式ページなので sponsored を付けない
// 紹介（リンクかコード）は金→緑の主ボタン、紹介のない noRef の「公式サイトを見る」は枠だけの副ボタン
// warning のあるサービスは、一覧・おすすめでは紹介リンクに直接飛ばさず、個別ページの注意書きへ（toWarn）
const warnOf = (s, lang) => (s[lang] || s.en).warning;
function cta(s, L, { lang, toWarn = false } = {}) {
  if (toWarn && warnOf(s, lang)) return `<a class="btn warn-go" href="${svcPath(lang, s)}#warn">${esc(L.goWarn)}</a>`;
  // codeOnly: 'agent' は、コードをアプリではなく AI エージェントの登録時に渡すサービス
  const label = s.codeOnly ? (s.codeOnly === 'agent' ? L.goCodeAgent : L.goCode) : s.ref ? L.goRef : L.goOff;
  const kind = s.ref || s.code ? 'ref' : 'off';
  return `<a class="btn solid ${kind}" href="${esc(s.ref || s.official)}" target="_blank" rel="noopener${s.ref && !s.codeOnly ? ' sponsored' : ''}">${esc(label)}</a>`;
}
// 注意書きの強さ: danger（warning のあるサービスだけ）/ caution（換金・市場価格が「なし」か運営元が不明）/ info（それ以外）
function cautionLevel(s, lang) {
  if (warnOf(s, lang)) return 'danger';
  const t = s.trust || {};
  return t.cash === 'no' || t.price === 'no' || t.operator === 'unknown' ? 'caution' : 'info';
}
const cautionBox = (s, lang, text) => `<p class="caution lv-${cautionLevel(s, lang)}"><span><b>${esc(T[lang].cautionP.trim())}</b> ${esc(text)}</span></p>`;

// アイコン代わりのモノグラム（ロゴは使わない）。日本語名は頭の1文字、英字は大文字2つか頭2文字
const MONO = { honeygain: 'Hg', pinetwork: 'Pi', wavee: 'W' };
function mono(s, name) {
  if (MONO[s.id] && /^[\x00-\x7f]/.test(name)) return MONO[s.id];
  if (!/^[\x00-\x7f]/.test(name)) return name[0];
  const caps = name.replace(/[^A-Z]/g, '');
  return caps.length >= 2 ? caps.slice(0, 2) : name.replace(/[^A-Za-z]/g, '').slice(0, 2);
}

const HOME_FIRST = 9; // トップの一覧で最初に見せる件数（残りは「すべて見る」で出す）
function card(s, lang, i = 0) {
  const L = T[lang];
  const d = s[lang] || s.en;
  const name = lang === 'ja' ? s.name : s.nameEn || s.name;
  return `<article class="svc rv${i >= HOME_FIRST ? ' over' : ''}" id="svc-${s.id}" data-cat="${s.cat}" data-type="${s.type}">
<div class="svc-top">${ava(s, name)}<div class="svc-id"><div class="svc-line"><span class="cat">${esc(CATS[lang][s.cat])}</span>${tags(s, L, lang)}</div><h3><a href="${svcPath(lang, s)}">${nameHtml(name)}</a></h3></div></div>
<p class="gain">${esc(d.gain)}</p>
${meta(s, lang)}
${contactLine(s, lang)}
<div class="svc-foot"><details class="more"><summary>${esc(L.moreInfo)}</summary><div class="more-in">
<p class="note">${esc(d.note)}</p>
<p class="need"><b>${esc(L.need)}</b><span>${esc(d.need)}</span></p>
${d.caution ? cautionBox(s, lang, d.caution) : ''}
${checkedLine(s, lang)}
<a class="to-page" href="${svcPath(lang, s)}">${esc(L.toPage)} ${RTL.has(lang) ? '←' : '→'}</a>${guideOf(s) ? `<a class="to-page to-guide" href="${guidePath(lang, guideOf(s))}">${esc(L.guideRead.replace('{name}', guideOf(s)[lang].short))} ${RTL.has(lang) ? '←' : '→'}</a>` : ''}
</div></details>
${slip(s, L, { lang, toWarn: true })}</div>
</article>`;
}

// 名前のかっこ書きは小さく別の行に（「KABU&（カブアンド）」→ KABU& と、下に小さく カブアンド）
function nameHtml(name) {
  const m = name.match(/^(.+?)(?:（(.+)）| \((.+)\))$/);
  return m ? `${esc(m[1])} <span class="q">${esc(m[2] || m[3])}</span>` : esc(name);
}
// カードと個別ページで共通の部品
const ava = (s, name) => `<span class="ava" aria-hidden="true" dir="auto">${esc(mono(s, name))}</span>`;
const tags = (s, L, lang) => `<div class="tags">${warnOf(s, lang) ? `<span class="risk">${esc(L.riskBadge)}</span>` : ''}${isNew(s) ? '<span class="new">NEW</span>' : ''}${s.ease >= 5 ? `<span class="max">${esc(L.badgeMax)}</span>` : ''}<span class="type ${s.type}">${esc(s.type === 'loop' ? L.tagLoop : L.tagOnce)}</span></div>`;
function meta(s, lang) {
  const L = T[lang];
  return `<div class="meta"><span class="ease"><span>${esc(L.ease)}</span>${meter(s.ease)}</span><span class="region${s.global ? ' world' : ''}"><span class="vh">${esc(L.region)}: </span>${esc(s.onlyIn ? L['only_' + s.onlyIn] : s.global ? L.global : L.jp)}</span>${s.inviteOnly ? `<span class="region invite">${esc(L.invite)}</span>` : ''}${trust(s, lang)}</div>`;
}
function slip(s, L, opt = {}) {
  const has = !!s.code;
  if (opt.toWarn && warnOf(s, opt.lang)) return `<div class="slip">${cta(s, L, opt)}</div>`;
  // 紹介リンクがあるものはコード欄・コピーボタンを出さない。codeOnly はリンクが公式ページだけなのでコードを出す
  // noRef は紹介制度がないのでコード欄も出さない
  // showCode: true は、紹介リンクに加えて登録時にコード入力も求められるサービス（アプリストア経由だとリンクが効かないことがある）
  const showCode = (!s.ref && !s.noRef) || s.codeOnly || s.showCode;
  return `<div class="slip">${showCode ? `<div class="code${has ? '' : ' empty'}"><span class="label">${esc(L.code)}</span><span class="dot"${has ? ' dir="ltr"' : ''}>${has ? esc(s.code) : esc(L.pending)}</span></div><button class="btn line" type="button"${has ? ` data-code="${esc(s.code)}"` : ' disabled'}>${esc(L.copy)}</button>` : ''}${cta(s, L, opt)}</div>`;
}

// 流れるテープ（サービス名＋もらえるもの）
function tape(lang) {
  return live.map(s => {
    const d = s[lang] || s.en;
    return `<span><b>${esc(lang === 'ja' ? s.name : s.nameEn || s.name)}</b>${esc(d.gain)}</span>`;
  }).join('');
}

// まず入れるならこの3つ（紹介リンクがあるものだけ）
function picks(lang) {
  const L = T[lang];
  return PICKS.map(p => [p, live.find(s => s.id === p.id)]).filter(([, s]) => s).map(([p, s], i) => {
    const name = lang === 'ja' ? s.name : s.nameEn || s.name;
    return `<article class="pick rv"><div class="pick-top"><span class="rank dot">${i + 1}</span><div><span class="cat">${esc(CATS[lang][s.cat])}</span><h3>${nameHtml(name)}</h3></div></div>
<p>${esc(p[lang] || p.en)}</p>
${cta(s, L, { lang, toWarn: true })}
<a class="more" href="#svc-${s.id}">${esc(L.pickMore)} ↓</a>
</article>`;
  }).join('\n');
}

// 新着・更新履歴（日付ごとにまとめて新しい順に5日分）
function news(lang) {
  const days = new Map();
  for (const n of NEWS) {
    if (!days.has(n.date)) days.set(n.date, []);
    days.get(n.date).push(n);
  }
  return [...days].slice(0, 5).map(([date, items]) => `<li><time class="dot" datetime="${date}">${date.replace(/-/g, '.')}</time><ul>${items.map(n => `<li>${esc(n[lang] || n.en)}</li>`).join('')}</ul></li>`).join('');
}

// 言語ごとによく使われる SNS を先に並べる
const SHARE_ORDER = {
  ja: ['x', 'line', 'fb', 'tg'], en: ['x', 'wa', 'tg', 'fb'], zh: ['wb', 'x', 'tg', 'fb'],
  hi: ['wa', 'x', 'tg', 'fb'], es: ['wa', 'x', 'fb', 'tg'], de: ['wa', 'x', 'fb', 'tg'], ar: ['wa', 'x', 'tg', 'fb'],
};
function shareBtns(lang) {
  const L = T[lang];
  const u = encodeURIComponent(abs(lang)), t = encodeURIComponent(L.shareText);
  const SNS = {
    x: ['X', `https://x.com/intent/post?text=${t}&url=${u}`],
    line: ['LINE', `https://social-plugins.line.me/lineit/share?url=${u}`],
    wa: ['WhatsApp', `https://wa.me/?text=${t}%20${u}`],
    tg: ['Telegram', `https://t.me/share/url?url=${u}&text=${t}`],
    wb: ['微博', `https://service.weibo.com/share/share.php?url=${u}&title=${t}`],
    fb: ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
  };
  // 日本語はとなりにはてなブックマーク（トップのエントリーへのただのリンク）
  if (lang === 'ja') SNS.hb = ['はてなブックマーク', hatenaHref(abs(lang))];
  return [...SHARE_ORDER[lang], ...(lang === 'ja' ? ['hb'] : [])].map(k => `<a class="btn sb-${k}" href="${esc(SNS[k][1])}" target="_blank" rel="noopener">${SNS[k][0]}</a>`).join('')
    + `<button class="btn sb-native" type="button" id="nativeShare" hidden>${esc(L.share)}</button>`
    + `<button class="btn sb-copy" type="button" id="copyLink">${esc(L.copyLink)}</button>`;
}

// ---- 読みもののシェア（エッセイ・年表・ニュース）。X の投稿画面（intent）・リンクのコピー・端末のシェア。外部スクリプトなし
// URL には ?s=share を付けて、Worker の記録（blob3）で計算機の s=calc と分けて数える
const XSVG = '<svg class="xicon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
const shareUrlOf = (url, hash = '') => `${url}?s=share${hash ? `#${hash}` : ''}`;
// X の文字数（twitter-text v3）: URL は 23、下の範囲の文字は 1、それ以外（漢字・かな・絵文字・…など）は 2。上限 280
const X_LIGHT = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
const xWeight = t => [...t.normalize('NFC')].reduce((n, ch) => { const c = ch.codePointAt(0); return n + (X_LIGHT.some(([a, b]) => c >= a && c <= b) ? 1 : 2); }, 0);
const X_MAX = 280, X_URL = 23;
const SHARE_LOG = [];
// 投稿文は「見出し + 改行 + URL + 空白 + ハッシュタグ1つ」。長ければ見出しを … で切る（空白で区切る言語は語の切れ目で）
function xShare(head, url, lang, tag = T[lang].calcTag) {
  const fixed = 1 + X_URL + 1 + xWeight(tag);
  let h = head.trim(), cut = false;
  if (xWeight(h) + fixed > X_MAX) {
    cut = true;
    let cs = [...h];
    while (cs.length && xWeight(cs.join('')) + 2 + fixed > X_MAX) cs.pop();
    let s = cs.join('');
    const sp = s.lastIndexOf(' ');
    if (!['ja', 'zh'].includes(lang) && sp > s.length - 24 && sp > 0) s = s.slice(0, sp);
    h = s.replace(/[\s,.:;、，。：・\-–—]+$/u, '') + '…';
  }
  const text = `${h}\n${url} ${tag}`;
  const w = xWeight(h) + fixed;
  if (w > X_MAX) throw new Error(`share text over ${X_MAX} on X (${w}): ${url}`);
  SHARE_LOG.push({ lang, url, w, cut });
  return { text, head: h, tag, w, intent: `https://x.com/intent/post?text=${encodeURIComponent(text)}` };
}
// 年表のカードは「内容」の最初の文だけを使う（長い説明は投稿に向かないので）
const firstClause = t => t.split(/[。；;؛]|\.\s(?=\D)/u)[0].trim();
// 行（primary の X ボタンは金、ほかは静かな枠線）。compact は見出しの下に置く小さい版
// はてなブックマーク（日本語ページだけ）。そのページのエントリー https://b.hatena.ne.jp/entry/s/{host}{path} へのただのリンク（外部スクリプト・クッキーなし）
// URL は canonical のまま（クエリ・# なし）。はてなは URL ごとに数えるので、?s= を付けると人気エントリーへの数が割れる。はてなからの訪問は参照元 b.hatena.ne.jp で見える
const hatenaHref = url => `https://b.hatena.ne.jp/entry/s/${url.split(/[?#]/)[0].replace(/^https:\/\//, '')}`;
const HATENA_LABEL = 'はてブ（はてなブックマーク）に追加';
function hatenaLink(head, url, compact) {
  return `<a class="btn shr-o" href="${esc(hatenaHref(url))}" target="_blank" rel="noopener" aria-label="${compact ? HATENA_LABEL : 'はてなブックマークに追加'}">${compact ? 'はてブ' : 'はてなブックマーク'}</a>`;
}
// mk を渡すと、ボタンごとに経路の印の付いた URL を使う（mk('x') など）。渡さなければ url のまま
function shareRow(lang, head, url, { compact = false, label = '', id = '', mk = null } = {}) {
  const L = T[lang], u = k => (mk ? mk(k) : url), x = xShare(head, u('x'), lang);
  const native = `${x.head} ${x.tag}`;
  return `<div class="shr${compact ? ' shr-top' : ''}"${id ? ` id="${id}"` : ''}>${label ? `<p class="shr-h">${esc(label)}</p>` : ''}<a class="btn ${compact ? 'shr-o' : 'shr-x'}" href="${esc(x.intent)}" target="_blank" rel="noopener">${XSVG}<span>${esc(L.calcShareX)}</span></a>${lang === 'ja' ? `<a class="btn shr-o" href="${esc(`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(u('line'))}`)}" target="_blank" rel="noopener" aria-label="LINEで送る">${compact ? '' : CH_ICON.line}<span>LINE</span></a>${hatenaLink(head, url, compact)}` : ''}<button class="btn shr-o" type="button" data-copy="${esc(u('copy'))}">${esc(L.copyLink)}</button><button class="btn shr-o" type="button" data-native="${esc(u('native'))}" data-text="${esc(native)}" hidden>${esc(L.share)}</button></div>`;
}
// ---- 経路別のシェア（エッセイの終わり・診断の結果）。WhatsApp・LINE・Telegram・X・リンクのコピー。
// 言語ごとに、その国でリンクが回る経路を先頭（金の主ボタン）に。中国語は WeChat にウェブのシェア URL がないので、コピーを先頭に
// URL は mk(経路) で作り、経路ごとに ?s=wa / line / tg / x / copy / native を付けて Worker の記録で数える
// スマホ（指で操作する端末）で navigator.share があれば、端末のシェアを主ボタンにして、ほかは枠線のボタンに下げる
const CH_ORDER = { ja: ['line', 'x', 'hb', 'wa', 'tg', 'copy'], zh: ['copy', 'x', 'tg', 'wa'], hi: ['wa', 'x', 'tg', 'copy'], ar: ['wa', 'x', 'tg', 'copy'], es: ['wa', 'x', 'tg', 'copy'], en: ['x', 'wa', 'tg', 'copy'], de: ['x', 'wa', 'tg', 'copy'], ...Object.fromEntries(PARTS.map(l => [l, PART[l].share])) };
const sic = d => `<svg class="sic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">${d}</svg>`;
const CH_ICON = {
  x: XSVG.replace('width="14" height="14"', 'width="16" height="16"'),
  wa: sic('<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M3.6 20.4l1.2-4.1a8.6 8.6 0 1 1 3.1 3z"/><path fill="currentColor" d="M9.3 7.4c.3 0 .5.1.7.5l.7 1.6c.1.3 0 .5-.1.7l-.6.7a7 7 0 0 0 3 2.9l.7-.7c.2-.2.4-.2.6-.1l1.6.7c.4.2.5.4.5.7 0 .9-.8 1.9-1.9 1.9-3 0-6.5-3.5-6.5-6.5 0-1.1.8-2.4 1.3-2.4z"/>'),
  line: sic('<path fill="currentColor" d="M12 2.8c-5.5 0-10 3.6-10 8.1 0 4 3.6 7.4 8.4 8 .3.1.8.2.9.5.1.3.1.7 0 1l-.1.8c0 .3-.2 1 .9.5s5.9-3.5 8-5.9c1.4-1.6 1.9-3.2 1.9-4.9 0-4.5-4.5-8.1-10-8.1zM7.6 13.4H5.7a.5.5 0 0 1-.5-.5V9.1a.5.5 0 0 1 1 0v3.3h1.4a.5.5 0 0 1 0 1zm2-.5a.5.5 0 0 1-1 0V9.1a.5.5 0 0 1 1 0zm4.6 0a.5.5 0 0 1-.9.3l-2-2.6v2.3a.5.5 0 0 1-1 0V9.1a.5.5 0 0 1 .9-.3l2 2.6V9.1a.5.5 0 0 1 1 0zm3.1-2.4a.5.5 0 0 1 0 1h-1.4v.9h1.4a.5.5 0 0 1 0 1h-1.9a.5.5 0 0 1-.5-.5V9.1c0-.3.2-.5.5-.5h1.9a.5.5 0 0 1 0 1h-1.4v.9z"/>'),
  tg: sic('<path fill="currentColor" d="M21.6 4.2 18.5 19c-.2 1-.9 1.3-1.7.8l-4.7-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.8 8.8-7.9c.4-.3-.1-.5-.6-.2L6.4 13 1.7 11.5c-1-.3-1-1 .2-1.5L20.4 2.9c.8-.3 1.6.2 1.2 1.3z"/>'),
  copy: sic('<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6"/>'),
  native: sic('<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 11v8.5c0 .8.7 1.5 1.5 1.5h11c.8 0 1.5-.7 1.5-1.5V11"/>'),
  hb: sic('<text x="12" y="17" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="13" font-weight="700" fill="currentColor">B!</text>'),
};
const CH_NAME = { x: 'X', wa: 'WhatsApp', line: 'LINE', tg: 'Telegram', hb: 'はてブ' };
// head: 見出し（エッセイの題・診断の一人称の結果）。primary: 主ボタンの文言（"X" の部分を経路名に置き換える）。tag: X のハッシュタグ
// order: 経路の並び（既定は CH_ORDER）。natPrimary: false なら端末のシェアを主ボタンにせず、ほかと同じ枠線のボタンにする（主ボタンを X のままにしたいとき）
// page: はてブ（hb）が指すページ（canonical。省けば mk('copy') のクエリを外したもの）
function channelShare(lang, head, mk, { primary, tag, label = '', id = '', cls = 'shr', order = CH_ORDER[lang], natPrimary = true, page = '' } = {}) {
  const L = T[lang], x = xShare(head, mk('x'), lang, tag), h = head.trim();
  const app = k => (RTL.has(lang) ? `\u2066${CH_NAME[k]}\u2069` : CH_NAME[k]);
  // 主ボタンの文言: "X"（ar は ⁦X⁩ と isolate 済み）を経路名に置き換える
  const lbl = k => (/\u2066X\u2069/.test(primary) ? primary.replace('\u2066X\u2069', app(k)) : primary.replace(/\bX\b/, app(k)));
  const href = {
    x: x.intent,
    wa: `https://wa.me/?text=${encodeURIComponent(`${h}\n${mk('wa')}`)}`,
    line: `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(mk('line'))}`,
    tg: `https://t.me/share/url?url=${encodeURIComponent(mk('tg'))}&text=${encodeURIComponent(h)}`,
    hb: hatenaHref(page || mk('copy')),
  };
  const btn = (k, i) => {
    const first = i === 0, c = `btn sc sc-${k}${first ? ' sc-1' : ''}`;
    if (k === 'copy') return `<button class="${c}" type="button" data-copy="${esc(mk('copy'))}">${CH_ICON.copy}<span>${esc(L.copyLink)}</span></button>`;
    // 主ボタンは長い文言と経路名の両方を持ち、端末のシェアが主になったとき（.nat）は経路名だけにする
    const text = first ? `<span class="sc-long">${esc(lbl(k))}</span><span class="sc-short">${esc(app(k))}</span>` : `<span>${esc(app(k))}</span>`;
    return `<a class="${c}" href="${esc(href[k])}" target="_blank" rel="noopener"${first ? '' : ` aria-label="${esc(k === 'hb' ? HATENA_LABEL : lbl(k))}"`}>${CH_ICON[k]}${text}</a>`;
  };
  if (lang !== 'ja' && order.includes('hb')) throw new Error(`channelShare: hb is for ja only (${lang})`);
  const nat = `<button class="btn sc ${natPrimary ? 'shr-nat' : `sc-native`}" type="button" data-native="${esc(mk('native'))}" data-text="${esc(`${x.head} ${x.tag}`)}"${natPrimary ? ' data-primary' : ''} hidden>${CH_ICON.native}<span>${esc(L.share)}</span></button>`;
  const btns = order.map(btn).join('');
  return `<div class="${cls} shr-ch"${id ? ` id="${id}"` : ''}>${label ? `<p class="shr-h">${esc(label)}</p>` : ''}${natPrimary ? nat + btns : btns + nat}</div>`;
}
// カードやニュース1件ごとの小さいリンク
function shareMini(lang, head, url) {
  const L = T[lang], x = xShare(head, url, lang);
  return `<p class="shr-mini"><a href="${esc(x.intent)}" target="_blank" rel="noopener">${XSVG}<span>${esc(L.calcShareX)}</span></a><button type="button" data-copy="${esc(url)}">${esc(L.copyLink)}</button></p>`;
}
function shareScript(L) {
  return `<script>
(function(){
  var toast=document.getElementById('toast'),timer,done=${JSON.stringify(L.linkCopied)};
  function say(m){toast.textContent=m;toast.hidden=false;clearTimeout(timer);timer=setTimeout(function(){toast.hidden=true},1800)}
  var touch=window.matchMedia&&matchMedia('(pointer:coarse)').matches;
  if(navigator.share)[].forEach.call(document.querySelectorAll('[data-native]'),function(b){if(b.hasAttribute('data-primary')&&!touch)return;b.hidden=false;if(b.hasAttribute('data-primary'))b.parentNode.classList.add('nat')});
  document.addEventListener('click',function(e){
    var c=e.target.closest('[data-copy]'),n=e.target.closest('[data-native]');
    if(c){var u=c.getAttribute('data-copy');try{navigator.clipboard.writeText(u).then(function(){say(done)},function(){prompt('',u)})}catch(err){prompt('',u)}}
    if(n){navigator.share({text:n.getAttribute('data-text'),url:n.getAttribute('data-native')}).catch(function(){})}
  });
})();
</script>`;
}

function filters(lang) {
  const cats = Object.keys(CATS.en).filter(c => c === 'all' || live.some(s => s.cat === c));
  return cats.map(c => {
    const n = c === 'all' ? live.length : live.filter(s => s.cat === c).length;
    return `<button type="button" data-cat="${c}" aria-pressed="${c === 'all'}">${esc(CATS[lang][c])}<span>${n}</span></button>`;
  }).join('');
}

function head(lang) {
  const L = T[lang];
  const title = `${L.title} | ${L.homeTitle}`;
  const alts = LANGS.map(l => `<link rel="alternate" hreflang="${LANG_TAG[l]}" href="${abs(l)}">`).join('\n');
  const ld = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: title, inLanguage: LANG_TAG[lang],
    itemListElement: live.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: lang === 'ja' ? s.name : s.nameEn || s.name, url: s.official })),
  };
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(L.metaDesc)}">
<link rel="canonical" href="${abs(lang)}">
<link rel="alternate" type="application/rss+xml" title="${esc(L.title)} RSS" href="${feedAbs(lang)}">
<meta name="google-site-verification" content="n5VlzRi2FPlfwdfg9RcoApbpTtxkHIoB2ws5jWbPF9s">
<meta name="robots" content="max-image-preview:large">
${ICONS}
${alts}
<link rel="alternate" hreflang="x-default" href="${abs(DEFAULT_LANG)}">
<meta property="og:site_name" content="${esc(L.brandPlain)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(L.metaDesc)}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(L.metaDesc)}">
<meta property="og:url" content="${abs(lang)}">
<meta property="og:locale" content="${OG_LOCALE[lang]}">
<meta property="og:image" content="${SITE_URL}/og/${lang}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@FreeLunchLab">
<meta name="twitter:image" content="${SITE_URL}/og/${lang}.png">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script type="application/ld+json">${JSON.stringify(siteLd(lang))}</script>
<script type="application/ld+json">${JSON.stringify(faqLd(lang))}</script>`;
}

// ---- 配っている JSON（CC BY 4.0）の名前と説明。JSON の中身と、その JSON を載せているページの Dataset（JSON-LD）の両方で使う
const DATASET_META = {
  'services.json': { name: 'Free Lunch Lab services', description: 'Apps and projects that pay you basic income just for existing, as listed on Free Lunch Lab. Hidden entries are excluded.' },
  'graveyard.json': { name: 'Free Lunch Lab graveyard', description: 'Basic-income-style programs that have ended, each with an official or credible source.' },
  'open-source.json': { name: 'Free Lunch Lab open-source projects', description: 'Open-source code projects related to basic income (UBI protocols, wallets, proof of personhood, simulators), as listed on Free Lunch Lab. Stars, last commit, archived status, license and language are fetched from GitHub and GitLab at build time.' },
  'open-data.json': { name: 'Free Lunch Lab basic income experiment data', description: 'Open datasets and replication packages from basic income, guaranteed income and unconditional cash transfer experiments, as listed on Free Lunch Lab. Each entry links to its official archive landing page; access is "open" (direct download), "registration" (free account needed) or "restricted" (application or data use agreement needed). The datasets themselves are not redistributed here and keep their own licenses.' },
  'countries.json': { name: 'Free Lunch Lab basic income cost by country', description: 'Population (total, children and adults), GDP in local currency and US dollars, central government expense, revenue and tax revenue as a share of GDP, and the monthly amount and yearly cost (as a share of GDP) of paying everyone the World Bank international poverty line of $3.00 a day, for every country and territory in the Free Lunch Lab basic income cost calculator. World Bank data (CC BY 4.0) for most countries; official national figures for the seven featured countries.' },
  'us-pilots.json': { name: 'Free Lunch Lab US guaranteed income pilots', description: 'Guaranteed income pilots and programs in the United States, as listed on the Free Lunch Lab basic income timeline: city and state, operator, start and end, monthly amount in US dollars, duration, number of recipients, eligibility, funder type (public, federal ARPA pandemic relief, philanthropic), whether a control group was used, the main published evaluation if any, and the sources checked. Texts in seven languages. Findings are as reported by each evaluation.' },
  'news.json': { name: 'Free Lunch Lab basic income news', description: 'A weekly, hand-checked roundup of external basic income, guaranteed income and cash transfer news, grouped by weekly batch (newest first). Headlines and summaries are written by Free Lunch Lab in its own words; each item links to its source. This is separate from the site\'s own update log (the RSS feed at /feed.xml).' },
};
const FLL_ORG = { '@type': 'Organization', name: 'Free Lunch Lab', url: SITE_URL + '/' };
const datasetLd = (file, page, extra = {}) => ({
  '@context': 'https://schema.org', '@type': 'Dataset', name: DATASET_META[file].name, description: DATASET_META[file].description, url: page,
  license: 'https://creativecommons.org/licenses/by/4.0/', isAccessibleForFree: true, creator: FLL_ORG, publisher: FLL_ORG,
  inLanguage: LANGS.map(l => LANG_TAG[l]), ...extra,
  distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE_URL}/${file}` }],
});
// トップの「よくある質問」（ページに出ている4つの Q&A）を FAQPage に
const faqLd = lang => ({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: LANG_TAG[lang],
  mainEntity: [1, 2, 3, 4].map(i => ({ '@type': 'Question', name: String(T[lang]['q' + i]).replace(/<[^>]+>/g, ''), acceptedAnswer: { '@type': 'Answer', text: String(T[lang]['a' + i]).replace(/<[^>]+>/g, '') } })) });
// サイト全体の WebSite / Organization（X アカウントを sameAs に）
function siteLd(lang) {
  const L = T[lang];
  return {
    '@context': 'https://schema.org', '@type': 'WebSite', name: L.brandPlain, url: abs(lang), inLanguage: LANG_TAG[lang],
    publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG), sameAs: ['https://x.com/FreeLunchLab', 'https://github.com/eltociear/free-lunch-lab'] },
  };
}

function clientScript(lang) {
  const L = T[lang];
  const i18n = { count: L.count, copied: L.copied, selected: L.selected, linkCopied: L.linkCopied, shareText: L.shareText, url: abs(lang) };
  return `<script>
(function(){
  var I18N=${JSON.stringify(i18n)};
  var grid=document.getElementById('grid'),filters=document.getElementById('filters'),loopOnly=document.getElementById('loopOnly'),
      countEl=document.getElementById('count'),empty=document.getElementById('empty'),toast=document.getElementById('toast'),cat='all',timer;
  // 最初は一部だけ見せる。絞り込み・カードへのリンク・ボタンで全部出す
  var sa=document.getElementById('showAll');
  function expand(){grid.classList.add('all');sa.hidden=true}
  function toHash(){var m=/^#(svc-[\\w-]+)$/.exec(location.hash),el=m&&document.getElementById(m[1]);if(el&&el.classList.contains('over')&&!grid.classList.contains('all')){expand();el.scrollIntoView()}}
  sa.hidden=!grid.querySelector('.over');
  sa.addEventListener('click',function(e){if(!e.target.closest('button'))return;expand();var f=grid.querySelector('.over a');if(f)f.focus({preventScroll:true})});
  window.addEventListener('hashchange',toHash);
  function apply(){
    if(cat!=='all'||loopOnly.checked) expand();
    var n=0;
    grid.querySelectorAll('.svc').forEach(function(el){
      var show=(cat==='all'||el.getAttribute('data-cat')===cat)&&(!loopOnly.checked||el.getAttribute('data-type')==='loop');
      el.hidden=!show; if(show)n++;
    });
    empty.hidden=n>0;
    countEl.textContent=I18N.count.replace('{n}',n);
  }
  apply(); toHash();
  filters.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return;
    cat=b.getAttribute('data-cat');
    filters.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',x===b)});
    apply();
  });
  loopOnly.addEventListener('change',apply);
  // カテゴリの横スクロール: 右端（RTL では左端）まで来たら、ぼかしを消す
  function edge(){var max=filters.scrollWidth-filters.clientWidth;filters.classList.toggle('at-end',max<2||Math.abs(filters.scrollLeft)>=max-2)}
  filters.addEventListener('scroll',edge,{passive:true}); window.addEventListener('resize',edge); edge();
  function say(msg){toast.textContent=msg;toast.hidden=false;clearTimeout(timer);timer=setTimeout(function(){toast.hidden=true},1800)}
  grid.addEventListener('click',function(e){
    var b=e.target.closest('[data-code]'); if(!b) return;
    var code=b.getAttribute('data-code'),span=b.previousElementSibling.querySelector('.dot');
    function fallback(){var r=document.createRange();r.selectNodeContents(span);var sel=getSelection();sel.removeAllRanges();sel.addRange(r);say(I18N.selected)}
    try{navigator.clipboard.writeText(code).then(function(){say(I18N.copied)},fallback)}catch(err){fallback()}
  });
  document.getElementById('copyLink').addEventListener('click',function(){
    try{navigator.clipboard.writeText(I18N.url).then(function(){say(I18N.linkCopied)},function(){prompt('',I18N.url)})}catch(err){prompt('',I18N.url)}
  });
  var ns=document.getElementById('nativeShare');
  if(navigator.share){ns.hidden=false;ns.addEventListener('click',function(){navigator.share({text:I18N.shareText,url:I18N.url}).catch(function(){})})}
  // スクロールで少しずつ出す（一度だけ）。動きを減らす設定や非対応のときはそのまま見せる
  var rv=document.querySelectorAll('.rv,.rise');
  if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    var io=new IntersectionObserver(function(es){
      var k=0;
      es.forEach(function(e){
        if(!e.isIntersecting) return;
        var el=e.target; io.unobserve(el);
        el.style.transitionDelay=Math.min(k++*70,280)+'ms'; el.classList.add('in');
        setTimeout(function(){el.style.transitionDelay='';el.classList.add('done')},1100);
      });
    },{rootMargin:'0px 0px -40px 0px'});
    rv.forEach(function(el){io.observe(el)});
  }else rv.forEach(function(el){el.classList.add('in','done')});
  // このページを開いてからの時間
  var t0=Date.now(),timerEl=document.getElementById('timer');
  function pad(n){return n<10?'0'+n:''+n}
  function tick(){var s=Math.floor((Date.now()-t0)/1000);timerEl.textContent=pad(Math.floor(s/3600))+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60)}
  setInterval(tick,1000);
  // 言語切替で読んでいた位置と絞り込みを引き継ぐ（文章量が違うのでpxではなく要素＋割合で）
  var KEY='langPos',bar=document.querySelector('.bar'),tools=document.getElementById('tools'),root=document.documentElement;
  function barB(){return bar?bar.getBoundingClientRect().bottom:0}
  // 一覧の絞り込みバーは上に貼りつくので、その高さをCSSに渡す。貼りついている間は見えている上端がその下になる
  function stuck(){var r=tools.getBoundingClientRect();return Math.abs(r.top-parseFloat(getComputedStyle(tools).top))<1.5&&window.scrollY>0}
  function topB(){return stuck()?tools.getBoundingClientRect().bottom:barB()}
  function measure(){root.style.setProperty('--bar-h',(bar?bar.offsetHeight:0)+'px');root.style.setProperty('--tools-h',tools.offsetHeight+'px')}
  function onScroll(){tools.classList.toggle('stuck',stuck())}
  measure(); onScroll();
  window.addEventListener('resize',function(){measure();onScroll()});
  window.addEventListener('scroll',onScroll,{passive:true});
  document.querySelector('.lang').addEventListener('click',function(e){
    var a=e.target.closest('a'); if(!a||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
    var y=topB(),best=null,f=0;
    document.querySelectorAll('header[id],section[id],.svc[id]').forEach(function(el){
      var r=el.getBoundingClientRect(); if(!r.height||r.bottom<=y||(best&&r.top>y)) return;
      best=el; f=Math.max(0,(y-r.top)/r.height);
    });
    try{sessionStorage.setItem(KEY,JSON.stringify({id:best&&window.scrollY>0?best.id:'',f:f,cat:cat,loop:loopOnly.checked,t0:t0,t:Date.now()}))}catch(err){}
  });
  var s=null;
  try{s=JSON.parse(sessionStorage.getItem(KEY));sessionStorage.removeItem(KEY)}catch(err){}
  if(s&&Date.now()-s.t<30000){
    // 経過時間も引き継ぐ（未来や24時間超の値は無視）
    if(typeof s.t0==='number'&&s.t0<=Date.now()&&Date.now()-s.t0<864e5){t0=s.t0;tick()}
    var fb=s.cat&&filters.querySelector('button[data-cat="'+s.cat+'"]');
    if(fb&&s.cat!=='all') fb.click();
    if(s.loop){loopOnly.checked=true;apply()}
    var el=s.id&&document.getElementById(s.id),goneY;
    if(el&&el.classList.contains('over')) expand();
    function go(){
      if(!el||el.hidden) return;
      root.style.scrollBehavior='auto';
      // 絞り込みバーが貼りつくかどうかで上端が変わるので、何回か合わせる
      for(var i=0;i<3;i++){var r=el.getBoundingClientRect();window.scrollTo(0,window.scrollY+r.top+s.f*r.height-topB())}
      root.style.scrollBehavior=''; goneY=window.scrollY; onScroll();
    }
    go();
    // フォント等の読込で位置がずれたら、まだ動かしていなければ合わせ直す
    window.addEventListener('load',function(){if(window.scrollY===goneY)go()});
    if(document.fonts) document.fonts.ready.then(function(){if(window.scrollY===goneY)go()});
  }
})();
</script>`;
}

// トップのいちばん上の「いま」の2行（?s=home-now-…）。ja は給付金、ほかの言語はエッセイが先。話題が変わったら NOW と文言を入れ替える
const NOW = { ai: 'calc/ai-dividend/', wrp: `guides/${WRP.id}/`, essay: 'essays/spacex-shares-trump-accounts/', h27: 'calc/2027/', cs: 'calc/child-shares/', jb: `guides/${JB.id}/`, cal: 'money-calendar-2027/' };
const NOW_JA = { jb: '給付金は2027年いつ・いくら？ 国の一覧', cal: '2027年のお金のカレンダー：年金、児童手当、申告の期限' };
// h27 の文言は src/home-2027.js、cs は src/child-shares.js
const homeNow = lang => { const L = T[lang], O = L.homeNow; return `<nav class="now" aria-label="${esc(O.label)}"><b>${esc(O.label)}</b><ul>${(lang === 'ja' ? ['jb', 'cal', 'h27', 'wrp'] : lang === 'en' ? ['essay', 'cs', 'ai', 'h27'] : ['essay', 'ai']).map(k => `<li><a href="${NOW[k]}?s=home-now-${k}">${esc(k === 'h27' ? H27.TEXT[lang].now : k === 'jb' || k === 'cal' ? NOW_JA[k] : k === 'cs' ? CS.TEXT[lang].now : O[k])}</a></li>`).join('')}</ul></nav>`; };

// トップのヒーローの下の入口（相対パス。?s=home-country / home-hh / home-essay で押された数を数える）。
// 国のカードは言語の既定の国（en はアメリカの数字を見せて、主ボタンは全部の国の一覧）。エッセイは新しい順に3本
function homeEntry(lang) {
  const L = T[lang], arrow = RTL.has(lang) ? '←' : '→';
  const c = CALC_WORLD.find(x => x.id === CALC.defaults[lang]), n = CALC_WORLD.length;
  const A = calcCtyAnswer(lang, c, { home: true });
  const ctyHref = `calc/${c.id}/?s=home-country`, idxHref = 'calc/countries/?s=home-country';
  const [main, sub] = lang === 'en'
    ? [[idxHref, cfill(L.homeCtyBtn, { n, country: c.name[lang] })], [ctyHref, cfill(L.calcCtyLink, { country: c.name[lang] })]]
    : [[ctyHref, cfill(L.homeCtyBtn, { n, country: c.name[lang] })], [idxHref, cfill(L.calcIdxLink, { n })]];
  // 新しいエッセイ: いちばん新しい論考1本と、新しいデータエッセイ3本（意見の段落なし）。札で種類を示す。足りなければ新しい順に足す
  const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const sorted = ESSAYS.slice().sort(byDate);
  const pickEs = [...sorted.filter(e => e.kind === 'opinion').slice(0, 1), ...sorted.filter(e => !e.kind && !essayHasOp(e)).slice(0, 3)];
  for (const e of sorted) if (pickEs.length < 4 && !pickEs.includes(e)) pickEs.push(e);
  const essays = pickEs.sort(byDate);
  const kindTag = e => e.kind === 'opinion' ? L.essayOpLabel : !essayHasOp(e) ? L.homeEsDataTag : '';
  return `<section class="he" aria-label="${esc(L.calcTitle)}">
<div class="he-c"><h2>${esc(L.homeCtyH)}</h2><p>${esc(A.ans)}</p><p class="he-n">${esc(cfill(L.homeCtyN, { n }))}</p><p class="he-a"><a class="btn solid" href="${main[0]}">${esc(main[1])} ${arrow}</a><a href="${sub[0]}">${esc(sub[1])} ${arrow}</a></p></div>
<div class="he-c"><h2>${esc(L.homeHhH)}</h2><p>${esc(L.homeHhP)}</p>${lang === 'ja' ? '' : `<p class="he-n">${esc(L.hhJapan)}</p>`}<p class="he-a"><a class="btn solid" href="calc/household/?s=home-hh">${esc(L.hhBoxBtn)} ${arrow}</a></p></div>
<nav class="he-es" aria-label="${esc(L.homeEsH)}"><b>${esc(L.homeEsH)}</b><ul>${essays.map(e => `<li>${kindTag(e) ? `<span class="he-k">${esc(kindTag(e))}</span>` : ''}<a href="essays/${e.id}/?s=home-essay">${esc(e.title[lang] || e.title.en)}</a></li>`).join('')}</ul><a class="he-all" href="essays/">${esc(L.homeEsAll)} ${arrow}</a> <a class="he-all" href="ai/?s=home-hub">${esc(HUB.TEXT[lang].short)} ${arrow}</a></nav>
<p class="he-r"><span>${esc(L.homeRes)}</span><a href="about/?s=home-about">${esc(L.abLink)}</a><a href="data/?s=home-data">${esc(cfill(L.odLink, { n: DATASETS.length }))}</a></p>
</section>`;
}

fs.rmSync(OUT, { recursive: true, force: true });
for (const lang of LANGS) {
  const L = T[lang];
  let body = template.replace(/\{\{t\.(\w+)\}\}/g, (_, k) => {
    if (!(k in L)) throw new Error(`missing ${lang}.${k}`);
    return L[k];
  });
  const vars = {
    head: head(lang),
    langMenu: langMenu(lang, urlPath) + MENU_JS,
    navMenu: navMenu(lang, urlPath(lang)),
    filters: filters(lang),
    cards: live.map((s, i) => card(s, lang, i)).join('\n'),
    count: esc(L.count.replace('{n}', live.length)),
    statAll: live.length,
    statLoop: live.filter(s => s.type === 'loop').length,
    statGlobal: live.filter(s => s.global).length,
    statDate: live.map(s => s.checked).sort().pop().replace('-', '.'),
    tape: tape(lang),
    picks: picks(lang),
    trustLegend: trustLegend(lang),
    news: news(lang),
    shareBtns: shareBtns(lang),
    brandSub: L.brandSub ? `<small dir="auto">${esc(L.brandSub)}</small>` : '',
    orgsPreview: ORG_PREVIEW.map(id => ORGS.find(o => o.id === id)).filter(Boolean).map(o => `<li><a href="organizations/#org-${o.id}" dir="auto">${esc(o.name)}</a><span>${esc(o.region ? ORG_REGIONS[o.region][lang] : '')}</span><p>${esc((o.short || o.desc)[lang] || (o.short || o.desc).en)}</p></li>`).join(''),
    orgsBtn: esc(L.orgsSecBtn.replace('{n}', ORGS.length)),
    ossPreview: OSS_PREVIEW.map(id => OSSP.find(p => p.id === id)).filter(Boolean).map(p => `<li><a href="open-source/#oss-${p.id}" dir="auto">${esc(p.name)}</a><span>${esc(OSS_GROUPS.find(g => g.id === p.group).name[lang])}</span><p>${esc(p.desc[lang])}</p></li>`).join(''),
    ossBtn: esc(L.ossSecBtn.replace('{n}', OSSP.length)),
    dataHome: OPEN_DATA.length ? `<a class="orgs-tl" href="open-source/#data">${esc(L.dataHome.replace('{n}', OPEN_DATA.length))} →</a>` : '',
    verifyAll: `<p class="news-more rv"><a class="orgs-tl" href="verify/">${esc(L.verifyAll)} →</a></p>`,
    verifyBlock: verifyPages.map(m => { const b = byMethod(m); return `<a href="verify/${m}/" dir="auto">${esc(VERIFY[m].name[lang])}<span>${b.req.length + b.opt.length}</span></a>`; }).join(''),
    quizCard: qzCard(lang, 'home-quiz'),
    homeEntry: homeEntry(lang),
    homeNow: homeNow(lang),
    cta: (lang === 'ja' ? [[`guides/${JB.id}/?s=home-cta-ben`, L.ctaHow], ['#list', L.ctaList]] : [['#list', L.ctaList], ['calc/countries/?s=home-cta-calc', L.ctaHow]]).map(([h, t], i) => `<a class="btn ${i ? 'line' : 'solid'}" href="${h}">${t}</a>`).join('\n      '),
    showAll: esc(L.showAll.replace('{n}', live.length)),
    rankHome: `<p class="news-more rv"><a class="orgs-tl" href="ranking/">${esc(L.rankHome.replace('{n}', live.length))} →</a></p>`,
    calcIdxHome: esc(L.calcIdxLink.replace('{n}', CALC_WORLD.length)),
    usHome: esc(L.usH1.replace('{n}', US_TL.length)),
    footCountries: esc(L.footCountries.replace('{n}', CALC_WORLD.length)),
    script: clientScript(lang),
  };
  body = body.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`missing var ${k}`);
    return vars[k];
  });
  const cut = body.indexOf('</style>') + '</style>'.length;
  const html = `<!doctype html>
<html lang="${LANG_TAG[lang]}"${RTL.has(lang) ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${body.slice(0, cut).trim()}
</head>
<body>
${body.slice(cut).trim()}
</body>
</html>
`;
  const dir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}

// ---- サービスごとの個別ページ（検索で「サービス名 とは」などから来る人向け）。中身は SERVICES のデータだけで作る
const CSS = template.slice(template.indexOf('<style>') + 7, template.indexOf('</style>'));
const DETAIL_CSS = `
.crumbs ol{list-style:none;margin:0;padding:4px 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:0 8px;font-size:.8125rem;color:var(--muted)}
.crumbs li+li::before{content:"›";margin-inline-end:8px;opacity:.7}
[dir="rtl"] .crumbs li+li::before{content:"‹"}
.crumbs a{color:var(--muted);text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px}
.detail{max-width:760px;margin:20px auto 0;gap:16px;padding:clamp(20px,4vw,32px)}
.detail:hover{transform:none}
.detail h1{font-size:clamp(1.6rem,5vw,2.3rem);line-height:1.3;overflow-wrap:break-word;hyphens:auto}
.detail .ava{width:64px;height:64px;font-size:1.4rem}
.detail h2{font-family:var(--f-body);font-weight:700;font-size:.8125rem;letter-spacing:.02em;color:var(--muted);margin-top:4px}
.detail .body{font-size:.98rem;line-height:1.9}
.detail .gain{font-size:clamp(1.4rem,4vw,1.9rem)}
.detail .meta{margin-top:4px}
.detail .caution{font-size:.92rem}
/* 個別ページの上: もらえるもの・ラク度・信頼の目安・ボタンをひとまとめに（スマホでも最初の画面に） */
.sum{display:grid;gap:12px;padding:16px;border-radius:14px;border:1px solid var(--line);background:color-mix(in srgb,var(--paper) 40%,var(--surface))}
.sum h2{margin-top:0}
.sum .slip{padding-top:2px}
.slip-end{padding-top:4px}
/* 任意の warning: 個別ページの上に出す強い注意の箱。トップの .warn と同じ見た目（RTL では太線が右に来る）を小さめにして使う */
.svc-warn{display:grid;gap:8px;padding:16px 18px;font-size:.95rem;line-height:1.8;overflow-wrap:anywhere}
.svc-warn p{margin:0}
.svc-warn .warn-more{font-size:.9rem;color:var(--ink);padding-top:8px;border-top:1px dashed color-mix(in srgb,var(--stamp) 35%,var(--line))}
.svc-warn .warn-more b{color:var(--stamp)}
.svc-warn{scroll-margin-top:calc(var(--bar-h,56px) + 16px)}
.svc-warn .warn-h{display:flex;gap:9px;align-items:center;font-weight:700;color:var(--stamp);font-size:.92rem;line-height:1.5}
.svc-warn .warn-h::before{content:"!";flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:var(--stamp);color:var(--surface);font-size:.8125rem;line-height:1}
#related{--sky1:#7C5CFF;--sky2:#C04FA0;max-width:760px;margin-inline:auto;padding-top:clamp(40px,6vw,64px)}
.rel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:12px}
.rel{--c:var(--accent);display:flex;gap:12px;align-items:center;padding:14px;border-radius:14px;border:1px solid var(--line);background:var(--surface);color:var(--ink);text-decoration:none;min-width:0;transition:border-color .15s ease}
.rel:hover{border-color:#3C4862}
.rel .ava{width:42px;height:42px;border-radius:12px;font-size:.95rem}
.rel>span:last-child{display:grid;min-width:0}
.rel b{font-size:.98rem;line-height:1.35;overflow-wrap:anywhere}
.rel small{font-size:.8125rem;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.back{max-width:760px;margin:28px auto 0;display:flex;justify-content:center}
.back .btn{border-radius:999px;padding:10px 22px}
.detail-foot{margin-top:clamp(48px,7vw,80px)}
.detail-foot .foot{padding-top:18px}
.org-link{font-size:.84rem;color:var(--muted);border-top:1px dashed var(--line);padding-top:12px}
.org-link span{font-size:.8125rem}
/* 団体ページ: お金のカードと区別するため、色の帯やボタンのない落ち着いた行で並べる */
.orgs{max-width:820px;margin-inline:auto}
.orgs-head{padding-block:24px 8px;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.nb{white-space:nowrap}
.orgs-head h1{font-family:var(--f-body);font-weight:700;font-size:clamp(1.5rem,4.6vw,2.2rem);line-height:1.4}
.orgs-intro{color:var(--muted);max-width:44em}
.org-toc{display:flex;flex-wrap:wrap;gap:6px}
.org-toc a{font-size:.8125rem;color:var(--ink);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:2px 14px;min-height:44px;display:inline-flex;align-items:center;background:var(--surface)}
.org-toc a:hover{border-color:var(--accent);color:var(--accent)}
.org-group{padding-top:clamp(32px,5vw,48px)}
.org-group h2{font-size:1.25rem;display:flex;align-items:center;gap:10px;padding-bottom:8px;border-bottom:2px solid var(--ink)}
.org-group h2 .dot{font-size:.85rem;color:var(--muted);font-weight:400}
.org-list{list-style:none;margin:0;padding:0}
.org{padding:16px 2px;border-bottom:1px solid var(--line);display:grid;gap:6px;scroll-margin-top:calc(var(--bar-h,56px) + 16px)}
.org:target{background:color-mix(in srgb,var(--accent) 8%,transparent);border-radius:8px;padding-inline:10px}
.org-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
.org-name{font-weight:700;font-size:1.02rem;text-underline-offset:3px;overflow-wrap:anywhere;display:inline-block;min-width:44px;padding-block:10px;margin-block:-10px}
.org-name::after{content:"↗";font-size:.8em;margin-inline-start:4px;opacity:.7}
.org-meta{font-size:.8125rem;color:var(--muted)}
.org p{font-size:.9rem;line-height:1.8;color:var(--ink)}
.org-svc{justify-self:start;font-size:.8125rem;font-weight:700;color:var(--pos);text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px;margin-block:-6px}
/* オープンソースのページ: 団体ページと同じ行に、言語・ライセンス・スター・最終コミットを小さく添える */
.oss-repo{font-size:.8125rem;color:var(--muted);overflow-wrap:anywhere}
.oss-badge{font-size:.8125rem;font-weight:700;line-height:1.5;padding:0 8px;border-radius:999px;border:1px solid currentColor;color:var(--muted);white-space:nowrap}
.oss-badge.archived{color:var(--accent)}
.oss-badge.acc-open{color:var(--pos)}
.oss-badge.acc-registration{color:var(--amber)}
.oss-badge.acc-restricted{color:var(--stamp)}
.data-intro{font-size:.9rem;margin-top:12px}
.data-inc{font-size:.8125rem;color:var(--muted);font-weight:700}
.oss-facts{margin:0;display:flex;flex-wrap:wrap;gap:2px 16px;font-size:.8125rem;color:var(--muted)}
.oss-facts div{display:flex;gap:6px;align-items:baseline;min-width:0}
.oss-facts dt{font-size:.8125rem}
.oss-facts dd{margin:0;color:var(--ink);overflow-wrap:anywhere}
.oss-links{display:flex;flex-wrap:wrap;gap:4px 16px}
.oss-note{font-size:.8125rem;color:var(--muted)}
.oss-note a{display:inline-flex;align-items:center;min-height:44px}
.foot a{color:inherit;text-underline-offset:3px}
.vmain{max-width:1080px;margin-inline:auto}
.vsec{padding-top:28px}
.vidx{list-style:none;margin:20px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px}
.vcard{display:grid;gap:8px;height:100%;padding:16px 18px;border-radius:14px;border:1px solid var(--line);background:var(--surface);color:var(--ink);text-decoration:none;transition:border-color .15s ease}
.vcard:hover{border-color:var(--accent)}
.vcard-h{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 12px}
.vcard-h b{font-size:1.05rem;color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.vcard-n{font-size:.85rem;color:var(--muted)}
.vcard-g{font-size:.9rem;line-height:1.7;color:var(--ink)}
.vcard-g span{display:block;font-size:.8125rem;font-weight:700;color:var(--muted)}
.vidx-note{margin-top:28px;max-width:760px}
.vsec h2{font-size:1.15rem;display:flex;align-items:center;gap:10px;margin-bottom:14px}
.vsec h2 .dot{font-size:.85rem;color:var(--muted);font-weight:400}
.verify-line{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:.82rem}
.verify-line b{font-size:.8125rem;color:var(--muted);margin-inline-end:4px}
.verify-line a,.verify-line span{padding:2px 12px;min-height:44px;display:inline-flex;align-items:center;border-radius:999px;border:1px solid var(--line);text-decoration:none;color:var(--ink);background:var(--surface)}
.verify-line a:hover{border-color:var(--accent);color:var(--accent)}
.vother{margin-top:28px}
/* エッセイの幅は文字数で決める（--cpl × 本文の文字の大きさ）。日本語・中国語は1行およそ44字、それ以外はおよそ72字（字の幅が違うので言語ごとに --cpl で合わせる）。
   本文は 17px（スマホ）〜18px（PC）を rem で書くので、ブラウザの文字の大きさの設定に合わせて幅も広がる */
.essay{--fs:clamp(1.0625rem,.95rem + .4vw,1.125rem);--cpl:35;--lh:1.7;--measure:calc(var(--cpl) * var(--fs));--bleed:clamp(0px,(100vw - 32px - var(--measure)) / 2,(900px - var(--measure)) / 2);max-width:var(--measure);margin-inline:auto}
html[lang="ja"] .essay{--cpl:44;--lh:1.9}
html[lang="zh-Hans"] .essay{--cpl:39;--lh:1.9}
html[lang="hi"] .essay{--cpl:43;--lh:1.75}
html[lang="ar"] .essay{--cpl:32;--lh:1.75}
.es-main{min-width:0}
.essay .orgs-head h1{text-wrap:balance}
html[lang="ja"] .essay .orgs-head h1,html[lang="zh-Hans"] .essay .orgs-head h1{word-break:auto-phrase}
.byline{font-size:.84rem;color:var(--muted)}
.es-read{white-space:nowrap}
.essay-body{display:grid;grid-template-columns:minmax(0,1fr);gap:1em;margin-top:12px;font-size:var(--fs);line-height:var(--lh)}
.essay-body p{font-size:1em;line-height:var(--lh)}
/* 節の切れ目をはっきり: 見出しの上は本文のおよそ2.5字ぶん、下は狭く */
.essay-body h2,.essay-body h3{font-family:var(--f-body);font-weight:700;font-size:1.25em;line-height:1.45;margin:1.2em 0 -.3em;scroll-margin-top:calc(var(--bar-h,56px) + 20px)}
.essay-body h3{font-size:1.1em;margin-top:.9em}
.essay-body>h2:first-child{margin-top:0}
.essay-body .op{padding-inline-start:14px;border-inline-start:3px solid var(--gold)}
/* 表と地図は本文より広く（最大 900px、中央）。画面からはみ出さない */
.essay-body>.es-wide{margin-inline:calc(-1 * var(--bleed))}
.essay-body>.wmap.es-wide{margin-block:.5em 0}
/* 研究ごとの「仕事への影響」の図（w）: 行は研究、3つの列は向き。真ん中の列（変化なし）だけ薄く塗る */
.wk{margin:.5em 0 0;padding:14px 14px 6px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.wk-h{font-weight:700;font-size:.9375rem;line-height:1.5;margin-bottom:8px}
.wk table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.875rem;line-height:1.45}
.wk .wk-c{width:17%}
.wk thead th{font-size:.75rem;line-height:1.3;color:var(--muted);font-weight:700;text-align:center;vertical-align:bottom;padding:0 4px 8px}
.wk tbody th{text-align:start;font-weight:400;padding:9px 10px 9px 0;border-top:1px solid var(--line)}
[dir="rtl"] .wk tbody th{padding:9px 0 9px 10px}
.wk-name{display:block;font-weight:700}
.wk-sub,.wk-note{display:block;font-size:.8125rem}
.wk-sub{color:var(--muted)}
.wk thead td{border:0;padding:0}
.es-t-scroll thead th{min-width:3.5em}
.wk td{text-align:center;vertical-align:middle;border-top:1px solid var(--line);padding:6px 2px}
.wk td:nth-child(3),.wk thead th:nth-child(3){background:color-mix(in srgb,var(--ink) 5%,transparent)}
.wk-d{display:inline-block;width:14px;height:14px;border-radius:50%;background:var(--accent);vertical-align:middle}
.wk-n{display:inline-grid;place-items:center;min-width:28px;height:28px;padding:0 6px;border-radius:14px;background:var(--accent);color:var(--paper);font-weight:700;font-variant-numeric:tabular-nums}
@media (min-width:640px){.wk{padding:16px 18px 8px}.wk .wk-c{width:16%}.wk-sub,.wk-note{display:inline}.wk-sub::after{content:" · ";color:var(--muted)}}
.es-tw{display:grid;gap:6px;min-width:0}
.essay-table{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.essay-table table{width:100%;border-collapse:separate;border-spacing:0;font-size:.9rem;line-height:1.6;font-variant-numeric:tabular-nums}
.essay-table th,.essay-table td{padding:10px 12px;text-align:start;vertical-align:top;border-bottom:1px solid var(--line);overflow-wrap:break-word}
.essay-table thead th{font-size:.8125rem;color:var(--muted);font-weight:700}
.essay-table tbody th{font-weight:700}
.essay-table tbody tr:last-child>*{border-bottom:0}
.essay-table .es-num{white-space:nowrap}
/* 2〜3列の表は折り返して収める。4列以上は列の数ぶんの幅を取り、狭い画面では横にスクロール */
.es-t-scroll table{min-width:calc(var(--cols,4) * 8.5em)}
.es-t-scroll:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
/* 端の影: 右（ar は左）にまだ続きがあるあいだだけ見える（background-attachment: local の覆いが末尾で影を隠す）。JS なしでも動く */
.es-t-scroll{background:linear-gradient(to left,var(--surface) 40%,transparent) right center/36px 100% no-repeat local,radial-gradient(farthest-side at 100% 50%,color-mix(in srgb,var(--ink) 22%,transparent),transparent) right center/14px 100% no-repeat scroll,var(--surface)}
[dir="rtl"] .es-t-scroll{background:linear-gradient(to right,var(--surface) 40%,transparent) left center/36px 100% no-repeat local,radial-gradient(farthest-side at 0 50%,color-mix(in srgb,var(--ink) 22%,transparent),transparent) left center/14px 100% no-repeat scroll,var(--surface)}
/* 1列目（行の見出し）は横に動かしても残す。動かしたあとは境目に影 */
.es-t-scroll th:first-child{position:sticky;inset-inline-start:0;z-index:1;background:var(--surface);border-inline-end:1px solid var(--line);width:7.5em;min-width:7.5em}
.es-tw.is-moved .es-t-scroll th:first-child{box-shadow:6px 0 8px -6px color-mix(in srgb,var(--ink) 30%,transparent)}
[dir="rtl"] .es-tw.is-moved .es-t-scroll th:first-child{box-shadow:-6px 0 8px -6px color-mix(in srgb,var(--ink) 30%,transparent)}
/* 「横にスクロールできます」: 表がはみ出しているときだけ（ESSAY_TABLE_JS が is-over を付ける） */
.es-t-hint{display:none;justify-content:flex-end;align-items:center;gap:6px;margin:0;font-size:.8125rem;line-height:1.4;color:var(--muted)}
.es-tw.is-over .es-t-hint{display:flex}
@media (max-width:600px){.essay-table th,.essay-table td{padding:9px 10px}.es-t-fit table{font-size:.875rem}}
.es-kind{display:inline-block;font-size:.75rem;font-weight:700;letter-spacing:0;text-transform:none;padding:1px 9px;border-radius:999px;border:1px solid color-mix(in srgb,var(--gold) 60%,var(--line));background:color-mix(in srgb,var(--gold) 14%,transparent);color:var(--ink);margin-inline-start:8px;vertical-align:.1em}
.org-head .es-kind{margin-inline-start:0}
.es-opnote{margin-top:6px;font-size:.84rem;color:var(--muted);border-inline-start:3px solid color-mix(in srgb,var(--gold) 60%,transparent);padding-inline-start:8px}
.op-tag{display:inline-block;font-size:.8125rem;font-weight:700;letter-spacing:0;padding:0 8px;border-radius:999px;background:color-mix(in srgb,var(--gold) 22%,transparent);color:var(--ink);margin-inline-end:8px;vertical-align:.1em}
/* 脚注の番号: 見た目は小さいまま、余白で押せる範囲を 24px 以上に（行の高さは変えない） */
.fnref{line-height:0}
.fnref a{display:inline-block;min-width:24px;min-height:24px;padding:4px 5px;margin:-6px -5px;line-height:16px;text-align:center;text-decoration:none;font-weight:700;border-radius:6px}
.fnref a:hover{background:var(--accent-soft)}
/* 目次: スマホ・タブレットは本文の上で開け閉めする（見出しが4つ以上のとき）。1200px 以上は横に固定 */
.es-toc-m{margin-top:14px;border:1px solid var(--line);border-radius:12px;background:var(--surface);font-size:.9rem}
.es-toc-m summary{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;cursor:pointer;font-weight:700;list-style:none}
.es-toc-m summary::-webkit-details-marker{display:none}
.es-toc-m summary::after{content:"";width:6px;height:6px;margin-inline-start:auto;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg);transition:transform .2s ease}
.es-toc-m[open] summary::after{transform:translateY(1px) rotate(-135deg)}
.es-toc-m ol,.es-toc ol{margin:0;padding:0 16px 12px;padding-inline-start:2.2em;display:grid;gap:2px;line-height:1.5}
.es-toc-m a,.es-toc a{display:block;padding:6px 0;color:var(--ink);text-decoration:none}
.es-toc-m a:hover,.es-toc a:hover{color:var(--accent)}
.es-toc{display:none}
/* 記事の終わり: 数字で確かめる（世界地図の小さな画像つき）と関連エッセイのカード */
.es-calc{margin-top:28px;display:grid;grid-template-columns:minmax(0,11rem) minmax(0,1fr);gap:16px;align-items:center;padding:16px;border-radius:14px;border:1px solid var(--line);border-inline-start:3px solid var(--accent);background:var(--surface)}
.es-calc-map{display:grid;gap:6px;font-size:.8125rem;font-weight:700;text-decoration:none}
.es-calc-map img,.es-card img{display:block;width:100%;height:auto;aspect-ratio:40/21;object-fit:cover;border-radius:8px;border:1px solid var(--line);background:var(--paper)}
.es-calc-map:hover img,.es-card:hover img{border-color:var(--accent)}
.es-calc-t h2{font-family:var(--f-body);font-weight:700;font-size:1.05rem;margin-bottom:6px}
.es-calc-t p{font-weight:700;line-height:1.9}
.es-rel{margin-top:28px;padding:0}
.es-rel h2{font-family:var(--f-body);font-weight:700;font-size:1.05rem;margin-bottom:10px}
.es-rel ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.es-card{display:grid;grid-template-columns:minmax(0,9rem) minmax(0,1fr);gap:14px;align-items:start;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--ink);text-decoration:none;transition:border-color .15s ease}
.es-card:hover{border-color:var(--accent)}
.es-card-t{display:grid;gap:4px;min-width:0}
.es-card-t b{color:var(--accent);line-height:1.5;text-decoration:underline;text-underline-offset:3px}
.es-card-t span{font-size:.84rem;line-height:1.65;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media (max-width:520px){.es-calc{grid-template-columns:1fr}.es-calc-map{max-width:15rem}.es-card{grid-template-columns:minmax(0,6.5rem) minmax(0,1fr);gap:12px;padding:10px}.es-card-t span{-webkit-line-clamp:3}}
.es-back{max-width:none}
/* 1200px 以上: 記事を真ん中に置いたまま、横の余白に目次を固定する（ar は左右が入れ替わる）。ページの幅 1080px より広く使う */
@media (min-width:1200px){
.essay.has-toc{--toc:12rem;--side:calc((min(100vw - 32px, 1320px) - var(--measure)) / 2);--bleed:clamp(0px,var(--side) - var(--toc) - 32px,(900px - var(--measure)) / 2);max-width:none;width:min(100vw - 32px,1320px);margin-inline:calc((100% - min(100vw - 32px, 1320px)) / 2);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,var(--measure)) minmax(0,1fr);align-items:start}
.essay.has-toc>.es-main,.essay.has-toc>.es-back{grid-column:2}
.essay.has-toc .es-toc-m{display:none}
.es-toc{display:block;grid-column:3;grid-row:1;justify-self:end;width:min(var(--toc),100%);position:sticky;top:calc(var(--bar-h,56px) + 28px);max-height:calc(100vh - var(--bar-h,56px) - 56px);overflow-y:auto;margin-top:24px;font-size:.84rem}
.es-toc-h{font-weight:700;font-size:.8125rem;color:var(--muted);padding-inline-start:12px;margin-bottom:6px}
.es-toc ol{padding:0;list-style:none;gap:0}
.es-toc a{padding:6px 12px;border-inline-start:2px solid var(--line);color:var(--muted)}
.es-toc a[aria-current]{color:var(--ink);border-inline-start-color:var(--gold);font-weight:700}
}
.fn{margin-top:32px;padding-top:16px;border-top:1px solid var(--line)}
.fn h2{font-size:1rem;margin-bottom:8px}
.fn ol{margin:0;padding-inline-start:22px;display:grid;gap:14px;font-size:.84rem;line-height:1.7;overflow-wrap:anywhere}
.fn ol a:not(.fnback){padding-block:15px}
.tl-card dd a,.grave dd a{padding:15px 6px;margin-inline:-6px}
.fnback{text-decoration:none;margin-inline-start:4px;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;margin-block:-12px}
.fn ol a{overflow-wrap:anywhere}
.related{margin-top:24px;padding:12px 16px;border-radius:12px;border:1px solid var(--line);background:var(--surface);font-weight:700}
.tl{list-style:none;margin:16px 0 0;padding:0;position:relative}
.tl::before{content:"";position:absolute;top:6px;bottom:6px;inset-inline-start:7px;width:2px;background:var(--line)}
.tl-item{position:relative;padding-inline-start:30px;padding-bottom:22px}
.tl-item::before{content:"";position:absolute;inset-inline-start:0;top:4px;width:16px;height:16px;border-radius:50%;background:var(--surface);border:3px solid var(--accent)}
.tl-crypto::before{border-color:#7C5CFF}.tl-gov::before{border-color:#2F7BEA}.tl-ngo::before{border-color:#1FB57A}.tl-private::before{border-color:#F08A24}
.tl-when{font-size:1rem;color:var(--accent);margin-bottom:6px}
.tl-card{padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--surface);display:grid;gap:6px}
.tl-type{justify-self:start;font-size:.8125rem;font-weight:700;padding:1px 9px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.tl-card h2{font-family:var(--f-body);font-weight:700;font-size:1.08rem;overflow-wrap:anywhere}
.tl-place{font-size:.8125rem;color:var(--muted)}
.tl-card dl{margin:4px 0 0;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:.86rem;line-height:1.7}
.tl-card dt{color:var(--muted);font-size:.8125rem;padding-top:.15em;white-space:nowrap}
.tl-card dd{margin:0;min-width:0;overflow-wrap:anywhere}
.tl-links{font-size:.8125rem}.tl-links span{color:var(--muted)}
.tl-more{margin-top:24px;font-size:.92rem}
.bn-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font-size:.8125rem;color:var(--muted)}
.bn-meta time{color:var(--accent)}
.bn-h{font-family:var(--f-body);font-weight:700;font-size:1.05rem;line-height:1.55;overflow-wrap:anywhere}
.bn-week>.oss-note{margin-top:8px}
.tl-more a,.tl-links a,.related a{display:inline-block;padding-block:11px;margin-block:-11px}
@media (max-width:520px){.tl-card dl{grid-template-columns:1fr}.tl-card dt{padding-top:6px}}
.shr{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:28px;padding-top:20px;border-top:1px solid var(--line)}
.shr-h{flex-basis:100%;font-weight:700;font-size:.95rem}
.shr .btn{gap:8px;border-radius:999px;padding:10px 20px;min-height:44px}
.shr-x{background:var(--cta);color:var(--cta-ink);transition:background-color .15s ease}
.shr-x:hover{background:var(--cta-hover)}
.shr-o{background:transparent;color:var(--ink);border:1px solid #4A5672!important;transition:border-color .15s ease}
.shr-o:hover{border-color:var(--muted)!important}
.orgs-head .shr{margin-top:16px;padding-top:0;border-top:0}
.shr-top{gap:8px}.shr-top .btn{min-height:40px;padding:6px 14px;font-size:.84rem}
.shr-mini{display:flex;flex-wrap:wrap;gap:4px 8px;margin-top:4px;font-size:.8125rem}
.shr-mini a,.shr-mini button{font:inherit;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);text-decoration:none;cursor:pointer;transition:color .15s ease,border-color .15s ease}
.shr-mini a:hover,.shr-mini button:hover{color:var(--ink);border-color:#4A5672}
.graves{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:14px}
.grave{display:flex;gap:14px;align-items:flex-start;padding:18px;border:1px solid var(--line);border-radius:16px;background:color-mix(in srgb,var(--surface) 70%,transparent)}
.tomb{flex:none;color:var(--muted);margin-top:2px}
.grave-body{min-width:0;display:grid;gap:8px}
.grave h2{font-family:var(--f-body);font-weight:700;font-size:1.08rem;overflow-wrap:anywhere}
.grave dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:.88rem;line-height:1.7}
.grave dt{color:var(--muted);font-size:.8125rem;padding-top:.15em;white-space:nowrap}
.grave dd{margin:0;min-width:0;overflow-wrap:anywhere}
@media (max-width:520px){.grave dl{grid-template-columns:1fr}.grave dt{padding-top:6px}}
/* バッジのページ: 見本は明るい背景と暗い背景の両方に置く。コードの箱は中で折り返し、ページは横にスクロールさせない */
.bdg-prev{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px;margin-top:4px}
.bdg-tile{margin:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--surface);display:grid;min-width:0}
.bdg-show{display:grid;grid-template-columns:1fr 1fr}
.bdg-show span{display:grid;place-items:center;padding:16px 10px;min-width:0}
.bdg-show .on-l{background:#FFFFFF}.bdg-show .on-d{background:#0D1117}
.bdg-show img{max-width:100%;height:auto}
.bdg-tile figcaption{padding:10px 12px;display:grid;gap:2px;font-size:.8125rem;min-width:0}
.bdg-tile figcaption a{font-size:.8125rem;overflow-wrap:anywhere}
.bdg-note{font-size:.84rem;color:var(--muted);max-width:44em}
.bdg-name{font-weight:700;font-size:1.02rem;text-underline-offset:3px;overflow-wrap:anywhere;display:inline-block;min-width:44px;padding-block:10px;margin-block:-10px}
.snip{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:start;min-width:0}
.snip-k{grid-column:1/-1;font-size:.8125rem;font-weight:700;letter-spacing:.02em;color:var(--muted)}
.snip pre{margin:0;min-width:0;max-height:9em;overflow:auto;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:color-mix(in srgb,var(--paper) 60%,var(--surface));color:var(--ink);font:.8125rem/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-all;text-align:left;user-select:all;-webkit-user-select:all}
.snip .btn{font-size:.8125rem;padding:6px 12px}
.bdg-tile figcaption a{display:inline-block;padding-block:10px;margin-block:-10px}
/* 完全ガイド（/guides/{id}/）: エッセイより少し広め。向き・不向き、できる・できないは2列（狭い画面では1列） */
.guide{max-width:46rem;margin-inline:auto}
.guide article{display:grid;gap:8px}
.guide p{font-size:1rem;line-height:1.9}
.g-sum{display:grid;gap:12px;margin-top:8px}
.g-sec{padding-top:28px;display:grid;gap:12px;scroll-margin-top:calc(var(--bar-h,56px) + 12px)}
.g-sec>h2,.g-fit h2{font-family:var(--f-body);font-weight:700;font-size:1.25rem}
.g-fit{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}
.g-fit>div{padding:14px 16px;border-radius:14px;border:1px solid var(--line);background:var(--surface);display:grid;gap:8px;align-content:start}
.g-fit h2,.g-fit h3{font-family:var(--f-body);font-weight:700;font-size:1rem}
.g-yes{border-color:color-mix(in srgb,var(--pos) 40%,var(--line))!important}.g-yes h2,.g-yes h3{color:var(--pos)}
.g-no{border-color:color-mix(in srgb,var(--amber) 40%,var(--line))!important}.g-no h2,.g-no h3{color:var(--amber)}
.g-list{margin:0;padding:0;list-style:none;display:grid;gap:8px;font-size:.94rem;line-height:1.75}
.g-list li{position:relative;padding-inline-start:20px;overflow-wrap:anywhere}
.g-list li::before{content:"";position:absolute;inset-inline-start:3px;top:.8em;width:8px;height:2px;border-radius:2px;background:var(--muted)}
.g-can li::before,.g-cannot li::before{width:auto;height:auto;background:none;top:0;font-weight:700}
.g-can li::before{content:"✓";color:var(--pos)}
.g-cannot li::before{content:"✗";color:var(--amber)}
.g-warn{padding:18px 20px}
.g-warn .g-list li::before{background:var(--stamp)}
.g-glance{margin:0;display:grid;border:1px solid var(--line);border-radius:14px;background:var(--surface);overflow:hidden}
.g-glance div{display:grid;grid-template-columns:minmax(7.5em,30%) 1fr;gap:4px 14px;padding:10px 16px;border-top:1px solid var(--line)}
.g-glance div:first-child{border-top:0}
.g-glance dt{font-size:.8125rem;font-weight:700;color:var(--muted);padding-top:.2em}
.g-glance dd{margin:0;font-size:.94rem;line-height:1.7;min-width:0;overflow-wrap:anywhere}
@media (max-width:520px){.g-glance div{grid-template-columns:1fr}}
.g-toc{margin-top:20px}
.g-steps{margin:0;padding:0;list-style:none;counter-reset:st;display:grid;gap:10px}
.g-steps li{counter-increment:st;position:relative;padding:12px 14px;padding-inline-start:52px;border:1px solid var(--line);border-radius:12px;background:var(--surface);font-size:.94rem;line-height:1.75;overflow-wrap:anywhere}
.g-steps li::before{content:counter(st);position:absolute;inset-inline-start:14px;top:12px;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);font-family:var(--f-dot);font-size:.95rem}
.g-tl{margin-top:4px}
.g-tl .tl-item{padding-bottom:16px}
.g-tl .tl-when{font-weight:700;font-size:.95rem;margin-bottom:2px}
.g-tl p{font-size:.94rem;line-height:1.75}
.guide .faq p{color:var(--ink);font-size:.94rem;line-height:1.85}
#g-start .slip{display:flex;flex-wrap:wrap;gap:8px}
.g-more a,.g-link a,.g-log a{display:inline-flex;align-items:center;min-height:44px;font-weight:700;text-underline-offset:3px}
.g-log{margin:0;padding-inline-start:20px;display:grid;gap:6px;font-size:.9rem;line-height:1.7}
.g-log time{color:var(--muted);margin-inline-end:6px}
.g-link-top{padding:4px 14px;border-radius:12px;border:1px dashed color-mix(in srgb,var(--gold) 55%,var(--line));background:color-mix(in srgb,var(--gold) 6%,transparent)}
.g-link-top a{color:var(--gold)}
.g-rel{margin-top:12px}
.guide .fnref{font-size:.8125rem}
/* タダ飯診断 */
.qz{max-width:40rem;margin-inline:auto}
.qz-box{margin-top:16px;padding:20px;border-radius:18px;border:1px solid color-mix(in srgb,var(--gold) 35%,var(--line));background:var(--surface);display:none;gap:16px}
.qz-box.on{display:grid}
.qz-bar{height:6px;border-radius:999px;background:var(--line);overflow:hidden}
.qz-bar i{display:block;height:100%;width:0;background:var(--cta);transition:width .25s ease}
.qz-q{border:0;margin:0;padding:0;min-width:0}
.qz-q legend{padding:0;display:grid;gap:6px;margin-bottom:14px}
.qz-n{font-size:.8125rem;color:var(--muted)}
.qz-t{font-family:var(--f-display);font-size:clamp(1.3rem,4.6vw,1.7rem);line-height:1.35}
html[lang="zh-Hans"] .qz-t,html[lang="hi"] .qz-t,html[lang="ar"] .qz-t{font-weight:700}
.qz-a{display:grid;gap:10px}
.qz-a .btn{min-height:56px;justify-content:flex-start;text-align:start;white-space:normal;font-size:1rem;border-radius:12px;border-color:var(--line);padding:12px 16px;transition:border-color .15s ease}
.qz-a .btn:hover,.qz-a .btn:focus-visible{border-color:var(--muted)}
.qz-back{justify-self:start;font:inherit;font-size:.9rem;color:var(--muted);background:none;border:0;min-height:44px;padding:0 4px;cursor:pointer}
.qz-types a{gap:8px}
.qz-types a[aria-current]{border-color:var(--gold);color:var(--gold)}
.qz-types .dot{font-size:.8125rem;color:var(--muted)}
.qz-res{margin-top:16px;padding:clamp(22px,5vw,40px);border-radius:20px;border:1px solid color-mix(in srgb,var(--gold) 40%,var(--line));background:var(--surface);display:grid;gap:10px;text-align:center;justify-items:center}
.qz-you{font-size:.95rem;color:var(--muted)}
.qz-res h1{font-size:clamp(2rem,8vw,3.2rem);line-height:1.2;color:var(--gold)}
.qz-desc{max-width:34em;font-size:1rem;line-height:1.9}
.qz-acts{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:6px}
.qz-x{min-height:52px;padding-inline:28px;font-size:1.05rem;background:var(--cta)!important;color:var(--cta-ink)!important;transition:background-color .15s ease}
.qz-x:hover{background:var(--cta-hover)!important}
.qz-acts .btn{gap:8px}
.qz-acts .shr-o{min-height:52px;padding-inline:22px;border-radius:999px}
.shr-ch .sc{gap:8px;border-radius:999px;min-height:44px;padding:8px 16px;background:transparent;color:var(--ink);border:1px solid #4A5672;transition:border-color .15s ease,background-color .15s ease}
.shr-ch .sc:hover{border-color:var(--muted)}
.shr-ch .sc-1,.shr-ch .shr-nat{background:var(--cta);color:var(--cta-ink);border-color:transparent;padding-inline:22px}
.shr-ch .sc-1:hover,.shr-ch .shr-nat:hover{background:var(--cta-hover);border-color:transparent}
.shr-ch.nat .sc-1{background:transparent;color:var(--ink);border-color:#4A5672;padding-inline:16px}
.shr-ch .sic,.shr-ch .xicon{flex:none}
.qz-acts.shr-ch .sc-1,.qz-acts.shr-ch .shr-nat{min-height:52px;font-size:1.05rem;padding-inline:28px}
.qz-acts.shr-ch.nat .sc-1{min-height:44px;font-size:.9rem;padding-inline:16px}
@media (max-width:520px){.shr-ch .sc-1,.shr-ch .shr-nat{flex-basis:100%}.shr-ch.nat .sc-1{flex-basis:auto}.shr-ch .sc{white-space:normal;text-align:center}}
.qz-retry{margin-top:4px}
.shr-ch .sc-short,.shr-ch.nat .sc-1 .sc-long{display:none}.shr-ch.nat .sc-1 .sc-short{display:inline}
.qz-friend{margin-top:14px;padding:12px 16px;border-radius:12px;border:1px solid color-mix(in srgb,var(--gold) 40%,var(--line));background:var(--surface);font-size:.95rem;line-height:1.7}
.qz-friend b{color:var(--gold)}
.qz-note{font-size:.84rem;color:var(--muted);margin-bottom:12px}
.vsec .g-link-top{margin-bottom:12px}
/* BI計算機 */
.cx{max-width:44rem;margin-inline:auto}
.cx-form{display:grid;gap:20px;margin-top:16px;padding:clamp(16px,4vw,24px);border-radius:18px;border:1px solid var(--line);background:var(--surface)}
.cx-f{border:0;margin:0;padding:0;min-width:0}
.cx-f legend{padding:0;margin-bottom:10px;font-weight:700;font-size:1rem}
.cx-chips{display:flex;flex-wrap:wrap;gap:8px}
.cx-chip{position:relative;display:inline-flex;max-width:100%}
.cx-chip input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.cx-chip span{display:inline-flex;align-items:center;min-height:44px;padding:8px 14px;border-radius:999px;border:1.5px solid var(--line);font-size:.92rem;font-weight:700;line-height:1.3;cursor:pointer;overflow-wrap:anywhere}
.cx-chip span:hover{border-color:var(--muted)}
.cx-chip input:checked+span{border-color:var(--gold);color:var(--gold);background:color-mix(in srgb,var(--gold) 12%,transparent)}
.cx-chip input:focus-visible+span{outline:2px solid var(--accent);outline-offset:2px}
.cx-own{display:grid;gap:6px;margin-top:12px;max-width:22rem}
.cx-own-l{font-size:.875rem;color:var(--muted)}
.cx-own-in{display:flex;align-items:center;gap:8px}
.cx-num{flex:1;min-width:0;min-height:44px;font:inherit;font-size:1rem;padding:8px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink)}
.cx-num:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
.cx-cur{font-size:.875rem;color:var(--muted);font-weight:700}
.cx-res{margin-top:16px;padding:clamp(20px,5vw,36px);border-radius:20px;border:1px solid color-mix(in srgb,var(--gold) 40%,var(--line));background:var(--surface);display:grid;gap:10px;min-width:0}
.cx-total{margin:0;font-weight:700;font-size:clamp(2rem,9vw,3.4rem);line-height:1.15;color:var(--gold);overflow-wrap:anywhere}
.cx-formula{margin:0;color:var(--muted);font-size:.9rem;line-height:1.7}
.cx-cmph{font-size:1.05rem;margin-top:10px}
.cx-rows{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.cx-row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:.92rem;line-height:1.5}
.cx-row small{font-size:.8125rem;color:var(--muted)}
.cx-row b{font-size:1.2rem;white-space:nowrap;color:var(--ink)}
.cx-bar{display:block;height:8px;border-radius:999px;background:var(--line);overflow:hidden;margin-top:6px}
.cx-bar i{display:block;height:100%;background:var(--cta);border-radius:999px}
.cx .qz-acts{justify-content:flex-start}
.cx-copy{min-height:52px;padding-inline:22px}
.cx-copied{margin:0;min-height:1.5em;font-size:.875rem;color:var(--muted)}
.cx-note p{font-size:.95rem;line-height:1.9;margin:0 0 10px}
.cx-src dl{margin:0;display:grid;gap:12px;font-size:.8125rem;line-height:1.7;color:var(--muted)}
.cx-src dt{font-weight:700;color:var(--ink)}
.cx-src dd{margin:0}
.cx-src dd+dd{margin-top:6px}
.cx-src a{display:inline-block;padding-block:12px;margin-block:-12px;color:var(--accent);overflow-wrap:anywhere}
.cx-sel{display:block;width:100%;max-width:24rem;min-height:44px;margin-top:12px;font:inherit;font-size:.95rem;font-weight:700;padding:8px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink)}
.cx-sel.on{border-color:var(--gold);color:var(--gold)}
.cx-sel:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cx-usd{margin:-4px 0 0;color:var(--muted);font-weight:700;font-size:.95rem}
.cx-cty,.cx-idx{margin:0;font-size:.92rem}
.cx-idx{margin-top:12px}
.cx-cty a,.cx-idx a{display:inline-block;padding-block:10px;margin-block:-10px;color:var(--accent);font-weight:700}
.cx-facts p{font-size:.95rem;line-height:1.9;margin:0 0 10px}
.cx-ans{margin:14px 0 0;padding:12px 16px;border-radius:12px;border:1px solid color-mix(in srgb,var(--gold) 40%,var(--line));border-inline-start:4px solid var(--gold);background:var(--surface);font-size:1rem;line-height:1.8;overflow-wrap:break-word}
.cx-ans strong{color:var(--gold)}
.cx-faq h3,.cx-rel h3{margin:14px 0 4px;font-size:1rem;line-height:1.5}
.cx-faq p{font-size:.95rem;line-height:1.9;margin:0 0 6px}
.cx-rel .cx-ess-l{margin-bottom:6px}
.cx-rel-p{margin-inline-start:6px;font-weight:400;color:var(--muted)}
.cx-near-l{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.cx-near-l a{display:inline-flex;align-items:center;min-height:40px;padding:6px 14px;border-radius:999px;border:1.5px solid var(--line);font-size:.875rem;font-weight:700;color:var(--ink);text-decoration:none}
.cx-near-l a:hover{border-color:var(--muted)}
.cx-emb-code{display:block;width:100%;min-height:96px;margin-top:12px;padding:10px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);font:.8125rem/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;resize:vertical;direction:ltr;text-align:left}
.cx-emb-act{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:10px}
.em-frame{display:block;width:100%;max-width:700px;height:640px;margin-top:12px;border:0;border-radius:14px}
.od-set{grid-template-columns:minmax(0,1fr)}.od-set h2{overflow-wrap:break-word;hyphens:auto}
.od-dl{display:flex;flex-wrap:wrap;gap:8px;margin:0}
.od-f{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:6px 14px;max-width:100%;font-size:.875rem;text-decoration:none;overflow-wrap:anywhere}
.od-k{font-weight:800;font-size:.75rem;padding:1px 6px;border-radius:6px;background:var(--surface);border:1px solid var(--line)}
.od-sz{color:var(--muted);font-size:.8125rem}
.od-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px 16px;margin:0}
.od-meta div{min-width:0}.od-meta dt{font-size:.8125rem;color:var(--muted)}.od-meta dd{margin:0;font-weight:700;overflow-wrap:anywhere}
.od-meta dd a{display:inline-flex;align-items:center;min-height:44px}
.od-fields summary{cursor:pointer;min-height:44px;display:flex;align-items:center;gap:6px;font-weight:700}
.od-fields p{font-size:.8125rem;line-height:1.9;overflow-wrap:anywhere;text-align:start}
.od-fields code{display:inline-block;padding:0 6px;border-radius:6px;background:var(--surface);border:1px solid var(--line);margin-block:2px}
.od-cl{display:block;font-weight:700;font-size:.875rem}.od-ct{min-height:72px;margin-top:6px}
.od-fl{margin:0;padding-inline-start:1.2em;line-height:1.7}.od-fl a{display:inline-flex;align-items:center;min-height:44px}.od-fl code{font-size:.8125rem;color:var(--muted);overflow-wrap:anywhere}
.ec-pv-l{font-size:.8125rem;color:var(--muted);margin-top:4px}
.emc-d{margin-top:8px}.emc-d summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700}.emc-d .ec-pv{margin-top:4px}
.ec-pv{display:block;width:100%;max-width:600px;border:0;border-radius:14px;color-scheme:normal}
.em-params{margin:0 0 10px;padding-inline-start:1.2em;font-size:.95rem;line-height:1.9}
.cx-note code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.85em;padding:1px 6px;border-radius:6px;border:1px solid var(--line);background:var(--paper);overflow-wrap:anywhere}
.cx-ess-l{margin:0;padding-inline-start:1.2em;display:grid;gap:2px}
.cx-ess-l a{display:inline-block;padding-block:8px;font-weight:700;overflow-wrap:anywhere}
.cx-wide{max-width:60rem}
.cx-q{display:block;max-width:24rem;margin-top:16px}
.cx-q input{width:100%}
.cx-tw{margin-top:14px;overflow-x:auto;border:1px solid var(--line);border-radius:14px;background:var(--surface)}
.cx-tbl{width:100%;border-collapse:collapse;font-size:.875rem;line-height:1.45}
.cx-tbl th,.cx-tbl td{padding:9px 12px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
.cx-tbl tbody tr:last-child>*{border-bottom:0}
.cx-tbl thead th{position:sticky;top:0;background:var(--surface);font-size:.8125rem;color:var(--muted);white-space:nowrap}
.cx-tbl thead button{font:inherit;font-weight:700;color:inherit;background:none;border:0;padding:6px 0;cursor:pointer;text-align:inherit}
.cx-tbl thead button::after{content:"";margin-inline-start:4px}
.cx-tbl th[aria-sort="ascending"] button::after{content:"↑"}
.cx-tbl th[aria-sort="descending"] button::after{content:"↓"}
.cx-tbl thead th[aria-sort] button{color:var(--ink)}
.cx-tbl .num{text-align:end;white-space:nowrap}
.cx-tbl tbody th{font-weight:700}
.cx-tbl tbody th a{color:var(--ink)}
.cx-tbl td b{color:var(--gold)}
@media (max-width:640px){.cx-reg,.cx-gdp{display:none}.cx-tbl th,.cx-tbl td{padding:8px}.cx-tbl .num{white-space:normal}}
.guide .contact-ref a{display:inline-block;padding-block:14px;margin-block:-14px}
.tl-f{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.tl-f button{font:inherit;font-size:.8125rem;color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:2px 14px;min-height:44px;display:inline-flex;align-items:center;gap:6px;background:var(--surface);cursor:pointer}
.tl-f button .dot{color:var(--muted)}
.tl-f button[aria-pressed="true"]{border-color:var(--accent);color:var(--accent);font-weight:700}
.tl-f a{font-size:.8125rem;display:inline-flex;align-items:center;min-height:44px;padding-inline:8px;font-weight:700}
.us-sum{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.875rem;color:var(--muted)}
.us-tbl tbody th a{display:inline-block;padding-block:6px;margin-block:-6px;overflow-wrap:anywhere}
.us-pl,.us-yr{display:block;font-weight:400;font-size:.8125rem;color:var(--muted);margin-top:2px}
.us-yr{display:none}
@media (max-width:640px){.us-st,.us-y{display:none}.us-yr{display:block}.us-tbl{font-size:.8125rem}.us-tbl thead th{white-space:normal}.us-tbl tbody th{min-width:8rem}.us-tbl th,.us-tbl td{padding:8px 6px}}
`;
const sName = (s, l) => (l === 'ja' ? s.name : s.nameEn || s.name);
// meta description 用に長さをそろえる（日本語・中国語は 80〜120 字、それ以外は 110〜160 字が目安）。
// 長すぎるときは、目安の下限より後ろに文の区切りがあればそこで切り、なければ途中で切って … を付ける
const DESC_RANGE = lang => (lang === 'ja' || lang === 'zh' || (PART[lang] && PART[lang].cjk) ? [80, 120] : [110, 160]);
function clip(str, lang) {
  const [min, n] = DESC_RANGE(lang);
  const a = [...str];
  if (a.length <= n) return str;
  const head = a.slice(0, n).join('');
  let cut = -1;
  for (const m of head.matchAll(/[。！？]|[.!?।؟](?=\s)/g)) if ([...head.slice(0, m.index + 1)].length >= min) cut = m.index + 1;
  return cut > 0 ? head.slice(0, cut) : a.slice(0, n - 1).join('').trimEnd() + '…';
}
// 一覧ページの meta description（T の *Desc）が目安から外れていたら警告する
const DESC_KEYS = ['metaDesc', 'orgsDesc', 'graveDesc', 'rankDesc', 'tlDesc', 'ossDesc', 'badgeDesc', 'shindanDesc', 'essaysDesc', 'biNewsDesc', 'hhDesc'];
const descOff = LANGS.flatMap(l => DESC_KEYS.filter(k => T[l][k]).map(k => { const n = [...T[l][k]].length, [lo, hi] = DESC_RANGE(l); return n < lo || n > hi ? `${l}.${k} (${n}, ${lo}-${hi})` : ''; }).filter(Boolean));
if (descOff.length) console.warn(`WARNING: meta description outside the length guideline: ${descOff.join(', ')}`);
for (const l of LANGS) if (!T[l].homeTitle) throw new Error(`missing ${l}.homeTitle`);
// 関連サービス: 同じカテゴリから最大4つ。3つに満たなければ同じ種類（継続/1回）→その他で埋める
function related(s) {
  const others = live.filter(x => x.id !== s.id);
  const out = others.filter(x => x.cat === s.cat).slice(0, 4);
  for (const x of [...others.filter(x => x.type === s.type), ...others]) {
    if (out.length >= 3) break;
    if (!out.includes(x)) out.push(x);
  }
  return out;
}
// ---- サービスページの title / description（検索向け）。「{名前} 安全・換金方法・紹介コード」のように調べる人が多いので、名前と意図を前に出す。
// 載せる言葉はページに出ている情報だけから決める: 換金は trust.cash（あり・条件つき → 換金方法 / 未確認 → 換金の可否 / なし → 仕組み）、
// 紹介はページにコード欄が出るなら「紹介コード」、紹介リンクだけなら「紹介リンク」、紹介制度がなければ書かない。年は最終確認の年
const SEO_CASH = s => { const c = (s.trust || {}).cash; return c === 'yes' || c === 'partial' ? 'how' : c === 'no' ? 'none' : 'can'; };
const SEO_REF = s => (s.code && (s.codeOnly || s.showCode) ? 'code' : s.ref ? 'link' : '');
const andList = (a, and) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a[a.length - 1]}`);
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const SVC_SEO = {
  ja: { q: n => `${n}は安全？`, list: a => a.join('・'), year: y => `（${y}年）`, how: '換金方法', can: '換金の可否', none: '仕組み', risk: 'リスク', code: '紹介コード', link: '紹介リンク',
    cash: { yes: '換金できる。', partial: '条件つきで換金できる。', no: '換金はできない。', unknown: '換金できるかは未確認。' }, verify: v => `認証方法：${v}。`, noVerify: '認証なし。' },
  en: { q: n => `Is ${n} legit? `, list: a => cap(andList(a, 'and')), year: y => ` (${y})`, how: 'how to cash out', can: 'cash-out', none: 'how it works', risk: 'risks', code: 'referral code', link: 'referral link',
    cash: { yes: 'Can be cashed out.', partial: 'Cash-out possible with conditions.', no: 'Cannot be cashed out.', unknown: 'Cash-out not yet verified.' }, verify: v => `Verification: ${v}.`, noVerify: 'No verification.' },
  zh: { q: n => `${n}靠谱吗？`, list: a => a.join('、'), year: y => `（${y}）`, how: '怎么提现', can: '能否提现', none: '玩法', risk: '风险', code: '邀请码', link: '邀请链接',
    cash: { yes: '可以提现。', partial: '有条件可以提现。', no: '无法提现。', unknown: '能否提现尚未确认。' }, verify: v => `验证方式：${v}。`, noVerify: '无需验证。' },
  hi: { q: n => `${n} असली या फ़र्ज़ी? `, list: a => andList(a, 'और'), year: y => ` (${y})`, how: 'पैसे कैसे निकालें', can: 'पैसे निकलते हैं या नहीं', none: 'यह कैसे काम करता है', risk: 'जोखिम', code: 'रेफ़रल कोड', link: 'रेफ़रल लिंक',
    cash: { yes: 'पैसे निकाले जा सकते हैं।', partial: 'शर्तों के साथ पैसे निकाले जा सकते हैं।', no: 'पैसे नहीं निकाले जा सकते।', unknown: 'पैसे निकलते हैं या नहीं, अभी पुष्टि नहीं हुई।' }, verify: v => `वेरिफ़िकेशन: ${v}।`, noVerify: 'कोई वेरिफ़िकेशन नहीं।' },
  es: { q: n => `¿${n} es seguro? `, list: a => cap(andList(a, 'y')), year: y => ` (${y})`, how: 'cómo retirar', can: 'retiros', none: 'cómo funciona', risk: 'riesgos', code: 'código de referido', link: 'enlace de referido',
    cash: { yes: 'Se puede retirar a dinero.', partial: 'Se puede retirar con condiciones.', no: 'No se puede retirar a dinero.', unknown: 'El retiro aún no está verificado.' }, verify: v => `Verificación: ${v}.`, noVerify: 'Sin verificación.' },
  de: { q: n => `Ist ${n} seriös? `, list: a => andList(a, 'und'), year: y => ` (${y})`, how: 'Auszahlung', can: 'Auszahlung', none: 'Funktionsweise', risk: 'Risiken', code: 'Empfehlungscode', link: 'Empfehlungslink',
    cash: { yes: 'Auszahlbar.', partial: 'Auszahlung mit Bedingungen.', no: 'Nicht auszahlbar.', unknown: 'Auszahlung noch nicht geprüft.' }, verify: v => `Verifizierung: ${v}.`, noVerify: 'Keine Verifizierung.' },
  ar: { q: n => `هل ${n} موثوق؟ `, list: a => a[0] + a.slice(1).map(x => ` و${x}`).join(''), year: y => ` (${y})`, how: 'طريقة السحب', can: 'إمكانية السحب', none: 'طريقة العمل', risk: 'المخاطر', code: 'كود الإحالة', link: 'رابط الإحالة',
    cash: { yes: 'يمكن صرفه نقدًا.', partial: 'يمكن صرفه نقدًا بشروط.', no: 'لا يمكن صرفه نقدًا.', unknown: 'لم نتحقق بعد من إمكانية صرفه نقدًا.' }, verify: v => `طريقة التحقق: ${v}.`, noVerify: 'دون تحقق.' },
};
const TITLE_MAX = lang => (lang === 'ja' || lang === 'zh' ? 32 : 60);
const shortName = n => n.replace(/\s*(?:（[^）]*）|\([^)]*\))$/, '');
const isoName = (n, lang) => (RTL.has(lang) ? `\u2066${n}\u2069` : n);
const SEO_LOG = [];
function svcSeoTitle(s, lang) {
  const S = SVC_SEO[lang], full = sName(s, lang), y = s.checked.slice(0, 4), rf = SEO_REF(s);
  const make = (n, risk, year) => S.q(isoName(n, lang)) + S.list([S[SEO_CASH(s)], ...(risk ? [S.risk] : []), ...(rf ? [S[rf]] : [])]) + (year ? S.year(y) : '');
  // 長さの目安: 日本語・中国語は全角1・半角0.55で32まで、ほかは字数（結合文字を除く）で60まで。長ければ 年 → 名前の括弧 → リスク の順に落とす
  const len = t => { const c = [...t.replace(/[\u2066-\u2069]/g, '')]; return lang === 'ja' || lang === 'zh' ? c.reduce((n, ch) => n + (ch.codePointAt(0) < 0x2000 ? 0.55 : 1), 0) : c.filter(ch => !/\p{M}/u.test(ch)).length; };
  const sn = shortName(full);
  const tries = [[full, 1, 1], [full, 1, 0], [sn, 1, 1], [sn, 1, 0], [full, 0, 1], [sn, 0, 1], [sn, 0, 0]];
  const pick = tries.map(([n, r, yr]) => make(n, r, yr)).find(t => len(t) <= TITLE_MAX(lang)) || make(shortName(full), 0, 0);
  // いちばん短い形でも目安を少し超えるだけ（長い名前）は許し、15% を超えたら警告する
  if (len(pick) > TITLE_MAX(lang) * 1.15) SEO_LOG.push(`${lang}/${s.id} (${Math.round(len(pick))})`);
  return pick;
}
function svcSeoDesc(s, lang) {
  const S = SVC_SEO[lang], d = s[lang] || s.en, name = isoName(sName(s, lang), lang);
  const cjk = lang === 'ja' || lang === 'zh', sep = cjk ? '：' : ': ', end = cjk ? '。' : lang === 'hi' ? '। ' : '. ', sp = cjk ? '' : ' ';
  const req = (s.verify || []).filter(v => !v.optional);
  const ver = !req.length ? '' : req.every(v => v.method === 'none') ? S.noVerify : S.verify(req.filter(v => v.method !== 'none').map(v => VERIFY[v.method].name[lang]).join(cjk ? '・' : ', '));
  const cash = S.cash[(s.trust || {}).cash] || S.cash.unknown;
  const warn = d.warning || d.caution || '';
  const first = warn ? warn.split(/(?<=[。．])|(?<=[.!?।؟])\s/u)[0].trim().replace(/[。．.।]$/u, '') : '';
  const out = [`${name}${sep}${d.gain}${end.trim()}`, ver, cash, first && `${first}${end.trim()}`].filter(Boolean).join(sp);
  // 目安の下限より短ければ、「〜とは」の説明（note）を後ろに足してから切る
  return clip([...out].length < DESC_RANGE(lang)[0] ? `${out}${sp}${d.note.replace(/[。.।]?$/u, end.trim())}` : out, lang);
}
function servicePage(s, lang) {
  const L = T[lang];
  const d = s[lang] || s.en;
  const name = sName(s, lang);
  const rtl = RTL.has(lang);
  const sep = lang === 'ja' || lang === 'zh' ? '：' : ': ';
  const end = lang === 'ja' || lang === 'zh' ? '。' : '. ';
  const title = `${svcSeoTitle(s, lang)} | ${L.title}`;
  const desc = svcSeoDesc(s, lang);
  const url = svcAbs(lang, s);
  const home = urlPath(lang);
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name, item: url },
    ],
  };
  const rel = related(s).map(x => `<a class="rel" data-cat="${x.cat}" href="${svcPath(lang, x)}">${ava(x, sName(x, lang))}<span><span class="cat">${esc(CATS[lang][x.cat])}</span><b>${nameHtml(sName(x, lang))}</b><small>${esc((x[lang] || x.en).gain)}</small></span></a>`).join('');
  const org = ORGS.find(o => o.svc === s.id);
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${home}#list">${esc(L.listH)}</a></li><li aria-current="page">${esc(name)}</li></ol></nav>
<main>
<article class="svc detail" id="svc-${s.id}" data-cat="${s.cat}" data-type="${s.type}">
<div class="svc-top">${ava(s, name)}<div class="svc-id"><span class="cat">${esc(CATS[lang][s.cat])}</span><h1>${nameHtml(name)}</h1>${tags(s, L, lang)}</div></div>
${d.warning ? `<div class="warn svc-warn" id="warn" role="note"><p class="warn-h">${esc(L.svcWarnH)}</p><p>${esc(d.warning)}</p>${d.caution ? `<p class="warn-more"><b>${esc(L.cautionP.trim())}</b> ${esc(d.caution)}</p>` : ''}</div>` : ''}
<div class="sum">
<h2>${esc(L.hGain)}</h2>
<p class="gain">${esc(d.gain)}</p>
${meta(s, lang)}
${slip(s, L)}
</div>
${guideLink(lang, guideOf(s), 'g-link g-link-top')}
<h2>${esc(L.hAbout.replace('{name}', name))}</h2>
<p class="body">${esc(d.note)}</p>
<h2>${esc(L.hNeed)}</h2>
<p class="body">${esc(d.need)}</p>
${d.caution && !d.warning ? cautionBox(s, lang, d.caution) : ''}
${contactLine(s, lang)}
${checkedLine(s, lang)}
${(s.verify || []).length ? `<p class="verify-line"><b>${esc(L.verifyLabel)}</b>${s.verify.map(v => { const nm = esc(VERIFY[v.method].name[lang]) + (v.optional ? (lang === 'ja' || lang === 'zh' ? `（${esc(L.verifyOpt)}）` : ` (${esc(L.verifyOpt)})`) : ''); return verifyPages.includes(v.method) ? `<a href="${verifyPath(lang, v.method)}" dir="auto">${nm}</a>` : `<span dir="auto">${nm}</span>`; }).join('')}</p>` : ''}
<div class="slip slip-end">${cta(s, L)}</div>
${relatedLinks(lang, essayList(s.essays))}${org ? `<p class="org-link">${esc(L.orgsRelated)}: <a href="${orgPath(lang)}#org-${org.id}">${esc(org.name)}</a> <span>(${esc(L.orgsTitle)})</span></p>` : ''}
</article>
<section id="related">
  <div class="sec-head"><h2>${esc(L.hRelated)}</h2></div>
  <div class="rel-grid">${rel}</div>
</section>
<p class="back"><a class="btn line" href="${home}#list">${rtl ? '→' : '←'} ${esc(L.backList)}</a></p>
</main>`;
  const script = copyScript(L);
  return shell(lang, { title, desc, hrefFor: l => svcAbs(l, s), pathFor: l => svcPath(l, s), ld, ogType: 'article', body, script, pr: true, image: ogImage(`svc/${lang}/${s.id}.jpg`) });
}
function copyScript(L) {
  const i18n = { copied: L.copied, selected: L.selected };
  return `<script>
(function(){
  var I18N=${JSON.stringify(i18n)},toast=document.getElementById('toast'),timer;
  function say(m){toast.textContent=m;toast.hidden=false;clearTimeout(timer);timer=setTimeout(function(){toast.hidden=true},1800)}
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-code]'); if(!b) return;
    var code=b.getAttribute('data-code'),span=b.previousElementSibling.querySelector('.dot');
    function fallback(){var r=document.createRange();r.selectNodeContents(span);var sel=getSelection();sel.removeAllRanges();sel.addRange(r);say(I18N.selected)}
    try{navigator.clipboard.writeText(code).then(function(){say(I18N.copied)},fallback)}catch(err){fallback()}
  });
})();
</script>`;
}

// 個別ページ・団体ページで共通の外枠（head、上のバー、フッター）
// 一部対応の言語のページの仕上げ: その言語にないページへのリンクを英語のページに向けて印を付ける。JSON-LD・link の絶対 URL も同じ
function partFix(lang, html) {
  const P = PART[lang], pre = urlPath(lang), mark = ` (${esc(P.inEn)})`;
  const to = href => { const [, p, rest] = href.match(/^([^?#]*)(.*)$/); if (P.paths.has(p)) return null; return p === pre ? P.home + rest : (p.startsWith(pre) ? '/' + p.slice(pre.length) : p) + rest; };
  return html
    .replace(/<a\b([^>]*?) href="(\/[^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, (m, a, href, b, inner) => {
      if (/hreflang=/.test(a + b)) return m;
      const t = to(href);
      if (t === null) return m;
      if (t.startsWith(P.home)) return `<a${a} href="${t}"${b}>${inner}</a>`;
      const at = inner.indexOf('</b>');
      return `<a${a} href="${t}" hreflang="en"${b}>${at < 0 ? inner + mark : inner.slice(0, at) + mark + inner.slice(at)}</a>`;
    })
    .replace(new RegExp(`"${SITE_URL}(${pre}[^"]*)"`, 'g'), (m, p) => { const t = to(p); return t === null ? m : `"${SITE_URL}${t}"`; });
}
function shell(lang, { title, desc, hrefFor, pathFor, ld, ogType, body, script = '', pr = false, image = `${SITE_URL}/og/${lang}.png`, extraHead = '', noindex = false, langs = langsOf(pathFor) }) {
  const L = T[lang];
  const rtl = RTL.has(lang);
  const home = urlPath(lang);
  const url = hrefFor(lang);
  const alts = langs.map(l => `<link rel="alternate" hreflang="${LANG_TAG[l]}" href="${hrefFor(l)}">`).join('\n');
  const html = `<!doctype html>
<html lang="${LANG_TAG[lang]}"${rtl ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${noindex ? 'noindex, follow' : 'max-image-preview:large'}">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="${esc(L.title)} RSS" href="${feedAbs(lang)}">
${extraHead}${ICONS}
${alts}
${langs.includes(DEFAULT_LANG) ? `<link rel="alternate" hreflang="x-default" href="${hrefFor(DEFAULT_LANG)}">` : `<link rel="alternate" hreflang="x-default" href="${url}">`}
<meta property="og:site_name" content="${esc(L.brandPlain)}">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${OG_LOCALE[lang]}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@FreeLunchLab">
<meta name="twitter:image" content="${image}">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<!--@fonts@-->
<style>${CSS}${DETAIL_CSS}</style>
</head>
<body>
<div class="bar">
  <div class="bar-in">
    <a class="brand" href="${home}"><bdi dir="ltr">${L.brand}</bdi>${L.brandSub ? `<small dir="auto">${esc(L.brandSub)}</small>` : ''}</a>
    ${navMenu(lang, pathFor(lang))}
    ${langMenu(lang, pathFor, langs)}${MENU_JS}
  </div>
</div>
<div class="wrap">
${pr ? `<p class="pr"><b>PR</b><span>${L.pr}</span></p>\n` : ''}${body}
</div>
<footer class="foot-band detail-foot"><div class="wrap foot"><span>${esc(L.foot)}</span><a class="xlink" href="https://x.com/FreeLunchLab" target="_blank" rel="me noopener" aria-label="X: @FreeLunchLab"><svg class="xicon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg><span dir="ltr">@FreeLunchLab</span></a><a class="xlink" href="https://github.com/eltociear/free-lunch-lab" target="_blank" rel="me noopener" aria-label="GitHub: ${esc(L.ghLabel)}"><svg class="xicon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg><span>${esc(L.ghLabel)}</span></a><a class="xlink" href="${feedPath(lang)}" aria-label="${esc(L.rssLabel)}"><svg class="xicon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M2 2.5A11.5 11.5 0 0 1 13.5 14h-2A9.5 9.5 0 0 0 2 4.5zm0 4A7.5 7.5 0 0 1 9.5 14h-2A5.5 5.5 0 0 0 2 8.5zM3.5 11a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg><span>RSS</span></a>${PART[lang] ? PART[lang].foot.map(([href, t]) => `<a href="${href}">${esc(t)}</a>`).join('') : `<a href="${essaysPath(lang)}">${esc(L.essaysTitle)}</a><a href="${biNewsPath(lang)}">${esc(L.biNewsTitle)}</a><a href="${qzPath(lang)}">${esc(L.shindanTitle)}</a><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a><a href="${calcIdxPath(lang)}">${esc(cfill(L.footCountries, { n: CALC_WORLD.length }))}</a><a href="${badgePath(lang)}">${esc(L.badgeTitle)}</a><a href="${dataPath(lang)}">${esc(L.odTitle)}</a><a href="${aboutPath(lang)}">${esc(L.abNav)}</a>`}<span class="dot">${esc(L.brandPlain)}</span></div></footer>
<div class="toast" id="toast" role="status" hidden></div>
${script}
</body>
</html>
`;
  return PART[lang] ? partFix(lang, html) : html;
}

// ---- UBIの団体・プロジェクト（/organizations/）。お金がもらえるサービスではないので、紹介ボタンや sponsored は付けない
function orgsPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const title = `${L.orgsTitle} | ${L.title}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.orgsTitle, item: orgAbs(lang) },
    ],
  };
  const groups = ORG_GROUPS.map(g => {
    const items = ORGS.filter(o => o.group === g.id).map(o => {
      const svc = o.svc && live.find(x => x.id === o.svc);
      const meta = [o.region && ORG_REGIONS[o.region][lang], o.year && `${L.orgsFounded} ${o.year}`].filter(Boolean).map(esc).join(' · ');
      return `<li class="org" id="org-${o.id}"><div class="org-head"><a class="org-name" href="${esc(o.url)}" target="_blank" rel="noopener" dir="auto">${esc(o.name)}</a>${meta ? `<span class="org-meta">${meta}</span>` : ''}</div>
<p>${esc(o.desc[lang] || o.desc.en)}</p>${svc ? `<a class="org-svc" href="${svcPath(lang, svc)}">${esc(L.orgsOnSite)}: ${esc(sName(svc, lang))}</a>` : ''}</li>`;
    }).join('\n');
    return `<section class="org-group" id="g-${g.id}"><h2>${esc(g.name[lang])}<span class="dot">${ORGS.filter(o => o.group === g.id).length}</span></h2><ul class="org-list">${items}</ul></section>`;
  }).join('\n');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.orgsTitle)}</li></ol></nav>
<main class="orgs">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebOrgs)}</p><h1>${esc(L.orgsH1)}</h1><p class="orgs-intro">${esc(L.orgsIntro)}</p>
<nav class="org-toc" aria-label="${esc(L.navLabel)}">${ORG_GROUPS.map(g => `<a href="#g-${g.id}">${esc(g.name[lang])}</a>`).join('')}</nav></header>
${groups}
<p class="tl-more"><a href="${tlPath(lang)}">${esc(L.tlLink)} →</a></p>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title, desc: L.orgsDesc, hrefFor: orgAbs, pathFor: orgPath, ld, ogType: 'website', body });
}

// 読了時間: 日本語・中国語は1分500字、それ以外（ラテン文字・デーヴァナーガリー・アラビア文字）は1分220語。表も数える（地図は数えない）
const CJK_LANGS = new Set(['ja', 'zh']);
function essayMinutes(e, lang) {
  const text = (e.blocks[lang] || e.blocks.en).filter(([k]) => k !== 'm' && k !== 'w' && k !== 'k').map(([, t]) => t).join('\n')
    .replace(ESSAY_LINK, '$1').replace(/\[\d+\]/g, '').replace(/ \| /g, ' ').replace(/[⁦-⁩]/g, '');
  const n = CJK_LANGS.has(lang) ? text.replace(/\s+/g, '').length / 500 : text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length / 220;
  return Math.max(1, Math.round(n));
}
const essayReadLabel = (lang, n) => cfill(T[lang].essayRead, { n, min: n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتان' : n <= 10 ? 'دقائق' : 'دقيقة' });
// 関連エッセイのカードと「数字で確かめる」の地図に使う小さな画像（OG 画像 1200x630 を 360x189 に縮めたもの）。
// ページにはいったん印（@@thumb:…@@）を入れ、og.js のあとで src/og/thumb/ に作って URL にする
const thumbImg = (rel, cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="@@thumb:${rel}@@" width="360" height="189" loading="lazy" decoding="async" alt="">`;

// ---- エッセイ（/essays/{id}/）。[n] は脚注、o は「意見」の段落
// 幅は文字数で決める（日本語・中国語は1行およそ44字、それ以外はおよそ72字）。文字の大きさを変えると幅も一緒に変わる。
// 1200px 以上では h2 から作った目次を横に固定し、読んでいる節に印を付ける（JS がなくても目次のリンクは使える）
function essayPage(e, lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const ttl = e.title[lang] || e.title.en;
  const desc = e.desc[lang] || e.desc.en;
  const url = essayAbs(lang, e);
  const rtl = RTL.has(lang);
  const fn = t => esc(t).replace(ESSAY_LINK, (_, txt, href) => `<a href="${href.endsWith('.json') ? href : urlPath(lang) + href.slice(1)}">${txt}</a>`).replace(/\[(\d+)\]/g, (_, n) => `<sup class="fnref"><a href="#fn-${n}" id="ref-${n}">${n}</a></sup>`);
  // 「意見」の札は、見出しごとの最初の意見の段落にだけ付ける（毎段落だとうるさいので）
  let tagged = false, wideTables = false;
  const toc = [];
  const blocks = (e.blocks[lang] || e.blocks.en).map(([k, t]) => {
    if (k === 'h') { tagged = false; toc.push(t); return `<h2 id="s${toc.length}">${esc(t)}</h2>`; }
    // t は表: 行は改行、セルは " | " で区切り、1行目が見出し。2〜3列の表は折り返して画面に収める。
    // 4列以上は狭い画面で横にスクロールする: 1列目（行の見出し）は固定、端に影、はみ出したときだけ「横にスクロールできます」（ESSAY_TABLE_JS）
    if (k === 't') { const [head, ...rows] = t.split('\n').map(r => r.split(' | ')); const wide = head.length >= 4; if (wide) wideTables = true; return `<div class="es-tw es-wide${wide ? ' es-tw-x' : ''}">${wide ? `<p class="es-t-hint" aria-hidden="true">${esc(L.essayTableHint)} <span>${rtl ? '←' : '→'}</span></p>` : ''}<div class="essay-table ${wide ? 'es-t-scroll' : 'es-t-fit'}"${wide ? ` tabindex="0" style="--cols:${head.length}"` : ''}><table><thead><tr>${head.map(c => `<th scope="col">${fn(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? (essayNum(c) ? `<td class="es-num">${rtl && !/[\u2066-\u2069]/.test(c) ? `\u2066${fn(c)}\u2069` : fn(c)}</td>` : `<td>${fn(c)}</td>`) : `<th scope="row">${fn(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div></div>`; }
    // m は世界地図（/calc/map/ と同じ図と凡例、地図のページへのリンク）
    if (k === 'm') return mapFigure(lang, { link: true }).replace('<figure class="wmap"', '<figure class="wmap es-wide"');
    if (k === 'w') return workChart(t, fn);
    // k は「わが家のBI計算機」への箱（/calc/household/?s=hh-essay）
    if (k === 'k') return hhBox(lang, /^[a-z0-9-]+$/.test(t) ? t : 'hh-essay');
    if (k !== 'o') return `<p>${fn(t)}</p>`;
    const tag = tagged ? '' : `<span class="op-tag">${esc(L.essayOpinion)}</span>`;
    tagged = true;
    return `<p class="op">${tag}${fn(t)}</p>`;
  }).join('\n');
  const tocList = toc.map((t, i) => `<li><a href="#s${i + 1}">${esc(t)}</a></li>`).join('');
  const tocSide = toc.length >= 2 ? `<aside class="es-toc"><nav aria-labelledby="es-toc-h"><p class="es-toc-h" id="es-toc-h">${esc(L.essayToc)}</p><ol>${tocList}</ol></nav></aside>` : '';
  const tocTop = toc.length >= 4 ? `<details class="es-toc-m"><summary>${esc(L.essayToc)}</summary><ol>${tocList}</ol></details>` : '';
  const mins = essayMinutes(e, lang);
  const sources = e.sources.map(s => `<li id="fn-${s.n}"><a href="${esc(s.url)}" target="_blank" rel="noopener" dir="auto">${esc(s.label)}</a>${s.url2 ? ` · <a href="${esc(s.url2)}" target="_blank" rel="noopener" dir="ltr">${esc(new URL(s.url2).hostname.replace(/^www\./, ''))}</a>` : ''} <a class="fnback" href="#ref-${s.n}" aria-label="↩">↩</a></li>`).join('');
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.essaysTitle, item: essaysAbs(lang) },
      { '@type': 'ListItem', position: 3, name: ttl, item: url } ] },
    { '@context': 'https://schema.org', '@type': e.kind === 'opinion' ? 'OpinionNewsArticle' : 'Article', headline: ttl, description: desc, inLanguage: LANG_TAG[lang], datePublished: e.date, dateModified: e.updated || e.date,
      author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) },
      mainEntityOfPage: url, image: ogImage(`essay/${lang}/${e.id}.jpg`), timeRequired: `PT${mins}M` },
  ];
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${essaysPath(lang)}">${esc(L.essaysTitle)}</a></li><li aria-current="page">${esc(ttl)}</li></ol></nav>
<main class="essay${tocSide ? ' has-toc' : ''}">
<article class="es-main">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebEssay)}${opKind(lang, e)}</p><h1>${h1Html(ttl, lang)}</h1><p class="byline">${esc(L.essayBy)} · <time datetime="${e.date}">${esc(L.essayPublished)} ${esc(longDate(e.date, lang))}</time>${e.updated ? ` · <time datetime="${e.updated}">${esc(L.essayUpdated)} ${esc(longDate(e.updated, lang))}</time>` : ''} · <span class="es-read">${esc(essayReadLabel(lang, mins))}</span></p>${e.kind === 'opinion' ? `<p class="es-opnote">${esc(L.essayOpNote)}</p>` : ''}
${shareRow(lang, ttl, url, { compact: true, mk: k => `${url}?s=${k}` })}</header>
${tocTop}<div class="essay-body">${blocks}</div>
${channelShare(lang, ttl, k => `${url}?s=${k}`, { primary: L.calcShareX, tag: T[lang].calcTag, label: L.essayShare, id: 'share' })}
${essayDataLinks(lang, e)}
${readNext(lang, essayNext(e), 'essay')}
${GUIDES.filter(g => g.essay === e.id).map(g => guideLink(lang, g, 'related g-rel')).join('')}
${qzCard(lang, 'essay-quiz')}
<section class="fn"><h2>${esc(L.essaySources)}</h2><ol>${sources}</ol></section>
</article>
${tocSide}<p class="back es-back"><a class="btn line" href="${essaysPath(lang)}">${rtl ? '→' : '←'} ${esc(L.essayBack)}</a></p>
</main>`;
  const hasMap = (e.blocks[lang] || e.blocks.en).some(([k]) => k === 'm');
  const hasBox = (e.blocks[lang] || e.blocks.en).some(([k]) => k === 'k');
  return shell(lang, { title: `${ttl} | ${L.title}`, desc: clip(desc, lang), hrefFor: l => essayAbs(l, e), pathFor: l => essayPath(l, e), ld, ogType: 'article', body, script: shareScript(L) + (hasMap ? mapScript(lang) : '') + (tocSide ? ESSAY_TOC_JS : '') + (wideTables ? ESSAY_TABLE_JS : ''), image: ogImage(`essay/${lang}/${e.id}.jpg`), extraHead: (hasMap ? MAP_CSS + '\n' : '') + (hasBox ? HH_BOX_CSS + '\n' : '') });
}
// w は研究ごとの「仕事への影響」の図: 1行目は図の題、2行目は3つの列（減った | はっきりした変化なし | 増えた）、3行目からは「研究 | 時期・場所 | 列 | 一言」。
// 列は -1・0・1（その列に点を1つ）か「減,なし,増」の件数（数字の点）。向きだけを示し、大きさは一言で書く（研究ごとに測る単位が違うので）。
// 表として組むので読み上げでも行と列がわかる。色はサイトの変数だけ（点は --accent 一色。良し悪しの色分けはしない）
function workChart(t, fn) {
  const [title, head, ...rows] = t.split('\n');
  const cols = head.split(' | ');
  if (cols.length !== 3) throw new Error('work chart: 3 columns expected');
  const cell = (pos, i) => {
    if (pos.includes(',')) { const n = Number(pos.split(',')[i]); return `<td>${n ? `<b class="wk-n">${n}</b>` : ''}</td>`; }
    if (!['-1', '0', '1'].includes(pos)) throw new Error(`work chart: bad column ${pos}`);
    return `<td>${Number(pos) === i - 1 ? `<i class="wk-d" aria-hidden="true"></i><span class="vh">${esc(cols[i])}</span>` : ''}</td>`;
  };
  const body = rows.map(r => { const [name, sub, pos, note] = r.split(' | '); if (note === undefined) throw new Error(`work chart row: ${r}`);
    return `<tr><th scope="row"><span class="wk-name">${fn(name)}</span><span class="wk-sub">${fn(sub)}</span><span class="wk-note">${fn(note)}</span></th>${[0, 1, 2].map(i => cell(pos, i)).join('')}</tr>`; }).join('');
  return `<figure class="wk es-wide"><figcaption class="wk-h">${fn(title)}</figcaption><table><colgroup><col><col class="wk-c"><col class="wk-c"><col class="wk-c"></colgroup><thead><tr><td></td>${cols.map(c => `<th scope="col">${fn(c)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></figure>`;
}
// 目次の印: 画面の上から3割あたりを通り過ぎた最後の h2 の節を「いま読んでいる節」にする（IntersectionObserver がなければ何もしない）
const ESSAY_TOC_JS = `<script>(function(){var t=document.querySelector('.es-toc');if(!t||!('IntersectionObserver' in window))return;var hs=[].slice.call(document.querySelectorAll('.essay-body h2[id]')),ls={},on=null;[].forEach.call(t.querySelectorAll('a'),function(a){ls[a.getAttribute('href').slice(1)]=a});
function pick(){var cur=null,y=innerHeight*.3;for(var i=0;i<hs.length;i++){if(hs[i].getBoundingClientRect().top<=y)cur=hs[i];else break}var a=cur&&ls[cur.id];if(a===on)return;if(on)on.removeAttribute('aria-current');on=a||null;if(on)on.setAttribute('aria-current','true')}
var io=new IntersectionObserver(pick,{rootMargin:'0px 0px -70% 0px'});hs.forEach(function(h){io.observe(h)});pick()})()</script>`;
// 表の数字だけのセル（1,000〜1,200 や 29.0% など）: 折り返さない。ar では LRI/PDI で囲んで範囲が逆さに並ばないようにする
const essayNum = c => /\d/.test(c) && /^[\d\s.,–\-~〜%+−$\u2066-\u2069]+$/.test(c);
// 横に広い表: はみ出しているときだけ es-tw に is-over（ヒントを出す）、少しでも動かしたら is-moved（固定した1列目に影）。JS がなくても端の影は CSS で出る
const ESSAY_TABLE_JS = `<script>(function(){var ws=[].slice.call(document.querySelectorAll('.es-tw-x'));if(!ws.length)return;function f(){ws.forEach(function(w){var s=w.lastElementChild;w.classList.toggle('is-over',s.scrollWidth>s.clientWidth+1)})}
ws.forEach(function(w){var s=w.lastElementChild;s.addEventListener('scroll',function(){w.classList.toggle('is-moved',Math.abs(s.scrollLeft)>2)},{passive:true})});f();addEventListener('resize',f);if(document.fonts)document.fonts.ready.then(f)})()</script>`;
function essaysIndex(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.essaysTitle, item: essaysAbs(lang) } ] };
  const items = ESSAYS.map(e => `<li class="org"><div class="org-head"><a class="org-name essay-link" href="${essayPath(lang, e)}">${esc(e.title[lang] || e.title.en)}</a>${opKind(lang, e)}<span class="org-meta"><time datetime="${e.date}">${esc(longDate(e.date, lang))}</time></span></div><p>${esc(e.desc[lang] || e.desc.en)}</p></li>`).join('');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.essaysTitle)}</li></ol></nav>
<main class="orgs"><header class="orgs-head"><p class="eyebrow">${esc(L.ebEssay)}</p><h1>${esc(L.essaysTitle)}</h1></header><ul class="org-list">${items}</ul>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p></main>`;
  return shell(lang, { title: `${L.essaysTitle} | ${L.title}`, desc: clip(T[lang].essaysDesc, lang), hrefFor: essaysAbs, pathFor: essaysPath, ld, ogType: 'website', body });
}

// ---- このサイトについて（/about/）。研究者・記者向けの入口: 運営者、編集方針、オープンデータと引用のしかた、表・計算機・フィード、エッセイ（データ・意見の印あり・論考）、訂正の記録。
// 紹介リンクやランキングは載せない。訂正の記録は CORRECTIONS（data.js）から
const aboutPath = l => `${urlPath(l)}about/`;
const aboutAbs = l => SITE_URL + aboutPath(l);
const GH_REPO = 'https://github.com/eltociear/free-lunch-lab';
const AB_KEYS = ['abNav', 'abMetaTitle', 'abDesc', 'abH1', 'abIntro', 'abWhoH', 'abWho', 'abRef', 'abPolicyH', 'abP1', 'abP2', 'abP3', 'abP4', 'abDataH', 'abData', 'abCite', 'abCiteTpl', 'abToolsH', 'abUs', 'abTl', 'abCalc', 'abHh', 'abEmbedL', 'abEmbed', 'abNews', 'abNewsRss', 'abEsH', 'abEsData', 'abEsDataP', 'abEsMixed', 'abEsMixedP', 'abFixH', 'abFixP', 'abFeed', 'abContactH', 'abContact', 'abLink'];
// hi は CJK と isolate の字なし、ar はラテン文字と数字を LRI/PDI の中だけに（{n} などの差し込みは除く）
const hiBad = s => /[　-鿿＀-￯⁦-⁩]/.test(s);
const arBad = s => /[A-Za-z0-9]/.test(String(s).replace(/\{\w+\}/g, '').replace(/⁦[^⁩]*⁩/g, ''));
const HOME_KEYS = ['hqLabel', 'hqHh', 'hqUs', 'homeEsDataTag', 'homeRes'];
for (const k of HOME_KEYS) { for (const l of LANGS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`); if (hiBad(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`); if (arBad(T.ar[k])) throw new Error(`ar.${k}: Latin letters or digits outside LRI/PDI`); }
for (const l of LANGS) for (const k of AB_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const k of AB_KEYS) { if (hiBad(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`); if (arBad(T.ar[k])) throw new Error(`ar.${k}: Latin letters or digits outside LRI/PDI`); }
CORRECTIONS.forEach((c, i) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(c.date || '')) throw new Error(`CORRECTIONS ${i}: bad date`);
  if (i && CORRECTIONS[i - 1].date < c.date) throw new Error(`CORRECTIONS ${c.date}: not newest first`);
  if (c.tl && !TIMELINE.some(t => t.id === c.tl)) throw new Error(`CORRECTIONS ${c.date}: unknown timeline id ${c.tl}`);
  for (const id of c.essays || []) if (!ESSAYS.some(e => e.id === id)) throw new Error(`CORRECTIONS ${c.date}: unknown essay ${id}`);
  for (const l of LANGS) if (!c[l]) throw new Error(`CORRECTIONS ${c.date}: missing ${l}`);
  if (hiBad(c.hi)) throw new Error(`CORRECTIONS ${c.date}: hi has CJK or isolate characters`);
  if (arBad(c.ar)) throw new Error(`CORRECTIONS ${c.date}: ar has Latin letters or digits outside LRI/PDI`);
});
const noIso = t => String(t).replace(/[\u2066-\u2069]/g, '');
const ABOUT_CSS = `<style>
.ab .g-sec>p{margin:0;line-height:1.85}
.ab a[dir="ltr"],.ab code{overflow-wrap:anywhere}
.ab-note{font-size:.92rem;color:var(--muted)}
.ab-list{margin:0;padding-inline-start:1.2em;display:grid;gap:10px;line-height:1.85}
.ab-cite{margin:0;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--paper);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.85rem;line-height:1.7;overflow-wrap:anywhere}
.ab-tools,.ab-fix{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.ab-tools li{padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.ab-tools p{margin:4px 0 0;font-size:.95rem;line-height:1.75}
.ab-tools .ab-t{font-weight:700}
.ab-tools .ab-more{display:inline-flex;align-items:center;min-height:44px;font-size:.92rem}
.ab-es h3{font-family:var(--f-body);font-weight:700;font-size:1.05rem;margin:10px 0 0}
.ab-es h3+p{margin:2px 0 0;font-size:.92rem;color:var(--muted)}
.ab-es ul{margin:6px 0 0;padding-inline-start:1.2em;line-height:1.7}
.ab-es li{padding:4px 0}
.ab-es time,.ab-fix time{color:var(--muted);font-size:.85rem;white-space:nowrap}
.ab-fix li{border-inline-start:3px solid var(--line);padding-inline-start:12px}
.ab-fix p{margin:2px 0 0;line-height:1.8}
.ab-fix .ab-on{font-size:.9rem}
</style>`;
function aboutPage(lang) {
  const L = T[lang], home = urlPath(lang), arrow = RTL.has(lang) ? '←' : '→';
  const link = (href, text, ltr = false) => `<a href="${href}"${ltr ? ' dir="ltr"' : ''}>${text}</a>`;
  const repo = link(GH_REPO, 'github.com/eltociear/free-lunch-lab', true);
  const issues = link(`${GH_REPO}/issues`, 'github.com/eltociear/free-lunch-lab/issues', true);
  const xl = link('https://x.com/FreeLunchLab', '@FreeLunchLab', true);
  const fill = (t, o) => cfill(esc(t), o);
  const lead = t => { const m = t.match(/^(.+?[.。।])\s*([\s\S]*)$/); return m ? `<b>${m[1]}</b> ${m[2]}` : t; };
  const evals = US_TL.filter(i => i.us.eval).length;
  const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const esList = list => `<ul>${list.slice().sort(byDate).map(e => `<li><a href="${essayPath(lang, e)}">${esc(e.title[lang] || e.title.en)}</a> <time datetime="${e.date}">${esc(longDate(e.date, lang))}</time></li>`).join('')}</ul>`;
  const groups = [
    [L.abEsData, L.abEsDataP, ESSAYS.filter(e => !e.kind && !essayHasOp(e))],
    [L.essayOpLabel, L.essayOpNote, ESSAYS.filter(e => e.kind === 'opinion')],
    [L.abEsMixed, cfill(L.abEsMixedP, { op: L.essayOpinion }), ESSAYS.filter(e => !e.kind && essayHasOp(e))],
  ].filter(g => g[2].length);
  const tools = [
    [usPath(lang), L.usCrumb, cfill(L.abUs, { n: US_TL.length, e: evals })],
    [tlPath(lang), L.tlTitle, cfill(L.abTl, { n: TIMELINE.length })],
    [calcPath(lang), L.calcTitle, cfill(L.abCalc, { n: CALC_WORLD.length }), [calcIdxPath(lang), cfill(L.calcIdxLink, { n: CALC_WORLD.length })]],
    [hhPath(lang), L.hhTitle, L.abHh],
    [aidPath(lang), L.aid.short, L.aid.h1],
    [wrpPath(lang), WRP[lang].short, WRP[lang].about],
    [jbPath(lang), JB[lang].short, JB[lang].about],
    [embedPath(lang), L.abEmbedL, L.abEmbed],
    [biNewsPath(lang), L.biNewsTitle, L.abNews, [biNewsFeedPath(lang), L.abNewsRss]],
  ];
  const tlName = id => TIMELINE.find(t => t.id === id).name;
  const fixes = CORRECTIONS.map(c => {
    const on = [c.us && link(usPath(lang), esc(L.usCrumb)), c.tl && `<a href="${tlPath(lang)}#tl-${c.tl}" dir="auto">${esc(tlName(c.tl))}</a>`, ...(c.essays || []).map(id => { const e = ESSAYS.find(x => x.id === id); return link(essayPath(lang, e), esc(e.title[lang] || e.title.en)); })].filter(Boolean);
    return `<li><time datetime="${c.date}">${esc(longDate(c.date, lang))}</time><p>${esc(c[lang])}</p><p class="ab-on">${on.join(' · ')}</p></li>`;
  }).join('');
  const usTitle = cfill(L.usH1, { n: US_TL.length });
  const year = ESSAYS.map(e => e.date).sort().pop().slice(0, 4);
  const cite = cfill(L.abCiteTpl, { year, title: usTitle, url: isoRtl(lang, usAbs(lang)) });
  const toc = [['who', L.abWhoH], ['policy', L.abPolicyH], ['data', L.abDataH], ['tools', L.abToolsH], ['essays', L.abEsH], ['corrections', L.abFixH], ['contact', L.abContactH]];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: noIso(L.abNav), item: aboutAbs(lang) } ] },
    { '@context': 'https://schema.org', '@type': 'AboutPage', name: noIso(L.abH1), description: noIso(L.abDesc), url: aboutAbs(lang), inLanguage: LANG_TAG[lang],
      isPartOf: { '@type': 'WebSite', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) },
      mainEntity: { '@type': 'Organization', name: 'Free Lunch Lab', alternateName: '不労所得研究所', url: abs(DEFAULT_LANG), sameAs: ['https://x.com/FreeLunchLab', GH_REPO],
        founder: { '@type': 'Person', name: 'Ikko Ashimine', sameAs: 'https://github.com/eltociear' }, publishingPrinciples: `${aboutAbs(DEFAULT_LANG)}#policy`, correctionsPolicy: `${aboutAbs(DEFAULT_LANG)}#corrections` } },
  ];
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.abNav)}</li></ol></nav>
<main class="cx ab">
<header class="orgs-head"><h1>${esc(L.abH1)}</h1><p class="orgs-intro">${esc(L.abIntro)}</p>
<nav class="org-toc" aria-label="${esc(L.essayToc)}">${toc.map(([id, t]) => `<a href="#${id}">${esc(t)}</a>`).join('')}</nav></header>
<section class="g-sec" id="who"><h2>${esc(L.abWhoH)}</h2><p>${fill(L.abWho, { repo })}</p><p class="ab-note">${esc(L.abRef)}</p></section>
<section class="g-sec" id="policy"><h2>${esc(L.abPolicyH)}</h2><ul class="ab-list">${[L.abP1, L.abP2, L.abP3, L.abP4].map(t => `<li>${lead(fill(t, { issues }))}</li>`).join('')}</ul></section>
<section class="g-sec" id="data"><h2>${esc(L.abDataH)}</h2><p>${esc(cfill(L.abData, { n: DATASETS.length, c: CALC_WORLD.length }))}</p><p>${esc(L.abCite)}</p><p class="ab-cite">${esc(cite)}</p><p><a class="btn line" href="${dataPath(lang)}">${esc(cfill(L.odLink, { n: DATASETS.length }))} ${arrow}</a></p></section>
<section class="g-sec" id="tools"><h2>${esc(L.abToolsH)}</h2><ul class="ab-tools">${tools.map(([href, t, d, more]) => `<li><a class="ab-t" href="${href}">${esc(t)}</a><p>${esc(d)}</p>${more ? `<a class="ab-more" href="${more[0]}">${esc(more[1])} ${arrow}</a>` : ''}</li>`).join('')}</ul></section>
<section class="g-sec ab-es" id="essays"><h2>${esc(L.abEsH)}</h2>${groups.map(([h, p, list]) => `<h3>${esc(h)} <span class="dot">${list.length}</span></h3><p>${esc(p)}</p>${esList(list)}`).join('')}</section>
<section class="g-sec" id="corrections"><h2>${esc(L.abFixH)}</h2><p>${fill(L.abFixP, { feed: link(feedPath(lang), esc(L.abFeed)) })}</p><ol class="ab-fix">${fixes}</ol></section>
<section class="g-sec" id="contact"><h2>${esc(L.abContactH)}</h2><p>${fill(L.abContact, { issues, x: xl })}</p></section>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title: `${L.abMetaTitle} | ${L.title}`, desc: clip(L.abDesc, lang), hrefFor: aboutAbs, pathFor: aboutPath, ld, ogType: 'website', body, extraHead: ABOUT_CSS + '\n' });
}

// ---- サービスの完全ガイド（/guides/{id}/）。あとから情報を足していく常設ページ。[n] は出典の番号
// 中身は GUIDES（data.js）だけで作る。最終更新日と更新履歴（log）を出すので、内容を足したら updated と log も足す
function guidePage(g, lang) {
  const L = T[lang];
  const G = g[lang];
  const H = G.h;
  const home = urlPath(lang);
  const s = live.find(x => x.id === g.svc);
  const url = guideAbs(lang, g);
  const seen = new Set();
  const fn = t => esc(t).replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const plain = t => String(t).replace(/\s*\[\d+\]/g, '').trim();
  const list = (items, cls = '') => `<ul class="g-list${cls ? ' ' + cls : ''}">${items.map(x => `<li>${fn(x)}</li>`).join('')}</ul>`;
  const sec = (id, h, inner) => `<section class="g-sec" id="${id}"><h2>${esc(h)}</h2>${inner}</section>`;
  const toc = [['g-how', H.how], ['g-rights', H.rights], ['g-dates', H.timeline], ['g-faq', H.faq], ['g-pros', H.pros], ['g-risks', H.risks], ['g-start', H.cta], ['g-log', H.log]];
  const essay = g.essay && ESSAYS.find(e => e.id === g.essay);
  const lastLog = g.log[0];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: sName(s, lang), item: svcAbs(lang, s) },
      { '@type': 'ListItem', position: 3, name: G.short, item: url } ] },
    { '@context': 'https://schema.org', '@type': 'Article', headline: G.title, description: G.desc, inLanguage: LANG_TAG[lang], datePublished: g.published, dateModified: g.updated,
      author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) },
      mainEntityOfPage: url, image: ogImage(`guide/${lang}/${g.id}.jpg`) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: G.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) },
  ];
  const sources = g.sources.map(x => `<li id="fn-${x.n}"><a href="${esc(x.url)}" target="_blank" rel="noopener" dir="auto">${esc(x.label)}</a> <a class="fnback" href="#ref-${x.n}" aria-label="↩">↩</a></li>`).join('');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${svcPath(lang, s)}">${esc(sName(s, lang))}</a></li><li aria-current="page">${esc(G.short)}</li></ol></nav>
<main class="guide" data-cat="${s.cat}">
<article>
<header class="orgs-head"><p class="eyebrow">${esc(L.guideEb)}</p><h1>${esc(G.title)}</h1><p class="byline">${esc(L.essayBy)} · <time datetime="${g.updated}">${esc(H.updated)} ${esc(longDate(g.updated, lang))}</time></p></header>
<section class="g-sum" id="g-summary" aria-label="${esc(H.summary)}">
${G.lead.map(p => `<p>${fn(p)}</p>`).join('\n')}
<div class="g-fit"><div class="g-yes"><h2>${esc(H.suits)}</h2>${list(G.suits)}</div><div class="g-no"><h2>${esc(H.notSuits)}</h2>${list(G.notSuits)}</div></div>
</section>
<section class="g-sec" id="g-glance"><h2>${esc(H.glance)}</h2><dl class="g-glance">${G.glance.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${fn(v)}</dd></div>`).join('')}</dl></section>
<nav class="org-toc g-toc" aria-label="${esc(H.toc)}">${toc.map(([id, h]) => `<a href="#${id}">${esc(h)}</a>`).join('')}</nav>
${sec('g-how', H.how, `<ol class="g-steps">${G.steps.map(x => `<li>${fn(x)}</li>`).join('')}</ol>${G.howAfter.map(p => `<p>${fn(p)}</p>`).join('')}`)}
${sec('g-rights', H.rights, `<div class="g-fit"><div class="g-yes"><h3>${esc(H.can)}</h3>${list(G.can, 'g-can')}</div><div class="g-no"><h3>${esc(H.cannot)}</h3>${list(G.cannot, 'g-cannot')}</div></div>${G.rightsNote.map(p => `<p>${fn(p)}</p>`).join('')}`)}
${sec('g-dates', H.timeline, `<ol class="tl g-tl">${G.timeline.map(([iso, when, t]) => `<li class="tl-item"><div class="tl-when"><time${/^\d{4}(-\d\d-\d\d)?$/.test(iso) ? ` datetime="${iso}"` : ''}>${esc(when)}</time></div><p>${fn(t)}</p></li>`).join('')}</ol>`)}
${sec('g-faq', H.faq, `<div class="faq">${G.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${fn(a)}</p></details>`).join('')}</div>`)}
${sec('g-pros', H.pros, list(G.pros, 'g-can'))}
${sec('g-risks', H.risks, `<div class="warn g-warn">${list(G.risks)}</div>`)}
<section class="g-sec sum" id="g-start"><h2>${esc(H.cta)}</h2><p>${esc(G.ctaText)}</p>${contactLine(s, lang)}<div class="slip">${cta(s, L, { lang })}</div><p class="g-more"><a href="${svcPath(lang, s)}">${esc(L.toPage)} ${RTL.has(lang) ? '←' : '→'}</a></p></section>
${essay ? relatedLinks(lang, [essay]) : ''}
${sec('g-log', H.log, `<ol class="g-log">${g.log.map(x => `<li><time datetime="${x.date}">${esc(longDate(x.date, lang))}</time> ${esc(x[lang] || x.en)}</li>`).join('')}</ol>`)}
<section class="fn"><h2>${esc(L.essaySources)}</h2><ol>${sources}</ol></section>
</article>
<p class="back"><a class="btn line" href="${svcPath(lang, s)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backSvc.replace('{name}', isoName(sName(s, lang), lang)))}</a></p>
</main>`;
  if (lastLog.date !== g.updated) throw new Error(`guide ${g.id}: the newest log entry must have the date of updated (${g.updated})`);
  return shell(lang, { title: `${G.title} | ${L.title}`, desc: clip(G.desc, lang), hrefFor: l => guideAbs(l, g), pathFor: l => guidePath(l, g), ld, ogType: 'article', body, script: copyScript(L), pr: true, image: ogImage(`guide/${lang}/${g.id}.jpg`) });
}

// ---- タダ飯診断（/shindan/）。質問はタップで1問ずつ（JS）。答えごとの点数を足し、いちばん高いタイプの結果ページへ移る
// 同点なら QUIZ.types の順で先のもの。回答はどこにも送らない。JS が無くてもタイプの一覧から結果ページを開ける
const qzChips = (lang, cur) => `<nav class="org-toc qz-types" aria-label="${esc(T[lang].shindanAll)}">${QUIZ.types.map(t => `<a href="${qzTypePath(lang, t)}"${t === cur ? ' aria-current="page"' : ''}>${esc(t.name[lang])}<span class="dot">${servicesFor(t, live).length}</span></a>`).join('')}</nav>`;
function quizPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const n = QUIZ.questions.length;
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.shindanTitle, item: qzAbs(lang) } ] };
  const qs = QUIZ.questions.map((q, i) => `<fieldset class="qz-q" data-i="${i}" hidden><legend><span class="qz-n">${esc(L.shindanQ.replace('{n}', i + 1).replace('{total}', n))}</span><span class="qz-t">${esc(q.q[lang])}</span></legend><div class="qz-a">${q.a.map(a => `<button class="btn line" type="button" data-s="${esc(JSON.stringify(a.s))}">${esc(a.t[lang])}</button>`).join('')}</div></fieldset>`).join('\n');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.shindanTitle)}</li></ol></nav>
<main class="qz">
<header class="orgs-head"><p class="eyebrow">${esc(L.shindanTitle)}</p><h1>${esc(L.shindanH1)}</h1><p class="orgs-intro">${esc(L.shindanIntro)}</p>
<p class="qz-friend" id="qzFriend" data-t="${esc(L.shindanFriend)}" hidden></p></header>
<form class="qz-box" id="qz" data-types="${esc(JSON.stringify(QUIZ.types.map(t => [t.id, qzTypePath(lang, t), t.name[lang]])))}" onsubmit="return false">
<div class="qz-bar" aria-hidden="true"><i id="qzBar"></i></div>
${qs}
<button class="qz-back" type="button" id="qzBack" hidden>${RTL.has(lang) ? '→' : '←'} ${esc(L.shindanBack)}</button>
</form>
<section class="g-sec"><h2>${esc(L.shindanAll)}</h2>${qzChips(lang)}</section>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  const script = `<script>
(function(){
  var f=document.getElementById('qz'),qs=f.querySelectorAll('.qz-q'),back=document.getElementById('qzBack'),bar=document.getElementById('qzBar'),types=JSON.parse(f.getAttribute('data-types')),picks=[],i=0;
  function show(){qs.forEach(function(q,k){q.hidden=k!==i});back.hidden=i===0;bar.style.width=(i/qs.length*100)+'%';var b=qs[i]&&qs[i].querySelector('button');if(b&&picks.length)b.focus()}
  function finish(){
    var score={};types.forEach(function(t){score[t[0]]=0});
    picks.forEach(function(s){for(var k in s)score[k]+=s[k]});
    var best=types[0];types.forEach(function(t){if(score[t[0]]>score[best[0]])best=t});
    bar.style.width='100%';location.href=best[1];
  }
  f.addEventListener('click',function(e){
    var b=e.target.closest('button[data-s]');if(!b)return;
    picks[i]=JSON.parse(b.getAttribute('data-s'));
    if(++i>=qs.length)finish();else show();
  });
  back.addEventListener('click',function(){if(i>0){i--;picks.length=i;show();qs[i].querySelector('button').focus()}});
  // シェアされたリンク（?r={type}）から来たときは、友だちの結果を1行だけ出す（結果のページには移らない）
  try{var r=new URLSearchParams(location.search).get('r'),fr=document.getElementById('qzFriend');types.forEach(function(t){if(t[0]===r){var tpl=fr.getAttribute('data-t').split('{type}');fr.textContent='';fr.appendChild(document.createTextNode(tpl[0]));var b=document.createElement('b');b.textContent=t[2];fr.appendChild(b);fr.appendChild(document.createTextNode(tpl.slice(1).join('')));fr.hidden=false}})}catch(err){}
  f.classList.add('on');show();
})();
</script>`;
  return shell(lang, { title: `${L.shindanH1} | ${L.title}`, desc: clip(L.shindanDesc, lang), hrefFor: qzAbs, pathFor: qzPath, ld, ogType: 'website', body, script, image: ogImage(`shindan/${lang}/index.jpg`) });
}
// シェアされた結果のページ（?s=share-quiz-…）から来た人には、「あなたは」の代わりに友だちの結果の1行を出し、ボタンを「診断する」にする
const QZ_FRIEND_JS = `<script>(function(){try{if(!/^share-quiz-/.test(new URLSearchParams(location.search).get('s')||''))return;var f=document.getElementById('qzFriend'),y=document.querySelector('.qz-you'),e=document.querySelector('.qz-res .eyebrow'),b=document.getElementById('qzRetry');f.hidden=false;if(y)y.hidden=true;if(e)e.hidden=true;if(b){b.textContent=b.getAttribute('data-friend');b.classList.add('solid')}}catch(err){}})();</script>`;
function quizResultPage(t, lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const list = servicesFor(t, live);
  const name = t.name[lang];
  const url = qzTypeAbs(lang, t);
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.shindanTitle, item: qzAbs(lang) },
    { '@type': 'ListItem', position: 3, name, item: url } ] };
  // シェアはこの結果のページへ（?s=share-quiz-{type}、X 以外は -{経路} 付き）。投稿文は「一人称の結果 + 改行 + URL + ハッシュタグ1つ」
  // どの言語でも X を先頭の主ボタンに（端末のシェアは枠線のボタン）。日本語は LINE・はてブ・コピーも
  const order = ['x', ...CH_ORDER[lang].filter(k => k !== 'x')];
  const shr = channelShare(lang, L.shindanShareText.replace('{type}', name), k => qzShareAbs(lang, t, k), { primary: L.shindanShareX, tag: L.shindanTag, cls: 'qz-acts', order, natPrimary: false, page: url });
  const [fr0, fr1] = L.shindanFriend.split('{type}');
  const guides = GUIDES.filter(g => list.some(s => s.id === g.svc));
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${qzPath(lang)}">${esc(L.shindanTitle)}</a></li><li aria-current="page">${esc(name)}</li></ol></nav>
<main class="vmain">
<header class="qz-res"><p class="eyebrow">${esc(L.shindanEb)}</p><p class="qz-friend" id="qzFriend" hidden>${esc(fr0)}<b>${esc(name)}</b>${esc(fr1 || '')}</p><p class="qz-you">${esc(L.shindanYouAre)}</p><h1>${esc(name)}</h1><p class="qz-desc">${esc(t.desc[lang])}</p>
${shr}<p class="qz-retry"><a class="btn line" id="qzRetry" href="${qzPath(lang)}" data-friend="${esc(L.shindanCardBtn)}">${esc(L.shindanRetry)}</a></p></header>
<section class="vsec"><h2>${esc(L.shindanMatch.replace('{n}', list.length))}</h2><p class="qz-note">${esc(L.shindanNote)}</p>${guides.map(g => guideLink(lang, g, 'g-link g-link-top')).join('')}<div class="grid">${list.map(s => card(s, lang)).join('\n')}</div></section>
<section class="vsec"><h2>${esc(L.shindanOthers)}</h2>${qzChips(lang, t)}</section>
<p class="back"><a class="btn line" href="${qzPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backQuiz)}</a></p>
</main>`;
  return shell(lang, { title: `${L.shindanTitle}: ${name} | ${L.title}`, desc: clip(`${L.shindanTitle}: ${name}. ${t.desc[lang]}`, lang), hrefFor: l => qzTypeAbs(l, t), pathFor: l => qzTypePath(l, t), ld, ogType: 'website', body, script: copyScript(L) + shareScript(L) + QZ_FRIEND_JS, pr: true, image: ogImage(`shindan/${lang}/${t.id}.jpg`) });
}

// ---- BI計算機（/calc/）。国・配る相手・月額を選ぶと年額と、予算・GDP との比を出す（JS）。?c=&w=&m= で結果を再現できる
// JS が無くても、その言語の既定の国・全員・既定の月額の結果を読める。国のデータと計算のコードは /calc/app-{lang}.js（全ページ共通）
const calcScript = lang => `<script src="/calc/app-${lang}.js?v=${CALC_APP[lang].v}"></script>`;
// ar では、ラテン文字を含む値（FY2026、US$ など）を LRI/PDI で囲む
const calcPopYear = c => String(c.pop.year || CALC_SOURCES[c.pop.src].year);
const calcDate = lang => new Intl.DateTimeFormat(calcJs.LOCALE[lang], { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(WB.retrieved + 'T00:00:00Z'));
const calcSrcA = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
// 貧困ライン（1日3.00ドル）を全員に1年配ったときの GDP 比
const calcLinePct = c => (c.pop.all * c.line.monthly * 12) / c.gdp.value;

// ---- AIの利益の山分け計算機（/calc/ai-dividend/）。計算と描画は src/ai-dividend.js、文言は T[lang].aid、数字は data/ai-profits-2026.json・data/ai-tokens-2026.json・CALC_WORLD
const aidJs = require('./src/ai-dividend.js');
const aidPath = l => `${calcPath(l)}ai-dividend/`;
const aidAbs = l => SITE_URL + aidPath(l);
const AID_R = require('./src/ai-profits.js').compute(require('./src/data.js')).v;
const AID_TOK = Object.fromEntries(require('./data/ai-tokens-2026.json').facts.map(f => [f.id, f]));
const AID_D = Object.fromEntries(LANGS.map(l => [l, { defaults: CALC.defaults, groups: CALC_DATA[l].groups,
  countries: CALC_WORLD.map(c => ({ id: c.id, currency: c.currency, name: { [l]: c.name[l] }, cur: { [l]: c.cur[l] }, ...(c.plain ? { plain: true } : {}), def: c.def, pop: { all: c.pop.all }, usd: sig(c.usd) })),
  aid: { n: AID_R.n, net: AID_R.net, world: AID_R.pop, worldRef: AID_R.yard / AID_R.yardPeople / 12, tokens: AID_TOK.sharedTokens.value,
    models: ['priceLuna', 'priceTerra', 'priceSol', 'priceAstra'].map(k => [AID_TOK[k].unit.split(', ').pop(), AID_TOK[k].value]), chips: [...new Set(['world', CALC.defaults[l], 'us', 'jp'])] } }]));
const AID_KEYS = ['calcUnits', 'calcMoney', 'calcMoneyPlain', 'calcUsdCur', 'calcPeople'];
const AID_CTX = Object.fromEntries(LANGS.map(l => [l, aidJs.context(l, AID_D[l], T[l])]));
// 一部対応の言語: 国と通貨の名前は Intl から作り（names・cur で直せる）、書き方の違いは P.client（calc.js・ai-dividend.js の CLIENT のあとに置く ES5）で上書きする
const defOf = l => (PART[l] ? PART[l].def : CALC.defaults[l]);
const PART_D = Object.fromEntries(PARTS.map(l => {
  const P = PART[l], rn = new Intl.DisplayNames(P.tag, { type: 'region' }), bad = [];
  const col = new Intl.Collator(P.tag);
  const name = c => { const n = (P.names || {})[c.id] || rn.of(c.id.toUpperCase()); if (n.toUpperCase() !== c.id.toUpperCase()) return n; bad.push(c.id); return c.name.en; };
  const cur = c => (P.cur || {})[c.currency] || (P.curName || String)(new Intl.NumberFormat(P.tag, { style: 'currency', currency: c.currency, currencyDisplay: 'name' }).formatToParts(5).find(x => x.type === 'currency').value);
  const countries = CALC_WORLD.map(c => ({ id: c.id, currency: c.currency, name: { [l]: name(c) }, cur: { [l]: cur(c) }, ...(c.plain ? { plain: true } : {}), def: c.def, pop: { all: c.pop.all }, usd: sig(c.usd) }));
  if (bad.length) console.warn(`WARNING: ${l}: no country name for ${bad.join(', ')} (English used)`);
  const nm = Object.fromEntries(countries.map(c => [c.id, c.name[l]]));
  return [l, { defaults: { [l]: P.def }, countries, groups: calcWorld.REGIONS.map(r => ({ label: T[l]['calcRegion_' + r], ids: CALC_WORLD.filter(c => c.region === r).map(c => c.id).sort((a, b) => col.compare(nm[a], nm[b])) })), aid: { ...AID_D.en.aid, chips: P.chips } }];
}));
const partClient = l => `PRESETS = ${JSON.stringify(Object.fromEntries([...P_WHO(l), ['tokens', 'world']].map(([k, w]) => [k, { w, b: k === 'tokens' ? 't' : 'p', p: 100, g: 1, x: 0 }])))};\n${PART[l].client || ''}`;
function P_WHO(l) { return ['world', PART[l].def, 'us'].map(w => [w, w]); }
for (const l of PARTS) {
  AID_D[l] = PART_D[l]; AID_CTX[l] = aidJs.context(l, AID_D[l], T[l], partClient(l));
  for (const k of Object.keys(T.en.aid)) { const v = T[l].aid[k]; if (!v || (Array.isArray(T.en.aid[k]) && v.length !== T.en.aid[k].length)) { partMissing.add(`${l}.aid.${k}`); PART[l].T.aid[k] = T.en.aid[k]; } }
}
for (const l of LANGS) {
  for (const k of Object.keys(T.ja.aid)) if (!T[l].aid[k] || (Array.isArray(T.ja.aid[k]) && T[l].aid[k].length !== T.ja.aid[k].length)) throw new Error(`missing or different length: ${l}.aid.${k}`);
  const strs = Object.values(T[l].aid).flat();
  if (l === 'hi') for (const t of strs) if (/[\u3000-\u9fff\u2066-\u2069]/.test(t)) throw new Error(`hi.aid: CJK or isolate characters: ${t.slice(0, 40)}`);
  if (l === 'ar') for (const t of strs) if (/[A-Za-z$]/.test(t.replace(/\{\w+\}/g, '').replace(/\u2066[^\u2069]*\u2069/g, ''))) throw new Error(`ar.aid: Latin outside LRI/PDI: ${t.slice(0, 40)}`);
}
// 照合: vm の計算を、データファイルの数字から別に計算した値とくらべる
for (const [w, n] of [['world', AID_R.pop], ['jp', CALC_WORLD.find(c => c.id === 'jp').pop.all], ['us', CALC_WORLD.find(c => c.id === 'us').pop.all]]) for (const p of [1, 25, 100]) {
  const X = AID_CTX.en, near = (a, b) => Math.abs(a / b - 1) < 1e-9;
  if (!near(X.calc({ w, b: 'p', p, g: 5, x: 0 }).year, AID_R.net * 5 * p / 100 / n) || !near(X.calc({ w, b: 't', p, g: 1, x: 2 }).year, AID_TOK.sharedTokens.value * p / 100 / n * AID_TOK.priceSol.value / 1e6)) throw new Error(`ai-dividend: ${w} ${p}% differs from the data files`);
}
// 結果カードの文字（og.js と src/worker.js 用の一覧が使う）
const aidCard = (l, k) => { const X = AID_CTX[l], s = X.presets[k], r = X.calc(s), A = T[l].aid, o = { who: X.who(s), n: AID_R.n, m: X.loc(r.month, r.cur.id) }; return (k === 'tokens' ? A.ogT : A.og).map(t => cfill(t, o)); };
// カードの一覧（src/ai-dividend-cards.json: 題, 説明, カードの3行）。og.js が画像に、src/worker.js が /calc/ai-dividend/?r={world|us|jp|tokens} の og:title などに使う
{
  const list = Object.fromEntries([...LANGS, ...PARTS].map(l => [l, Object.fromEntries(Object.keys(AID_CTX[l].presets).map(k => { const c = aidCard(l, k); return [k, [`${c[0]}: ${c[1]}`, `${c[2]} | ${T[l].aid.h1}`, ...c]]; }))]));
  const file = path.join(__dirname, 'src/ai-dividend-cards.json'), json = JSON.stringify(list) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
}
const AID_CSS = `<style>.hh-note{margin:8px 0 0;font-size:.8125rem;line-height:1.7;color:var(--muted)}.hh-bk{justify-self:start;margin:0;padding:4px 14px;border-radius:999px;font-weight:700;font-size:.92rem;background:var(--accent-soft);color:var(--ink)}.cx-tbl small{color:var(--muted)}.aid-r{display:flex;align-items:center;gap:14px;max-width:28rem}.aid-r input{flex:1;min-width:0;height:44px;accent-color:var(--gold);cursor:pointer}.aid-r output{min-width:3.4em;font-weight:700;font-size:1.3rem;text-align:end;font-variant-numeric:tabular-nums}.aid-hy{display:inline-block;margin-inline-start:6px;padding:0 9px;border-radius:999px;border:1px solid var(--muted);font-size:.75rem;color:var(--muted)}.aid-cmp{margin:0;font-size:.95rem;line-height:1.7}.aid-share{margin-top:16px}
.aid-top{--p:clamp(16px,4vw,24px);position:sticky;top:calc(52px + env(safe-area-inset-top,0px));z-index:2;margin:calc(var(--p) * -1) calc(var(--p) * -1) 0;padding:12px var(--p);border-bottom:1px solid var(--line);border-radius:18px 18px 0 0;background:var(--surface);display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 14px}
.aid-top .eyebrow{flex-basis:100%;margin:0}.aid-top .cx-total{font-size:clamp(1.6rem,7.4vw,2.6rem)}.aid-top .hh-bk{font-size:.8125rem;padding:2px 12px}
#aidCtl input,#aidCtl select{scroll-margin-top:190px}.cx-usd{font-size:1.1rem}
@media (max-height:480px){.aid-top{position:static}}</style>`;
function aidPage(lang) {
  const L = T[lang], A = L.aid, X = AID_CTX[lang], home = urlPath(lang), url = aidAbs(lang), rtl = RTL.has(lang), arrow = rtl ? '←' : '→';
  const s0 = X.parse({}), w = X.calc(s0), head = X.text(s0), q0 = X.query(s0);
  const ans = cfill(A.ans, { net: X.dol(AID_R.net), wm: X.loc(w.month, w.cur.id), wy: X.loc(w.year, w.cur.id), wp: X.pct(w.ratio) });
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) }, { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) }, { '@type': 'ListItem', position: 3, name: A.short, item: url } ] },
    { '@type': 'WebApplication', name: A.short, url, description: A.desc, applicationCategory: 'FinanceApplication', operatingSystem: 'Any', inLanguage: LANG_TAG[lang], isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }] };
  const rows = (PART[lang] ? PART[lang].chips : ['world', ...new Set([CALC.defaults[lang], 'us', 'jp'])]).map(id => { const s = X.parse({ w: id }), r = X.calc(s), usd = r.cur.currency === 'USD'; return `<tr><th scope="row"><a href="?${esc(X.query(s))}">${esc(X.who(s))}</a></th><td>${esc(X.num(r.n))}</td><td><b>${esc(X.loc(r.month, r.cur.id))}</b>${usd ? '' : `<br><small>${esc(X.dol(r.month))}</small>`}</td><td>${esc(X.loc(r.year, r.cur.id))}</td></tr>`; }).join('');
  const srcs = [essayPath(lang, ESSAYS.find(e => e.id === 'ai-company-profits-per-person')), 'https://data.worldbank.org/indicator/SP.POP.TOTL?locations=1W', essayPath(lang, ESSAYS.find(e => e.id === 'altman-trillion-ai-tokens')), calcIdxPath(lang)];
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(A.short)}</li></ol></nav>
<main class="cx">
<header class="orgs-head"><p class="eyebrow">${esc(A.short)}</p><h1>${esc(A.h1)}</h1><p class="orgs-intro">${esc(ans)}</p></header>
<form class="cx-form" id="aid" onsubmit="return false"><div class="aid-top" id="aidTop" aria-live="polite" aria-atomic="true">${X.top(s0)}</div><div id="aidCtl" style="display:grid;gap:20px">${X.controls(s0)}</div></form>
<section class="cx-res" id="aidRes">${X.result(s0)}</section>
<div class="aid-share">${channelShare(lang, head, k => `${url}?${q0}&s=aid-${k}`, { primary: L.calcShareX, label: A.shareH, id: 'aidShare', order: CH_ORDER[lang].filter(k => k !== 'hb') }).replace('id="aidShare"', `id="aidShare" data-head="${esc(head)}" data-q="${esc(q0)}"`)}</div>
${readNext(lang, PART[lang] ? ['own', 'hub', 'altman-trillion-ai-tokens'] : ['altman-trillion-ai-tokens', 'hub', 'ai-company-profits-per-person'], 'aid')}
<section class="g-sec"><h2>${esc(A.tabH)}</h2><div class="cx-tw"><table class="cx-tbl"><thead><tr>${A.tab.split(' | ').map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="g-sec cx-note"><h2>${esc(A.noteH)}</h2><ul class="g-list">${A.notes.map(t => `<li>${esc(cfill(t, { ex: X.dol(AID_R.exPaper) }))}</li>`).join('')}</ul></section>
<section class="g-sec cx-src"><h2>${esc(A.srcH)}</h2><dl><div>${A.srcs.map((t, i) => `<dd><a href="${esc(srcs[i])}"${srcs[i].startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${esc(t)}</a></dd>`).join('')}</div></dl></section>
${PART[lang] ? '' : emcSection(lang, 'ai')}
<p class="back"><a class="btn line" href="${calcPath(lang)}">${rtl ? '→' : '←'} ${esc(L.calcTitle)}</a></p>
</main>`;
  const script = `<script>(function(){var D=${jsonScript(AID_D[lang])},L=${jsonScript({ ...Object.fromEntries(AID_KEYS.map(k => [k, L[k]])), aid: A })},LANG=${JSON.stringify(lang)},LOC=${JSON.stringify(calcJs.LOCALE[lang])},PAGE_C=null;${calcJs.CLIENT}${aidJs.CLIENT}${PART[lang] ? partClient(lang) : ''}${aidJs.BOOT}})()</script>${shareScript(L)}${PART[lang] ? '' : ecCopyScript(L)}`;
  return shell(lang, { title: `${A.h1} | ${L.title}`, desc: clip(A.desc, lang), hrefFor: aidAbs, pathFor: aidPath, ld, ogType: 'website', body, script, image: ogImage(`aid/${lang}/world.jpg`), extraHead: AID_CSS + '\n' });
}

// ---- 「AIとベーシックインカム」の入口（/ai/）。中身は src/ai-hub.js
const hubPath = l => `${urlPath(l)}ai/`;
const hubAbs = l => SITE_URL + hubPath(l);
for (const l of LANGS) {
  const H = HUB.TEXT[l], J = HUB.TEXT.ja;
  for (const k of Object.keys(J)) if (!H[k] || (Array.isArray(J[k]) && H[k].length !== J[k].length)) throw new Error(`ai-hub: ${l}.${k} missing or a different length`);
  if (H.said.length !== HUB.DATES.length) throw new Error(`ai-hub: ${l}.said and DATES differ`);
  const s = JSON.stringify(H);
  if (HUB.SOURCES.some(([n]) => !s.includes(`[${n}]`)) || (s.match(/\[\d+\]/g) || []).some(x => !HUB.SOURCES.some(([n]) => x === `[${n}]`))) throw new Error(`ai-hub: ${l}: footnotes do not match SOURCES`);
  if (l === 'hi' && /[\u3000-\u9fff\u2066-\u2069]/.test(s)) throw new Error('ai-hub: hi has CJK or isolate characters');
  if (l === 'ar') for (const t of Object.values(H).flat(2)) if (/[A-Za-z$]/.test(t.replace(ESSAY_LINK, '$1').replace(/\{\w+\}/g, '').replace(/\u2066[^\u2069]*\u2069/g, ''))) throw new Error(`ai-hub: ar Latin outside LRI/PDI: ${t.slice(0, 50)}`);
}
function hubPage(lang) {
  const L = T[lang], P = PART[lang], H = P ? P.hub : HUB.TEXT[lang], X = AID_CTX[lang], home = urlPath(lang), url = hubAbs(lang), w = X.calc(X.parse({}));
  const SRC = P ? [...HUB.SOURCES, ...H.sources] : HUB.SOURCES, DAT = P ? H.dates : HUB.DATES;
  const jp = CALC_WORLD.find(c => c.id === 'jp'), cost = jp.pop.all * 10000 * 12;
  const V = { net: X.dol(AID_R.net), wm: X.loc(w.month, w.cur.id), ...(P ? partVars(lang) : { jpCost: isoRtl(lang, CALC_CTX[lang].money(cost, 'jp')), jpCostShare: CALC_CTX[lang].pct(cost / jp.budget.tax) }) };
  const seen = new Set();
  const raw = t => String(t).replace(/\{(\w+)\}/g, (m, k) => { if (!(k in V)) throw new Error(`ai-hub: unknown {${k}}`); return V[k]; });
  const fn = t => esc(raw(t)).replace(ESSAY_LINK, (_, txt, href) => `<a href="${home}${href.slice(1)}">${txt}</a>`).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const plain = t => raw(t).replace(ESSAY_LINK, '$1').replace(/\s*\[\d+\]/g, '').trim();
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) }, { '@type': 'ListItem', position: 2, name: H.short, item: url }] },
    { '@context': 'https://schema.org', '@type': 'Article', headline: H.title, description: H.desc, inLanguage: LANG_TAG[lang], datePublished: '2026-12-25', dateModified: HUB.UPDATED, author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, mainEntityOfPage: url, image: ogImage(`hub/${lang}/ai.jpg`) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: H.facts.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) }];
  const when = d => (d.length === 7 ? new Intl.DateTimeFormat(calcJs.LOCALE[lang], { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + '-01')) : longDate(d, lang));
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(H.short)}</li></ol></nav>
<main class="guide wr">
<article>
<header class="orgs-head"><p class="eyebrow">${esc(H.eb)}</p><h1>${esc(H.title)}</h1><p class="byline">${esc(L.essayBy)} · <time datetime="${HUB.UPDATED}">${esc(H.upd)} ${esc(longDate(HUB.UPDATED, lang))}</time></p></header>
<section class="wr-ans" aria-labelledby="hub-a"><h2 id="hub-a">${esc(H.ansH)}</h2>${H.ans.map(p => `<p class="wr-tldr">${fn(p)}</p>`).join('')}</section>
<section class="g-sec"><h2>${esc(H.factsH)}</h2><div class="wr-qa">${H.facts.map(([q, a]) => `<h3>${esc(q)}</h3><p>${fn(a)}</p>`).join('')}</div></section>
<section class="g-sec"><h2>${esc(H.saidH)}</h2><p>${esc(H.saidN)}</p><ol class="tl g-tl">${H.said.map((t, i) => `<li class="tl-item"><div class="tl-when"><time datetime="${DAT[i]}">${esc(when(DAT[i]))}</time></div><p>${fn(t)}</p></li>`).join('')}</ol></section>
${readNext(lang, P ? H.next : HUB.NEXT.filter(k => k !== 'cs' || CS.LANGS.includes(lang)), 'hub', H.moreH, 6)}
<section class="fn"><h2>${esc(H.srcH)}</h2><ol>${SRC.map(([n, t, u]) => `<li id="fn-${n}"><a href="${esc(u)}" target="_blank" rel="noopener" dir="auto">${esc(t)}</a> <a class="fnback" href="#ref-${n}" aria-label="↩">↩</a></li>`).join('')}</ol></section>
</article>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title: `${H.title} | ${L.title}`, desc: clip(H.desc, lang), hrefFor: hubAbs, pathFor: hubPath, ld, ogType: 'article', body, script: '', image: ogImage(`hub/${lang}/ai.jpg`), extraHead: WR_CSS + '\n' });
}
// ---- 一部対応の言語だけのページ（/{lang}/{P.page.path}/）。中身は src/partial/{lang}.js の page。計算の数字は P.vars が CALC_WORLD から作る
const ownPath = l => `/${l}/${PART[l].page.path}/`;
const ownAbs = l => SITE_URL + ownPath(l);
function partVars(l) {
  const X = AID_CTX[l], by = id => { const c = CALC_WORLD.find(x => x.id === id); return { ...c, tax: c.gov && c.gov.tax ? c.gov.tax.p / 100 * c.gdp.value : c.budget.tax }; };
  return PART[l].vars({ by, cash: (n, id) => X.loc(n * AID_D[l].countries.find(c => c.id === id).usd, id), pct: X.pct, num: X.num, times: X.times, w: X });
}
// 脚注: 使った番号と出典の一覧が一致するか
for (const l of PARTS) for (const [n, txt, src] of [['hub', PART[l].hub, [...HUB.SOURCES, ...PART[l].hub.sources]], ['page', PART[l].page, PART[l].page.sources]]) {
  const used = new Set((JSON.stringify({ ...txt, sources: 0 }).match(/\[(\d+)\]/g) || []).map(x => +x.slice(1, -1))), have = new Set(src.map(x => x[0]));
  for (const x of used) if (!have.has(x)) throw new Error(`partial ${l}.${n}: [${x}] has no source`);
  for (const x of have) if (!used.has(x)) throw new Error(`partial ${l}.${n}: source ${x} is not used`);
  if (n === 'hub' && txt.said.length !== txt.dates.length) throw new Error(`partial ${l}.hub: said and dates differ`);
}
const PART_CSS = '<style>.pt-sec{display:grid;gap:12px}.pt-sec p,.pt-sec ul{margin:0}.pt-sec ul{padding-inline-start:1.3em;display:grid;gap:6px}.pt-sec h2{font-family:var(--f-body)}.wr-ans .wr-asof{padding:0 16px 14px}</style>';
function partPage(lang) {
  const L = T[lang], P = PART[lang], G = P.page, url = ownAbs(lang), V = partVars(lang), seen = new Set();
  const raw = t => String(t).replace(/\{(\w+)\}/g, (m, k) => { if (!(k in V)) throw new Error(`partial ${lang}: unknown {${k}}`); return V[k]; });
  const fn = t => esc(raw(t)).replace(/\{([^{}|]+)\|(https:[^{}\s]+)\}/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(ESSAY_LINK, (_, txt, href) => `<a href="/${lang}${href}">${txt}</a>`).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const plain = t => raw(t).replace(/\{([^{}|]+)\|[^{}\s]+\}/g, '$1').replace(/\*\*/g, '').replace(/\s*\[\d+\]/g, '').trim();
  const block = ([k, v]) => k === 'ul' ? `<ul>${v.map(x => `<li>${fn(x)}</li>`).join('')}</ul>` : k === 'tab' ? `<div class="wr-tab"><table><thead><tr>${v[0].map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${v.slice(1).map(r => `<tr>${r.map((c, i) => (i ? `<td>${fn(c)}</td>` : `<th scope="row">${fn(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>` : `<p>${fn(v)}</p>`;
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) }, { '@type': 'ListItem', position: 2, name: G.short, item: url }] },
    { '@context': 'https://schema.org', '@type': 'Article', headline: G.title, description: G.desc, inLanguage: P.tag, datePublished: G.published, dateModified: G.updated, author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, mainEntityOfPage: url, image: ogImage(`own/${lang}/index.jpg`) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: G.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) }];
  const ans = G.ans.map(p => `<p class="wr-tldr">${fn(p)}</p>`).join('');
  const secs = G.secs.map(x => `<section class="g-sec pt-sec"><h2>${esc(x.h)}</h2>${x.b.map(block).join('')}</section>`).join('\n');
  const faq = G.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${fn(a)}</p>`).join('');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${urlPath(lang)}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(G.short)}</li></ol></nav>
<main class="guide wr">
<article>
<header class="orgs-head"><p class="eyebrow">${esc(G.eb)}</p><h1>${esc(G.title)}</h1><p class="byline">${esc(L.essayBy)} · <time datetime="${G.updated}">${esc(P.hub.upd)} ${esc(longDate(G.updated, lang))}</time></p></header>
<section class="wr-ans" aria-labelledby="own-a"><h2 id="own-a">${esc(G.ansH)}</h2>${ans}<p class="wr-asof">${esc(G.asof)}</p></section>
${secs}
<section class="g-sec"><h2>${esc(G.faqH)}</h2><div class="wr-qa">${faq}</div></section>
${channelShare(lang, G.shareText, k => `${url}?s=${lang}-own-${k}`, { primary: L.calcShareX, label: G.shareH })}
${readNext(lang, ['ai', 'hub', ...(G.next || [])], 'own')}
<section class="fn"><h2>${esc(P.hub.srcH)}</h2><ol>${G.sources.map(([n, t, u]) => `<li id="fn-${n}"><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a> <a class="fnback" href="#ref-${n}" aria-label="↩">↩</a></li>`).join('')}</ol></section>
</article>
</main>`;
  return shell(lang, { title: `${G.title} | ${L.title}`, desc: clip(G.desc, lang), hrefFor: ownAbs, pathFor: ownPath, langs: [lang], ld, ogType: 'article', body, script: shareScript(L), image: ogImage(`own/${lang}/index.jpg`), extraHead: WR_CSS + '\n' + PART_CSS + '\n' });
}
// ---- 「次に読む」: ガイドの計算機のあと・エッセイの終わり・計算機に、話題に合うものを3つまで（?s=next-{行き先} で数える）
const NEXT_AI = ['altman-trillion-ai-tokens', 'ai-company-profits-per-person', 'ai-unemployment-basic-income', 'generative-ai-jobs-basic-income', 'generative-ai-creative-work-basic-income', 'universal-high-income', 'ai-agent-basic-income', 'public-benefit-fund', 'moltbook-basic-income'];
const NEXT_JP = ['support-payment-100000-yen-vs-basic-income', 'japan-uniform-payment-vs-targeted', 'refundable-tax-credit-vs-basic-income', 'japan-special-cash-payment', 'japan-basic-income-cost', 'takenaka-70000-yen-basic-income'];
for (const id of [...NEXT_AI, ...NEXT_JP]) if (!ESSAYS.some(e => e.id === id)) throw new Error(`NEXT: unknown essay ${id}`);
const NEXT_TOOL = {
  cs: l => [csPath(l), CS.TEXT[l].h1, CS.TEXT[l].desc, `cs/${l}/index.jpg`],
  ai: l => [aidPath(l), T[l].aid.h1, T[l].aid.desc, `aid/${l}/world.jpg`],
  hub: l => [hubPath(l), (PART[l] ? PART[l].hub : HUB.TEXT[l]).title, (PART[l] ? PART[l].hub : HUB.TEXT[l]).desc, `hub/${l}/ai.jpg`],
  own: l => [ownPath(l), PART[l].page.title, PART[l].page.desc, `own/${l}/index.jpg`],
  wrp: l => [wrpPath(l), WRP[l].title, WRP[l].desc, `guide/${l}/${WRP.id}.jpg`],
  jb: l => [jbPath(l), JB[l].title, JB[l].desc, `guide/${l}/${JB.id}.jpg`],
  hh: l => [hhPath(l), T[l].hhH1, T[l].hhDesc, `hh/${l}/index.jpg`],
  h27: l => [h27Path(l), H27.TEXT[l].h1, H27.TEXT[l].desc, `h27/${l}/index.jpg`],
  cal: l => [mcPath(l), MC.TEXT.h1, MC.TEXT.desc, `jpage/${l}/money-calendar.jpg`],
  hikazei: l => [hzPath(l), HZ.TEXT.title, HZ.TEXT.desc, `jpage/${l}/hikazei.jpg`],
  city: l => [cbIdxPath(l), CB.TEXT.h1, CB.TEXT.desc, `city/${l}/index.jpg`],
};
function readNext(lang, keys, from, h = T[lang].rnH, max = 3, compact = false) {
  const items = [...new Set(keys)].slice(0, max).map(k => { if (NEXT_TOOL[k]) return [k, ...NEXT_TOOL[k](lang)]; const e = ESSAYS.find(x => x.id === k); if (!e) throw new Error(`readNext ${from}: ${k}`); return [k, essayPath(lang, e), e.title[lang] || e.title.en, e.desc[lang] || e.desc.en, `essay/${PART[lang] ? 'en' : lang}/${e.id}.jpg`]; });
  // compact: 長いガイドでは題名だけの行にする（画像と説明は省く）
  if (compact) return `<section class="es-rel rn-c" aria-labelledby="rn-h"><h2 id="rn-h">${esc(h)}</h2><ul>${items.map(([k, href, t]) => `<li><a href="${href}?s=next-${k.slice(0, 24)}">${esc(t)}</a></li>`).join('')}</ul></section>`;
  return items.length ? `<section class="es-rel" aria-labelledby="rn-h"><h2 id="rn-h">${esc(h)}</h2><ul>${items.map(([k, href, t, d, img]) => `<li><a class="es-card" href="${href}?s=next-${k.slice(0, 24)}">${thumbImg(img)}<span class="es-card-t"><b>${esc(t)}</b><span>${esc(clip(d, lang))}</span></span></a></li>`).join('')}</ul></section>` : '';
}
const essayNext = e => { const rel = [].concat(e.related || []); return NEXT_AI.includes(e.id) ? ['ai', 'hub', ...rel] : NEXT_JP.includes(e.id) ? ['wrp', 'hh', ...rel] : rel; };

// ---- わが家のBI計算機（/calc/household/）。家族・年収・年金・生活保護を選ぶと、竹中案（全員に月7万円）で家計が月いくら変わるかを、
// エッセイ（HOUSEHOLD.essay）と同じ前提で計算する（JS）。?a=&c=&i=&m=… で結果を再現でき、シェアの URL は ?r={区分}&s=hh-share 付き。
// ?r= が区分なら Worker（src/worker.js）が og:image をその区分のカード（src/og/hh/{lang}/{区分}.jpg）に差し替える。
// JS が無くても、初期値（夫婦と小学生2人・年収500万円）の結果とエッセイの5つの家計の表を読める。計算は src/household.js（ビルド時の照合も同じコード）
const hhJs = require('./src/household.js');
const hhPath = l => `${calcPath(l)}household/`;
const hhAbs = l => SITE_URL + hhPath(l);
const HH_KEYS = Object.keys(T.ja).filter(k => /^hh[A-Z]/.test(k));
for (const l of LANGS) for (const k of HH_KEYS) if (typeof T[l][k] !== 'string' || (!T[l][k] && k !== 'hhJapan')) throw new Error(`missing ${l}.${k}`);
for (const l of LANGS) if (l !== 'ja' && !T[l].hhJapan) throw new Error(`missing ${l}.hhJapan`);
// hi はひらがな・漢字や isolate の字を入れない。ar はラテン文字と数字をすべて LRI/PDI で囲む（{n} などの差し込みは JS が囲む）
for (const k of HH_KEYS) if (/[　-鿿＀-￯⁦-⁩]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
for (const k of HH_KEYS) if (/[A-Za-z0-9]/.test(T.ar[k].replace(/\{\w+\}/g, '').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`ar.${k}: Latin letters or digits outside LRI/PDI`);
const HH_ESSAY = ESSAYS.find(e => e.id === HOUSEHOLD.essay);
if (!HH_ESSAY) throw new Error(`HOUSEHOLD: unknown essay ${HOUSEHOLD.essay}`);
// 国全体の費用（月額ごと）: 人口 × 月額 × 12 と、一般会計予算との比。人口と予算は BI計算機と同じ CALC の日本の数字（エッセイと同じ）
const HH_JP = CALC.countries.find(c => c.id === 'jp');
const hhFund = lang => Object.fromEntries(HOUSEHOLD.amounts.map(m => {
  const total = HH_JP.pop.all * m * 12, loc = hhJs.LOCALE[lang], iso = x => (RTL.has(lang) ? `⁦${x}⁩` : x);
  const [scale, unit] = T[lang].calcUnits.split('|')[0].split(':');
  const n = new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(total / Number(scale));
  const pct = new Intl.NumberFormat(RTL.has(lang) ? 'en' : loc, { style: 'percent', maximumFractionDigits: 0 }).format(total / HH_JP.budget.total).replace(/ /g, ' ');
  return [m, { total: cfill(T[lang].calcMoney, { n: iso(n), unit, cur: HH_JP.cur[lang] }), pct: iso(pct) }];
}));
const HH_DATA = Object.fromEntries(LANGS.map(l => [l, { def: HOUSEHOLD.def, amounts: HOUSEHOLD.amounts, takenaka: HOUSEHOLD.takenaka, kidAlt: HOUSEHOLD.kidAlt, income: HOUSEHOLD.income, high: HOUSEHOLD.high, jidou: HOUSEHOLD.jidou, pen: HOUSEHOLD.pen, hogo: HOUSEHOLD.hogo, fmt: HOUSEHOLD.fmt[l], fund: hhFund(l), font: BODY_FONT[l], file: 'free-lunch-lab-household.png' }]));
const HH_L = l => Object.fromEntries([...HH_KEYS, 'calcTag', 'copyLink', 'linkCopied', 'brandPlain'].map(k => [k, T[l][k]]));
const HH_CTX = Object.fromEntries(LANGS.map(l => [l, hhJs.context(l, HH_DATA[l], HH_L(l))]));
// エッセイの表（5つの家計）。行の名前はページの表に、en の数字はビルド時の照合に使う
const hhEssayRows = lang => {
  const t = (HH_ESSAY.blocks[lang] || []).find(b => b[0] === 't');
  if (!t) throw new Error(`${HOUSEHOLD.essay}.${lang}: no table`);
  const rows = t[1].split('\n').slice(1).map(r => r.split(' | '));
  if (rows.length !== HOUSEHOLD.check.length) throw new Error(`${HOUSEHOLD.essay}.${lang}: ${rows.length} table rows, HOUSEHOLD.check has ${HOUSEHOLD.check.length}`);
  return rows;
};
// ビルド時の照合: エッセイの5つの家計を計算機で計算し直し、エッセイの表（en）の「いまの給付」「BI」「差し引き」の数字と、
// HOUSEHOLD.check の基本の前提の結果がそろっているか確かめる（違えば警告）
const hhDrift = (() => {
  const X = HH_CTX.en, rows = hhEssayRows('en'), bad = [];
  const yenNums = t => [...String(t).matchAll(/¥([\d,]+)/g)].map(m => Number(m[1].replace(/,/g, '')));
  const set = a => [...new Set(a)].sort((x, y) => x - y).join('/');
  HOUSEHOLD.check.forEach((h, i) => {
    const s = X.parse(h.q), { r, g } = X.summary(s), alt = X.calc(s, { ...X.chosen(s), k: 1 }).bi;
    const net = [...rows[i][3].matchAll(/(±|[+−-])?¥?(\d[\d,]*)/g)].map(m => (m[1] === '−' || m[1] === '-' ? -1 : 1) * Number(m[2].replace(/,/g, '')));
    const now = yenNums(rows[i][1]), bi = yenNums(rows[i][2]);
    const want = { main: h.main, now: h.now, bi: h.bi };
    if (r.net !== want.main) bad.push(`#${i + 1} main ${r.net} (HOUSEHOLD.check ${want.main})`);
    if (set(net) !== set([g.min, g.max])) bad.push(`#${i + 1} range ${g.max}..${g.min} (essay ${rows[i][3]})`);
    if (r.now !== h.now || (now[0] || 0) !== r.now) bad.push(`#${i + 1} benefits now ${r.now} (essay ${rows[i][1]}, check ${h.now})`);
    if (r.bi !== h.bi || (h.biAlt && alt !== h.biAlt) || set(bi) !== set(h.biAlt ? [h.bi, h.biAlt] : [h.bi])) bad.push(`#${i + 1} basic income ${r.bi}${h.biAlt ? `/${alt}` : ''} (essay ${rows[i][2]})`);
  });
  return bad.length ? `WARNING: household calculator differs from the essay ${HOUSEHOLD.essay}: ${bad.join('; ')}` : '';
})();
// シェアの文（X の重み）を、ありうる入力の組み合わせで確かめる（URL は 23 と数える）
for (const l of LANGS) {
  const X = HH_CTX[l];
  for (const a of [1, 2, 3, 10]) for (const c of [0, 1, 3]) for (const k of [0, 2]) for (const i of [0, 4, 5]) for (const p of [0, 3, 4]) for (const h of [0, 1]) for (const m of HOUSEHOLD.amounts) {
    const q = { a, c, k, i, p, h, m, pb: 999999, pu: 999999, hs: 999999 }, n = calcJs.weighted(X.shareText(X.parse(q), hhAbs(l)));
    if (n > X_MAX) throw new Error(`household share text too long (${l} ${JSON.stringify(q)}: ${n})`);
  }
}
const HH_CSS = `<style>
.hh{max-width:44rem;margin-inline:auto}
.hh-jp{margin:0;font-size:.9rem;line-height:1.7;color:var(--muted);border-inline-start:3px solid var(--gold);padding-inline-start:10px}
.hh-nojs{margin:12px 0 0;padding:12px 14px;border-radius:12px;border:1px solid var(--stamp);font-size:.92rem;line-height:1.7}
.hh-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hh-ctl{display:grid;gap:22px}
.hh-sts{display:grid}
.hh-st{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-block:8px;border-top:1px solid var(--line)}
.hh-st:first-child{border-top:0;padding-top:0}
.hh-st-sub{padding-inline-start:14px}
.hh-st-sub .hh-st-l{font-size:.85rem}
.hh-st-l{display:grid;gap:2px;min-width:0;font-weight:700;font-size:.95rem;line-height:1.5}
.hh-st-l small{font-weight:400;font-size:.75rem;line-height:1.5;color:var(--muted)}
.hh-st-c{display:inline-flex;align-items:center;gap:6px;flex:none}
.hh-sb{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border-radius:50%;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);font:inherit;font-size:1.3rem;font-weight:700;line-height:1;cursor:pointer;transition:border-color .15s ease}
.hh-sb:hover{border-color:var(--muted)}
.hh-sb:disabled{opacity:.35;cursor:default}
.hh-sb:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hh-sv{min-width:2ch;text-align:center;font-size:1.3rem;font-weight:700}
.hh-note{margin:8px 0 0;font-size:.8125rem;line-height:1.7;color:var(--muted)}
.hh-in{display:grid;gap:4px;margin-top:4px}
.hh-res{gap:12px}
.hh-h{font-family:var(--f-body);font-weight:700}
.hh-bk{justify-self:start;display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0;padding:6px 16px;border-radius:999px;font-weight:700;font-size:1rem;background:var(--gold);color:var(--cta-ink)}
.hh-bk span{font-size:.8125rem;font-weight:700;opacity:.8}
.hh-bk.hh-even{background:var(--accent-soft);color:var(--ink)}
.hh-bk.hh-loss,.hh-bk.hh-big-loss{background:var(--stamp);color:#2A0B07}
.hh-main{margin:0}
.hh-main b{display:block;font-size:clamp(2.2rem,10vw,3.6rem);line-height:1.15;color:var(--gold);overflow-wrap:anywhere}
.hh-main.neg b{color:#FF8A7A}
.hh-yr{margin:0;font-size:1.2rem;font-weight:700}
.hh-rg{margin:0;font-size:.95rem;line-height:1.7;color:var(--muted)}
.hh-rg b{color:var(--ink)}
.hh-brk{margin:0;display:grid}
.hh-brk div{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:10px 0;border-top:1px solid var(--line);font-size:.92rem;line-height:1.5}
.hh-brk dt{min-width:0}
.hh-brk dt small{display:block;font-size:.78rem;color:var(--muted)}
.hh-brk dd{margin:0;font-weight:700;white-space:nowrap}
.hh-brk .net{font-size:1.05rem}
.hh-brk .net dd{color:var(--gold)}
.hh-now{margin:0;font-size:.85rem;line-height:1.7;color:var(--muted)}
.hh-scn{display:grid;gap:14px}
.hh-scn fieldset{border:0;margin:0;padding:0;min-width:0}
.hh-scn legend{padding:0;margin-bottom:8px;font-weight:700;font-size:.95rem}
.hh-opt{display:grid;gap:6px}
.hh-o{position:relative;display:block}
.hh-o input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.hh-o>span{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;padding:8px 14px;border-radius:12px;border:1.5px solid var(--line);font-size:.9rem;line-height:1.45;cursor:pointer}
.hh-o>span>span{min-width:0}
.hh-o b{white-space:nowrap}
.hh-o small{display:inline-block;margin-inline-start:8px;padding:0 8px;border-radius:999px;border:1px solid var(--muted);font-size:.72rem;color:var(--muted)}
.hh-o input:checked+span{border-color:var(--gold);background:color-mix(in srgb,var(--gold) 10%,transparent)}
.hh-o input:checked+span b{color:var(--gold)}
.hh-o input:focus-visible+span{outline:2px solid var(--accent);outline-offset:2px}
.hh-fund{margin:4px 0 0;padding:12px 14px;border-radius:12px;background:var(--paper);font-size:.86rem;line-height:1.8}
.hh-share{display:grid;gap:10px}
.hh-card{margin:0}
.hh-card canvas{display:block;width:100%;height:auto;aspect-ratio:40/21;border-radius:12px;border:1px solid var(--line);background:#0A0F24}
.hh .hh-acts{justify-content:flex-start;margin-top:0}
@media (max-width:520px){.hh-acts .btn{flex:1 1 auto}.hh-acts .qz-x{flex-basis:100%}}
.hh-tw{overflow-x:auto}
.hh-tbl{width:100%;border-collapse:collapse;font-size:.88rem;line-height:1.6}
.hh-tbl th,.hh-tbl td{padding:10px 8px;border-top:1px solid var(--line);text-align:start;vertical-align:top}
.hh-tbl thead th{border-top:0;font-size:.78rem;color:var(--muted);font-weight:700}
.hh-tbl tbody th{font-weight:700}
.hh-tbl tbody th a{color:var(--accent)}
.hh-tbl .hh-num{font-weight:700}
.hh-tbl td:nth-child(2){white-space:nowrap}
.hh-as ul,.hh-src ol{margin:0;padding-inline-start:1.3em;display:grid;gap:8px;font-size:.92rem;line-height:1.8}
.hh-src ol{font-size:.8125rem;color:var(--muted)}
.hh-src a{color:var(--accent);overflow-wrap:anywhere}
</style>`;
// エッセイの中の箱（「あなたの家で計算する」）。エッセイの "k" ブロック
const HH_BOX_CSS = `<style>.hh-box{display:grid;gap:10px;justify-items:start;margin-block:6px;padding:18px 20px;border-radius:14px;border:1px solid color-mix(in srgb,var(--gold) 45%,var(--line));border-inline-start:4px solid var(--gold);background:var(--surface)}.hh-box .hh-box-h{margin:0;font-weight:700;font-size:1.1rem;color:var(--gold)}.hh-box p{margin:0;font-size:.95rem;line-height:1.8}.hh-box .btn{min-height:48px;padding-inline:22px;white-space:normal;text-align:center}</style>`;
const hhBox = (lang, src) => { const L = T[lang]; return `<aside class="hh-box" aria-label="${esc(L.hhTitle)}"><p class="hh-box-h">${esc(L.hhBoxH)}</p><p>${esc(L.hhBoxP)}</p><a class="btn solid" href="${hhPath(lang)}?s=${src}">${esc(L.hhBoxBtn)} ${RTL.has(lang) ? '←' : '→'}</a></aside>`; };
const jsonScript = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
function hhPage(lang) {
  const L = T[lang], X = HH_CTX[lang], home = urlPath(lang), url = hhAbs(lang), rtl = RTL.has(lang);
  const s0 = X.parse({});
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) },
    { '@type': 'ListItem', position: 3, name: L.hhTitle, item: url } ] };
  const rows = hhEssayRows(lang).map((r, i) => {
    const s = X.parse(HOUSEHOLD.check[i].q), { r: x, g } = X.summary(s);
    return `<tr><th scope="row"><a href="?${esc(X.query(s))}">${esc(r[0])}</a></th><td class="hh-num">${esc(X.sgn(x.net))}</td><td>${esc(g.min === g.max ? X.sgn(g.min) : X.rangeText(g))}</td></tr>`;
  }).join('');
  const src = HOUSEHOLD.sources.map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener" dir="auto">${esc(x[lang] || x.en)}</a></li>`).join('');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(L.hhTitle)}</li></ol></nav>
<main class="hh">
<header class="orgs-head"><p class="eyebrow"><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></p><h1>${esc(L.hhH1)}</h1><p class="orgs-intro">${esc(L.hhIntro)}</p>${L.hhJapan ? `<p class="hh-jp">${esc(L.hhJapan)}</p>` : ''}${h27Line(lang, 'hhFrom', 'hh-h27')}</header>
<noscript><p class="hh-nojs">${esc(L.hhNoJs)}</p></noscript>
<form class="cx-form hh-form" id="hh" data-url="${esc(url)}" onsubmit="return false"><div class="hh-ctl" id="hhCtl">${X.controls(s0)}</div></form>
<p class="hh-sr" id="hhLive" aria-live="polite"></p>
<section class="cx-res hh-res" id="hhRes">${X.result(s0, url)}</section>
<section class="g-sec hh-es"><h2>${esc(L.hhEssayH)}</h2><p class="hh-note">${esc(L.hhEssayP)}</p><div class="hh-tw"><table class="hh-tbl"><thead><tr><th scope="col">${esc(L.hhColHh)}</th><th scope="col">${esc(L.hhColMain)}</th><th scope="col">${esc(L.hhColRange)}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="cx-idx"><a href="${essayPath(lang, HH_ESSAY)}">${esc(L.hhEssayLink)} ${rtl ? '←' : '→'}</a></p></section>
<section class="g-sec cx-note hh-as"><h2>${esc(L.hhAssumeH)}</h2><ul>${['hhA1', 'hhA2', 'hhA3', 'hhA4', 'hhA5', 'hhA6', 'hhTax'].map(k => `<li>${esc(L[k])}</li>`).join('')}</ul></section>
<section class="g-sec hh-src"><h2>${esc(L.hhSrcH)}</h2><ol><li><a href="${essayPath(lang, HH_ESSAY)}">${esc(HH_ESSAY.title[lang])}</a></li>${src}</ol></section>
<p class="cx-idx"><a href="${calcPath(lang)}">${esc(L.hhCalcLink)} ${rtl ? '←' : '→'}</a></p>
<p class="cx-idx"><a href="${wrpPath(lang)}?s=hh-wrp">${esc(WRP[lang].hhBack)} ${rtl ? '←' : '→'}</a></p>
<p class="cx-idx"><a href="${jbPath(lang)}?s=hh-jb">${esc(JB[lang].hhLink)} ${rtl ? '←' : '→'}</a></p>
<p class="back"><a class="btn line" href="${calcPath(lang)}">${rtl ? '→' : '←'} ${esc(L.calcTitle)}</a></p>
</main>`;
  const script = `<script>(function(){var D=${jsonScript(HH_DATA[lang])},L=${jsonScript(HH_L(lang))},LANG=${JSON.stringify(lang)};${hhJs.CLIENT}${hhJs.BOOT}})()</script>`;
  return shell(lang, { title: `${L.hhH1} | ${L.title}`, desc: clip(L.hhDesc, lang), hrefFor: hhAbs, pathFor: hhPath, ld, ogType: 'website', body, script, image: ogImage(`hh/${lang}/index.jpg`), extraHead: HH_CSS + '\n' });
}

// ---- 「わが家は2027年、年いくら得？」（/calc/2027/、ja と en だけ）。中身・計算は src/home-2027.js、支援金の計算とデータは支援金のガイドと同じ
const only = (langs, f) => Object.assign(f, { only: langs });
const h27Path = only(H27.LANGS, l => `${urlPath(l)}calc/2027/`);
const h27Abs = only(H27.LANGS, l => SITE_URL + h27Path(l));
const csPath = only(CS.LANGS, l => `${urlPath(l)}calc/child-shares/`);
const csAbs = only(CS.LANGS, l => SITE_URL + csPath(l));
// 7言語のページから: このページがある言語だけリンクを出す
const h27Has = l => H27.LANGS.includes(l);
const h27Line = (lang, k, s) => (h27Has(lang) ? `<p class="wr-note h27-l">${H27.TEXT[lang][k].replace(/\{([^|}]+)\|([^}]+)\}/g, (_, t, p) => `<a href="${urlPath(lang)}${p.slice(1)}?s=${s}">${esc(t)}</a>`)}</p>` : '');

// ---- 就業者負担軽減支援金（/guides/worker-relief-payment/）。「いつ・いくら・誰が・どうやって」に答える常設のページ。情報が出るたびに足していく
// 中身は WRP（data.js）、数字は data/worker-relief-2026.json（事実ごとに出典・日付・確認日・status）。最終更新日（updated）と更新履歴（log）を出すので、内容を足したら両方とも足す。
// status は decided（法案・大綱に書いてある）、considering（政府が検討中と答弁）、reported（報道された案）、open（まだ決まっていない）。
// 計算機は src/worker-relief.js（ブラウザとビルド時の照合が同じコード）。金額と税率はデータファイルから渡し、コードには書かない
const wrJs = require('./src/worker-relief.js');
const wrpPath = l => `${urlPath(l)}guides/${WRP.id}/`;
const wrpAbs = l => SITE_URL + wrpPath(l);
const WRF = require('./data/worker-relief-2026.json');
// 検索向けの題: 本文の題（W.title / J.title）のうしろに最終更新日（updated から作る、手で書かない）。ja と en だけ。シェア画像と llms.txt は題だけ
const UPD_TAG = { ja: d => `【${d.getUTCMonth() + 1}月${d.getUTCDate()}日更新】`, en: d => ` (updated ${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]})` };
// 見出しの中の「2万7,000円」を行の途中で切らない（日本語・中国語）
const h1Html = (t, lang) => (CJK_LANGS.has(lang) ? esc(t).replace(/\d[\d,.]*(?:[万億兆京亿]\d[\d,]*)*[万億兆京亿]?(?:円|日元|ドル|美元|月|年|日)?/g, m => (m.length > 3 ? `<span class="nb">${m}</span>` : m)) : esc(t));
const updTitle = (title, iso, lang) => UPD_TAG[lang] ? title + UPD_TAG[lang](new Date(iso + 'T00:00:00Z')) : title;
const WR_STATUS = ['decided', 'considering', 'reported', 'open'];
const WR_DAY = /^\d{4}-\d\d-\d\d$/;
const WR_FIELDS = ['title', 'short', 'eb', 'desc', 'asOf', 'tldr', 'lead', 'answerH', 'answer', 'legend', 'openH', 'open', 'toc', 'sections', 'timelineH', 'timeline', 'faqH', 'faq', 'calcH', 'calcIntro', 'calc', 'relatedH', 'related', 'logH', 'updatedL', 'statusL', 'essayLink', 'hhLink', 'hhBack', 'about'];
const WR_CALC_KEYS = ['family', 'workers', 'workersHint', 'dep', 'depHint', 'depRow', 'kids', 'kidsHint', 'others', 'othersHint', 'food', 'foodL', 'foodHint', 'minus', 'plus', 'resEb', 'status', 'year', 'totalSub', 'payH', 'payF', 'payNote', 'foodH', 'foodF', 'foodNote', 'totalH', 'biH', 'biRow', 'biF', 'biNote', 'noJs', 'shareH', 'shareT'];
const WRF_BY = Object.fromEntries(WRF.facts.map(f => [f.id, f]));
// calc の値は事実の id か comparison.{key}（比較の行だけに使う、政策ではない数字）
const wrVal = k => (k.startsWith('comparison.') ? WRF.comparison[k.slice(11)] : (WRF_BY[k] || {}).value);
{
  if (!WR_DAY.test(WRP.published || '') || !WR_DAY.test(WRP.updated || '') || !WRP.log || !WRP.log.length) throw new Error('WRP: needs published, updated (YYYY-MM-DD) and a log');
  if (WRP.log[0].date !== WRP.updated) throw new Error(`WRP: the newest log entry must have the date of updated (${WRP.updated})`);
  WRP.log.forEach((x, i) => { if (i && WRP.log[i - 1].date < x.date) throw new Error(`WRP log ${x.date}: not newest first`); });
  for (const id of WRP.essays || []) if (!ESSAYS.some(e => e.id === id)) throw new Error(`WRP: unknown essay ${id}`);
  for (const f of WRF.facts) {
    if (!f.source || !f.asOf || !(f.date || f.period) || !WR_STATUS.includes(f.status)) throw new Error(`worker-relief-2026.json ${f.id}: needs a source, asOf, a date or period and a status (${WR_STATUS.join('/')})`);
    if (f.asOf > WRP.updated) throw new Error(`worker-relief-2026.json ${f.id}: checked after the page's updated date`);
  }
  for (const k of Object.values(WRF.calc)) if (typeof wrVal(k) !== 'number') throw new Error(`worker-relief-2026.json calc: unknown fact ${k}`);
  for (const l of LANGS) {
    const W = WRP[l];
    if (!W) throw new Error(`WRP: missing ${l}`);
    for (const f of WR_FIELDS) if (!W[f] || (Array.isArray(W[f]) && !W[f].length)) throw new Error(`WRP: missing ${l}.${f}`);
    for (const k of WR_CALC_KEYS) if (typeof W.calc[k] !== 'string' || !W.calc[k]) throw new Error(`WRP: missing ${l}.calc.${k}`);
    for (const k of WR_STATUS) if (!W.statusL[k]) throw new Error(`WRP: missing ${l}.statusL.${k}`);
    for (const x of WRP.log) if (!x[l]) throw new Error(`WRP: log ${x.date} missing ${l}`);
    if (W.answer.length !== WRP.ja.answer.length || W.timeline.length !== WRP.ja.timeline.length || W.sections.length !== WRP.ja.sections.length || W.faq.length !== WRP.ja.faq.length) throw new Error(`WRP.${l}: answer, timeline, sections or faq differ in length from ja`);
    W.answer.forEach((a, i) => { if (a[2] !== WRP.ja.answer[i][2] || !WR_STATUS.includes(a[2])) throw new Error(`WRP.${l}.answer ${i}: status must match ja`); });
    W.timeline.forEach((t, i) => { if (t[0] !== WRP.ja.timeline[i][0]) throw new Error(`WRP.${l}.timeline ${i}: date must match ja`); });
    W.sections.forEach((s, i) => { if (s[0] !== WRP.ja.sections[i][0]) throw new Error(`WRP.${l}.sections ${i}: id must match ja`); });
    const refs = JSON.stringify(W).match(/\[(\d+)\]/g) || [];
    for (const r of refs) if (!WRP.sources.some(x => `[${x.n}]` === r)) throw new Error(`WRP.${l}: unknown source ${r}`);
    for (const m of JSON.stringify(W).matchAll(ESSAY_LINK)) if (!/^\/(essays|calc|guides|timeline|data|pilots)\//.test(m[2])) throw new Error(`WRP.${l}: odd link ${m[2]}`);
    // hi はひらがな・漢字や isolate の字を入れない。ar はラテン文字（と $・¥）を LRI/PDI で囲む（エッセイと同じ。{n} などの差し込みと {文|/path} のリンク先は除く）
    const strs = []; (function walk(v) { if (typeof v === 'string') strs.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(W);
    if (l === 'hi') for (const t of strs) if (/[　-鿿＀-￯⁦-⁩]/.test(t)) throw new Error(`WRP.hi: CJK or isolate characters: ${t.slice(0, 60)}`);
    if (l === 'ar') for (const t of strs) if (/[A-Za-z$¥]/.test(t.replace(ESSAY_LINK, '$1').replace(/\{\w+\}/g, '').replace(/\[\d+\]/g, '').replace(/⁦[^⁩]*⁩/g, '').replace(/^(decided|considering|reported|open|wr-[a-z-]+)$/, '').replace(/^\/[a-z0-9\/?=&.-]*$/, ''))) throw new Error(`WRP.ar: Latin letters or digits outside LRI/PDI: ${t.slice(0, 60)}`);
  }
}
// 計算機に渡す数字（data/worker-relief-2026.json の calc が指す事実の値）と、言語ごとの書式（わが家のBI計算機と同じ HOUSEHOLD.fmt）
const WR_D = Object.fromEntries(LANGS.map(l => [l, { def: WRP.def, fmt: HOUSEHOLD.fmt[l], ...Object.fromEntries(Object.entries(WRF.calc).map(([k, id]) => [k, wrVal(id)])) }]));
const WR_CTX = Object.fromEntries(LANGS.map(l => [l, wrJs.context(l, WR_D[l], WRP[l].calc)]));
// 節の中身: 文字列は段落、配列は箇条書き、{t} は表（行は改行、セルは " | "）、{qa} は小見出しつきの問いと答え
const wrBlock = fn => p => Array.isArray(p) ? `<ul class="g-list">${p.map(x => `<li>${fn(x)}</li>`).join('')}</ul>`
  : p.t ? (() => { const [head, ...rows] = p.t.split('\n').map(r => r.split(' | ')); return `<div class="wr-tab"><table><thead><tr>${head.map(c => `<th scope="col">${fn(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr${i === 4 ? ' class="wr-max"' : ''}><th scope="row">${fn(r[0])}</th>${r.slice(1).map(c => `<td>${fn(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; })()
  : p.qa ? `<div class="wr-qa">${p.qa.map(([q, a]) => `<h3>${fn(q)}</h3><p>${fn(a)}</p>`).join('')}</div>` : `<p>${fn(p)}</p>`;
// 計算機の結果のシェア: 投稿文に入るのは結果の金額だけ。URL は入力を含まないページの URL（?s=wrr-経路）
const wrShare = (lang, s) => { const C = WRP[lang].calc, head = C.shareT.replace('{n}', WR_CTX[lang].yen(WR_CTX[lang].calc(s).pay)); return channelShare(lang, head, k => `${wrpAbs(lang)}?s=wrr-${k}`, { primary: T[lang].calcShareX, label: C.shareH, id: 'wrShare', order: CH_ORDER[lang].filter(k => k !== 'hb') }).replace('id="wrShare"', `id="wrShare" data-head="${esc(head)}"`); };
// ビルド時の照合: 計算機の結果を、データファイルの数字から別に計算した値とくらべる（入力の組み合わせをいくつか）
{
  const v = id => wrVal(WRF.calc[id]), bad = [];
  for (const w of [0, 1, 2, 3]) for (const d of [0, 1, 3]) for (const c of [0, 1, 4]) for (const o of [0, 2]) for (const f of [0, 1, 45000, 83333]) {
    if (d > w) continue;
    const r = WR_CTX.en.calc({ w, d, c, o, f }), k = w - d; // d: 第3号被保険者（対象外）
    const pay = k ? v('perWorker') * k + v('perChild') * c : 0, food = Math.round(f * 12 * (v('rateNow') - v('rateCut')) / (100 + v('rateNow'))), bi = v('bi') * 12 * (w + c + o);
    if (r.pay !== pay || r.food !== food || r.total !== pay + food || r.bi !== bi) bad.push(JSON.stringify({ w, d, c, o, f, r }));
  }
  if (bad.length) throw new Error(`worker relief calculator differs from data/worker-relief-2026.json: ${bad.slice(0, 3).join('; ')}`);
  if (/\b(25000|5000|108)\b|\b[0-9] ?\/ ?108/.test(wrJs.CLIENT)) throw new Error('src/worker-relief.js: amounts and rates come from data/worker-relief-2026.json, not the code');
}
const WR_CSS = `<style>
.fnref+.fnref{margin-inline-start:5px}
.wr-tldr{margin:0;padding:6px 16px 16px;font-size:1.05rem;line-height:1.85;font-weight:600;overflow-wrap:anywhere}
.wr-tldr+dl{border-top:1px solid var(--line)}
.wr-tab{margin-top:10px;border:1px solid var(--line);border-radius:12px;background:var(--surface);overflow:hidden}
.wr-tab table{width:100%;border-collapse:collapse;font-size:.9rem;line-height:1.6;font-variant-numeric:tabular-nums}
.wr-tab th,.wr-tab td{padding:9px 12px;text-align:start;vertical-align:top;border-top:1px solid var(--line);overflow-wrap:break-word}
.wr-tab thead th{border-top:0;font-size:.8125rem;color:var(--muted)}
.wr-tab tr.wr-max{background:color-mix(in srgb,var(--gold) 14%,transparent)}
@media (max-width:520px){.wr-tab th,.wr-tab td{padding:8px 8px}.wr-tab table{font-size:.84rem}}
.wr-qa h3{margin:18px 0 4px;font-family:var(--f-body);font-weight:700;font-size:1rem}
.wr-qa p{margin:0}
.wr-ans{display:grid;gap:0;margin-top:8px;border:1px solid color-mix(in srgb,var(--gold) 45%,var(--line));border-inline-start:4px solid var(--gold);border-radius:14px;background:var(--surface);overflow:hidden}
.wr-ans>h2{margin:0;padding:14px 16px 4px;font-family:var(--f-body);font-weight:700;font-size:1.1rem;color:var(--gold)}
.wr-ans dl{margin:0;display:grid}
.wr-ans dl div{display:grid;grid-template-columns:minmax(6em,22%) 1fr;gap:4px 14px;padding:12px 16px;border-top:1px solid var(--line)}
.wr-ans dl div:first-child{border-top:0}
.wr-ans dt{font-weight:700;font-size:.95rem}
.wr-ans dd{margin:0;font-size:.95rem;line-height:1.75;min-width:0;overflow-wrap:anywhere}
@media (max-width:520px){.wr-ans dl div{grid-template-columns:1fr}}
.wr-st{display:inline-block;margin-inline-start:6px;padding:0 8px;border-radius:999px;border:1px solid currentColor;font-size:.72rem;font-weight:700;line-height:1.7;white-space:nowrap;vertical-align:.1em}
.wr-st.decided{color:var(--pos)}.wr-st.considering{color:var(--amber)}.wr-st.reported{color:var(--muted)}.wr-st.open{color:var(--stamp)}
.wr-open{margin:0;padding:12px 16px 16px;border-top:1px solid var(--line);display:grid;gap:6px}
.wr-open h3{margin:0;font-family:var(--f-body);font-weight:700;font-size:.95rem;color:var(--stamp)}
.wr-open ul{margin:0;padding-inline-start:1.2em;display:grid;gap:4px;font-size:.92rem;line-height:1.7}
.wr-asof{margin:0;font-size:.84rem;color:var(--muted)}
.wr-legend{margin:0;font-size:.8125rem;line-height:1.9;color:var(--muted)}
.wr .tl-when .wr-st{margin-inline-start:8px}
.wr .hh-form{margin-top:4px}
.wr .cx-res{margin-top:4px}
.wr .wr-ans{padding:0;margin-top:16px}
.wr-tldr{padding-bottom:12px}
.wr-go{margin:0;padding:0 16px 16px}.wr-go .btn{width:100%;max-width:24rem;min-height:48px;white-space:normal;text-align:center}
.wr-go .wr-gob{background:var(--cta);color:var(--cta-ink);border-radius:12px;font-size:1rem}.wr-go .wr-gob:hover{background:var(--cta-hover)}
.wr .fn li,.wr sup.fnref a{scroll-margin-top:calc(var(--bar-h,56px) + 24px)}
.wr-ans dd .wr-st{margin-inline-start:0}.wr-ans dd .fnref{margin-inline-end:5px}
.wr-go+dl{border-top:1px solid var(--line)}
@media (max-width:520px){.wr .wr-ans dl div{grid-template-columns:6.2em 1fr;padding:9px 16px;gap:4px 10px}.wr .wr-ans dt,.wr .wr-ans dd{font-size:.88rem;line-height:1.6}}
.wr-ans.wr-un .wr-open{border-top:0}
.wr-note{margin:0;font-size:.84rem;line-height:1.75;color:var(--muted)}
.g-fold details{border:1px solid var(--line);border-radius:12px;background:var(--surface);padding:0 16px}
.g-fold details[open]{padding-bottom:16px}
.g-fold summary,.g-old summary{display:flex;align-items:center;gap:10px;min-height:52px;cursor:pointer;list-style:none}
.g-fold summary::-webkit-details-marker,.g-old summary::-webkit-details-marker{display:none}
.g-fold summary::after,.g-old summary::after{content:"";flex:none;width:7px;height:7px;margin-inline-start:auto;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg)}
.g-fold details[open] summary::after,.g-old[open] summary::after{transform:translateY(1px) rotate(-135deg)}
.g-fold summary h2{font-family:var(--f-body);font-weight:700;font-size:1.05rem;line-height:1.5}
.g-fold details>*+*{margin-top:10px}
.g-old{margin-bottom:14px}.g-old summary{min-height:44px;font-size:.92rem;font-weight:700;color:var(--muted)}
.g-fold .fn{margin:0;padding:0;border:0}
.nx{display:grid;gap:8px;margin-top:8px;padding:0}.nx h3{margin:0;font-family:var(--f-body);font-weight:700;font-size:1.05rem}
.nx ul{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--surface);overflow:hidden}.nx li+li{border-top:1px solid var(--line)}
.nx a{display:grid;gap:2px;padding:12px 16px;text-decoration:none;line-height:1.6}.nx b{color:var(--accent);text-decoration:underline;text-underline-offset:4px}.nx span{font-size:.88rem;color:var(--muted)}
.wr article>.shr-top{margin-top:18px}
.rn-c ul{display:grid;gap:0;margin:0;padding:0;list-style:none}.rn-c li+li{border-top:1px solid var(--line)}.rn-c a{display:block;padding:11px 0;font-weight:700;line-height:1.55}
</style>`;
// ガイドの共通部品: 閉じておく節（文字は HTML に残る）・目次・年表。脚注や目次から飛んだら FOLD_JS が開く
const gFold = (id, h, inner) => `<section class="g-sec g-fold" id="${id}"><details><summary><h2>${esc(h)}</h2></summary>${inner}</details></section>`;
const gToc = (lang, toc) => `<details class="es-toc-m g-toc-m"><summary>${esc(T[lang].essayToc)}</summary><nav aria-label="${esc(T[lang].essayToc)}"><ol>${toc.map(([id, h]) => `<li><a href="#${id}">${esc(h)}</a></li>`).join('')}</ol></nav></details>`;
// 年表は、更新日までのできごとの新しい5件とこれからの予定だけを開いて見せ、それより前は閉じておく
const gTimeline = (lang, list, updated, fn, chip) => {
  const past = list.filter(x => x[0].length === 10 && x[0] <= updated).length, cut = Math.max(0, past - 5);
  const li = ([iso, when, t, st]) => `<li class="tl-item"><div class="tl-when"><time${/^\d{4}(-\d\d(-\d\d)?)?$/.test(iso) ? ` datetime="${iso}"` : ''}>${esc(when)}</time>${chip(st)}</div><p>${fn(t)}</p></li>`;
  const old = list.slice(0, cut), now = list.slice(cut);
  return `${old.length ? `<details class="g-old"><summary>${esc(T[lang].gOlder.replace('{n}', old.length))}</summary><ol class="tl g-tl">${old.map(li).join('')}</ol></details>` : ''}<ol class="tl g-tl">${now.map(li).join('')}</ol>`;
};
const FOLD_JS = `<script>(function(){function o(h,s){var t;try{t=h.length>1&&document.getElementById(decodeURIComponent(h.slice(1)))}catch(e){}if(!t)return;var c=0,k=t.classList.contains('g-fold')&&t.firstElementChild;if(k&&!k.open){k.open=true;c=1}for(var p=t.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open){p.open=true;c=1}if(c&&s)t.scrollIntoView()}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(a){o(a.getAttribute('href'));var m=a.closest('.g-toc-m');if(m)m.open=false}});addEventListener('hashchange',function(){o(location.hash,1)});o(location.hash,1);
addEventListener('beforeprint',function(){[].forEach.call(document.querySelectorAll('.g-fold>details,.g-old'),function(d){d.open=true})})})()</script>`;
function wrpPage(lang) {
  const L = T[lang], W = WRP[lang], C = W.calc, X = WR_CTX[lang], home = urlPath(lang), url = wrpAbs(lang), rtl = RTL.has(lang), arrow = rtl ? '←' : '→';
  const seen = new Set();
  const fn = t => esc(t).replace(ESSAY_LINK, (_, txt, href) => `<a href="${urlPath(lang)}${href.slice(1)}">${txt}</a>`).replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const plain = t => String(t).replace(ESSAY_LINK, '$1').replace(/\s*\[\d+\]/g, '').trim();
  const chip = k => k ? `<span class="wr-st ${k}">${esc(W.statusL[k])}</span>` : '';
  const sec = (id, h, inner) => `<section class="g-sec" id="${id}"><h2>${esc(h)}</h2>${inner}</section>`;
  const s0 = X.parse({});
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: W.short, item: url } ] },
    { '@context': 'https://schema.org', '@type': 'Article', headline: updTitle(W.title, WRP.updated, lang), description: W.desc, inLanguage: LANG_TAG[lang], datePublished: WRP.published, dateModified: WRP.updated,
      author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) },
      mainEntityOfPage: url, image: ogImage(`guide/${lang}/${WRP.id}.jpg`), isBasedOn: `${SITE_URL}/worker-relief-2026.json` },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [...W.faq, ...W.sections.flatMap(([, , ps]) => ps.flatMap(p => p.qa || []).slice(1))].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) },
  ];
  const toc = [['wr-calc', W.calcH], ['wr-open', W.openH], W.sections[1].slice(0, 2), W.sections[0].slice(0, 2), ...W.sections.slice(2).map(([id, h]) => [id, h]), ['wr-dates', W.timelineH], ['wr-faq', W.faqH], ['wr-about', L.gAboutH], ['wr-log', W.logH], ['wr-src', L.essaySources]];
  const sources = WRP.sources.map(x => `<li id="fn-${x.n}"><a href="${esc(x.url)}" target="_blank" rel="noopener" dir="auto">${esc(typeof x.label === 'string' ? x.label : (x.label[lang] || x.label.en))}</a> <a class="fnback" href="#ref-${x.n}" aria-label="↩">↩</a></li>`).join('');
  const secs = (a, z) => W.sections.slice(a, z).map(([id, h, paras]) => sec(id, h, paras.map(wrBlock(fn)).join(''))).join('\n');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(W.short)}</li></ol></nav>
<main class="guide wr">
<article>
<header class="orgs-head"><p class="eyebrow">${esc(W.eb)}</p><h1>${h1Html(updTitle(W.title, WRP.updated, lang), lang)}</h1><p class="byline">${esc(L.essayBy)} · <time datetime="${WRP.updated}">${esc(W.updatedL)} ${esc(longDate(WRP.updated, lang))}</time></p></header>
<section class="wr-ans" id="wr-answer" aria-labelledby="wr-ans-h"><h2 id="wr-ans-h">${esc(W.answerH)}</h2><p class="wr-tldr">${fn(W.tldr)}</p><p class="wr-go"><a class="btn wr-gob" href="#wr-calc">${esc(W.calcH)} ↓</a></p><dl>${W.answer.map(([k, v, st]) => `<div><dt>${esc(k)}</dt><dd>${fn(v)}${chip(st)}</dd></div>`).join('')}</dl></section>
<p class="cx-idx"><a href="${esc(WRP.official)}" target="_blank" rel="noopener">${esc(W.officialL)} ↗</a></p>
${shareRow(lang, W.title, url, { compact: true, mk: k => `${url}?s=${k}` })}
${gToc(lang, toc)}
<section class="g-sec" id="wr-calc"><h2>${esc(W.calcH)}</h2>
<noscript><p class="hh-nojs">${esc(C.noJs)}</p></noscript>
<form class="cx-form hh-form" id="wr" onsubmit="return false"><div class="hh-ctl" id="wrCtl">${X.controls(s0)}</div></form>
<p class="hh-sr" id="wrLive" aria-live="polite"></p>
<section class="cx-res hh-res" id="wrRes">${X.result(s0)}</section>
<p class="wr-note">${fn(W.calcIntro)}</p>
${nextSteps(lang, lang === 'ja' ? ['h27', 'jb', 'cal', 'city'] : ['h27', 'jb', 'hh'])}
${wrShare(lang, s0)}
</section>
<section class="wr-ans wr-un" id="wr-open"><div class="wr-open"><h3>${esc(W.openH)}</h3><ul>${W.open.map(x => `<li>${fn(x)}</li>`).join('')}</ul></div></section>
${secs(1, 2)}
${secs(0, 1)}
${secs(2, -2)}
${W.sections.slice(-2).map(([id, h, paras]) => gFold(id, h, paras.map(wrBlock(fn)).join(''))).join('\n')}
${sec('wr-dates', W.timelineH, gTimeline(lang, W.timeline, WRP.updated, fn, chip))}
${sec('wr-faq', W.faqH, `<div class="faq">${W.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${fn(a)}</p></details>`).join('')}</div>`)}
${gFold('wr-about', L.gAboutH, `<p class="wr-asof">${esc(W.asOf)}</p><p class="wr-legend">${WR_STATUS.map(k => chip(k)).join(' ')} ${esc(W.legend)}</p>${W.lead.map(p => `<p>${fn(p)}</p>`).join('')}`)}
${emcSection(lang, 'wrp')}
${gFold('wr-log', W.logH, `<ol class="g-log">${WRP.log.map(x => `<li><time datetime="${x.date}">${esc(longDate(x.date, lang))}</time> ${esc(x[lang] || x.en)}</li>`).join('')}</ol>`)}
${gFold('wr-src', L.essaySources, `<div class="fn"><ol>${sources}</ol></div>`)}
</article>
<p class="back"><a class="btn line" href="${home}">${rtl ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  const script = `<script>(function(){var D=${jsonScript(WR_D[lang])},L=${jsonScript(C)},LANG=${JSON.stringify(lang)};${wrJs.CLIENT}${wrJs.BOOT}})()</script>`;
  return shell(lang, { title: `${updTitle(W.title, WRP.updated, lang)} | ${L.title}`, desc: clip(W.desc, lang), hrefFor: wrpAbs, pathFor: wrpPath, ld, ogType: 'article', body, script: shareScript(L) + FOLD_JS + script + ecCopyScript(L), image: ogImage(`guide/${lang}/${WRP.id}.jpg`), extraHead: HH_CSS + '\n' + WR_CSS + '\n' });
}
// ---- /calc/2027/ のページ（上の H27）。支援金の数字は WR_D（data/worker-relief-2026.json の calc）、食費の初期値は data/household-food-2025.json
const H27_FOOD = require('./data/household-food-2025.json').rows;
const h27Avg = H27_FOOD.map((r, i) => { if (r.size !== i + 1) throw new Error('household-food-2025.json: sizes must run 1, 2, 3…'); return Math.round((r.food - r.alcohol - r.eatingOut) / 1000) * 1000; });
const H27_D = Object.fromEntries(H27.LANGS.map(l => [l, { ...WR_D[l], def: { w: 2, c: 2, o: 0, inc: [4000000, 2000000], dep: [0, 0], sp: ['', ''], k: 0, f: null }, fmt: undefined, bi: undefined, food: h27Avg, months: 9, top: H27.TOP, newInc: 3000000, man: l === 'ja', unit: l === 'ja' ? 10000 : 1, step: l === 'ja' ? 1 : 10000 }]));
const H27_CTX = Object.fromEntries(H27.LANGS.map(l => [l, H27.context(l, H27_D[l], H27.TEXT[l])]));
// 照合: 資料の線（しきい値の前後）・子ども2人の上限・ガイドの年収別の表・食料品の計算を、別に計算した値とくらべる
{
  const X = H27_CTX.en, f = id => WRF_BY[id].value, bad = [], eq = (n, a, b) => { if (a !== b) bad.push(`${n}: ${a} (want ${b})`); };
  const [flat, max, child] = [f('fy2027Flat'), f('fy2027MaxPerWorker'), f('fy2027PerChild')];
  for (const [inc, want] of [[0, 0], [f('fy2027Floor'), 0], [f('fy2027Floor') + 1, flat], [f('fy2027PhaseInStart'), flat], [f('fy2027PhaseInEnd'), max], [f('fy2027PhaseOutStart'), max], [f('fy2027Ceiling'), 0], [f('fy2027Ceiling') - 1, 1000], [2e7, 0]]) eq(`support(${inc}, 0)`, X.support(inc, 0), want);
  // 特例加算: 112万〜169万円で社会保険料が13万円を超える人は最大額。答えがなければ両方（幅）、第3号被保険者は0円
  { const a = f('fy2027TopUpFrom'), z = f('fy2027PhaseInEnd'), st = (inc, sp, dep, c = 0) => X.calc({ w: 1, c, o: 0, inc: [inc], sp: [sp], dep: [dep], k: 0, f: 0 });
    for (const [inc, want] of [[a - 1, flat], [a, max], [1500000, max], [z, max], [z + 1, max]]) eq(`top-up ${inc}`, X.support(inc, 0, true), want);
    for (const c of [0, 1, 2]) { const low = X.support(1500000, c), add = c * child; eq(`1.5M yes ${c}`, st(1500000, 'y', 0, c).pay, max + add); eq(`1.5M no ${c}`, st(1500000, 'n', 0, c).payHi, low); const u = st(1500000, '', 0, c); eq(`1.5M unknown ${c}`, `${u.pay}-${u.payHi}`, `${low}-${max + add}`); eq(`category 3 ${c}`, st(1500000, 'y', 1, c).payHi, 0); }
    for (const inc of [a - 1, z, 4000000]) eq(`no question at ${inc}`, X.ask({ inc: [inc], dep: [0] }, 0), false); }
  eq('support(0, 2)', X.support(0, 2), 0); eq('support(max, 2)', X.support(f('fy2027PhaseInEnd'), 2), max + 2 * child);
  if (!(X.support(f('fy2027CeilingTwoKids'), 2) > 0 && X.support(f('fy2027CeilingTwoKids') + 10000, 2) === 0)) bad.push('the limit with two children is not fy2027CeilingTwoKids');
  const tab = WRP.ja.sections.find(s => s[0] === 'wr-table')[2].find(p => p.t).t.split('\n').map(r => r.split(' | '));
  for (const r of tab) { const m = r[0].match(/^(\d+)万円$/); if (m) { const n = r[1].match(/約(\d+)万?([\d,]*)/), v = /^約\d+万/.test(r[1]) ? n[1] * 1e4 + (+n[2].replace(/,/g, '') || 0) : +r[1].match(/約([\d,]+)円/)[1].replace(/,/g, ''); eq(`guide table ${r[0]}`, X.support(m[1] * 1e4, 0), v); } }
  for (const food of [0, 33000, 80000, 1000000]) { const r = X.calc({ w: 0, c: 3, o: 1, inc: [], dep: [], sp: [], k: 0, f: food }), y = food / 1.08 * 0.07; eq(`food ${food}`, r.food, Math.round(y * 12 / 1000) * 1000); eq(`food Apr-Dec ${food}`, r.food9, Math.round(y * 9 / 1000) * 1000); eq('no earner', r.pay, 0); }
  if (bad.length) throw new Error(`/calc/2027/: ${bad.join('; ')}`);
  if (/\b(5000|27000|25000|560000|1190000|1690000|2800000|4800000|1120000|130000|108)\b/.test(H27.CLIENT + wrJs.SUPPORT)) throw new Error('src/home-2027.js: amounts and rates come from the data files, not the code');
  for (const l of H27.LANGS) { const t = JSON.stringify(H27.TEXT[l]); for (const k of Object.keys(H27.TEXT.ja)) if (!H27.TEXT[l][k] || (Array.isArray(H27.TEXT.ja[k]) && H27.TEXT[l][k].length !== H27.TEXT.ja[k].length)) throw new Error(`home-2027: ${l}.${k}`); H27.SOURCES.forEach((_, i) => { if (!t.includes(`[${i + 1}]`)) throw new Error(`home-2027: ${l}: source ${i + 1} is not cited`); }); }
}
// 結果のカード（合計を1万円単位に丸めた数だけ。0〜TOP）: [題, 説明, カードの3行]。og.js が画像に、src/worker.js が /calc/2027/?r={数} で使う
const h27Card = (l, k) => { const X = H27_CTX[l], M = H27.TEXT[l], o = { n: X.about(k * 10000) }; return [M.cardT, M.cardD, M.ogLead, M.ogMain, M.ogSub].map(t => cfill(t, o)); };
{
  const list = Object.fromEntries(H27.LANGS.map(l => [l, Object.fromEntries(Array.from({ length: H27.TOP + 1 }, (_, k) => [k, h27Card(l, k)]))]));
  const file = path.join(__dirname, 'src/home-2027-cards.json'), json = JSON.stringify(list) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
}
const H27_CSS = `<style>.h7-sp{flex-basis:100%;margin:0;font-size:.9rem;line-height:1.5;font-weight:700}#h7Ctl input{scroll-margin-top:210px}.h7-h{margin:0;font-family:var(--f-body);font-size:1.05rem}.h7-cal{margin-top:-6px}.h7-st{margin:0;padding:10px 14px;border-inline-start:4px solid var(--amber);border-radius:10px;background:var(--surface);font-size:.92rem;line-height:1.7}.h7-re{min-height:44px;padding:0 6px;border:0;background:none;color:var(--accent);font:inherit;font-weight:700;text-decoration:underline;cursor:pointer}#h7Ctl .cx-own+.cx-own{margin-top:10px}#h7Top{gap:0 14px}#h7Top .cx-total{font-size:clamp(1.7rem,8vw,2.7rem)}.h7-dep{display:flex;align-items:center;gap:10px;min-height:44px;font-size:.9rem;line-height:1.5;cursor:pointer}.h7-dep input{flex:none;width:20px;height:20px;accent-color:var(--accent)}.h7-q{display:grid;gap:8px;margin:4px 0 8px;padding:12px 14px;border-inline-start:4px solid var(--amber);border-radius:10px;background:var(--surface);font-size:.94rem;line-height:1.6}.h7-q p{margin:0}</style>`;
function h27Page(lang) {
  const L = T[lang], M = H27.TEXT[lang], X = H27_CTX[lang], s0 = H27_D[lang].def, home = urlPath(lang), url = h27Abs(lang), head = X.shareText(s0), r0 = X.card(s0), seen = new Set();
  const fn = t => esc(t).replace(/\{([^|}]+)\|([^}]+)\}/g, (_, x, p) => `<a href="${home}${p.slice(1)}">${x}</a>`).replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) }, { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) }, { '@type': 'ListItem', position: 3, name: M.short, item: url } ] },
    { '@type': 'WebApplication', name: M.short, url, description: M.desc, applicationCategory: 'FinanceApplication', operatingSystem: 'Any', inLanguage: LANG_TAG[lang], isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' } }] };
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(M.short)}</li></ol></nav>
<main class="cx wr">
<header class="orgs-head"><p class="eyebrow">${esc(M.eb)}</p><h1>${esc(M.h1)}</h1><p class="orgs-intro">${esc(M.intro)}</p><p class="h7-st">${esc(M.status)}</p></header>
<noscript><p class="hh-nojs">${esc(M.noJs)}</p></noscript>
<form class="cx-form hh-form" id="h7" onsubmit="return false"><div class="aid-top" id="h7Top" aria-live="polite" aria-atomic="true">${X.top(s0)}</div><div id="h7Ctl" style="display:grid;gap:20px">${X.controls(s0)}</div><p class="hh-note">${esc(M.privacy)}</p></form>
<section class="cx-res hh-res" id="h7Res">${X.result(s0)}</section>
<div class="aid-share">${channelShare(lang, head, k => `${url}?r=${r0}&s=h27-${k}`, { primary: L.calcShareX, label: M.shareH, id: 'h7Share', page: url }).replace('id="h7Share"', `id="h7Share" data-head="${esc(head)}" data-r="${r0}"`)}</div>
<section class="g-sec"><h2>${esc(M.diffH)}</h2><ul class="g-list">${M.diff.map(t => `<li>${fn(t)}</li>`).join('')}</ul></section>
<section class="g-sec cx-note"><h2>${esc(M.noteH)}</h2><ul class="g-list">${M.notes.map(t => `<li>${fn(t)}</li>`).join('')}</ul></section>
<section class="g-sec"><h2>${esc(M.srcH)}</h2><div class="fn"><ol>${M.srcs.map((t, i) => `<li id="fn-${i + 1}"><a href="${esc(H27.SOURCES[i])}" target="_blank" rel="noopener" dir="auto">${esc(t)}</a> <a class="fnback" href="#ref-${i + 1}" aria-label="↩">↩</a></li>`).join('')}</ol></div></section>
${readNext(lang, ['wrp', 'jb', 'hh'], 'h27')}
<p class="back"><a class="btn line" href="${calcPath(lang)}">← ${esc(L.calcTitle)}</a></p>
</main>`;
  const keep = ['famH', 'w', 'wH', 'c', 'cH', 'o', 'oH', 'incH', 'payer', 'incUnit', 'yen', 'incN', 'depH', 'depN', 'foodH', 'foodL', 'foodN', 'avg', 'avgTop', 'avgBack', 'minus', 'plus', 'topEb', 'year', 'split', 'resH', 'payL', 'eachL', 'none', 'noW', 'saveL', 'saveF', 'fyL', 'fyS', 'calL', 'calS', 'resN', 'dep3', 'spQ', 'spY', 'spN', 'spU', 'spH', 'range', 'rangeN', 'depW', 'payN', 'about', 'under', 'over', 'shareT'];
  const script = `<script>(function(){var D=${jsonScript(H27_D[lang])},L=${jsonScript(Object.fromEntries(keep.map(k => [k, M[k]])))},LANG=${JSON.stringify(lang)};${H27.CLIENT}${H27.BOOT}})()</script>${shareScript(L)}`;
  return shell(lang, { title: `${M.title} | ${L.title}`, desc: clip(M.desc, lang), hrefFor: h27Abs, pathFor: h27Path, ld, ogType: 'website', body, script, image: ogImage(`h27/${lang}/index.jpg`), extraHead: HH_CSS + '\n' + WR_CSS + '\n' + AID_CSS + '\n' + H27_CSS + '\n' });
}
// ---- /calc/child-shares/ のページ（ja と en）。中身・計算は src/child-shares.js、金額・株価・為替は data/child-shares-2026.json
// 照合: ブラウザと同じ計算を、別の書き方（1年ずつかける）とくらべる。エッセイの株価・月あたりの額とも。脚注と出典、言語の過不足、コードに金額を書いていないか
{
  const bad = [], F = CS.F, es = ESSAYS.find(e => e.id === 'spacex-shares-trump-accounts');
  if (JSON.stringify(CS.TEXT.ja.srcs.length) !== JSON.stringify(CS.SOURCES.length)) bad.push('sources');
  for (const l of CS.LANGS) {
    const X = CS.CTX[l], M = CS.TEXT[l], d = CS.DATA[l].def, s = JSON.stringify(M);
    if (d.r !== 0) bad.push(`${l}: the starting rate must be 0`);
    for (const g of ['spacex', 'seed', 'dell']) for (const r of [-20, -5, 0, 3, 20]) {
      const G = CS.DATA[l].gifts[g], c = X.calc({ ...d, g, r }); let v = G; for (let i = 0; i < 18; i++) v += v * r / 100;
      if (Math.abs(c.value - v) > 1e-6 * v || Math.abs(c.month * 216 - G) > 1e-9 * G) bad.push(`${l} ${g} ${r}%: ${c.value} (want ${v})`);
    }
    for (const k of Object.keys(CS.TEXT.ja)) if (M[k] === undefined || (Array.isArray(CS.TEXT.ja[k]) && M[k].length !== CS.TEXT.ja[k].length)) bad.push(`${l}.${k}`);
    CS.SOURCES.forEach((_, i) => { if (!s.includes(`[${i + 1}]`)) bad.push(`${l}: source ${i + 1} is not cited`); });
    for (const n of [String(F.spacex.close), String(F.fx.jpyPerUsd), (F.spacex.shares * F.spacex.close).toFixed(2)]) if (!s.includes(n)) bad.push(`${l}: ${n} is not in the text`);
  }
  if (/151\.77|303\.54|161\.67/.test(CS.CLIENT + CS.BOOT)) bad.push('amounts belong in the data file, not the code');
  for (const l of LANGS) { const s = JSON.stringify(es.blocks[l]).replace(/(\d),(\d\d)(?!\d)/g, '$1.$2'); for (const n of [F.spacex.close.toFixed(2), (2 * F.spacex.close).toFixed(2), (2 * F.spacex.close / 216).toFixed(2)]) if (!s.includes(n)) bad.push(`essay ${l}: ${n}`); }
  if (bad.length) throw new Error(`/calc/child-shares/: ${bad.join('; ')}`);
}
const CS_CSS = `<style>.cs-sp{flex-basis:100%;margin:0;font-size:.95rem;line-height:1.5;font-weight:700}.cs-h{margin:0;font-family:var(--f-body);font-size:1.05rem}.cs-st{margin:0;padding:10px 14px;border-inline-start:4px solid var(--amber);border-radius:10px;background:var(--surface);font-size:.92rem;line-height:1.7}.cs-g .cx-chip span{gap:0 .6em;flex-wrap:wrap}.cs-g small{margin-inline-start:.6em;font-size:.8rem;font-weight:400}.cs-r{min-width:3.6em}#csCtl input{scroll-margin-top:210px}#csCtl .cx-own{margin-top:10px}#csTop{gap:0 14px}#csTop .cx-total{font-size:clamp(1.7rem,8vw,2.7rem)}</style>`;
function csPage(lang) {
  const L = T[lang], M = CS.TEXT[lang], X = CS.CTX[lang], s0 = CS.DATA[lang].def, home = urlPath(lang), url = csAbs(lang), head = X.shareText(s0), seen = new Set();
  const fn = t => esc(t).replace(/\{([^|}]+)\|([^}]+)\}/g, (_, x, p) => `<a href="${home}${p.slice(1)}">${x}</a>`).replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) }, { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) }, { '@type': 'ListItem', position: 3, name: M.short, item: url } ] },
    { '@type': 'WebApplication', name: M.short, url, description: M.desc, applicationCategory: 'FinanceApplication', operatingSystem: 'Any', inLanguage: LANG_TAG[lang], isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' } }] };
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(M.short)}</li></ol></nav>
<main class="cx wr">
<header class="orgs-head"><p class="eyebrow">${esc(M.eb)}</p><h1>${esc(M.h1)}</h1><p class="orgs-intro">${esc(M.intro)}</p><p class="cs-st">${esc(M.status)}</p></header>
<noscript><p class="hh-nojs">${esc(M.noJs)}</p></noscript>
<form class="cx-form hh-form" id="cs" onsubmit="return false"><div class="aid-top" id="csTop" aria-live="polite" aria-atomic="true">${X.top(s0)}</div><div id="csCtl" style="display:grid;gap:20px">${X.controls(s0)}</div><p class="hh-note">${esc(M.privacy)}</p></form>
<section class="cx-res hh-res" id="csRes">${X.result(s0)}</section>
<div class="aid-share">${channelShare(lang, head, k => `${url}?s=cs-${k}`, { primary: L.calcShareX, label: M.shareH, id: 'csShare', page: url }).replace('id="csShare"', `id="csShare" data-head="${esc(head)}"`)}</div>
<section class="g-sec"><h2>${esc(M.moreH)}</h2><ul class="g-list">${M.more.map(t => `<li>${fn(t)}</li>`).join('')}</ul></section>
<section class="g-sec cx-note"><h2>${esc(M.noteH)}</h2><ul class="g-list">${M.notes.map(t => `<li>${fn(t)}</li>`).join('')}</ul></section>
<section class="g-sec"><h2>${esc(M.srcH)}</h2><div class="fn"><ol>${M.srcs.map((t, i) => `<li id="fn-${i + 1}"><a href="${esc(CS.SOURCES[i])}" target="_blank" rel="noopener" dir="auto">${esc(t)}</a> <a class="fnback" href="#ref-${i + 1}" aria-label="↩">↩</a></li>`).join('')}</ol></div></section>
${readNext(lang, ['spacex-shares-trump-accounts', 'public-benefit-fund', 'ai'], 'cs')}
<p class="back"><a class="btn line" href="${calcPath(lang)}">← ${esc(L.calcTitle)}</a></p>
</main>`;
  const keep = Object.keys(M).filter(k => typeof M[k] === 'string' && !['title', 'short', 'eb', 'h1', 'desc', 'intro', 'status', 'privacy', 'noJs', 'noteH', 'moreH', 'srcH', 'shareH', 'now'].includes(k) && !k.startsWith('og'));
  const script = `<script>(function(){var D=${jsonScript(CS.DATA[lang])},L=${jsonScript(Object.fromEntries(keep.map(k => [k, M[k]])))},LANG=${JSON.stringify(lang)};${CS.CLIENT}${CS.BOOT}})()</script>${shareScript(L)}`;
  return shell(lang, { title: `${M.title} | ${L.title}`, desc: clip(M.desc, lang), hrefFor: csAbs, pathFor: csPath, ld, ogType: 'website', body, script, image: ogImage(`cs/${lang}/index.jpg`), extraHead: HH_CSS + '\n' + WR_CSS + '\n' + AID_CSS + '\n' + CS_CSS + '\n' });
}
// 照合: データファイルの事実ごとの digits（入れ子の配列はどれか1つ）が、各言語のページの本文（<main>）にあるか。計算式の「7/108」も
const wrpDrift = () => {
  const bad = [], v = id => wrVal(WRF.calc[id]), frac = `${v('rateNow') - v('rateCut')}/${100 + v('rateNow')}`;
  for (const l of LANGS) {
    const html = fs.readFileSync(path.join(OUT, l === DEFAULT_LANG ? '' : l, 'guides', WRP.id, 'index.html'), 'utf8');
    const text = html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/[⁦-⁩]/g, '');
    // 日本語・中国語の「2万5,000円」「6,000億円」も数として読む（元の数字の並びも残す）
    const big = text.replace(/(\d[\d,]*(?:\.\d+)?)\s?(億|亿|万)\s?(\d[\d,]*)?/g, (m, x, u, y) => `${m} ; ${Math.round(Number(x.replace(/,/g, '')) * (u === '万' ? 1e4 : 1e8) + (y ? Number(y.replace(/,/g, '')) : 0))}`);
    const nums = new Set((big.match(/\d[\d.,  ]*\d|\d/g) || []).map(x => x.replace(/\D/g, '')));
    const want = {};
    for (const f of WRF.facts) for (const d of f.digits || []) want[`${f.id}:${[].concat(d)[0]}`] = [].concat(d);
    const miss = Object.entries(want).filter(([, alts]) => !alts.some(x => nums.has(String(x).replace(/\D/g, '')))).map(([k, x]) => `${k}=${x[0]}`);
    if (!text.includes(frac)) miss.push(`formula ${frac}`);
    if (miss.length) bad.push(`${l} lacks ${miss.join(', ')}`);
  }
  return bad.length ? `WARNING: ${WRP.id}: numbers differ from data/worker-relief-2026.json: ${bad.join('; ')}; update WRP (all languages)` : '';
};

// ---- 国の給付金・支援金・補助金の一覧（/guides/japan-benefits-2026/）。「給付金はいつ・いくら？」に答える、いまあるもの・これから始まるもの・未定のものの一覧
// 中身は JB（data.js）、数字は data/japan-benefits-2026.json（事実ごとに出典・出典名（日英）・日付・確認日・status）。updated と log は WRP と同じ決まり。
// status: running（決定・実施中）、bill（法律は成立・実施前）、considering（政府が検討中）、reported（報道のみ）、undated（決まっているが日付は未定）、none（未定・予定なし）、ended（終了）。
// 就業者負担軽減支援金の数字は data/worker-relief-2026.json と同じ値にする（事実の wrp に WRF の id を書くと、ビルドが値と出典をくらべる）
const jbPath = l => `${urlPath(l)}guides/${JB.id}/`;
const jbAbs = l => SITE_URL + jbPath(l);
const JBF = require('./data/japan-benefits-2026.json');
const PICK = require('./src/benefits-pick.js');
for (const l of LANGS) { JB[l].pick = PICK[l]; if (PICK[l].items.length !== PICK.IDS.length) throw new Error(`benefits-pick ${l}: ${PICK.IDS.length} items`); }
const JB_STATUS = ['running', 'bill', 'considering', 'reported', 'undated', 'none', 'ended'];
const JB_FIELDS = ['title', 'short', 'eb', 'desc', 'asOf', 'tldr', 'nextH', 'next', 'calcH', 'calcIntro', 'calcMore', 'lead', 'answerH', 'answer', 'legend', 'openH', 'open', 'toc', 'listH', 'items', 'fieldL', 'scamH', 'scam', 'localH', 'local', 'timelineH', 'timeline', 'faqH', 'faq', 'relatedH', 'related', 'logH', 'updatedL', 'statusL', 'wrpLink', 'hhLink', 'about'];
const JB_ITEM_FIELDS = ['name', 'gist', 'amount', 'who', 'when', 'how'];
const JB_FIELD_L = ['amount', 'who', 'when', 'how', 'checked', 'more'];
{
  if (!WR_DAY.test(JB.published || '') || !WR_DAY.test(JB.updated || '') || !JB.log || !JB.log.length) throw new Error('JB: needs published, updated (YYYY-MM-DD) and a log');
  if (JB.log[0].date !== JB.updated) throw new Error(`JB: the newest log entry must have the date of updated (${JB.updated})`);
  JB.log.forEach((x, i) => { if (i && JB.log[i - 1].date < x.date) throw new Error(`JB log ${x.date}: not newest first`); });
  const ids = JB.items.map(x => x.id);
  if (new Set(ids).size !== ids.length) throw new Error('JB.items: duplicate id');
  for (const it of JB.items) {
    if (!JB_STATUS.includes(it.status) || !WR_DAY.test(it.checked || '') || it.checked > JB.updated) throw new Error(`JB.items ${it.id}: needs a status (${JB_STATUS.join('/')}) and a checked date no later than updated`);
    if (!JBF.facts.some(f => f.item === it.id)) throw new Error(`JB.items ${it.id}: no fact in data/japan-benefits-2026.json`);
    if (it.link && !/^\/(guides|essays|calc)\/[a-z0-9\/-]*$/.test(it.link)) throw new Error(`JB.items ${it.id}: odd link ${it.link}`);
  }
  for (const f of JBF.facts) {
    if (!f.id || !ids.includes(f.item) || !f.source || !/^https:\/\//.test(f.source) || !f.sourceLabel || !f.sourceLabel.ja || !f.sourceLabel.en || !f.asOf || !(f.date || f.period) || !JB_STATUS.includes(f.status) || !('value' in f)) throw new Error(`japan-benefits-2026.json ${f.id}: needs an item, value, source (https), sourceLabel.ja/en, asOf, a date or period and a status (${JB_STATUS.join('/')})`);
    if (f.asOf > JB.updated) throw new Error(`japan-benefits-2026.json ${f.id}: checked after the page's updated date`);
    // 就業者負担軽減支援金のページと同じ数字（言い換えない）
    if (f.wrp) { const w = WRF_BY[f.wrp]; if (!w || JSON.stringify(w.value) !== JSON.stringify(f.value) || w.source !== f.source) throw new Error(`japan-benefits-2026.json ${f.id}: must equal worker-relief-2026.json ${f.wrp} (value and source)`); }
  }
  if (new Set(JBF.facts.map(f => f.id)).size !== JBF.facts.length) throw new Error('japan-benefits-2026.json: duplicate fact id');
  for (const l of LANGS) {
    const J = JB[l];
    if (!J) throw new Error(`JB: missing ${l}`);
    for (const f of JB_FIELDS) if (!J[f] || (Array.isArray(J[f]) && !J[f].length)) throw new Error(`JB: missing ${l}.${f}`);
    for (const k of JB_STATUS) if (!J.statusL[k]) throw new Error(`JB: missing ${l}.statusL.${k}`);
    for (const k of JB_FIELD_L) if (!J.fieldL[k]) throw new Error(`JB: missing ${l}.fieldL.${k}`);
    for (const x of JB.log) if (!x[l]) throw new Error(`JB: log ${x.date} missing ${l}`);
    if (J.items.length !== JB.items.length) throw new Error(`JB.${l}.items: ${J.items.length} items, JB.items has ${JB.items.length}`);
    J.items.forEach((it, i) => {
      if (it.id !== JB.items[i].id) throw new Error(`JB.${l}.items ${i}: id ${it.id} must be ${JB.items[i].id}`);
      for (const f of JB_ITEM_FIELDS) if (typeof it[f] !== 'string' || !it[f]) throw new Error(`JB: missing ${l}.items.${it.id}.${f}`);
      if (it.more && !Array.isArray(it.more)) throw new Error(`JB.${l}.items.${it.id}.more: must be a list`);
      if ((it.more || []).length !== (JB.ja.items[i].more || []).length) throw new Error(`JB.${l}.items.${it.id}.more: differs in length from ja`);
    });
    if (J.answer.length !== JB.ja.answer.length || J.timeline.length !== JB.ja.timeline.length || J.faq.length !== JB.ja.faq.length || J.open.length !== JB.ja.open.length || J.next.length !== JB.ja.next.length || J.scam.length !== JB.ja.scam.length || J.local.length !== JB.ja.local.length) throw new Error(`JB.${l}: answer, open, timeline, faq, scam or local differ in length from ja`);
    J.answer.forEach((a, i) => { if (a[2] !== JB.ja.answer[i][2] || !JB_STATUS.includes(a[2])) throw new Error(`JB.${l}.answer ${i}: status must match ja`); });
    J.timeline.forEach((t, i) => { if (t[0] !== JB.ja.timeline[i][0] || t[3] !== JB.ja.timeline[i][3] || !JB_STATUS.includes(t[3])) throw new Error(`JB.${l}.timeline ${i}: date and status must match ja`); });
    const refs = JSON.stringify(J).match(/\[(\d+)\]/g) || [];
    for (const r of refs) if (!JB.sources.some(x => `[${x.n}]` === r)) throw new Error(`JB.${l}: unknown source ${r}`);
    for (const m of JSON.stringify(J).matchAll(ESSAY_LINK)) if (!/^\/(essays|calc|guides|timeline|data|pilots)\//.test(m[2])) throw new Error(`JB.${l}: odd link ${m[2]}`);
    const strs = []; (function walk(v) { if (typeof v === 'string') strs.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(J);
    if (l === 'hi') for (const t of strs) if (/[　-鿿＀-￯⁦-⁩]/.test(t)) throw new Error(`JB.hi: CJK or isolate characters: ${t.slice(0, 60)}`);
    if (l === 'ar') for (const t of strs) if (/[A-Za-z$¥]/.test(t.replace(ESSAY_LINK, '$1').replace(/\{\w+\}/g, '').replace(/\[\d+\]/g, '').replace(/⁦[^⁩]*⁩/g, '').replace(/^(running|bill|considering|reported|undated|none|ended|\d{4}-autumn|[a-z]+(-[a-z0-9]+)*)$/, '').replace(/^\/[a-z0-9\/?=&.-]*$/, ''))) throw new Error(`JB.ar: Latin letters or digits outside LRI/PDI: ${t.slice(0, 60)}`);
  }
  for (const s of JB.sources) if (!s.n || !/^https:\/\//.test(s.url) || !s.label || !s.label.ja || !s.label.en) throw new Error(`JB.sources ${s.n}: needs n, an https url and ja/en labels`);
  // 本文で使わない出典は載せない（ja で）
  for (const s of JB.sources) if (!JSON.stringify(JB.ja).includes(`[${s.n}]`)) throw new Error(`JB.sources ${s.n}: not cited in ja`);
  // データファイルの出典は、ページの出典の一覧にもある
  for (const f of JBF.facts) if (!JB.sources.some(s => s.url === f.source)) throw new Error(`japan-benefits-2026.json ${f.id}: source ${f.source} is not in JB.sources`);
}
const JB_CSS = `<style>
.wr-st.running{color:var(--pos)}.wr-st.bill{color:var(--accent)}.wr-st.undated{color:var(--amber)}.wr-st.none{color:var(--stamp)}.wr-st.ended{color:var(--muted);border-style:dashed}
.jb-ov{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:0;border:1px solid var(--line);border-radius:14px;background:var(--surface);overflow:hidden}
.jb-ov li{padding:12px 16px;border-top:1px solid var(--line);display:grid;gap:4px;min-width:0}
.jb-ov li:first-child{border-top:0}
.jb-ov .jb-n{font-weight:700;font-size:.98rem;line-height:1.6;overflow-wrap:anywhere}
.jb-ov .jb-n .wr-st{margin-inline-start:8px}
.jb-ov .jb-g{margin:0;font-size:.9rem;line-height:1.7;color:var(--muted);overflow-wrap:anywhere}
.jb-item h2 .wr-st{font-family:var(--f-body);font-size:.75rem;margin-inline-start:10px;vertical-align:.25em}
.jb-dl{margin:10px 0 0;display:grid;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--surface)}
.jb-dl div{display:grid;grid-template-columns:minmax(6em,20%) 1fr;gap:4px 14px;padding:10px 14px;border-top:1px solid var(--line)}
.jb-dl div:first-child{border-top:0}
.jb-dl dt{font-weight:700;font-size:.92rem}
.jb-dl dd{margin:0;font-size:.92rem;line-height:1.75;min-width:0;overflow-wrap:anywhere}
@media (max-width:520px){.jb-dl div{grid-template-columns:1fr}}
.jb-pick{margin-top:16px;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--surface);overflow:hidden}
.jb-pick h2{margin:0;padding:12px 16px 8px;font-family:var(--f-body);font-weight:700;font-size:1.1rem}
.jb-pick details{border-top:1px solid var(--line)}
.jb-pick summary{display:flex;align-items:center;gap:10px;min-height:48px;padding:6px 16px;cursor:pointer;list-style:none;font-weight:700;line-height:1.5}
.jb-pick summary::-webkit-details-marker{display:none}
.jb-pick summary::after{content:"";flex:none;width:7px;height:7px;margin-inline-start:auto;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg)}
.jb-pick details[open] summary::after{transform:translateY(1px) rotate(-135deg)}
.jb-pick p{margin:0;padding:0 16px 6px;font-size:.95rem;line-height:1.8;overflow-wrap:anywhere}
.jb-pick ul{list-style:none;margin:0;padding:0 16px 10px}
.jb-pick li a{display:inline-flex;align-items:center;min-height:44px;font-weight:700;line-height:1.5;color:var(--accent)}
.jb-scam{margin-top:16px;padding:14px 16px;border:1px solid color-mix(in srgb,var(--stamp) 45%,var(--line));border-inline-start:4px solid var(--stamp);border-radius:14px;background:var(--surface)}
.jb-scam h2{margin:0 0 6px;font-family:var(--f-body);font-weight:700;font-size:1.05rem;color:var(--stamp)}
.jb-scam ul{margin:0;padding-inline-start:1.2em;display:grid;gap:4px;font-size:.92rem;line-height:1.7}
</style>`;
// 「あなたはどれ？」: 答えのすぐ下に置く、開いて読む短い答えと行き先。details なので JavaScript なしで動く
function jbPick(lang, fn) {
  const P = JB[lang].pick, l = P.l, ja = lang === 'ja', arrow = RTL.has(lang) ? '←' : '→', w = wrpPath(lang);
  const to = { work: [[`${w}?s=pick-work#wr-table`, l.table]], kids: [['#wr-calc', l.calc]], exempt: [ja ? [`${hzPath(lang)}?s=pick-exempt`, l.hikazei] : ['#jb-lowincome', l.lowincome]], pension: [[`${w}?s=pick-pension#wr-groups`, l.groups], ['https://futankeigen-shienkin.go.jp/faq.html', l.faq]], city: [...(ja ? [[`${cbIdxPath(lang)}?s=pick-city`, l.city]] : []), ['#jb-local', l.local]] };
  return `<section class="jb-pick" id="jb-pick" aria-labelledby="jb-pick-h"><h2 id="jb-pick-h">${esc(P.h)}</h2>${P.items.map(([q, a], i) => `<details><summary>${esc(q)}</summary><p>${fn(a)}</p><ul>${to[PICK.IDS[i]].map(([h, t]) => `<li><a href="${h}"${/^https/.test(h) ? ' target="_blank" rel="noopener"' : ''}>${esc(t)} ${/^https/.test(h) ? '↗' : h[0] === '#' ? '↓' : arrow}</a></li>`).join('')}</ul></details>`).join('')}</section>`;
}
// 「次にできること」: 計算機の結果のすぐ下。題と、そこで何がわかるか。そのページがない言語では出さない
function nextSteps(lang, keys) {
  const P = JB[lang].pick, to = { wrp: [wrpPath, '#wr-table'], h27: [h27Path], jb: [jbPath], hh: [hhPath], cal: [mcPath], hikazei: [hzPath], city: [cbIdxPath] };
  const list = keys.filter(k => !to[k][0].only || to[k][0].only.includes(lang));
  for (const k of list) if (!P.steps[k]) throw new Error(`benefits-pick ${lang}.steps.${k}`);
  return `<section class="nx" aria-labelledby="nx-h"><h3 id="nx-h">${esc(P.stepH)}</h3><ul>${list.map(k => `<li><a href="${to[k][0](lang)}?s=next-${k}${to[k][1] || ''}"><b>${esc(P.steps[k][0])}</b><span>${esc(P.steps[k][1])}</span></a></li>`).join('')}</ul></section>`;
}
// 一覧のページの計算機は、支援金だけの小さい版（D.mini）
const JB_D = Object.fromEntries(LANGS.map(l => [l, { ...WR_D[l], mini: 1 }]));
const context2 = l => wrJs.context(l, JB_D[l], WRP[l].calc);
function jbPage(lang) {
  const L = T[lang], J = JB[lang], home = urlPath(lang), url = jbAbs(lang), rtl = RTL.has(lang), arrow = rtl ? '←' : '→';
  const seen = new Set();
  const fn = t => esc(t).replace(ESSAY_LINK, (_, txt, href) => `<a href="${urlPath(lang)}${href.slice(1)}">${txt}</a>`).replace(/\[(\d+)\]/g, (_, n) => { const first = !seen.has(n); seen.add(n); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const plain = t => String(t).replace(ESSAY_LINK, '$1').replace(/\s*\[\d+\]/g, '').trim();
  const chip = k => k ? `<span class="wr-st ${k}">${esc(J.statusL[k])}</span>` : '';
  const sec = (id, h, inner, cls = '') => `<section class="g-sec${cls}" id="${id}"><h2>${esc(h)}</h2>${inner}</section>`;
  const meta = id => JB.items.find(x => x.id === id);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: J.short, item: url } ] },
    { '@context': 'https://schema.org', '@type': 'Article', headline: updTitle(J.title, JB.updated, lang), description: J.desc, inLanguage: LANG_TAG[lang], datePublished: JB.published, dateModified: JB.updated,
      author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) },
      mainEntityOfPage: url, image: ogImage(`guide/${lang}/${JB.id}.jpg`), isBasedOn: `${SITE_URL}/japan-benefits-2026.json` },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: J.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(a) } })) },
  ];
  const X = context2(lang), s0 = X.parse({});
  const toc = [['wr-calc', J.calcH], ['jb-open', J.openH], ['jb-next', J.nextH], ['jb-list', J.listH], ...J.items.map(it => [`jb-${it.id}`, it.name]), ['jb-local', J.localH], ['jb-scam', J.scamH], ['jb-dates', J.timelineH], ['jb-faq', J.faqH], ['jb-about', L.gAboutH], ['jb-log', J.logH], ['jb-src', L.essaySources]];
  const sources = JB.sources.map(x => `<li id="fn-${x.n}"><a href="${esc(x.url)}" target="_blank" rel="noopener" dir="auto">${esc(x.label[lang] || x.label.en)}</a> <a class="fnback" href="#ref-${x.n}" aria-label="↩">↩</a></li>`).join('');
  const items = J.items.map(it => {
    const m = meta(it.id), F = J.fieldL;
    const rows = [[F.amount, it.amount], [F.who, it.who], [F.when, it.when], [F.how, it.how]].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${fn(v)}</dd></div>`).join('');
    const checked = `<div><dt>${esc(F.checked)}</dt><dd><time datetime="${m.checked}">${esc(longDate(m.checked, lang))}</time></dd></div>`;
    const more = (it.more || []).map(p => `<p>${fn(p)}</p>`).join('');
    const link = m.link ? `<p class="cx-idx"><a href="${urlPath(lang)}${m.link.slice(1)}?s=jb-${it.id}">${esc(F.more)} ${arrow}</a>${m.official ? ` · <a href="${esc(m.official)}" target="_blank" rel="noopener">${esc(WRP[lang].officialL)} ↗</a>` : ''}</p>` : '';
    return `<section class="g-sec jb-item" id="jb-${it.id}"><h2>${esc(it.name)}${chip(m.status)}</h2><dl class="jb-dl">${rows}${checked}</dl>${more}${link}${lang === 'ja' && it.id === 'lowincome' ? `<p class="cx-idx"><a href="${hzPath(lang)}?s=jb-lowincome">${esc(J.pick.l.hikazei)} →</a></p>` : ''}</section>`;
  }).join('\n');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(J.short)}</li></ol></nav>
<main class="guide wr jb">
<article>
<header class="orgs-head"><p class="eyebrow">${esc(J.eb)}</p><h1>${h1Html(updTitle(J.title, JB.updated, lang), lang)}</h1><p class="byline">${esc(L.essayBy)} · <time datetime="${JB.updated}">${esc(J.updatedL)} ${esc(longDate(JB.updated, lang))}</time></p></header>
<section class="wr-ans" id="jb-answer" aria-labelledby="jb-ans-h"><h2 id="jb-ans-h">${esc(J.answerH)}</h2><p class="wr-tldr">${fn(J.tldr)}</p><p class="wr-go"><a class="btn wr-gob" href="#wr-calc">${esc(J.calcH)} ↓</a></p><dl>${J.answer.map(([k, v, st]) => `<div><dt>${esc(k)}</dt><dd>${fn(v)}${chip(st)}</dd></div>`).join('')}</dl></section>
${jbPick(lang, fn)}
${shareRow(lang, J.title, url, { compact: true, mk: k => `${url}?s=${k}` })}
${gToc(lang, toc)}
<section class="g-sec" id="wr-calc"><h2>${esc(J.calcH)}</h2>
<form class="cx-form hh-form" id="wr" onsubmit="return false"><div class="hh-ctl" id="wrCtl">${X.controls(s0)}</div></form>
<p class="hh-sr" id="wrLive" aria-live="polite"></p>
<section class="cx-res hh-res" id="wrRes">${X.result(s0)}</section>
<p class="wr-note">${esc(J.calcIntro)}</p>
${nextSteps(lang, lang === 'ja' ? ['wrp', 'h27', 'cal', 'hikazei', 'city'] : ['wrp', 'h27', 'hh'])}
${wrShare(lang, s0)}</section>
<section class="wr-ans wr-un" id="jb-open"><div class="wr-open"><h3>${esc(J.openH)}</h3><ul>${J.open.map(x => `<li>${fn(x)}</li>`).join('')}</ul></div></section>
${sec('jb-next', J.nextH, `<dl class="jb-dl">${J.next.map(([w, t, st]) => `<div><dt>${esc(w)}</dt><dd>${fn(t)}${chip(st)}</dd></div>`).join('')}</dl>`)}
${sec('jb-list', J.listH, `<ul class="jb-ov">${J.items.map(it => `<li><a class="jb-n" href="#jb-${it.id}">${esc(it.name)}</a><span>${chip(meta(it.id).status)}</span><p class="jb-g">${esc(plain(it.gist))}</p></li>`).join('')}</ul>`)}
${items}
${sec('jb-local', J.localH, J.local.map(p => Array.isArray(p) ? `<ul class="g-list">${p.map(x => `<li>${fn(x)}</li>`).join('')}</ul>` : `<p>${fn(p)}</p>`).join('') + (lang === 'ja' ? `<p class="cx-idx"><a href="${cbIdxPath(lang)}?s=jb-city">${esc(CB.TEXT.h1)} →</a></p>${cbFind('h3')}` : ''))}
<section class="jb-scam" id="jb-scam"><h2>${esc(J.scamH)}</h2><ul>${J.scam.map(x => `<li>${fn(x)}</li>`).join('')}</ul></section>
${sec('jb-dates', J.timelineH, gTimeline(lang, J.timeline, JB.updated, fn, chip))}
${sec('jb-faq', J.faqH, `<div class="faq">${J.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${fn(a)}</p></details>`).join('')}</div>`)}
${gFold('jb-about', L.gAboutH, `<p class="wr-asof">${esc(J.asOf)}</p><p class="wr-legend">${JB_STATUS.map(k => chip(k)).join(' ')} ${esc(J.legend)}</p>${J.lead.map(p => `<p>${fn(p)}</p>`).join('')}`)}
${gFold('jb-log', J.logH, `<ol class="g-log">${JB.log.map(x => `<li><time datetime="${x.date}">${esc(longDate(x.date, lang))}</time> ${esc(x[lang] || x.en)}</li>`).join('')}</ol>`)}
${gFold('jb-src', L.essaySources, `<div class="fn"><ol>${sources}</ol></div>`)}
</article>
<p class="back"><a class="btn line" href="${home}">${rtl ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title: `${updTitle(J.title, JB.updated, lang)} | ${L.title}`, desc: clip(J.desc, lang), hrefFor: jbAbs, pathFor: jbPath, ld, ogType: 'article', body, script: shareScript(L) + FOLD_JS + `<script>(function(){var D=${jsonScript(JB_D[lang])},L=${jsonScript(WRP[lang].calc)},LANG=${JSON.stringify(lang)};${wrJs.CLIENT}${wrJs.BOOT}})()</script>`, image: ogImage(`guide/${lang}/${JB.id}.jpg`), extraHead: HH_CSS + '\n' + WR_CSS + '\n' + JB_CSS + '\n' });
}
// ---- 市の給付金・補助（/ja/city/ と /ja/city/{slug}/、ja だけの試験）。中身は data/city-benefits.json、文と締め切りの判定は src/city-benefits.js
// 毎週の点検: node scripts/check-city-benefits.mjs で公式ページと照合 → 合わない項目だけ直す → checked と updated を更新
const CB = require('./src/city-benefits.js'), CBD = require('./data/city-benefits.json');
const CB_TODAY = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const cbIdxPath = only(['ja'], l => `${urlPath(l)}city/`), cbIdxAbs = only(['ja'], l => SITE_URL + cbIdxPath(l));
const cbPath = c => only(['ja'], l => `${urlPath(l)}city/${c.slug}/`), cbAbs = c => only(['ja'], l => SITE_URL + cbPath(c)(l));
const cbSt = it => CB.cbState(it.from, it.until, it.closed, CB_TODAY);
const cbPages = CBD.cities.filter(c => c.items.some(it => it.kind === 'city'));
{
  const iso = /^20\d\d-\d\d-\d\d$/, late = [], stale = [];
  for (const c of CBD.cities) {
    if (!/^[a-z]+$/.test(c.slug) || !c.name || !/^https:\/\/www\.city\./.test(c.site)) throw new Error(`city-benefits: ${c.slug}`);
    for (const it of c.items) {
      const at = `city-benefits ${c.slug}/${it.id}`;
      for (const k of ['id', 'name', 'amount', 'who', 'when', 'how', 'contact', 'url']) if (!it[k]) throw new Error(`${at}: ${k}`);
      if (!['city', 'national'].includes(it.kind) || !iso.test(it.checked) || it.checked > CBD.updated || !(it.must || []).length) throw new Error(`${at}: kind, checked or must`);
      for (const k of ['from', 'until', 'closed']) if (it[k] && !iso.test(it[k])) throw new Error(`${at}: ${k}`);
      const host = new URL(it.url).hostname, own = new URL(c.site).hostname.replace(/^www\./, '');
      if (host !== own && !host.endsWith(`.${own}`)) throw new Error(`${at}: the source must be on the city's own site (${host})`);
      const [y, m, d] = (it.until || '').split('-').map(Number);
      if (it.goal && (!iso.test(it.goal.date) || !it.when.includes(`${+it.goal.date.slice(5, 7)}月${+it.goal.date.slice(8)}日`))) throw new Error(`${at}: goal`);
      if (it.until && !it.when.includes(`${m}月${d}日`)) throw new Error(`${at}: the text of "when" does not state ${it.until}`);
      const days = (Date.parse(CB_TODAY) - Date.parse(it.checked)) / 864e5;
      if (it.until && it.until < CB_TODAY && it.checked <= it.until) late.push(`${c.slug}/${it.id} (${it.until})`);
      if (cbSt(it) !== 'ended' && days > 14) stale.push(`${c.slug}/${it.id} (${it.checked})`);
    }
    if (!c.items.some(it => cbSt(it) !== 'ended')) console.warn(`WARNING: /ja/city/${c.slug}/: nothing current is left; find new items on ${c.site} or drop the page`);
  }
  if (late.length) console.warn(`WARNING: city benefits past their deadline since the last check, look at the city's page (extended? replaced?): ${late.join(', ')}`);
  if (stale.length) console.warn(`WARNING: city benefits checked more than 14 days ago, run node scripts/check-city-benefits.mjs: ${stale.join(', ')}`);
}
const CB_CSS = `<style>
.cb-i{margin:14px 0 0;padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--surface);min-width:0}
.cb-i h3{margin:0;font-family:var(--f-body);font-size:1.06rem;line-height:1.6;overflow-wrap:anywhere}
.cb-i .jb-dl{background:none}
.cb-s{display:block;width:fit-content;margin:0 0 6px;padding:2px 10px;border:1px solid currentColor;border-radius:999px;font-size:.8rem;font-weight:700;color:var(--pos)}
.cb-s:empty{display:none}.cb-s.soon{color:var(--accent)}.cb-s.ended{color:var(--muted);border-style:dashed}
.cb-note{margin:10px 0 0;font-size:.9rem;line-height:1.7;color:var(--muted)}
.cb-g{list-style:none;margin:16px 0 0;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}
.cb-g>li{padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:var(--surface);min-width:0}
.cb-g h2,.cb-g h3{margin:0;font-family:var(--f-body);font-size:1.1rem}
.cb-g h3 a{display:inline-flex;align-items:center;min-height:44px}
.cb-n{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:.88rem;line-height:1.6;color:var(--muted)}
.cb-o{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:12px 0 0;padding:0}
.cb-o a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:999px}
</style>`;
const cbScam = () => `<section class="jb-scam"><h2>${esc(CB.TEXT.scamH)}</h2><ul>${CB.TEXT.scam.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
const cbScript = L => shareScript(L) + `<script>(function(){${CB.CLIENT}${CB.BOOT}})()</script>`;
const cbHow = () => `<section class="g-sec"><h2>${esc(CB.TEXT.howH)}</h2><ul class="g-list">${CB.TEXT.how.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="cx-idx"><a href="${jbPath('ja')}?s=city">${esc(CB.TEXT.guide)} →</a></p></section>`;
// 20の市のほかの探し方（一覧のページと、給付金の一覧の「お住まいの市区町村の給付」）
const cbFind = h => `<${h} class="cb-fh">${esc(CB.TEXT.findH)}</${h}><ul class="g-list">${CB.TEXT.find.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
const cbLd = (crumbs, url, name, desc) => ({ '@context': 'https://schema.org', '@graph': [{ '@type': 'BreadcrumbList', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) }, { '@type': 'WebPage', name, url, description: desc, inLanguage: 'ja', dateModified: CBD.updated }] });
function cbItem(it) {
  const F = CB.TEXT.f, day = `<time datetime="${it.checked}">${esc(longDate(it.checked, 'ja'))}</time>`;
  const data = ['from', 'until', 'closed'].map(k => (it[k] ? ` data-${k}="${it[k]}"` : '')).join('') + (it.untilLabel === '利用期限' ? ' data-use="1"' : '');
  const tel = t => esc(t).replace(/0\d{1,3}-\d{2,4}-\d{3,4}/g, m => `<a href="tel:${m.replace(/-/g, '')}">${m}</a>`);
  const rows = [[F.amount, esc(it.amount)], [F.who, esc(it.who)], [F.when, esc(it.when)], ...(it.how === '—' ? [] : [[F.how, esc(it.how)]]), [F.contact, tel(it.contact)], [F.src, `<a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(CB.TEXT.srcL)}</a>`], [F.checked, day]];
  // 受付中かどうかは日で変わるので、JavaScript が無いときは「終了」だけを出し、ほかは期限の文で伝える
  return `<article class="cb-i" id="${it.id}"${data}><span class="cb-s${cbSt(it) === 'ended' ? ' ended' : ''}">${cbSt(it) === 'ended' ? '終了' : ''}</span><h3>${esc(it.name)}</h3><dl class="jb-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>${it.note ? `<p class="cb-note">${esc(it.note)}</p>` : ''}</article>`;
}
const cbSort = (a, b) => (a.until || '9').localeCompare(b.until || '9');
function cbCityPage(c) {
  const lang = 'ja', L = T.ja, M = CB.TEXT, url = cbAbs(c)(lang), live2 = c.items.filter(it => cbSt(it) !== 'ended').sort(cbSort), old = c.items.filter(it => cbSt(it) === 'ended').sort((a, b) => cbSort(b, a));
  const h1 = `${c.name}の給付金・補助：いま申請できるものと期限`, names = live2.filter(it => it.kind === 'city').map(it => it.name.replace(/（.*?）/g, ''));
  const desc = `${c.name}の${names.slice(0, 2).join('、')}など、市の公式サイトで確認した${c.items.length}件の金額・対象・期限・問い合わせ先。${longDate(CBD.updated, lang)}に確認。`;
  const group = (k, h, n) => { const a = live2.filter(it => it.kind === k); return a.length ? `<section class="g-sec"><h2>${esc(h)}</h2><p class="cb-note">${esc(n)}</p>${a.map(cbItem).join('\n')}</section>` : ''; };
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${urlPath(lang)}">${esc(L.brandPlain)}</a></li><li><a href="${cbIdxPath(lang)}">${esc(M.short)}</a></li><li aria-current="page">${esc(c.name)}</li></ol></nav>
<main class="guide wr jb">
<header class="orgs-head"><p class="eyebrow">${esc(M.eb)}</p><h1>${esc(h1)}</h1><p class="byline"><time datetime="${CBD.updated}">${esc(longDate(CBD.updated, lang))}</time>に市の公式サイトで確認</p>
<p class="orgs-intro">${c.tel ? `${esc(M.tel)}：${esc(c.telName)} <a href="tel:${c.tel.replace(/-/g, '')}">${esc(c.tel)}</a>／` : ''}<a href="${esc(c.site)}" target="_blank" rel="noopener">${esc(c.name)}の${esc(M.site)}</a></p></header>
${cbScam()}
${group('city', M.city, M.cityN)}
${group('national', M.nat, M.natN)}
<section class="g-sec"${old.length ? '' : ' hidden'}><h2>${esc(M.ended)}</h2><div id="cbEnded">${old.map(cbItem).join('\n')}</div></section>
${shareRow(lang, h1, url, { compact: true, mk: k => `${url}?s=${k}` })}
${cbHow()}
<section class="g-sec"><h2>${esc(M.otherH)}</h2><ul class="cb-o">${cbPages.filter(x => x !== c).map(x => `<li><a href="${cbPath(x)(lang)}">${esc(x.name)}</a></li>`).join('')}</ul></section>
</main>`;
  return shell(lang, { title: `${c.name}の給付金・補助 2026〜2027年 | ${L.title}`, desc: clip(desc, lang), hrefFor: cbAbs(c), pathFor: cbPath(c), ld: cbLd([[L.brandPlain, abs(lang)], [M.short, cbIdxAbs(lang)], [c.name, url]], url, h1, desc), ogType: 'article', body, script: cbScript(L), image: ogImage(`city/ja/${c.slug}.jpg`), extraHead: WR_CSS + '\n' + JB_CSS + '\n' + CB_CSS + '\n' });
}
function cbIndexPage() {
  const lang = 'ja', L = T.ja, M = CB.TEXT, url = cbIdxAbs(lang), none = CBD.cities.filter(c => !cbPages.includes(c));
  // 一覧の行: 期限の近い順に3件。goal は「この日までが目安」の日付（過ぎても申請できる場合がある）
  const card = c => { const a = c.items.filter(it => cbSt(it) !== 'ended' && it.untilLabel !== '利用期限'), bare = it => it.name.replace(/（.*?）/g, '');
    const name = it => (a.filter(x => bare(x) === bare(it)).length > 1 ? it.name : bare(it)), end = it => (it.goal && it.goal.date >= CB_TODAY ? [it.goal.date, it.goal.text] : it.until ? [it.until, `${longDate(it.until, lang)}まで`] : null);
    const rows = a.map(it => [name(it), end(it)]).sort((x, y) => (x[1] ? x[1][0] : '9').localeCompare(y[1] ? y[1][0] : '9'));
    return `<li><h3><a href="${cbPath(c)(lang)}">${esc(c.name)}</a></h3><ul class="cb-n">${rows.map(([n, e]) => `<li${e ? ` data-until="${e[0]}"` : ''}>${esc(n)}${e ? `：${esc(e[1])}` : ''}</li>`).join('')}</ul></li>`; };
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${urlPath(lang)}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(M.short)}</li></ol></nav>
<main class="guide wr jb">
<header class="orgs-head"><p class="eyebrow">${esc(M.eb)}</p><h1>${esc(M.h1)}</h1><p class="byline"><time datetime="${CBD.updated}">${esc(longDate(CBD.updated, lang))}</time>に市の公式サイトで確認</p><p class="orgs-intro">${esc(M.intro)}</p></header>
${cbScam()}
<section class="g-sec"><h2>市をえらぶ</h2><ul class="cb-g">${cbPages.map(card).join('')}</ul></section>
<section class="g-sec" id="find">${cbFind('h2')}</section>
${none.length ? `<section class="g-sec"><h2>${esc(M.noCity)}</h2><ul class="g-list">${none.map(c => `<li><a href="${esc(c.site)}" target="_blank" rel="noopener">${esc(c.name)}の${esc(M.site)}</a></li>`).join('')}</ul></section>` : ''}
${shareRow(lang, M.h1, url, { compact: true, mk: k => `${url}?s=${k}` })}
${cbHow()}
${readNext(lang, ['jb', 'cal', 'hikazei'], 'city')}
</main>`;
  return shell(lang, { title: `${M.h1} | ${L.title}`, desc: clip(M.desc, lang), hrefFor: cbIdxAbs, pathFor: cbIdxPath, ld: cbLd([[L.brandPlain, abs(lang)], [M.short, url]], url, M.h1, M.desc), ogType: 'website', body, script: cbScript(L), image: ogImage('city/ja/index.jpg'), extraHead: WR_CSS + '\n' + JB_CSS + '\n' + CB_CSS + '\n' });
}
// ---- ja だけのページ2つ: 2027年のお金のカレンダー（/ja/money-calendar-2027/、中身は data/money-calendar-2027.json と src/money-calendar.js）と、
// 住民税非課税世帯の給付金（/ja/juminzei-hikazei-2027/、中身は src/hikazei.js）。市のページと同じ試験の扱い
const MC = require('./src/money-calendar.js'), HZ = require('./src/hikazei.js');
const mcPath = only(['ja'], l => `${urlPath(l)}money-calendar-2027/`), mcAbs = only(['ja'], l => SITE_URL + mcPath(l));
const hzPath = only(['ja'], l => `${urlPath(l)}juminzei-hikazei-2027/`), hzAbs = only(['ja'], l => SITE_URL + hzPath(l));
const MC_ICS = 'money-calendar-2027.ics';
// [出典の id] を、出てきた順の番号の脚注にする
function jpNotes(sources) {
  const order = [], fn = t => esc(t).replace(/\{([^|}]+)\|([^}]+)\}/g, (_, x, p) => `<a href="/ja${p}">${x}</a>`).replace(/\[([a-z]+\d?)\]/g, (_, id) => { let n = order.indexOf(id) + 1; const first = !n; if (first) n = order.push(id); return `<sup class="fnref"><a href="#fn-${n}"${first ? ` id="ref-${n}"` : ''}>${n}</a></sup>`; });
  const list = () => `<div class="fn"><ol>${order.map((id, i) => { const [, url, label] = sources.find(s => s[0] === id); return `<li id="fn-${i + 1}"><a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a> <a class="fnback" href="#ref-${i + 1}" aria-label="↩">↩</a></li>`; }).join('')}</ol></div>`;
  return { fn, list, plain: t => String(t).replace(/\{([^|}]+)\|[^}]+\}/g, '$1').replace(/\[[a-z]+\d?\]/g, '') };
}
const jpLd = (short, url, title, desc, d, img, faq) => [
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: T.ja.brandPlain, item: abs('ja') }, { '@type': 'ListItem', position: 2, name: short, item: url }] },
  { '@context': 'https://schema.org', '@type': 'Article', headline: title, description: desc, inLanguage: 'ja', datePublished: d.published, dateModified: d.updated, author: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, publisher: { '@type': 'Organization', name: 'Free Lunch Lab', url: abs(DEFAULT_LANG) }, mainEntityOfPage: url, image: ogImage(img) },
  ...(faq ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : [])];
const jpHead = (short, eb, h1, updated) => `<nav class="crumbs" aria-label="${esc(T.ja.crumbLabel)}"><ol><li><a href="${urlPath('ja')}">${esc(T.ja.brandPlain)}</a></li><li aria-current="page">${esc(short)}</li></ol></nav>
<main class="guide wr jb">
<article>
<header class="orgs-head"><p class="eyebrow">${esc(eb)}</p><h1>${h1Html(h1, 'ja')}</h1><p class="byline">${esc(T.ja.essayBy)} · <time datetime="${updated}">${esc(JB.ja.updatedL)} ${esc(longDate(updated, 'ja'))}</time></p></header>`;
const jpTail = (url, title) => `${shareRow('ja', title, url, { compact: true, mk: k => `${url}?s=${k}` })}`;
function moneyCalendarPage() {
  const lang = 'ja', L = T.ja, M = MC.TEXT, url = mcAbs(lang), N = jpNotes(MC.D.sources.map(s => [s.id, s.url, s.label])), { fn } = N, img = 'jpage/ja/money-calendar.jpg';
  const chip = e => `<span class="wr-st ${e.status}">${MC.STATUS[e.status]}</span>`, cls = { decided: 'decided', planned: 'considering', reported: 'reported' };
  const chipC = e => chip(e).replace(`wr-st ${e.status}`, `wr-st ${cls[e.status]}`), wd = iso => `${+iso.slice(5, 7)}月${+iso.slice(8)}日（${MC.day(iso)}）`;
  const months = [...new Set(MC.D.events.map(e => e.month))], name = m => (m === 10 ? '10月・秋' : `${m}月`);
  const ans = M.ans.map(([d, t]) => `<div><dt><time datetime="${d}">${wd(d)}</time></dt><dd>${esc(t)}</dd></div>`).join('');
  const item = e => `<li class="mc-i"><p class="mc-w">${e.date ? `<time datetime="${e.date}">${wd(e.date)}</time>` : esc(e.when)} <span class="mc-k">${MC.KIND[e.kind]}</span>${chipC(e)}</p><h3>${esc(e.title)}</h3><p>${fn(e.text + e.src.map(s => `[${s}]`).join(''))}</p></li>`;
  const secs = months.map(m => `<section class="g-sec" id="m${m}"><h2>${name(m)}</h2><ul class="mc-l">${MC.D.events.filter(e => e.month === m).map(item).join('')}</ul></section>`).join('\n');
  const open = M.open.map(t => `<li>${fn(t)}</li>`).join('');
  const body = `${jpHead(M.short, M.eb, M.h1, MC.D.updated)}
<section class="wr-ans" id="mc-answer" aria-labelledby="mc-ans-h"><h2 id="mc-ans-h">${esc(M.ansH)}</h2><dl>${ans}</dl><p class="wr-go mc-go"><a class="btn wr-gob" href="${mcPath(lang)}${MC_ICS}" type="text/calendar">${esc(M.icsBtn.replace('{n}', MC.D.events.filter(e => e.ics).length))}</a></p></section>
<p class="wr-note">${esc(M.icsN)}</p>
<nav class="mc-m" aria-label="${esc(M.monthsH)}"><ul class="cb-o">${months.map(m => `<li><a href="#m${m}">${name(m)}</a></li>`).join('')}</ul></nav>
<p class="wr-legend">${esc(M.legend)}</p>
${secs}
<section class="g-sec" id="mc-open"><h2>${esc(M.openH)}</h2><ul class="g-list">${open}</ul><p>${esc(M.cityN)}<a href="${cbIdxPath(lang)}?s=cal-city">20の市の給付と期限</a></p></section>
${jpTail(url, M.h1)}
${readNext(lang, M.related, 'cal', JB.ja.pick.stepH, 5, true)}
<section class="g-sec"><h2>${esc(M.noteH)}</h2><ul class="g-list">${M.notes.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
<section class="g-sec"><h2>${esc(L.essaySources)}</h2>${N.list()}</section>
</article>
<p class="back"><a class="btn line" href="${urlPath(lang)}">← ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title: `${M.title} | ${L.title}`, desc: clip(M.desc, lang), hrefFor: mcAbs, pathFor: mcPath, ld: jpLd(M.short, url, M.title, M.desc, MC.D, img), ogType: 'article', body, script: shareScript(L), image: ogImage(img), extraHead: WR_CSS + '\n' + JB_CSS + '\n' + CB_CSS + '\n' + JP_CSS + '\n' });
}
function hikazeiPage() {
  const lang = 'ja', L = T.ja, M = HZ.TEXT, url = hzAbs(lang), N = jpNotes(HZ.SOURCES), { fn } = N, img = 'jpage/ja/hikazei.jpg';
  const ul = a => `<ul class="g-list">${a.map(t => `<li>${fn(t)}</li>`).join('')}</ul>`, sec = (id, h, inner) => `<section class="g-sec" id="${id}"><h2>${esc(h)}</h2>${inner}</section>`;
  const city = CBD.cities.flatMap(c => c.items.filter(it => it.kind === 'city' && cbSt(it) !== 'ended' && /非課税/.test(it.who)).map(it => [c, it]));
  const answer = fn(M.ans);
  const have = M.have.map(([h, rows, more]) => `<h3>${esc(h)}</h3><dl class="jb-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${fn(v)}</dd></div>`).join('')}</dl>${more ? `<p class="cb-note">${fn(more)}</p>` : ''}`).join('');
  const cityHtml = `${M.cityP.map(p => `<p>${fn(p)}</p>`).join('')}${city.length ? `<p>${esc(M.cityNow)}</p><ul class="g-list">${city.map(([c, it]) => `<li><a href="${cbPath(c)(lang)}?s=hz-city#${it.id}">${esc(c.name)}：${esc(it.name)}</a>（${esc(it.amount)}。期限：${esc(it.when)}）</li>`).join('')}</ul>` : ''}<p class="cx-idx"><a href="${cbIdxPath(lang)}?s=hz-city">${esc(CB.TEXT.h1)} →</a></p>${cbFind('h3')}`;
  const what = M.what.map(p => (Array.isArray(p) ? ul(p) : `<p>${fn(p)}</p>`)).join('') + `<h3>${esc(M.checkH)}</h3>${ul(M.check.map((t, i) => t + M.checkS[i]))}`;
  const scam = M.scam.map(x => `<li>${fn(x)}</li>`).join(''), faq = M.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${fn(a)}</p></details>`).join('');
  const body = `${jpHead(M.short, M.eb, M.title, M.updated)}
<section class="wr-ans" id="hz-answer" aria-labelledby="hz-ans-h"><h2 id="hz-ans-h">${esc(M.ansH)}</h2><p class="wr-tldr">${answer}</p></section>
${gToc(lang, [['hz-have', M.haveH], ['hz-city', M.cityH], ['hz-what', M.whatH], ['hz-scam', M.scamH], ['hz-faq', M.faqH], ['hz-src', M.srcH]])}
${sec('hz-have', M.haveH, have)}
${sec('hz-city', M.cityH, cityHtml)}
${sec('hz-what', M.whatH, what)}
<section class="jb-scam" id="hz-scam"><h2>${esc(M.scamH)}</h2><ul>${scam}</ul></section>
${sec('hz-faq', M.faqH, `<div class="faq">${faq}</div>`)}
${jpTail(url, M.title)}
${readNext(lang, M.related, 'hikazei', JB.ja.pick.stepH, 5, true)}
${sec('hz-src', M.srcH, `<p class="wr-note">${esc(M.aboutN)}</p>${N.list()}`)}
</article>
<p class="back"><a class="btn line" href="${urlPath(lang)}">← ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title: `${M.title} | ${L.title}`, desc: clip(M.desc, lang), hrefFor: hzAbs, pathFor: hzPath, ld: jpLd(M.short, url, M.title, M.desc, M, img, M.faq.map(([q, a]) => [q, N.plain(a)])), ogType: 'article', body, script: shareScript(L) + FOLD_JS, image: ogImage(img), extraHead: WR_CSS + '\n' + JB_CSS + '\n' + CB_CSS + '\n' + JP_CSS + '\n' });
}
const JP_CSS = `<style>
.mc-go{border-top:1px solid var(--line);padding-top:14px}.mc-m{margin-top:16px}.mc-m .cb-o{margin:0}.mc-m+.wr-legend{margin-top:12px}.wr-ans+.wr-note{margin-top:10px}
.mc-l{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--surface);overflow:hidden}
.mc-i{padding:14px 16px;min-width:0}.mc-i+.mc-i{border-top:1px solid var(--line)}
.mc-i h3{margin:4px 0;font-family:var(--f-body);font-weight:700;font-size:1.02rem;line-height:1.6}.mc-i p{margin:0;font-size:.93rem;line-height:1.75;overflow-wrap:anywhere}
.mc-i .mc-w{font-weight:700;color:var(--gold)}.mc-k{margin-inline-start:6px;font-size:.8rem;color:var(--muted)}
.jb .g-sec>h3{margin:10px 0 0;font-family:var(--f-body);font-weight:700;font-size:1.05rem;line-height:1.6}
</style>`;
// 照合: データファイルの事実ごとの digits が、各言語のページの本文（<main>）にあるか（就業者負担軽減支援金のページと同じ読み方）
const pageNums = file => {
  const html = fs.readFileSync(file, 'utf8');
  const text = html.slice(html.indexOf('<main'), html.indexOf('</main>')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/[⁦-⁩]/g, '');
  const big = text.replace(/(\d[\d,]*(?:\.\d+)?)\s?(億|亿|万)\s?(\d[\d,]*)?/g, (m, x, u, y) => `${m} ; ${Math.round(Number(x.replace(/,/g, '')) * (u === '万' ? 1e4 : 1e8) + (y ? Number(y.replace(/,/g, '')) : 0))}`);
  return new Set((big.match(/\d[\d.,  ]*\d|\d/g) || []).map(x => x.replace(/\D/g, '')));
};
const jbDrift = () => {
  const bad = [];
  for (const l of LANGS) {
    const nums = pageNums(path.join(OUT, l === DEFAULT_LANG ? '' : l, 'guides', JB.id, 'index.html'));
    const want = {};
    for (const f of JBF.facts) for (const d of f.digits || []) want[`${f.id}:${[].concat(d)[0]}`] = [].concat(d);
    const miss = Object.entries(want).filter(([, alts]) => !alts.some(x => nums.has(String(x).replace(/\D/g, '')))).map(([k, x]) => `${k}=${x[0]}`);
    if (miss.length) bad.push(`${l} lacks ${miss.join(', ')}`);
  }
  return bad.length ? `WARNING: ${JB.id}: numbers differ from data/japan-benefits-2026.json: ${bad.join('; ')}; update JB (all languages)` : '';
};

function calcPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const ini = calcJs.initial(lang, CALC_DATA[lang], L, calcAbs(lang));
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) } ] };
  const srcLabel = k => esc(CALC.sources[k][lang] || CALC.sources[k].en);
  const srcItem = (k, who) => `<dd>${who ? `${esc(who)}: ` : ''}<a href="${esc(CALC.sources[k].url)}" target="_blank" rel="noopener">${srcLabel(k)}</a></dd>`;
  const names = ids => CALC.countries.filter(c => ids.includes(c.id)).map(c => c.name[lang]).join(L.calcMoney.startsWith('{n}{unit}') ? '、' : ', ');
  const popOther = CALC.countries.filter(c => c.pop.src === 'wpp').map(c => c.id);
  const more = esc(L.calcMore).replace('{tl}', `<a href="${tlPath(lang)}">${esc(L.tlTitle)}</a>`).replace('{es}', `<a href="${essaysPath(lang)}">${esc(L.essaysTitle)}</a>`);
  const other = t => `<dd>${esc(L.calcSrcOther)}: ${t}</dd>`;
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.calcTitle)}</li></ol></nav>
<main class="cx">
<header class="orgs-head"><p class="eyebrow">${esc(L.calcTitle)}</p><h1>${esc(L.calcH1)}</h1><p class="orgs-intro">${esc(L.calcIntro)}</p></header>
<form class="cx-form" id="cx" data-url="${esc(calcAbs(lang))}" onsubmit="return false"><div id="cxCtl" style="display:grid;gap:20px">${ini.controls}</div></form>
<p class="cx-idx"><a href="${calcIdxPath(lang)}">${esc(cfill(L.calcIdxLink, { n: CALC_WORLD.length }))}</a></p>
<p class="cx-idx"><a href="${mapPath(lang)}">${esc(L.mapLink)}</a></p>
<p class="cx-idx"><a href="${hhPath(lang)}?s=hh-calc">${esc(L.hhHome)}</a></p>
<p class="cx-idx"><a href="${aidPath(lang)}?s=aid-calc">${esc(L.aid.homeP)}</a></p>
<section class="cx-res" id="cxRes" aria-live="polite">${ini.result}</section>
<section class="g-sec cx-note"><h2>${esc(L.calcNoteH)}</h2><p>${esc(L.calcNote)}</p><p>${more}</p></section>
${embedSection(lang, null)}
<section class="g-sec cx-src"><h2>${esc(L.calcSources)}</h2><dl>
<div><dt>${esc(L.calcSrcPop)}</dt>${srcItem('jpPop', names(['jp']))}${srcItem('wpp', names(popOther))}${other(calcSrcA('https://data.worldbank.org/indicator/SP.POP.TOTL', cfill(L.calcSrcWbPop, { year: CALC_SOURCES.wbPop.year })))}</div>
<div><dt>${esc(L.calcSrcBudget)}</dt>${srcItem('mofBudget', names(['jp']))}${other(calcSrcA('https://data.worldbank.org/indicator/GC.XPN.TOTL.GD.ZS', cfill(L.calcSrcWbGov, { year: '2015–' + CALC_SOURCES.wbGdpAll.year })))}</div>
<div><dt>${esc(L.calcSrcGdp)}</dt>${srcItem('wbGdp')}${other(calcSrcA('https://data.worldbank.org/indicator/NY.GDP.MKTP.CN', cfill(L.calcSrcWbGdp, { year: CALC_SOURCES.wbGdpAll.year })))}</div>
<div><dt>${esc(L.calcSrcLine)}</dt>${other(calcSrcA(calcWorld.wbLinks({ id: 'br' }).line, L.calcSrcWbLine))}<dd>${esc(cfill(L.calcSrcWbNote, { date: calcDate(lang) }))}</dd></div>
</dl></section>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  // 検索結果用の title・description（任意。zh だけ、Search Console の検索語に合わせて別に持つ。見出しと OG 画像は calcH1・calcDesc のまま）
  return shell(lang, { title: `${L.calcMetaTitle || L.calcH1} | ${L.title}`, desc: clip(L.calcMetaDesc || L.calcDesc, lang), hrefFor: calcAbs, pathFor: calcPath, ld, ogType: 'website', body, script: calcScript(lang) + embedCopyScript(L), image: ogImage(`calc/${lang}/index.jpg`) });
}

// 国のページの本文（データから作る文）。数字は計算機と同じ関数（src/calc.js）で書く
function calcFacts(lang, c) {
  const L = T[lang], X = CALC_CTX[lang], v = s => isoRtl(lang, String(s));
  const m = n => v(X.money(n, c.id));
  const u = n => { const x = X.usd(n, c.id); return x ? cfill(L.calcCtyAbout, { usd: v(x) }) : ''; };
  const pg = t => X.pct(t / c.gdp.value);
  const base = { country: c.name[lang], in: calcIn(c, lang) };
  const tot = w => X.total(c.id, w, c.def);
  const all = tot('all');
  const out = [];
  out.push(cfill(L.calcCtyPop, { ...base, pop: X.num(c.pop.all), popYear: calcPopYear(c), gdp: m(c.gdp.value), usdPart: u(c.gdp.value), gdpYear: c.gdp.year }));
  let gov;
  if (c.budget) gov = cfill(L.calcCtyBudget, { budget: X.pct(all / c.budget.total), social: X.pct(all / c.budget.social), tax: X.pct(all / c.budget.tax), year: v(CALC_SOURCES[c.budget.src].year) });
  else if (c.gov) {
    const items = [['exp', L.calcCtyGovExp], ['rev', L.calcCtyGovRev], ['tax', L.calcCtyGovTax]].filter(([k]) => c.gov[k]).map(([k, t]) => cfill(t, { pct: X.pct(all / (c.gdp.value * c.gov[k].p / 100)), year: c.gov[k].year }));
    gov = cfill(L.calcCtyGov, { list: new Intl.ListFormat(LANG_TAG[lang], { type: 'conjunction' }).format(items) });
    if (lang === 'es') gov = gov.replace(/\ba el /g, 'al ');
  } else gov = cfill(L.calcCtyNoGov, base);
  out.push(cfill(L.calcCtyCost, { ...base, amount: m(c.def), total: m(all), usdPart: u(all), pct: pg(all) }) + (lang === 'ja' || lang === 'zh' ? '' : ' ') + gov);
  out.push(cfill(L.calcCtyGroups, { kidAge: c.pop.kidAge, adultAge: c.pop.adultAge, kids: X.num(c.pop.kids), adults: X.num(c.pop.adults), kidsTotal: m(tot('kids')), kidsPct: pg(tot('kids')), adultsTotal: m(tot('adults')), adultsPct: pg(tot('adults')) }));
  if (c.featured) out.push(cfill(L.calcCtyDefCur, { amount: m(c.def), pl: m(c.line.monthly), plPct: X.pct(calcLinePct(c)) }));
  else out.push(cfill(c.line.how === 'ppp' ? L.calcCtyDefPpp : L.calcCtyDefFx, { amount: m(c.def), cur: c.cur[lang], year: c.line.year }));
  return { paras: out.map(p => ucf(lang, p)), all };
}

// 計算機のページと国のページの「この計算機をサイトに埋め込む」欄: その国を選んだ iframe のコードとコピーのボタン。
// /calc/ は言語の既定の国（コードに ?c= を入れない）。/embed/ のページでは自分へのリンクを出さない
function embedSection(lang, c, { more = true } = {}) {
  const L = T[lang], shown = c || calcCtyById(CALC.defaults[lang]);
  return `<section class="g-sec cx-emb" id="embed"><h2>${esc(L.embedH)}</h2><p>${esc(cfill(L.embedP, { country: shown.name[lang], n: CALC_WORLD.length }))}</p>
<textarea class="cx-emb-code" id="cxEmb" readonly rows="4" dir="ltr" spellcheck="false" aria-label="${esc(L.embedH)}">${esc(embedCode(lang, c))}</textarea>
<div class="cx-emb-act"><button class="btn line cx-copy" type="button" id="cxEmbCopy">${esc(L.embedCopy)}</button><span class="cx-copied" id="cxEmbDone" role="status" aria-live="polite"></span></div>${more ? `
<p class="cx-idx"><a href="${embedPath(lang)}">${esc(L.embedMore)} ${RTL.has(lang) ? '←' : '→'}</a></p>` : ''}</section>`;
}
const embedCopyScript = L => `<script>(function(){var b=document.getElementById('cxEmbCopy'),t=document.getElementById('cxEmb'),o=document.getElementById('cxEmbDone');if(!b)return;function done(){o.textContent=${JSON.stringify(L.embedCopied).replace(/</g, '\\u003c')}}function fb(){t.focus();t.select();try{if(document.execCommand('copy'))done()}catch(e){}}b.addEventListener('click',function(){try{navigator.clipboard.writeText(t.value).then(done,fb)}catch(e){fb()}})})()</script>`;
// ---- 埋め込み用の小さなカード（/embed/{国}/、/{lang}/embed/{国}/、noindex）: 国のページと同じ数字（既定の金額で全員に1年、税収比・GDP 比）。
// ブログなどに iframe で貼ってもらう。外部のスクリプト・フォントなし（システムの書体）、ライト／ダークは読む人の設定に合わせる（?theme=light|dark で固定もできる）。
// 「Free Lunch Lab」へのリンクは国のページへ ?s=embed-{国} 付きで（Worker の表示の記録で、どのサイトに貼られたかは参照元のホストでわかる）
const EC_KEYS = ['ecHead', 'ecShareTax', 'ecShareGdp', 'ecBasis', 'ecLink', 'ecTitle', 'ecH', 'ecP', 'ecPreview', 'ecCopy', 'ecCopied'];
for (const l of LANGS) for (const k of EC_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const k of EC_KEYS) {
  if (/[　-鿿⁦-⁩]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
  if (/[A-Za-z$]/.test(T.ar[k].replace(/\{\w+\}/g, '').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`ar.${k}: Latin text outside LRI/PDI`);
}
const ecPath = (l, c) => `${embedPath(l)}${c.id}/`;
const ecAbs = (l, c) => SITE_URL + ecPath(l, c);
const EC_HEIGHT = 300;
const ecCode = (l, c) => `<iframe src="${ecAbs(l, c)}" title="${cfill(T[l].ecTitle, { country: c.name[l] }).replace(/[⁦-⁩"]/g, '')} – Free Lunch Lab" width="100%" height="${EC_HEIGHT}" style="border:0;max-width:600px" loading="lazy"></iframe>`;
function ecData(lang, c) {
  const L = T[lang], X = CALC_CTX[lang], v = s => isoRtl(lang, String(s));
  const all = X.total(c.id, 'all', c.def), pct = X.pct(all / c.gdp.value);
  let tax = null;
  if (c.budget && c.budget.tax) tax = X.pct(all / c.budget.tax);
  else if (c.gov && c.gov.tax) tax = X.pct(all / (c.gdp.value * c.gov.tax.p / 100));
  return {
    head: ucf(lang, cfill(L.ecHead, { country: c.name[lang], total: v(X.money(all, c.id)) })),
    share: ucf(lang, tax ? cfill(L.ecShareTax, { tax, pct }) : cfill(L.ecShareGdp, { pct })),
    basis: ucf(lang, cfill(L.ecBasis, { amount: v(X.money(c.def, c.id)), pop: new Intl.NumberFormat(LANG_TAG[lang]).format(c.pop.all) })),
  };
}
const EC_CSS = `:root{--bg:#fff;--card:#fff;--ink:#141A3A;--mut:#575E73;--line:#DADFEA;--acc:#3B4FC4;--num:#B4470A;color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0E1320;--card:#161D2D;--ink:#E5EAF3;--mut:#A3ADC2;--line:#2A3448;--acc:#93A8FF;--num:#FFD66B;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0E1320;--card:#161D2D;--ink:#E5EAF3;--mut:#A3ADC2;--line:#2A3448;--acc:#93A8FF;--num:#FFD66B;color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink)}
body{padding:4px;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Devanagari","Noto Sans Arabic","Hiragino Sans","PingFang SC","Microsoft YaHei",sans-serif}
.c{max-width:600px;min-height:calc(100vh - 8px);align-content:center;margin-inline:auto;padding:12px 16px 6px;border:1px solid var(--line);border-radius:14px;background:var(--card);display:grid;gap:4px}
p{margin:0}.h{font-weight:800;font-size:clamp(1.05rem,4.4vw,1.3rem);line-height:1.35;overflow-wrap:anywhere}
.s{font-weight:700;color:var(--num)}.b{font-size:.875rem;color:var(--mut)}
.l{justify-self:start;display:inline-flex;align-items:center;gap:6px;min-height:40px;font-size:.875rem;font-weight:700;color:var(--acc);text-decoration:none}
.l:hover,.l:focus-visible{text-decoration:underline}
@media (max-width:360px){body{font-size:14px}.c{padding:10px 12px 4px}}`;
function ecPage(lang, c) {
  const L = T[lang], d = ecData(lang, c), arrow = RTL.has(lang) ? '←' : '→';
  return `<!doctype html>
<html lang="${LANG_TAG[lang]}"${RTL.has(lang) ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(cfill(L.ecTitle, { country: c.name[lang] }))} | ${esc(L.brandPlain)}</title>
<meta name="robots" content="noindex, follow">
<script>try{var t=new URLSearchParams(location.search).get('theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
<style>${EC_CSS}</style>
</head>
<body>
<main class="c">
<p class="h">${esc(d.head)}</p>
<p class="s">${esc(d.share)}</p>
<p class="b">${esc(d.basis)}</p>
<a class="l" href="${calcCtyAbs(lang, c)}?s=embed-${c.id}" target="_blank" rel="noopener">${esc(L.ecLink)} ${arrow}</a>
</main>
</body>
</html>
`;
}
// 国のページの「このカードを埋め込む」欄（見本の iframe と、コピーするコード）
function ecSection(lang, c) {
  const L = T[lang];
  return `<section class="g-sec cx-emb" id="embed-card"><h2>${esc(L.ecH)}</h2><p>${esc(cfill(L.ecP, { country: c.name[lang] }))}</p>
<p class="ec-pv-l">${esc(L.ecPreview)}</p><iframe class="ec-pv" src="${ecPath(lang, c)}" title="${esc(cfill(L.ecTitle, { country: c.name[lang] }))}" height="${EC_HEIGHT}" loading="lazy"></iframe>
<textarea class="cx-emb-code" id="ecCode" readonly rows="4" dir="ltr" spellcheck="false" aria-label="${esc(L.ecH)}">${esc(ecCode(lang, c))}</textarea>
<div class="cx-emb-act"><button class="btn line cx-copy ec-copy" type="button" data-for="ecCode">${esc(L.ecCopy)}</button><span class="cx-copied" role="status" aria-live="polite"></span></div></section>`;
}
const ecCopyScript = L => `<script>(function(){[].forEach.call(document.querySelectorAll('.ec-copy'),function(b){var t=document.getElementById(b.getAttribute('data-for')),o=b.nextElementSibling;function done(){o.textContent=${JSON.stringify(L.ecCopied).replace(/</g, '\\u003c')}}function fb(){t.focus();t.select();try{if(document.execCommand('copy'))done()}catch(e){}}b.addEventListener('click',function(){try{navigator.clipboard.writeText(t.value).then(done,fb)}catch(e){fb()}})})})()</script>`;
// 埋め込みの部品の CSS: サイトの色・書体の変数（template の :root と言語ごとの書体）と、計算機の部品の CSS の一部だけ
const EMBED_CSS = () => [
  CSS.match(/:root\{[\s\S]*?\n\}/)[0],
  ...(CSS.match(/html\[lang="[^"]+"\]\{--f-[^}]*\}/g) || []),
  '*{box-sizing:border-box}[hidden]{display:none!important}p{margin:0}a{color:var(--accent)}',
  'html,body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--f-body);font-size:15px;line-height:1.6;overflow-x:hidden}body{padding:10px}',
  'a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--accent);outline-offset:2px;border-radius:4px}',
  ...DETAIL_CSS.split('\n').filter(l => /^\.cx-(f|chips|chip|own-in|num|cur|sel|total|usd|formula|row|bar)\b/.test(l)),
  '.em{max-width:700px;margin-inline:auto;display:grid;gap:10px}',
  '.em-form{padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:var(--surface)}',
  '.em-ctl{display:grid;gap:12px}.em-f{display:grid;gap:6px;min-width:0}',
  '.em-l{display:block;padding:0;font-weight:700;font-size:.875rem}.em .cx-f legend{margin-bottom:6px;font-size:.875rem}',
  '.em .cx-sel{margin-top:0;max-width:none}.em .cx-chip span{min-height:40px;padding:6px 12px;font-size:.875rem}.em .cx-own-in{max-width:20rem}',
  '.em-res{padding:12px 16px;border-radius:14px;border:1px solid color-mix(in srgb,var(--gold) 40%,var(--line));background:var(--surface);display:grid;gap:4px;min-width:0}',
  '.em-eb{font-size:.8125rem;color:var(--muted)}.em-total{font-size:clamp(1.6rem,8vw,2.4rem)}.cx-usd{margin:0}',
  '.em-gdp{margin-top:6px}.em .cx-formula{font-size:.84rem;line-height:1.6}',
  '.em-by{margin-top:6px;padding-top:6px;border-top:1px solid var(--line);font-size:.8125rem}.em-by a{display:inline-block;padding-block:6px;text-decoration:none}.em-by a:hover{text-decoration:underline}',
].join('\n');
// ---- 埋め込みカード2種: AIの利益の山分け（/embed/ai-dividend/）と、支援金の年収別の早見表（/embed/support-payment-2027/）。スクリプトなし、明るさは読む人の設定に合わせる
const EMC = require('./src/embed-cards.js');
const EMC_ID = { ai: 'ai-dividend', wrp: 'support-payment-2027' };
// 高さ: 幅320ピクセルで切れない高さ（言語ごとに測った値＋余白）
const EMC_H = { ja: [325, 590], en: [350, 755], zh: [340, 650], hi: [360, 680], es: [400, 780], de: [380, 855], ar: [360, 680] };
const emcH = (l, k) => EMC_H[l][k === 'ai' ? 0 : 1];
const emcPath = (l, k) => `${embedPath(l)}${EMC_ID[k]}/`;
const emcTitle = (l, k) => k === 'ai' ? T[l].aid.h1 : `${WRP[l].short}: ${WRP[l].sections[1][1]}`;
const emcCode = (l, k) => `<iframe src="${SITE_URL}${emcPath(l, k)}" title="${emcTitle(l, k).replace(/[\u2066-\u2069"]/g, '')} – Free Lunch Lab" width="100%" height="${emcH(l, k)}" style="border:0;max-width:600px" loading="lazy"></iframe>`;
function emcPage(lang, k) {
  const L = T[lang], E = EMC[k][lang], url = k === 'ai' ? aidAbs(lang) : wrpAbs(lang);
  let rows, head, date;
  if (k === 'ai') {
    const X = AID_CTX[lang], A = L.aid;
    head = [A.tab.split(' | ')[0], A.tab.split(' | ')[2]]; date = require('./data/ai-profits-2026.json').retrieved;
    rows = ['world', ...new Set([CALC.defaults[lang], 'us', 'jp'])].map(id => { const st = X.parse({ w: id }), v = X.calc(st); return [X.who(st), X.loc(v.month, v.cur.id), id === 'world']; });
  } else {
    const t = WRP[lang].sections[1][2].find(p => p && p.t).t.split('\n').map(x => x.split(' | ')), est = t[3][2];
    head = [t[0][0], t[0][1]]; date = WRP.updated;
    rows = t.slice(1).map(x => [x[0], x[1] + (x[2] === est ? (lang === 'ja' ? '＊' : '*') : ''), /27[,.]000|2万7/.test(x[1])]);
  }
  const plain = x => esc(String(x).replace(/\s*\[\d+\]/g, ''));
  return `<!doctype html>
<html lang="${LANG_TAG[lang]}"${RTL.has(lang) ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(emcTitle(lang, k))} | ${esc(L.brandPlain)}</title>
<meta name="robots" content="noindex, follow">
<style>${EC_CSS}
table{width:100%;border-collapse:collapse;margin-top:4px;font-size:.92rem;line-height:1.4}th,td{padding:5px 0;border-bottom:1px solid var(--line);text-align:start;vertical-align:top;font-weight:400}td{padding-inline-start:12px;font-weight:700}thead th{font-size:.8125rem;color:var(--mut)}thead th+th{padding-inline-start:12px}.m td{color:var(--num);font-size:1.15em}.b{font-size:.8125rem;margin-top:4px}</style>
</head>
<body>
<main class="c emc">
<p class="h">${esc(emcTitle(lang, k))}</p>
<table><thead><tr>${head.map(h => `<th scope="col">${plain(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(x => `<tr${x[2] ? ' class="m"' : ''}><th scope="row">${plain(x[0])}</th><td>${plain(x[1])}</td></tr>`).join('')}</tbody></table>
<p class="b">${E.est ? `${esc(E.est)}${lang === 'ja' || lang === 'zh' ? '。' : '. '}` : ''}${esc(E.by.replace('{date}', longDate(date, lang)))}</p>
<a class="l" href="${url}?s=embed-${k}" target="_blank" rel="noopener">${esc(E.link)} ${RTL.has(lang) ? '←' : '→'}</a>
</main>
</body>
</html>
`;
}
function emcSection(lang, k) {
  const L = T[lang];
  return `<section class="g-sec cx-emb" id="embed-card"><h2>${esc(L.ecH)}</h2><p>${esc(EMC[k][lang].p)}</p>
<details class="emc-d"><summary>${esc(L.ecPreview)}</summary><iframe class="ec-pv" src="${emcPath(lang, k)}" title="${esc(emcTitle(lang, k))}" height="${emcH(lang, k)}" loading="lazy"></iframe></details>
<textarea class="cx-emb-code" id="ecCode" readonly rows="4" dir="ltr" spellcheck="false" aria-label="${esc(L.ecH)}">${esc(emcCode(lang, k))}</textarea>
<div class="cx-emb-act"><button class="btn line cx-copy ec-copy" type="button" data-for="ecCode">${esc(L.ecCopy)}</button><span class="cx-copied" role="status" aria-live="polite"></span></div></section>`;
}
// /embed/calc/: iframe に入れる小さな計算機（noindex, follow）。データと計算は /calc/app-{lang}.js をそのまま使う
function embedCalcPage(lang) {
  const L = T[lang], ini = CALC_CTX[lang].embed(SITE_URL);
  return `<!doctype html>
<html lang="${LANG_TAG[lang]}"${RTL.has(lang) ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(L.calcTitle)} | ${esc(L.brandPlain)}</title>
<meta name="robots" content="noindex, follow">
${ICONS}
<!--@fonts@-->
<style>${EMBED_CSS()}</style>
</head>
<body>
<main class="em">
<form class="em-form" id="cx" data-embed data-url="${SITE_URL}" onsubmit="return false"><div id="cxCtl" class="em-ctl">${ini.controls}</div></form>
<section class="em-res" id="cxRes" aria-live="polite">${ini.result}</section>
</main>
${calcScript(lang)}
</body>
</html>
`;
}
// /embed/: 埋め込みの使い方・アドレスの設定・ライセンス（CC BY 4.0、帰属のリンクが条件）と見本
function embedInfoPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) },
    { '@type': 'ListItem', position: 3, name: L.embedH, item: embedAbs(lang) } ] };
  const code = t => `<code dir="ltr">${esc(t)}</code>`;
  const ex = `${SITE_URL}${embedCalcPath(lang)}?c=in&w=adults&m=1500`;
  const file = `<a href="${SITE_URL}/countries.json" dir="ltr">countries.json</a>`;
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(L.embedH)}</li></ol></nav>
<main class="cx">
<header class="orgs-head"><p class="eyebrow"><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></p><h1>${esc(L.embedPageTitle)}</h1><p class="orgs-intro">${esc(L.embedPageIntro)}</p></header>
<section class="g-sec"><h2>${esc(L.embedPreview)}</h2><iframe class="em-frame" src="${embedCalcPath(lang)}" title="${esc(L.calcTitle)}" loading="lazy"></iframe></section>
${embedSection(lang, null, { more: false })}
<section class="g-sec cx-note"><h2>${esc(L.embedHowH)}</h2><p>${esc(L.embedHow)}</p></section>
<section class="g-sec cx-note"><h2>${esc(L.embedParamsH)}</h2><ul class="em-params"><li>${code('c')}: ${esc(L.embedParamC)}</li><li>${code('w')}: ${esc(L.embedParamW)}</li><li>${code('m')}: ${esc(L.embedParamM)}</li></ul><p class="em-ex">${code(ex)}</p><p>${esc(L.embedParamLang)}</p><p>${esc(L.embedSize)}</p></section>
<section class="g-sec cx-note"><h2>${esc(L.embedLicH)}</h2><p>${esc(L.embedLic).replace('{file}', file)}</p><p>${esc(L.embedPrivacy)}</p></section>
<p class="back"><a class="btn line" href="${calcPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.calcTitle)}</a></p>
</main>`;
  return shell(lang, { title: `${L.embedPageTitle} | ${L.title}`, desc: clip(L.embedPageDesc, lang), hrefFor: embedAbs, pathFor: embedPath, ld, ogType: 'website', body, script: embedCopyScript(L), image: ogImage(`calc/${lang}/index.jpg`) });
}

// エッセイの「数字で確かめる」欄: 関係する国の計算機のページ（なければ計算機の入口）と国の一覧。OpenResearch などはアメリカの保証所得実験の一覧も
const calcCtyById = id => { const c = CALC_WORLD.find(x => x.id === id); if (!c) throw new Error(`ESSAY_DATA: unknown country ${id}`); return c; };
function essayDataLinks(lang, e) {
  const L = T[lang], x = ESSAY_DATA[e.id] || { calc: [] };
  const links = x.calc.map(calcCtyById).map(c => `<a href="${calcCtyPath(lang, c)}">${esc(c.name[lang])}</a>`);
  if (x.pilots) links.push(`<a href="${usPath(lang)}">${esc(cfill(L.usH1, { n: US_TL.length }))}</a>`);
  if (!x.calc.length) links.push(`<a href="${calcPath(lang)}">${esc(L.calcTitle)}</a>`);
  links.push(`<a href="${calcIdxPath(lang)}">${esc(cfill(L.calcIdxLink, { n: CALC_WORLD.length }))}</a>`);
  // 世界地図は小さな画像つきのカードにして目立たせる
  return `<section class="es-calc" aria-labelledby="es-calc-h"><a class="es-calc-map" href="${mapPath(lang)}">${thumbImg(`calc/${lang}/map.jpg`)}<span>${esc(L.mapLink)} ${RTL.has(lang) ? '←' : '→'}</span></a><div class="es-calc-t"><h2 id="es-calc-h">${esc(L.essayCalc)}</h2><p>${links.join(' · ')}</p></div></section>`;
}
// 国のページの「結論」の1文・FAQ・meta description に使う数字（ページの既定の金額で、全員に1年）。税収は CALC の国は国の税収、ほかは世界銀行の中央政府の税収
function calcCtyAnswer(lang, c, { home = false } = {}) {
  const L = T[lang], X = CALC_CTX[lang], v = s => isoRtl(lang, String(s));
  const all = X.total(c.id, 'all', c.def), pct = X.pct(all / c.gdp.value);
  let tax = null;
  if (c.budget && c.budget.tax) tax = { pct: X.pct(all / c.budget.tax), year: v(CALC_SOURCES[c.budget.src].year), what: L.calcFaqTaxNat };
  else if (c.gov && c.gov.tax) tax = { pct: X.pct(all / (c.gdp.value * c.gov.tax.p / 100)), year: cfill(L.calcFaqYear, { year: c.gov.tax.year }), what: L.calcFaqTaxGov };
  const share = tax ? cfill(L.calcCtyShareTax, { tax: tax.pct, pct }) : cfill(L.calcCtyShareGdp, { pct });
  const base = { country: c.name[lang], in: calcIn(c, lang) };
  const usd = X.usd(all, c.id);
  const amount = v(X.money(c.def, c.id)), total = v(X.money(all, c.id));
  const ans = ucf(lang, cfill(L.calcCtyAns, { ...base, amount, total, share, level: home ? L.homeLvl : c.featured ? L.calcCtyLvlDef : L.calcCtyLvlLine, usdTotal: usd ? cfill(L.calcCtyAbout, { usd: v(usd) }) : '' }));
  // meta description の候補: 全文 → 1文目だけ → 1文目を GDP 比だけに（長い通貨名の国で目安を超えるとき）
  const tpl = L.calcCtySeoDesc, k = tpl.indexOf('{share}'), first = tpl.slice(0, k) + tpl.slice(k).match(/^\{share\}[^.。।]*[.。।]/)[0];
  const gdpShare = cfill(L.calcCtyShareGdp, { pct });
  const descs = [[tpl, share], [first, share], [first, gdpShare]].map(([t, sh]) => ucf(lang, cfill(t, { ...base, amount, total, share: sh })));
  const faq = [[ucf(lang, cfill(L.calcFaqQ1, base)), ans]];
  if (tax) faq.push([ucf(lang, cfill(L.calcFaqQ2, base)), ucf(lang, cfill(L.calcFaqA2, { tax: tax.pct, taxWhat: tax.what, year: tax.year, pct, gdpYear: c.gdp.year }))]);
  return { ans, descs, faq, base };
}
// GDP 比（既定の金額で全員に1年）。「費用が近い国」を選ぶのに使う
const CTY_SHARE = new Map(CALC_WORLD.map(c => [c.id, CALC_CTX.en.total(c.id, 'all', c.def) / c.gdp.value]));
// 年表の項目と国（US の保証所得実験は一覧のページへ）
const TL_CTY = { mincome: 'ca', ontario: 'ca', alaska: 'us', namibia: 'na', 'india-mp': 'in', kenya: 'ke', finland: 'fi', pilotprojekt: 'de', 'ireland-arts': 'ie', 'marshall-islands': 'mh', 'korea-rural': 'kr' };
for (const id of Object.keys(TL_CTY)) if (!TIMELINE.some(t => t.id === id)) throw new Error(`TL_CTY: unknown timeline item ${id}`);
const REL_ALWAYS = ['basic-income-world-map', 'billionaire-wealth-per-person'];
for (const id of REL_ALWAYS) if (!ESSAYS.some(e => e.id === id)) throw new Error(`REL_ALWAYS: unknown essay ${id}`);
// 国のページの「関連ページ」: 国の一覧・世界地図・億万長者のエッセイ、その国のエッセイ・年表・（日本は）わが家の計算機、同じ地域で費用（GDP 比）が近い4か国
function calcCtyRelated(lang, c) {
  const L = T[lang], X = CALC_CTX[lang], arrow = RTL.has(lang) ? '←' : '→';
  const li = (href, text) => `<li><a href="${href}">${esc(text)}</a></li>`;
  const essay = id => ESSAYS.find(e => e.id === id);
  const items = [li(calcIdxPath(lang), cfill(L.calcIdxLink, { n: CALC_WORLD.length })), li(mapPath(lang), L.mapLink), li(essayPath(lang, essay('billionaire-wealth-per-person')), essay('billionaire-wealth-per-person').title[lang])];
  if (c.id === 'jp') items.push(li(`${hhPath(lang)}?s=hh-cty`, L.hhHome), li(`${wrpPath(lang)}?s=cty-wrp`, WRP[lang].short), li(`${jbPath(lang)}?s=cty-jb`, JB[lang].short));
  for (const e of ESSAYS.filter(e => ((ESSAY_DATA[e.id] || {}).calc || []).includes(c.id) && !REL_ALWAYS.includes(e.id))) items.push(li(essayPath(lang, e), e.title[lang] || e.title.en));
  for (const t of TIMELINE.filter(t => TL_CTY[t.id] === c.id)) items.push(li(`${tlPath(lang)}#tl-${t.id}`, cfill(L.calcRelTl, { name: isoRtl(lang, t.name) })));
  if (c.id === 'us') items.push(li(usPath(lang), cfill(L.usH1, { n: US_TL.length })));
  const me = CTY_SHARE.get(c.id);
  const sim = CALC_WORLD.filter(x => x.region === c.region && x.id !== c.id).sort((a, b) => Math.abs(Math.log(CTY_SHARE.get(a.id) / me)) - Math.abs(Math.log(CTY_SHARE.get(b.id) / me))).slice(0, 4);
  const simL = sim.length ? `<h3>${esc(cfill(L.calcRelSimilar, { region: L['calcRegion_' + c.region] }))}</h3><ul class="cx-near-l">${sim.map(x => `<li><a href="${calcCtyPath(lang, x)}">${esc(x.name[lang])} <span class="cx-rel-p">${esc(cfill(L.calcRelPct, { pct: X.pct(CTY_SHARE.get(x.id)) }))}</span></a></li>`).join('')}</ul>` : '';
  return `<section class="g-sec cx-rel"><h2>${esc(L.calcRelH)}</h2><ul class="cx-ess-l">${items.join('')}</ul>${simL}</section>`;
}
const calcCtyFaq = (lang, faq) => `<section class="g-sec cx-faq"><h2>${esc(T[lang].calcFaqH)}</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>`;
const faqLdOf = (lang, faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: LANG_TAG[lang], mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q.replace(/[\u2066-\u2069]/g, ''), acceptedAnswer: { '@type': 'Answer', text: a.replace(/[\u2066-\u2069]/g, '') } })) });
// 新しい文言: hi に CJK と isolate なし、ar の固定の文にラテン文字なし
const CTY_SEO_KEYS = ['calcCtySeoTitle', 'calcCtySeoDesc', 'calcCtyShareTax', 'calcCtyShareGdp', 'calcCtyAnsLead', 'calcCtyAns', 'calcCtyLvlLine', 'calcCtyLvlDef', 'calcFaqH', 'calcFaqQ1', 'calcFaqQ2', 'calcFaqA2', 'calcFaqYear', 'calcFaqTaxGov', 'calcFaqTaxNat', 'calcFaqQ3', 'calcRelH', 'calcRelSimilar', 'calcRelPct', 'calcRelTl', 'homeCtyH', 'homeLvl', 'homeCtyN', 'homeCtyBtn', 'homeHhH', 'homeHhP', 'homeEsH', 'homeEsAll'];
for (const l of LANGS) for (const k of CTY_SEO_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const k of CTY_SEO_KEYS) {
  if (/[\u3000-\u9fff\u2066-\u2069]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
  if (/[A-Za-z$]/.test(T.ar[k].replace(/\{\w+\}/g, '').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`ar.${k}: Latin text outside LRI/PDI`);
}
// オープンデータのページ（/data/）の文言: hi に CJK と isolate なし、ar の文にラテン文字なし
const OD_KEYS = ['odTitle', 'odH1', 'odMetaTitle', 'odDesc', 'odIntro', 'odToc', 'odRows', 'odFields', 'odFormats', 'odUpdated', 'odLicense', 'odPage', 'odCite', 'odCopy', 'odCopied', 'odCiteTpl', 'odLicWB', 'odLicRef', 'odLicList', 'odLicSrc', 'odLicForbes', 'odFeedsH', 'odFeedSite', 'odFeedNews', 'odLlms', 'odLlmsFull', 'odSitemap', 'odNote', 'odLink'];
for (const l of LANGS) for (const k of OD_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const k of OD_KEYS) {
  if (/[\u3000-\u9fff\u2066-\u2069]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
  if (/[A-Za-z$]/.test(T.ar[k].replace(/\{\w+\}/g, '').replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`ar.${k}: Latin text outside LRI/PDI`);
}
// 検索結果の title: サイト名を付けても目安（ja・zh 34 字、ほか 60 字）に収まるときだけ付ける
const ctyTitle = (lang, base) => { const t = ucf(lang, cfill(T[lang].calcCtySeoTitle, base)), w = `${t} | ${T[lang].title}`; return [...w.replace(/[\u2066-\u2069]/g, '')].length <= (lang === 'ja' || lang === 'zh' ? 34 : 60) ? w : t; };

function calcCountryPage(lang, c) {
  const L = T[lang];
  const home = urlPath(lang);
  const X = CALC_CTX[lang];
  const ini = X.page(c.id, calcCtyAbs(lang, c));
  const base = { country: c.name[lang], in: calcIn(c, lang) };
  const facts = calcFacts(lang, c);
  const A = calcCtyAnswer(lang, c);
  A.faq.push([ucf(lang, cfill(L.calcFaqQ3, base)), facts.paras[2]]);
  const name = c.name[lang];
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) },
    { '@type': 'ListItem', position: 3, name: L.calcIdxCrumb, item: calcIdxAbs(lang) },
    { '@type': 'ListItem', position: 4, name, item: calcCtyAbs(lang, c) } ] };
  const W = calcWorld.wbLinks(c);
  const dd = (url, text) => `<dd>${calcSrcA(url, text)}</dd>`;
  const own = k => dd(CALC.sources[k].url, CALC.sources[k][lang] || CALC.sources[k].en);
  const govYears = c.gov ? [...new Set(Object.values(c.gov).map(x => x.year))].sort().join(', ') : '';
  const src = `<section class="g-sec cx-src"><h2>${esc(L.calcSources)}</h2><dl>
<div><dt>${esc(L.calcSrcPop)}</dt>${c.featured ? own(c.pop.src) : dd(W.pop, cfill(L.calcSrcWbPop, { year: c.pop.year })) + dd(W.kids, 'SP.POP.AG00.FE.IN … SP.POP.AG17.MA.IN')}</div>
<div><dt>${esc(L.calcSrcGdp)}</dt>${c.featured ? own(c.gdp.src) : ''}${dd(W.gdp, cfill(L.calcSrcWbGdp, { year: c.wb.gdp.year }))}</div>
${c.budget ? `<div><dt>${esc(L.calcSrcBudget)}</dt>${own(c.budget.src)}</div>` : c.gov ? `<div><dt>${esc(L.calcSrcGov)}</dt>${dd(W.exp, cfill(L.calcSrcWbGov, { year: govYears }))}</div>` : ''}
<div><dt>${esc(L.calcSrcLine)}</dt>${dd(W.line, L.calcSrcWbLine)}${c.line.how === 'ppp' ? dd(W.ppp, cfill(L.calcSrcWbPpp, { year: c.line.year })) : ''}<dd>${esc(cfill(L.calcSrcWbNote, { date: calcDate(lang) }))}</dd></div>
</dl></section>`;
  const near = CALC_WORLD.filter(x => x.region === c.region && x.id !== c.id).sort((a, b) => b.pop.all - a.pop.all).slice(0, 12);
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li><a href="${calcIdxPath(lang)}">${esc(L.calcIdxCrumb)}</a></li><li aria-current="page">${esc(name)}</li></ol></nav>
<main class="cx">
<header class="orgs-head"><p class="eyebrow"><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></p><h1>${esc(cfill(L.calcCtyH1, base))}</h1><p class="cx-ans"><strong>${esc(L.calcCtyAnsLead)}</strong>${lang === 'ja' || lang === 'zh' ? '' : ' '}${esc(A.ans)}</p><p class="orgs-intro">${esc(L.calcIntro)}</p></header>
<form class="cx-form" id="cx" data-url="${esc(calcCtyAbs(lang, c))}" data-c="${c.id}" onsubmit="return false"><div id="cxCtl" style="display:grid;gap:20px">${ini.controls}</div></form>
<section class="cx-res" id="cxRes" aria-live="polite">${ini.result}</section>
<section class="g-sec cx-facts"><h2>${esc(cfill(L.calcCtyFactsH, lang === 'en' ? { country: ucf(lang, calcIn(c, lang)) } : base))}</h2>${facts.paras.map(p => `<p>${esc(p)}</p>`).join('')}</section>
${calcCtyFaq(lang, A.faq)}
${calcCtyRelated(lang, c)}
<section class="g-sec cx-note"><h2>${esc(L.calcNoteH)}</h2><p>${esc(L.calcNote)}</p></section>
${ecSection(lang, c)}
${embedSection(lang, c)}
${src}
<section class="g-sec cx-near"><h2>${esc(cfill(L.calcCtyNear, { region: L['calcRegion_' + c.region] }))}</h2><ul class="cx-near-l">${near.map(x => `<li><a href="${calcCtyPath(lang, x)}">${esc(x.name[lang])}</a></li>`).join('')}</ul><p class="cx-idx"><a href="${calcIdxPath(lang)}">${esc(cfill(L.calcIdxLink, { n: CALC_WORLD.length }))}</a></p></section>
<p class="back"><a class="btn line" href="${calcPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.calcTitle)}</a></p>
</main>`;
  return shell(lang, { title: ctyTitle(lang, base), desc: clip(A.descs.find(d => [...d].length <= DESC_RANGE(lang)[1]) || A.descs[2], lang), hrefFor: l => calcCtyAbs(l, c), pathFor: l => calcCtyPath(l, c), ld: [ld, faqLdOf(lang, A.faq)], ogType: 'website', body, script: calcScript(lang) + embedCopyScript(L) + ecCopyScript(L), image: ogImage(`calc/${lang}/index.jpg`) });
}

// 国の一覧（/calc/countries/）: 全員に1日3.00ドル（貧困ライン）を1年配ったときの GDP 比。並べ替えと名前での絞り込みは JS
// 世界地図（/calc/map/）: 地図・凡例・作り方と、全部の国の表（GDP 比・税収比・区分）。並べ替えと名前での絞り込みは JS
function mapPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const X = CALC_CTX[lang];
  const n = CALC_WORLD.length;
  const col = new Intl.Collator(LANG_TAG[lang]);
  const title = cfill(L.mapTitle, { n });
  const essay = ESSAYS.find(e => e.id === 'basic-income-world-map');
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) },
    { '@type': 'ListItem', position: 3, name: L.mapCrumb, item: mapAbs(lang) } ] },
    datasetLd('countries.json', mapAbs(lang), { temporalCoverage: `${Math.min(...CALC_WORLD.map(c => c.gdp.year))}/${Math.max(...CALC_WORLD.map(c => c.gdp.year))}`, spatialCoverage: 'World', isBasedOn: 'https://data.worldbank.org/' })];
  const sep = lang === 'ja' || lang === 'zh' ? '、' : lang === 'ar' ? '، ' : ', ';
  const years = Object.entries(MAP_ROWS.filter(r => r.base && r.base.year).reduce((o, r) => ({ ...o, [r.base.year]: (o[r.base.year] || 0) + 1 }), {})).sort((a, b) => b[0] - a[0]).map(([y, k]) => `${y} (${k})`).join(sep);
  const method = [cfill(L.mapM1, { fx: CALC_WORLD.filter(c => c.line.how === 'fx').length }), cfill(L.mapM2, { age: calcWorld.GOV_MAX_AGE, years }), L.mapM3, cfill(L.mapM4, { none: MAP_COUNTS[mapJs.NONE] })];
  const byName = CALC_WORLD.slice().sort((a, b) => col.compare(a.name[lang], b.name[lang])).map(c => c.id);
  const list = MAP_ROWS.slice().sort((a, b) => (a.tax == null) - (b.tax == null) || (a.tax == null ? a.gdp - b.gdp : a.tax - b.tax));
  const th = (k, label, cls = '', sort = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}${sort ? ` aria-sort="${sort}"` : ''}>${k ? `<button type="button" data-k="${k}">${esc(label)}</button>` : esc(label)}</th>`;
  const rows = list.map(r => `<tr data-n="${byName.indexOf(r.id)}" data-r="${calcWorld.REGIONS.indexOf(r.c.region)}" data-x="${r.gdp.toFixed(6)}" data-t="${r.tax == null ? '' : r.tax.toFixed(6)}" data-b="${r.bin}"><th scope="row"><a href="${calcCtyPath(lang, r.c)}">${esc(r.c.name[lang])}</a></th><td class="cx-reg">${esc(L['calcRegion_' + r.c.region])}</td><td class="num"><bdi>${esc(X.pct(r.gdp))}</bdi></td><td class="num">${r.tax == null ? `<span class="muted">${esc(L.mapNoData)}</span>` : `<b><bdi>${esc(X.pct(r.tax))}</bdi></b>`}</td><td class="num cx-reg">${esc(isoRtl(lang, mapYear(lang, r)))}</td><td><span class="wm-band"><span class="wm-sw b${r.bin}" aria-hidden="true"></span>${esc(mapBinShort(lang, r.bin))}</span></td></tr>`).join('\n');
  const file = `<a href="${SITE_URL}/countries.json" dir="ltr">countries.json</a>`;
  const arrow = RTL.has(lang) ? '←' : '→';
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(L.mapCrumb)}</li></ol></nav>
<main class="cx cx-wide">
<header class="orgs-head"><p class="eyebrow"><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></p><h1>${esc(L.mapH1)}</h1><p class="orgs-intro">${esc(L.mapIntro)}</p></header>
${mapFigure(lang)}
${essay ? `<p class="related g-rel">${esc(L.mapEssay)}: <a href="${essayPath(lang, essay)}">${esc(essay.title[lang])}</a></p>` : ''}
<section class="g-sec cx-note wm-m"><h2>${esc(L.mapMethodH)}</h2>${method.map(p => `<p>${esc(p)}</p>`).join('')}</section>
<section class="g-sec"><h2>${esc(cfill(L.mapTableH, { n }))}</h2>
<label class="cx-q"><span class="vh">${esc(L.calcIdxFilter)}</span><input class="cx-num" id="cxQ" type="search" placeholder="${esc(L.calcIdxFilter)}" autocomplete="off"></label>
<div class="cx-tw"><table class="cx-tbl" id="cxTbl"><thead><tr>${th('n', L.calcIdxCountry)}${th('r', L.calcIdxRegion, 'cx-reg')}${th('x', L.mapColGdp, 'num')}${th('t', L.mapColTax, 'num', 'ascending')}${th('', L.mapColYear, 'num cx-reg')}${th('', L.mapColBin)}</tr></thead><tbody>
${rows}
</tbody></table></div></section>
<section class="g-sec cx-note"><p>${esc(L.mapData).replace('{file}', file)}</p><p>${esc(cfill(L.calcSrcWbNote, { date: calcDate(lang) }))}</p></section>
<p class="cx-idx"><a href="${calcIdxPath(lang)}">${esc(cfill(L.calcIdxLink, { n }))} ${arrow}</a></p>
<p class="back"><a class="btn line" href="${calcPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.calcTitle)}</a></p>
</main>`;
  // 税収比（t）で並べるとき、データのない国はどちら向きでも最後に
  const script = `<script>
(function(){
  var t = document.getElementById('cxTbl'), b = t.tBodies[0], rows = [].slice.call(b.rows), q = document.getElementById('cxQ'), cur = 't', dir = 1;
  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''); }
  t.tHead.addEventListener('click', function (e) {
    var x = e.target.closest ? e.target.closest('button') : null;
    if (!x) return;
    var k = x.getAttribute('data-k');
    dir = cur === k ? -dir : 1; cur = k;
    rows.sort(function (a, c) {
      var p = a.getAttribute('data-' + k), r = c.getAttribute('data-' + k);
      if (p === '' || r === '') return (p === '') - (r === '') || a.getAttribute('data-x') - c.getAttribute('data-x');
      return (p - r) * dir || a.getAttribute('data-n') - c.getAttribute('data-n');
    });
    rows.forEach(function (r) { b.appendChild(r); });
    [].forEach.call(t.tHead.querySelectorAll('th'), function (h) { h.removeAttribute('aria-sort'); });
    x.parentNode.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
  });
  q.addEventListener('input', function () { var v = norm(q.value.trim()); rows.forEach(function (r) { r.hidden = !!v && norm(r.cells[0].textContent).indexOf(v) < 0; }); });
})();
</script>`;
  return shell(lang, { title: `${title} | ${L.title}`, desc: clip(cfill(L.mapDesc, { n }), lang), hrefFor: mapAbs, pathFor: mapPath, ld, ogType: 'website', body, script: script + mapScript(lang), image: ogImage(`calc/${lang}/map.jpg`), extraHead: MAP_CSS + '\n' });
}

function calcIndexPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const X = CALC_CTX[lang];
  const n = CALC_WORLD.length;
  const col = new Intl.Collator(LANG_TAG[lang]);
  const list = CALC_WORLD.slice().sort((a, b) => col.compare(a.name[lang], b.name[lang]));
  const title = cfill(L.calcIdxTitle, { n });
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.calcTitle, item: calcAbs(lang) },
    { '@type': 'ListItem', position: 3, name: L.calcIdxCrumb, item: calcIdxAbs(lang) } ] },
    datasetLd('countries.json', calcIdxAbs(lang), { temporalCoverage: `${Math.min(...CALC_WORLD.map(c => c.gdp.year))}/${Math.max(...CALC_WORLD.map(c => c.gdp.year))}`, spatialCoverage: 'World', isBasedOn: 'https://data.worldbank.org/' })];
  const th = (k, label, cls = '', sort = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}${sort ? ` aria-sort="${sort}"` : ''}>${k ? `<button type="button" data-k="${k}">${esc(label)}</button>` : esc(label)}</th>`;
  const rows = list.map((c, i) => {
    const pct = calcLinePct(c);
    return `<tr data-n="${i}" data-r="${calcWorld.REGIONS.indexOf(c.region)}" data-p="${c.pop.all}" data-g="${Math.round(c.gdp.value * c.usd)}" data-x="${pct.toFixed(6)}"><th scope="row"><a href="${calcCtyPath(lang, c)}">${esc(c.name[lang])}</a></th><td class="cx-reg">${esc(L['calcRegion_' + c.region])}</td><td class="num">${esc(X.num(c.pop.all))}</td><td class="num cx-gdp">${esc(X.num(c.gdp.value * c.usd))}</td><td class="num"><bdi>${esc(X.money(c.line.monthly, c.id))}</bdi></td><td class="num"><b><bdi>${esc(X.pct(pct))}</bdi></b></td></tr>`;
  }).join('\n');
  const file = `<a href="${SITE_URL}/countries.json" dir="ltr">countries.json</a>`;
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></li><li aria-current="page">${esc(L.calcIdxCrumb)}</li></ol></nav>
<main class="cx cx-wide">
<header class="orgs-head"><p class="eyebrow"><a href="${calcPath(lang)}">${esc(L.calcTitle)}</a></p><h1>${esc(title)}</h1><p class="orgs-intro">${esc(L.calcIdxIntro)}</p><p class="oss-note">${esc(L.calcIdxData).replace('{file}', file)}</p><p class="cx-idx"><a href="${mapPath(lang)}">${esc(L.mapLink)} ${RTL.has(lang) ? '←' : '→'}</a></p></header>
<label class="cx-q"><span class="vh">${esc(L.calcIdxFilter)}</span><input class="cx-num" id="cxQ" type="search" placeholder="${esc(L.calcIdxFilter)}" autocomplete="off"></label>
<div class="cx-tw"><table class="cx-tbl" id="cxTbl"><thead><tr>${th('n', L.calcIdxCountry, '', 'ascending')}${th('r', L.calcIdxRegion, 'cx-reg')}${th('p', L.calcIdxPop, 'num')}${th('g', L.calcIdxGdp, 'num cx-gdp')}${th('', L.calcIdxAmount, 'num')}${th('x', L.calcIdxPct, 'num')}</tr></thead><tbody>
${rows}
</tbody></table></div>
<section class="g-sec cx-note"><p>${esc(L.calcIdxNote)}</p><p>${esc(cfill(L.calcSrcWbNote, { date: calcDate(lang) }))}</p></section>
<p class="back"><a class="btn line" href="${calcPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.calcTitle)}</a></p>
</main>`;
  const script = `<script>
(function(){
  var t = document.getElementById('cxTbl'), b = t.tBodies[0], rows = [].slice.call(b.rows), q = document.getElementById('cxQ'), cur = 'n', dir = 1;
  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''); }
  t.tHead.addEventListener('click', function (e) {
    var x = e.target.closest ? e.target.closest('button') : null;
    if (!x) return;
    var k = x.getAttribute('data-k');
    dir = cur === k ? -dir : (k === 'n' || k === 'r' ? 1 : -1); cur = k;
    rows.sort(function (a, c) { return (a.getAttribute('data-' + k) - c.getAttribute('data-' + k)) * dir || a.getAttribute('data-n') - c.getAttribute('data-n'); });
    rows.forEach(function (r) { b.appendChild(r); });
    [].forEach.call(t.tHead.querySelectorAll('th'), function (h) { h.removeAttribute('aria-sort'); });
    x.parentNode.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
  });
  q.addEventListener('input', function () { var v = norm(q.value.trim()); rows.forEach(function (r) { r.hidden = !!v && norm(r.cells[0].textContent).indexOf(v) < 0; }); });
})();
</script>`;
  return shell(lang, { title: `${title} | ${L.title}`, desc: clip(cfill(L.calcIdxDesc, { n }), lang), hrefFor: calcIdxAbs, pathFor: calcIdxPath, ld, ogType: 'website', body, script, image: ogImage(`calc/${lang}/index.jpg`) });
}

// ---- ベーシックインカム社会実験の年表（/timeline/）。縦のタイムライン（RTLでは左右が反転）
function timelinePage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const title = `${L.tlTitle} | ${L.title}`;
  const TYPE = { gov: L.tlGov, ngo: L.tlNgo, private: L.tlPrivate, crypto: L.tlCrypto };
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.tlTitle, item: tlAbs(lang) },
    ],
  };
  const t = (o) => (o[lang] || o.en);
  const items = TIMELINE.map(i => {
    const links = [];
    const svc = i.svc && live.find(x => x.id === i.svc);
    if (svc) links.push(`<a href="${svcPath(lang, svc)}">${esc(sName(svc, lang))}</a>`);
    const org = i.org && ORGS.find(o => o.id === i.org);
    if (org) links.push(`<a href="${orgPath(lang)}#org-${org.id}">${esc(L.orgsTitle)}: ${esc(org.name)}</a>`);
    if (i.grave) links.push(`<a href="${gravePath(lang)}#grave-${i.grave}">${esc(L.graveTitle)}</a>`);
    if (i.us) links.push(`<a href="${usPath(lang)}">${esc(L.usLink)}</a>`);
    const essays = essayList(i.essays);
    const src = u => `<a href="${esc(u)}" target="_blank" rel="noopener" dir="ltr">${esc(new URL(u).hostname.replace(/^www\./, ''))}</a>`;
    const fund = i.us ? `<dt>${esc(L.tlFunding)}</dt><dd>${i.us.funders.map(f => esc(L['tlFund_' + f])).join(' · ')}</dd>` : '';
    const result = t(i.result) ? `<dt>${esc(L.tlResult)}</dt><dd>${esc(t(i.result))}</dd>` : i.us ? `<dt>${esc(L.tlResult)}</dt><dd>${esc(L.tlNoEval)}</dd>` : '';
    return `<li class="tl-item tl-${i.type}" id="tl-${i.id}" data-r="${i.us ? 'us' : 'w'}"><div class="tl-when"><span class="dot" dir="ltr">${esc(i.years)}</span></div><div class="tl-card"><p class="tl-type">${esc(TYPE[i.type])}</p><h2 dir="auto">${esc(i.name)}</h2><p class="tl-place">${esc(t(i.place))}</p>
<dl><dt>${esc(L.tlWho)}</dt><dd>${esc(t(i.who))}</dd><dt>${esc(L.tlPaid)}</dt><dd>${esc(t(i.paid))}</dd>${fund}${result}<dt>${esc(L.tlSource)}</dt><dd>${[i.source, i.source2, i.source3].filter(Boolean).map(src).join(' · ')}</dd></dl>${links.length ? `<p class="tl-links"><span>${esc(L.tlOnSite)}:</span> ${links.join(' · ')}</p>` : ''}${essays.length ? `<p class="tl-links"><span>${esc(L.essayRelated)}:</span> ${essays.map(x => `<a href="${essayPath(lang, x)}">${esc(x.title[lang] || x.title.en)}</a>`).join(' · ')}</p>` : ''}${shareMini(lang, `${i.name}: ${firstClause(t(i.paid))}`, shareUrlOf(tlAbs(lang), `tl-${i.id}`))}</div></li>`;
  }).join('\n');
  const nUs = US_TL.length, nAll = TIMELINE.length;
  const fb = (r, label, n, on) => `<button type="button" data-r="${r}" aria-pressed="${on}">${esc(label)} <span class="dot">${n}</span></button>`;
  const filter = `<div class="tl-f" role="group" aria-label="${esc(L.tlFilterLabel)}">${fb('', L.tlFilterAll, nAll, true)}${fb('us', L.tlFilterUs, nUs, false)}${fb('w', L.tlFilterWorld, nAll - nUs, false)}<a href="${usPath(lang)}">${esc(L.usLink)} ${RTL.has(lang) ? '←' : '→'}</a></div>`;
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.tlTitle)}</li></ol></nav>
<main class="orgs">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebTimeline)}</p><h1>${esc(L.tlTitle)}</h1><p class="orgs-intro">${esc(L.tlIntro)}</p>
${filter}
${shareRow(lang, L.tlTitle, shareUrlOf(tlAbs(lang)))}</header>
<ol class="tl" id="tlList">${items}</ol>
<p class="tl-more"><a href="${usPath(lang)}">${esc(L.usLink)}</a> · <a href="${orgPath(lang)}">${esc(L.orgsTitle)}</a> · <a href="${gravePath(lang)}">${esc(L.graveTitle)}</a> · <a href="${ossPath(lang)}">${esc(L.ossTitle)}</a> · <a href="${biNewsPath(lang)}">${esc(L.biNewsTitle)}</a></p>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  // 地域の絞り込み（JS がなければ全部見える）。#tl-… で隠れた項目を開いたときは全部に戻す
  const script = `${shareScript(L)}
<script>
(function(){
  var f = document.querySelector('.tl-f'), items = [].slice.call(document.querySelectorAll('#tlList > li'));
  if (!f) return;
  function set(r) {
    [].forEach.call(f.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-r') === r)); });
    items.forEach(function (li) { li.hidden = !!r && li.getAttribute('data-r') !== r; });
  }
  f.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button') : null; if (b) set(b.getAttribute('data-r')); });
  function show() { var el = location.hash && document.getElementById(location.hash.slice(1)); if (el && el.hidden) { set(''); el.scrollIntoView(); } }
  window.addEventListener('hashchange', show);
})();
</script>`;
  return shell(lang, { title, desc: L.tlDesc, hrefFor: tlAbs, pathFor: tlPath, ld, ogType: 'website', body, script });
}

// ---- アメリカの保証所得パイロットの一覧（/pilots/us/）。年表の us を持つ項目を表にして、行から年表の #tl-… へ。並べ替えと絞り込みは JS
function usPilotsPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const loc = calcJs.LOCALE[lang];
  const num = n => new Intl.NumberFormat(loc).format(n);
  const usd = n => new Intl.NumberFormat(loc, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n).replace(/[\u00a0\u202f]/g, ' ');
  const t = o => o[lang] || o.en;
  const n = US_TL.length, states = new Set(US_TL.map(i => i.us.state).filter(s => s !== 'multi' && s !== 'DC')).size, evals = US_TL.filter(i => i.us.eval).length;
  const list = US_TL.slice().sort((a, b) => a.us.city.localeCompare(b.us.city, 'en') || a.name.localeCompare(b.name, 'en'));
  const ym = s => +(s.length === 4 ? s + '00' : s.replace('-', ''));
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.tlTitle, item: tlAbs(lang) },
    { '@type': 'ListItem', position: 3, name: L.usCrumb, item: usAbs(lang) } ] },
    datasetLd('us-pilots.json', usAbs(lang), { temporalCoverage: `${Math.min(...US_TL.map(i => +i.us.start.slice(0, 4)))}/..`, spatialCoverage: 'United States', keywords: ['guaranteed income', 'basic income', 'cash transfer', 'pilot'] })];
  const th = (k, label, cls = '', sort = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}${sort ? ` aria-sort="${sort}"` : ''}>${k ? `<button type="button" data-k="${k}">${esc(label)}</button>` : esc(label)}</th>`;
  const rows = list.map((i, k) => {
    const u = i.us;
    return `<tr data-n="${k}" data-s="${esc(u.state)}" data-y="${ym(u.start)}" data-m="${u.monthly}" data-c="${u.recipients || 0}" data-e="${u.eval ? 1 : 0}"><th scope="row"><a href="${tlPath(lang)}#tl-${i.id}" dir="auto">${esc(i.name)}</a><span class="us-pl">${esc(t(i.place))}</span><span class="us-yr" dir="ltr">${esc(i.years)}</span></th><td class="us-st" dir="ltr">${esc(u.state === 'multi' ? '—' : u.state)}</td><td class="num us-y" dir="ltr">${esc(i.years)}</td><td class="num"><bdi>${esc(usd(u.monthly))}</bdi></td><td class="num">${u.recipients ? esc(num(u.recipients)) : '—'}</td><td>${u.eval ? `<b>${esc(L.usYes)}</b>` : esc(L.usNo)}</td></tr>`;
  }).join('\n');
  const file = `<a href="${SITE_URL}/us-pilots.json" dir="ltr">us-pilots.json</a>`;
  const title = cfill(L.usTitle, { n });
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${tlPath(lang)}">${esc(L.tlTitle)}</a></li><li aria-current="page">${esc(L.usCrumb)}</li></ol></nav>
<main class="cx cx-wide">
<header class="orgs-head"><p class="eyebrow"><a href="${tlPath(lang)}">${esc(L.ebTimeline)}</a></p><h1>${esc(cfill(L.usH1, { n }))}</h1><p class="orgs-intro">${esc(cfill(L.usIntro, { n }))}</p>
<p class="us-sum"><span>${esc(cfill(L.usStates, { n: states }))}</span><span>${esc(cfill(L.usEvaluated, { n: evals }))}</span></p>
<p class="oss-note">${esc(L.usData).replace('{file}', file)} · <a href="${dataPath(lang)}#ds-us-pilots">${esc(cfill(L.odLink, { n: DATASETS.length }))}</a> · <a href="${aboutPath(lang)}">${esc(L.abLink)}</a></p>
${shareRow(lang, cfill(L.usH1, { n }), shareUrlOf(usAbs(lang)))}</header>
<label class="cx-q"><span class="vh">${esc(L.usFilter)}</span><input class="cx-num" id="cxQ" type="search" placeholder="${esc(L.usFilter)}" autocomplete="off"></label>
<div class="cx-tw"><table class="cx-tbl us-tbl" id="cxTbl"><thead><tr>${th('n', L.usColProgram, '', 'ascending')}${th('s', L.usColState, 'us-st')}${th('y', L.usColYears, 'num us-y')}${th('m', L.usColMonthly, 'num')}${th('c', L.usColRecipients, 'num')}${th('e', L.usColEval)}</tr></thead><tbody>
${rows}
</tbody></table></div>
<section class="g-sec cx-note"><p>${esc(L.usNote)}</p><p class="cx-idx"><a href="${calcCtyPath(lang, calcCtyById('us'))}">${esc(cfill(L.calcCtyH1, { in: calcIn(calcCtyById('us'), lang), country: calcCtyById('us').name[lang] }))} ${RTL.has(lang) ? '←' : '→'}</a></p></section>
${relatedLinks(lang, ESSAYS.filter(e => (ESSAY_DATA[e.id] || {}).pilots))}
<p class="back"><a class="btn line" href="${tlPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.tlTitle)}</a></p>
</main>`;
  const script = `${shareScript(L)}
<script>
(function(){
  var t = document.getElementById('cxTbl'), b = t.tBodies[0], rows = [].slice.call(b.rows), q = document.getElementById('cxQ'), cur = 'n', dir = 1;
  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''); }
  function val(r, k) { var v = r.getAttribute('data-' + k); return k === 's' ? v : +v; }
  t.tHead.addEventListener('click', function (e) {
    var x = e.target.closest ? e.target.closest('button') : null;
    if (!x) return;
    var k = x.getAttribute('data-k');
    dir = cur === k ? -dir : (k === 'n' || k === 's' ? 1 : -1); cur = k;
    rows.sort(function (a, c) { var p = val(a, k), z = val(c, k); return (k === 's' ? (p < z ? -1 : p > z ? 1 : 0) : p - z) * dir || a.getAttribute('data-n') - c.getAttribute('data-n'); });
    rows.forEach(function (r) { b.appendChild(r); });
    [].forEach.call(t.tHead.querySelectorAll('th'), function (h) { h.removeAttribute('aria-sort'); });
    x.parentNode.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
  });
  q.addEventListener('input', function () { var v = norm(q.value.trim()); rows.forEach(function (r) { r.hidden = !!v && norm(r.cells[0].textContent + ' ' + r.cells[1].textContent).indexOf(v) < 0; }); });
})();
</script>`;
  return shell(lang, { title: `${title} | ${L.title}`, desc: clip(cfill(L.usDesc, { n }), lang), hrefFor: usAbs, pathFor: usPath, ld, ogType: 'website', body, script, image: ogImage(`pilots/${lang}/us.jpg`) });
}

// ---- ベーシックインカム・ニュース（/news/）。外部のニュースを週ごとにまとめる（BI_NEWS）。要約は自分たちの言葉で、出典つき
function biNewsItem(x, lang) {
  const L = T[lang];
  const srcs = x.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener" dir="auto">${esc(s.name)}</a>`).join(' · ');
  const onSite = [
    ...[].concat(x.timeline || []).map(id => TIMELINE.find(t => t.id === id)).map(t => `<a href="${tlPath(lang)}#tl-${t.id}" dir="auto">${esc(L.tlTitle)}: ${esc(t.name)}</a>`),
    ...essayList(x.essays).map(e => `<a href="${essayPath(lang, e)}">${esc(e.title[lang] || e.title.en)}</a>`),
  ];
  return `<li class="org bn" id="n-${x.id}"><p class="bn-meta"><time datetime="${x.date}">${esc(longDate(x.date, lang))}</time><span>${esc(BI_NEWS_REGIONS[x.region][lang])}</span><span class="tl-type">${esc(L['biNewsTag_' + x.tag])}</span></p>
<h3 class="bn-h">${esc(x.title[lang])}</h3>
<p>${esc(x.summary[lang])}</p>
<p class="tl-links"><span>${esc(L.biNewsSource)}:</span> ${srcs}</p>${onSite.length ? `<p class="tl-links"><span>${esc(L.tlOnSite)}:</span> ${onSite.join(' · ')}</p>` : ''}${shareMini(lang, x.title[lang], shareUrlOf(biNewsAbs(lang), `n-${x.id}`))}</li>`;
}
function biNewsPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const title = `${L.biNewsH1} | ${L.title}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.biNewsTitle, item: biNewsAbs(lang) },
    ],
  };
  // 同じ週に2回更新したときは、1つの週にまとめて見せる（見出しと #w- の id が重ならないように）
  const byWeek = BI_NEWS.reduce((a, b) => { const p = a[a.length - 1]; if (p && weekOf(p.updated) === weekOf(b.updated)) p.items = [...p.items, ...b.items]; else a.push({ ...b }); return a; }, []);
  const weeks = byWeek.map(b => {
    const w = weekOf(b.updated);
    return `<section class="org-group bn-week" id="w-${w}"><h2>${esc(L.biNewsWeek.replace('{date}', longDate(w, lang)))}<span class="dot">${b.items.length}</span></h2>
<p class="oss-note"><time datetime="${b.updated}">${esc(L.biNewsUpdated.replace('{date}', longDate(b.updated, lang)))}</time></p>
<ul class="org-list">${b.items.map(x => biNewsItem(x, lang)).join('\n')}</ul></section>`;
  }).join('\n');
  const toc = byWeek.map(b => { const w = weekOf(b.updated); return `<a href="#w-${w}">${esc(L.biNewsWeek.replace('{date}', longDate(w, lang)))}</a>`; }).join('');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.biNewsTitle)}</li></ol></nav>
<main class="orgs">
<header class="orgs-head"><p class="eyebrow">${esc(L.biNewsTitle)}</p><h1>${esc(L.biNewsH1)}</h1><p class="orgs-intro">${esc(L.biNewsIntro)}</p>
<p class="oss-note"><a href="${biNewsFeedPath(lang)}">${esc(L.biNewsFeed)}</a> · <a href="${SITE_URL}/news.json" dir="ltr">news.json</a></p>
${BI_NEWS.length > 1 ? `<nav class="org-toc" aria-label="${esc(L.navLabel)}">${toc}</nav>` : ''}
${shareRow(lang, L.biNewsH1, shareUrlOf(biNewsAbs(lang)))}</header>
${weeks}
<p class="tl-more"><a href="${tlPath(lang)}">${esc(L.tlTitle)}</a> · <a href="${essaysPath(lang)}">${esc(L.essaysTitle)}</a> · <a href="${orgPath(lang)}">${esc(L.orgsTitle)}</a></p>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  const extraHead = `<link rel="alternate" type="application/rss+xml" title="${esc(L.biNewsTitle)} RSS" href="${biNewsFeedAbs(lang)}">\n`;
  return shell(lang, { title, desc: clip(L.biNewsDesc, lang), hrefFor: biNewsAbs, pathFor: biNewsPath, ld: [ld, datasetLd('news.json', biNewsAbs(lang))], ogType: 'website', body, extraHead, script: shareScript(L), image: ogImage(`news/${lang}/index.jpg`) });
}

// ---- 認証方法の一覧（/verify/）。方法ごとに「差し出すもの」とサービスの数、方法のページへのリンク。最後に生体情報の注意
function verifyIndexPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.verifyIdxCrumb, item: verifyIdxAbs(lang) },
    ],
  };
  const cards = verifyPages.map(m => { const b = byMethod(m); return `<li><a class="vcard" href="${verifyPath(lang, m)}"><span class="vcard-h"><b dir="auto">${esc(VERIFY[m].name[lang])}</b><span class="vcard-n">${esc(L.verifyIdxN.replace('{n}', b.req.length + b.opt.length))}</span></span><span class="vcard-g"><span>${esc(L.verifyIdxGive)}</span>${esc(VERIFY[m].give[lang])}</span></a></li>`; }).join('');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.verifyIdxCrumb)}</li></ol></nav>
<main class="vmain">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebVerify)}</p><h1>${esc(L.verifyIdxH1)}</h1><p class="orgs-intro">${esc(L.verifyIdxIntro)}</p></header>
<ul class="vidx">${cards}</ul>
<div class="warn svc-warn vidx-note" role="note"><p class="warn-h">${esc(L.verifyIdxNoteH)}</p><p>${esc(L.verifyIdxNote)}</p></div>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title: `${L.verifyIdxH1} | ${L.title}`, desc: clip(L.verifyIdxIntro, lang), hrefFor: verifyIdxAbs, pathFor: verifyIdxPath, ld, ogType: 'website', body });
}

// ---- 認証方法ごとのページ（/verify/{method}/）。カードは一覧と同じ部品を使う。必須を先、任意を後に
function verifyPage(m, lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const V = VERIFY[m];
  const title = `${V.title[lang]} | ${L.title}`;
  const { req, opt } = byMethod(m);
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.verifyIdxCrumb, item: verifyIdxAbs(lang) },
      { '@type': 'ListItem', position: 3, name: V.name[lang], item: verifyAbs(lang, m) },
    ],
  };
  const section = (h, list) => list.length ? `<section class="vsec"><h2>${esc(h)}<span class="dot">${list.length}</span></h2><div class="grid">${list.map(s => card(s, lang)).join('\n')}</div></section>` : '';
  const others = verifyPages.filter(x => x !== m).map(x => `<a href="${verifyPath(lang, x)}" dir="auto">${esc(VERIFY[x].name[lang])}</a>`).join('');
  const intro = V.intro[lang] || V.intro.en;
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li><a href="${verifyIdxPath(lang)}">${esc(L.verifyIdxCrumb)}</a></li><li aria-current="page">${esc(V.name[lang])}</li></ol></nav>
<main class="vmain">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebVerify)}</p><h1>${esc(V.title[lang])}</h1>${intro ? `<p class="orgs-intro">${esc(intro)}</p>` : ''}</header>
${section(L.verifyReqH, req)}
${section(L.verifyOptH, opt)}
<nav class="vchips vother" aria-label="${esc(L.verifyAll)}">${others}</nav>
<p class="back"><a class="btn line" href="${verifyIdxPath(lang)}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backVerify)}</a></p>
</main>`;
  return shell(lang, { title, desc: clip(intro || V.title[lang], lang), hrefFor: l => verifyAbs(l, m), pathFor: l => verifyPath(l, m), ld, ogType: 'website', body, script: copyScript(L), pr: true });
}

// ---- 終了したサービスの墓場（/graveyard/）。終了が確かめられたものだけ。紹介ボタンや sponsored は付けない
const TOMB = '<svg class="tomb" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 30V13a8 8 0 0 1 16 0v17zm2-2h12V13a6 6 0 0 0-12 0zm5-15h2v3h3v2h-3v6h-2v-6h-3v-2h3zM4 30h24v2H4z"/></svg>';
function graveyardPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const title = `${L.graveTitle} | ${L.title}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.graveTitle, item: graveAbs(lang) },
    ],
  };
  const rows = GRAVE.map(g => {
    const svc = g.svc && live.find(x => x.id === g.svc);
    return `<li class="grave" id="grave-${g.id}">${TOMB}<div class="grave-body"><h2 dir="auto">${esc(g.name)}</h2>
<dl><dt>${esc(L.graveWhat)}</dt><dd>${esc(g.what[lang] || g.what.en)}</dd><dt>${esc(L.graveEnded)}</dt><dd><time datetime="${esc(g.endedOn)}">${esc(g.ended[lang] || g.ended.en)}</time></dd><dt>${esc(L.graveWhy)}</dt><dd>${esc(g.why[lang] || g.why.en)}</dd><dt>${esc(L.graveSource)}</dt><dd><a href="${esc(g.source)}" target="_blank" rel="noopener" dir="auto">${esc(g.sourceLabel)}</a></dd></dl>${svc ? `<a class="org-svc" href="${svcPath(lang, svc)}">${esc(L.graveOnSite)}: ${esc(sName(svc, lang))}</a>` : ''}</div></li>`;
  }).join('\n');
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.graveTitle)}</li></ol></nav>
<main class="orgs">
<header class="orgs-head"><p class="eyebrow" dir="ltr">R.I.P.</p><h1>${esc(L.graveTitle)}</h1><p class="orgs-intro">${esc(L.graveIntro)}</p><p class="oss-note"><a href="${SITE_URL}/graveyard.json" dir="ltr">graveyard.json</a> · <span dir="ltr">CC BY 4.0</span></p></header>
<ul class="graves">${rows}</ul>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title, desc: L.graveDesc, hrefFor: graveAbs, pathFor: gravePath, ld: [ld, datasetLd('graveyard.json', graveAbs(lang))], ogType: 'website', body });
}

// ---- 換金しやすさランキング（/ranking/）。点数とグループは src/ranking.js が、表示中のサービスのデータ（trust・ease・inviteOnly・checked・warning）だけから計算する。
// 「このサイトの評価」で、実際に換金して確かめた順位ではない（ページにもそう書く）。紹介ボタンは一覧と同じく、warning のあるものは注意書きへ
const RANK = rankingOf(live);
const RANK_NEWEST = live.map(s => s.checked).sort().pop();
const RANK_KEYS = ['rankNav', 'rankTitle', 'rankH1', 'rankDesc', 'rankIntro', 'rankNote', 'rankEb', 'rankUpdated', ...RANK_TIERS.flatMap(t => ['rankTier_' + t, 'rankTierD_' + t]), 'rankScore', 'rankScoreAria', 'rankPos', 'rankMethodH', 'rankM_intro', 'rankM_cash', 'rankM_price', 'rankM_op', 'rankM_ease', 'rankM_invite', 'rankM_fresh', 'rankM_tiers', 'rankM_note', 'rankScamH', 'rankScam1', 'rankScam2', 'rankMoreH', 'rankFilterLabel', 'rankF_all', 'rankF_jp', 'rankF_world', 'rankF_open', 'rankHome'];
for (const l of LANGS) for (const k of RANK_KEYS) if (!T[l][k]) throw new Error(`missing ${l}.${k}`);
for (const k of RANK_KEYS) {
  if (/[　-鿿⁦-⁩]/.test(T.hi[k])) throw new Error(`hi.${k}: CJK or isolate characters`);
  if (/[A-Za-z0-9]/.test(T.ar[k].replace(/⁦[^⁩]*⁩/g, '').replace(/\{\w+\}/g, ''))) throw new Error(`ar.${k}: Latin or digits outside LRI/PDI`);
}
const rankPath = l => `${urlPath(l)}ranking/`;
const rankAbs = l => SITE_URL + rankPath(l);
const rankFill = (lang, k, o = {}) => cfill(T[lang][k], { n: live.length, year: RANK_NEWEST.slice(0, 4), max: RANK_MAX, ...o });
const rankMonth = lang => { const [y, m] = RANK_NEWEST.split('-').map(Number); return new Intl.DateTimeFormat(LANG_TAG[lang], { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1))); };
const RANK_CSS = `
.rk-main{max-width:1080px;margin-inline:auto}
.rk-main .orgs-head{max-width:820px}
.rk-upd{font-size:.84rem;color:var(--muted)}
.rk-note{font-size:.9rem}
.rk-main .tl-f{margin-top:4px}
.rk-easy{--tc:var(--pos)}.rk-cond{--tc:var(--amber)}.rk-raffle{--tc:#C9A2FF}.rk-hard{--tc:#8D97AE}
.rk-tier{padding-top:clamp(28px,5vw,48px);scroll-margin-top:calc(var(--bar-h,56px) + 8px)}
.rk-tier>h2{font-size:1.2rem;display:flex;align-items:center;gap:10px;padding-bottom:8px;border-bottom:2px solid var(--tc)}
.rk-tier>h2::before{content:"";flex:none;width:12px;height:12px;border-radius:50%;background:var(--tc)}
.rk-tier>h2 .dot{font-size:.85rem;color:var(--muted);font-weight:400}
.rk-td{margin-top:6px;font-size:.875rem;color:var(--muted)}
.rk-list{list-style:none;margin:12px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:10px;align-items:stretch}
.rk-list>li{min-width:0;display:flex;scroll-margin-top:calc(var(--bar-h,56px) + 16px)}
.rk-list>li[hidden]{display:none}
.rk-main .rk{flex:1;gap:4px;padding:10px 14px}
.rk-top{display:flex;align-items:center;gap:10px;min-width:0}
.rk-main .rk .rank{width:36px;height:36px;font-size:1.1rem;border-color:var(--tc);color:var(--tc)}
.rk-main .rk h3{flex:1;min-width:0;font-size:1.02rem;line-height:1.3;overflow-wrap:anywhere}
.rk-main .rk h3 a{color:var(--ink);text-decoration:none;display:inline-block;padding-block:2px}
.rk-main .rk h3 a:hover{text-decoration:underline;text-underline-offset:3px}
.rk-sc{flex:none;display:grid;justify-items:end;gap:4px;font-weight:700;font-size:.9rem;color:var(--ink);white-space:nowrap}
.rk-bar{display:block;width:56px;height:5px;border-radius:3px;background:var(--line);overflow:hidden}
.rk-bar i{display:block;height:100%;width:var(--w);background:var(--tc)}
.rk-gain{font-weight:700;color:var(--gold);font-size:.95rem;line-height:1.45;overflow-wrap:anywhere}
.rk-cash,.rk-warn{font-size:.84rem;line-height:1.5;min-width:0}
.rk-cash b,.rk-warn b{font-weight:700;margin-inline-end:6px;color:var(--muted)}
.rk-warn{overflow-wrap:anywhere;color:var(--muted)}
.rk-warn.lv-caution b{color:var(--amber)}.rk-warn.lv-danger b{color:var(--stamp)}
.rk-main .rk .svc-foot{margin-top:auto}
.rk-main .rk .svc-foot>.slip{order:1;flex:1 1 180px}
.rk-main .rk .svc-foot>.slip .btn{font-size:.875rem;padding-inline:10px;min-height:44px}
.rk-main .rk .more-in .slip{order:0;flex:none}
.rk-main .rk .more-in .meta,.rk-main .rk .more-in .caution,.rk-main .rk .more-in .checked{margin:0}
.rk-links{display:flex;flex-wrap:wrap;gap:0 16px;font-size:.84rem}
.rk-links a{display:inline-flex;align-items:center;min-height:44px;color:var(--accent);text-underline-offset:3px}
.rk-empty{margin-top:12px;color:var(--muted);font-size:.9rem}
.rk-box{max-width:820px;margin:clamp(36px,6vw,56px) auto 0}
.rk-scam ul{margin:0;padding-inline-start:1.2em;display:grid;gap:4px}
.rk-method{border:1px solid var(--line);border-radius:14px;padding:clamp(16px,3vw,24px);background:var(--surface);display:grid;gap:10px;scroll-margin-top:calc(var(--bar-h,56px) + 8px)}
.rk-method h2,.rk-scam .warn-h{font-size:1.1rem}
.rk-method p{font-size:.9rem;line-height:1.75}
.rk-method ol{margin:0;padding-inline-start:1.4em;display:grid;gap:4px;font-size:.9rem;line-height:1.65}
.rk-method .rk-mnote{color:var(--muted);font-size:.84rem}
.rk-more{max-width:820px;margin:24px auto 0;display:grid;gap:8px}
.rk-more h2{font-size:1rem}
.rk-more ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.rk-more a{font-size:.875rem;color:var(--ink);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:2px 14px;min-height:44px;display:inline-flex;align-items:center;background:var(--surface)}
.rk-more a:hover{border-color:var(--accent);color:var(--accent)}
`;
// カードは名前・もらえるもの・換金・注意の1行（最初の文を短く）だけ。注意の全文・始め方・目安・確認月・リンク・紹介コードは「くわしく」（details）の中
const rankShort = (t, lang) => { const c = [...firstClause(t)], n = CJK_LANGS.has(lang) ? 34 : 80; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : c.join(''); };
function rankCard(x, lang) {
  const { s, rank, total, tier } = x;
  const L = T[lang], d = s[lang] || s.en, name = sName(s, lang), g = guideOf(s), arr = RTL.has(lang) ? '←' : '→';
  const cash = SVC_SEO[lang].cash[(s.trust || {}).cash] || SVC_SEO[lang].cash.unknown;
  const warn = d.warning || d.caution;
  const sl = slip(s, L, { lang, toWarn: true });
  return `<li id="rk-${s.id}" data-jp="${s.onlyIn ? 0 : 1}" data-world="${s.global ? 1 : 0}" data-open="${s.inviteOnly ? 0 : 1}"><article class="svc rk rk-${tier}" data-cat="${s.cat}" data-type="${s.type}">
<div class="rk-top"><span class="rank dot" role="img" aria-label="${esc(rankFill(lang, 'rankPos', { n: rank }))}">${rank}</span><h3><a href="${svcPath(lang, s)}">${nameHtml(name)}</a></h3><p class="rk-sc"><span class="vh">${esc(rankFill(lang, 'rankScoreAria', { n: total }))}</span><span aria-hidden="true">${esc(rankFill(lang, 'rankScore', { n: total }))}</span><span class="rk-bar" aria-hidden="true"><i style="--w:${Math.round(total / RANK_MAX * 100)}%"></i></span></p></div>
<p class="rk-gain">${esc(d.gain)}</p>
<p class="rk-cash"><b>${esc(L.trustCash)}</b>${esc(cash)}</p>
${warn ? `<p class="rk-warn lv-${cautionLevel(s, lang)}"><b>${esc(L.cautionP.trim())}</b>${esc(rankShort(warn, lang))}</p>` : ''}
<div class="svc-foot"><details class="more"><summary>${esc(L.moreInfo)}</summary><div class="more-in">
${meta(s, lang)}
${warn ? cautionBox(s, lang, warn) : ''}
<p class="need"><b>${esc(L.hNeed)}</b><span>${esc(d.need)}</span></p>
${checkedLine(s, lang)}
<p class="rk-links"><a href="${svcPath(lang, s)}">${esc(L.toPage)} ${arr}</a>${g ? `<a href="${guidePath(lang, g)}">${esc(L.guideRead.replace('{name}', g[lang].short))} ${arr}</a>` : ''}</p>
${sl.includes('class="code') ? sl : ''}
</div></details>
<div class="slip">${cta(s, L, { lang, toWarn: true })}</div></div>
</article></li>`;
}
function rankingPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const h1 = rankFill(lang, 'rankH1');
  const strip = t => String(t).replace(/[⁦-⁩]/g, '');
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.rankNav, item: rankAbs(lang) } ] },
    { '@context': 'https://schema.org', '@type': 'ItemList', name: strip(h1), inLanguage: LANG_TAG[lang], url: rankAbs(lang), numberOfItems: RANK.length, itemListOrder: 'https://schema.org/ItemListOrderDescending',
      itemListElement: RANK.map(x => ({ '@type': 'ListItem', position: x.rank, name: strip(sName(x.s, lang)), url: svcAbs(lang, x.s) })) },
  ];
  const per = RANK_TIERS.map(t => [t, RANK.filter(x => x.tier === t)]).filter(([, a]) => a.length);
  const tiers = per.map(([t, a]) => `<section class="rk-tier rk-${t}" id="tier-${t}" aria-labelledby="h-${t}"><h2 id="h-${t}">${esc(L['rankTier_' + t])}<span class="dot" data-n="${a.length}">${a.length}</span></h2><p class="rk-td">${esc(L['rankTierD_' + t])}</p>
<ol class="rk-list">${a.map(x => rankCard(x, lang)).join('\n')}</ol><p class="rk-empty" hidden>${esc(L.none)}</p></section>`).join('\n');
  const fb = (f, label, n, on) => `<button type="button" data-f="${f}" aria-pressed="${on}">${esc(label)} <span class="dot">${n}</span></button>`;
  const filter = `<div class="tl-f" role="group" aria-label="${esc(L.rankFilterLabel)}">${fb('', L.rankF_all, live.length, true)}${fb('jp', L.rankF_jp, live.filter(s => !s.onlyIn).length, false)}${fb('world', L.rankF_world, live.filter(s => s.global).length, false)}${fb('open', L.rankF_open, live.filter(s => !s.inviteOnly).length, false)}</div>`;
  const P = RANK_POINTS;
  const method = [
    rankFill(lang, 'rankM_cash', { yes: P.cash.yes, partial: P.cash.partial }),
    rankFill(lang, 'rankM_price', { yes: P.price.yes, partial: P.price.partial }),
    rankFill(lang, 'rankM_op', { yes: P.operator.yes, partial: P.operator.partial }),
    rankFill(lang, 'rankM_ease', { per: P.easePer, max: 5 * P.easePer }),
    rankFill(lang, 'rankM_invite', { n: P.noInvite }),
    rankFill(lang, 'rankM_fresh', { n: P.fresh, m: RANK_FRESH_MONTHS }),
  ];
  const sum = method.length && RANK_MAX === P.cash.yes + P.price.yes + P.operator.yes + 5 * P.easePer + P.noInvite + P.fresh;
  if (!sum) throw new Error('ranking: points do not add up to RANK_MAX');
  const more = [[gravePath(lang), L.graveTitle], ...GUIDES.map(g => [guidePath(lang, g), g[lang].short]), [verifyIdxPath(lang), L.verifyIdxH1], [`${home}#list`, L.listH]];
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.rankNav)}</li></ol></nav>
<main class="rk-main">
<header class="orgs-head"><p class="eyebrow">${esc(L.rankEb)}</p><h1>${esc(h1)}</h1><p class="orgs-intro">${esc(rankFill(lang, 'rankIntro'))}</p><p class="orgs-intro rk-note">${esc(L.rankNote)} <a href="#rk-method">${esc(L.rankMethodH)}</a></p><p class="rk-upd"><time datetime="${RANK_NEWEST}">${esc(rankFill(lang, 'rankUpdated', { date: rankMonth(lang) }))}</time></p>
${filter}
${shareRow(lang, h1, shareUrlOf(rankAbs(lang)), { compact: true })}</header>
${tiers}
<div class="warn svc-warn rk-box rk-scam" id="rk-scam" role="note"><p class="warn-h">${esc(L.rankScamH)}</p><ul>${[L.rankScam1, L.rankScam2, L.w1, L.w2, L.w4].map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
<section class="rk-box rk-method" id="rk-method"><h2>${esc(L.rankMethodH)}</h2><p>${esc(rankFill(lang, 'rankM_intro'))}</p><ol>${method.map(t => `<li>${esc(t)}</li>`).join('')}</ol><p>${esc(L.rankM_tiers)}</p><p class="rk-mnote">${esc(L.rankM_note)}</p></section>
<nav class="rk-more" aria-labelledby="rk-more-h"><h2 id="rk-more-h">${esc(L.rankMoreH)}</h2><ul>${more.map(([href, t]) => `<li><a href="${href}">${esc(t)}</a></li>`).join('')}</ul></nav>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  // 絞り込み（JS がなければ全部見える）。グループごとの件数と「該当なし」を出し直す。#rk-… で隠れたカードを開いたときは全部に戻す
  const script = `${shareScript(L)}${copyScript(L)}
<script>
(function(){
  var f=document.querySelector('.rk-main .tl-f');if(!f)return;
  var secs=[].slice.call(document.querySelectorAll('.rk-tier'));
  function set(k){
    [].forEach.call(f.querySelectorAll('button'),function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-f')===k))});
    secs.forEach(function(sec){var n=0;[].forEach.call(sec.querySelectorAll('.rk-list>li'),function(li){var h=!!k&&li.getAttribute('data-'+k)!=='1';li.hidden=h;if(!h)n++});var c=sec.querySelector('h2 .dot');c.textContent=k?n+'/'+c.getAttribute('data-n'):c.getAttribute('data-n');sec.querySelector('.rk-empty').hidden=n>0});
  }
  f.addEventListener('click',function(e){var b=e.target.closest?e.target.closest('button'):null;if(b)set(b.getAttribute('data-f'))});
  function show(){var el=location.hash&&document.getElementById(location.hash.slice(1));if(el&&el.hidden){set('');el.scrollIntoView()}}
  window.addEventListener('hashchange',show);
})();
</script>`;
  return shell(lang, { title: `${rankFill(lang, 'rankTitle')} | ${L.title}`, desc: clip(rankFill(lang, 'rankDesc'), lang), hrefFor: rankAbs, pathFor: rankPath, ld, ogType: 'website', body, script, pr: true, image: ogImage(`rank/${lang}/index.jpg`), extraHead: `<style>${RANK_CSS}</style>\n` });
}

// ---- ベーシックインカムにかかわるオープンソースのコード（/open-source/）。数値はビルド時に取得（src/oss.js）
function ossPage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const title = `${L.ossTitle} | ${L.title}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.ossTitle, item: ossAbs(lang) },
    ],
  };
  const num = n => new Intl.NumberFormat(LANG_TAG[lang]).format(n);
  const fact = (k, v) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
  const groups = OSS_GROUPS.map(g => {
    const list = OSSP.filter(p => p.group === g.id);
    if (!list.length) return '';
    const items = list.map(p => {
      const links = [];
      const svc = p.svc && live.find(x => x.id === p.svc);
      if (svc) links.push(`<a class="org-svc" href="${svcPath(lang, svc)}">${esc(L.orgsOnSite)}: ${esc(sName(svc, lang))}</a>`);
      const org = p.org && ORGS.find(o => o.id === p.org);
      if (org) links.push(`<a class="org-svc" href="${orgPath(lang)}#org-${org.id}">${esc(L.orgsTitle)}: ${esc(org.name)}</a>`);
      if (p.verify && verifyPages.includes(p.verify)) links.push(`<a class="org-svc" href="${verifyPath(lang, p.verify)}" dir="auto">${esc(VERIFY[p.verify].title[lang])}</a>`);
      const essay = p.essay && ESSAYS.find(e => e.id === p.essay);
      if (essay) links.push(`<a class="org-svc" href="${essayPath(lang, essay)}">${esc(L.ossEssay)}: ${esc(essay.title[lang] || essay.title.en)}</a>`);
      const badges = (p.dormant ? `<span class="oss-badge" title="${esc(L.ossDormantTip)}">${esc(L.ossDormant)}</span>` : '') + (p.archived ? `<span class="oss-badge archived">${esc(L.ossArchived)}</span>` : '');
      const facts = [
        fact(L.ossLang, p.language ? `<span dir="ltr">${esc(p.language)}</span>` : esc(L.ossUnknown)),
        fact(L.ossLicense, p.license ? `<span dir="ltr">${esc(p.license)}</span>` : esc(L.ossUnknown)),
        ...(p.stars != null ? [fact(L.ossStars, `★ ${esc(num(p.stars))}`)] : []),
        ...(p.lastCommit ? [fact(L.ossLastCommit, `<time datetime="${esc(p.lastCommit)}">${esc(longDate(p.lastCommit, lang))}</time>`)] : []),
      ].join('');
      return `<li class="org" id="oss-${p.id}"><div class="org-head"><a class="org-name" href="${esc(p.url)}" target="_blank" rel="noopener" dir="auto">${esc(p.name)}</a><span class="oss-repo" dir="ltr">${esc(p.host)}/${esc(p.repo)}</span>${badges}</div>
<p>${esc(p.desc[lang])}</p><dl class="oss-facts">${facts}</dl>${links.length ? `<div class="oss-links">${links.join('')}</div>` : ''}</li>`;
    }).join('\n');
    return `<section class="org-group" id="g-${g.id}"><h2>${esc(g.name[lang])}<span class="dot">${list.length}</span></h2><ul class="org-list">${items}</ul></section>`;
  }).join('\n');
  // 社会実験の公開データ: コードの一覧の下に、国・年・人数・中身・保管先・利用条件を添えて並べる
  const dataItems = OPEN_DATA.map(x => {
    const facts = [
      fact(L.dataCountry, esc(x.country[lang])),
      ...(x.years ? [fact(L.dataYears, `<span dir="ltr">${esc(x.years)}</span>`)] : []),
      ...(x.n != null ? [fact(L.dataN, `<span dir="ltr">${esc(typeof x.n === 'number' ? num(x.n) : x.n)}</span>`)] : []),
      fact(L.dataBy, `<span dir="auto">${esc(x.by)}</span>`),
      fact(L.dataArchive, `<span dir="ltr">${esc(x.archive)}</span>`),
      ...(x.license ? [fact(L.dataLicense, `<span dir="ltr">${esc(x.license)}</span>`)] : []),
    ].join('');
    const badge = `<span class="oss-badge acc-${x.access}" title="${esc(L['access_' + x.access + 'Tip'])}">${esc(L['access_' + x.access])}</span>`;
    return `<li class="org" id="data-${x.id}"><div class="org-head"><a class="org-name" href="${esc(x.url)}" target="_blank" rel="noopener" dir="auto">${esc(x.name[lang])}</a>${badge}</div>
<p><b class="data-inc">${esc(L.dataIncludes)}:</b> ${esc(x.includes[lang])}</p><dl class="oss-facts">${facts}</dl><span class="oss-repo" dir="ltr">${esc(x.doi ? 'doi:' + x.doi : x.url.replace(/^https?:\/\//, ''))}</span></li>`;
  }).join('\n');
  const dataChecked = OPEN_DATA.map(x => x.checked).sort().pop();
  const dataSec = OPEN_DATA.length ? `<section class="org-group" id="data"><h2>${esc(L.dataH)}<span class="dot">${OPEN_DATA.length}</span></h2><p class="orgs-intro data-intro">${esc(L.dataIntro)}</p><p class="oss-note">${esc(L.dataChecked).replace('{date}', `<time datetime="${dataChecked}">${esc(new Intl.DateTimeFormat(LANG_TAG[lang], { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(dataChecked + '-01T00:00:00Z')))}</time>`)} · <a href="${SITE_URL}/open-data.json" dir="ltr">open-data.json</a></p><ul class="org-list">${dataItems}</ul></section>` : '';
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.ossTitle)}</li></ol></nav>
<main class="orgs">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebOss)}</p><h1>${esc(L.ossH1)}</h1><p class="orgs-intro">${esc(L.ossIntro)}</p>
${ossFetchedOn ? `<p class="oss-note">${esc(L.ossFetched).replace('{date}', `<time datetime="${ossFetchedOn}">${esc(longDate(ossFetchedOn, lang))}</time>`)} · <a href="${SITE_URL}/open-source.json" dir="ltr">open-source.json</a></p>\n` : ''}<nav class="org-toc" aria-label="${esc(L.navLabel)}">${OSS_GROUPS.map(g => `<a href="#g-${g.id}">${esc(g.name[lang])}</a>`).join('')}${OPEN_DATA.length ? `<a href="#data">${esc(L.dataToc)}</a>` : ''}</nav></header>
${groups}
${dataSec}
<p class="tl-more"><a href="${orgPath(lang)}">${esc(L.orgsTitle)}</a> · <a href="${gravePath(lang)}">${esc(L.graveTitle)}</a> · <a href="${badgePath(lang)}">${esc(L.badgeTitle)}</a></p>
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  return shell(lang, { title, desc: L.ossDesc, hrefFor: ossAbs, pathFor: ossPath, ld: [ld, ...(ossFetchedOn ? [datasetLd('open-source.json', ossAbs(lang))] : []), ...(OPEN_DATA.length ? [datasetLd('open-data.json', ossAbs(lang) + '#data')] : [])], ogType: 'website', body });
}

// ---- 掲載中のプロジェクト向けバッジ（/badge/）。見本と、サービス・オープンソース・団体ごとのコピー用コード
function badgePage(lang) {
  const L = T[lang];
  const home = urlPath(lang);
  const title = `${L.badgeTitle} | ${L.title}`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
      { '@type': 'ListItem', position: 2, name: L.badgeTitle, item: badgeAbs(lang) },
    ],
  };
  const tile = (f, kind, theme) => { const b = BADGES[f]; const img = `<img src="/badge/${f}" alt="${BADGE_LABEL}" width="${b.width}" height="${b.height}" loading="lazy">`; return `<figure class="bdg-tile"><div class="bdg-show"><span class="on-l">${img}</span><span class="on-d">${img}</span></div><figcaption><b>${esc(kind)} · ${esc(theme)}</b><a href="${badgeImg(f)}" dir="ltr">${esc(badgeImg(f))}</a></figcaption></figure>`; };
  const snip = (k, code) => `<div class="snip"><span class="snip-k">${k}</span><pre dir="ltr"><code>${esc(code)}</code></pre><button class="btn line" type="button" data-snip hidden>${esc(L.copy)}</button></div>`;
  const item = (kind, x, name, href, meta) => {
    const url = badgeTarget(kind, x, lang);
    return `<li class="org" id="b-${kind}-${x.id}"><div class="org-head"><a class="bdg-name" href="${esc(href)}" dir="auto">${esc(name)}</a>${meta ? `<span class="org-meta">${esc(meta)}</span>` : ''}</div>
${snip('Markdown', badgeMd(url))}
${snip('HTML', badgeHtml(url))}</li>`;
  };
  const sec = (id, h, items) => `<section class="org-group" id="${id}"><h2>${esc(h)}<span class="dot">${items.length}</span></h2><ul class="org-list">${items.join('\n')}</ul></section>`;
  const svcItems = live.map(s => item('svc', s, sName(s, lang), svcPath(lang, s), CATS[lang][s.cat]));
  const ossItems = OSSP.map(p => item('oss', p, p.name, `${ossPath(lang)}#oss-${p.id}`, OSS_GROUPS.find(g => g.id === p.group).name[lang]));
  const orgItems = ORGS.map(o => item('org', o, o.name, `${orgPath(lang)}#org-${o.id}`, (ORG_GROUPS.find(g => g.id === o.group) || { name: {} }).name[lang]));
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.badgeTitle)}</li></ol></nav>
<main class="orgs">
<header class="orgs-head"><p class="eyebrow">${esc(L.ebBadge)}</p><h1>${esc(L.badgeH1)}</h1><p class="orgs-intro">${esc(L.badgeIntro)}</p><p class="bdg-note">${esc(L.badgeNote)}</p>
<nav class="org-toc" aria-label="${esc(L.navLabel)}"><a href="#b-prev">${esc(L.badgePreviewH)}</a><a href="#b-svc">${esc(L.badgeSvcH)}</a><a href="#b-oss">${esc(L.badgeOssH)}</a><a href="#b-org">${esc(L.badgeOrgH)}</a></nav></header>
<section class="org-group" id="b-prev"><h2>${esc(L.badgePreviewH)}</h2><div class="bdg-prev">${tile('listed.svg', L.badgeFlat, L.badgeDark)}${tile('listed-light.svg', L.badgeFlat, L.badgeLight)}${tile('listed-card.svg', L.badgeCard, L.badgeDark)}${tile('listed-card-light.svg', L.badgeCard, L.badgeLight)}</div></section>
${sec('b-svc', L.badgeSvcH, svcItems)}
${sec('b-oss', L.badgeOssH, ossItems)}
${sec('b-org', L.badgeOrgH, orgItems)}
<p class="back"><a class="btn line" href="${home}">${RTL.has(lang) ? '→' : '←'} ${esc(L.backHome)}</a></p>
</main>`;
  // コピーボタンは JS が動くときだけ出す（動かなくてもコードは選んでコピーできる）
  const script = `<script>
(function(){
  var M=${JSON.stringify({ copied: L.badgeCopied, selected: L.selected })},toast=document.getElementById('toast'),timer;
  function say(m){toast.textContent=m;toast.hidden=false;clearTimeout(timer);timer=setTimeout(function(){toast.hidden=true},1800)}
  document.querySelectorAll('[data-snip]').forEach(function(b){b.hidden=false});
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-snip]'); if(!b) return;
    var pre=b.previousElementSibling,text=pre.textContent;
    function fallback(){var r=document.createRange();r.selectNodeContents(pre);var sel=getSelection();sel.removeAllRanges();sel.addRange(r);say(M.selected)}
    try{navigator.clipboard.writeText(text).then(function(){say(M.copied)},fallback)}catch(err){fallback()}
  });
})();
</script>`;
  return shell(lang, { title, desc: L.badgeDesc, hrefFor: badgeAbs, pathFor: badgePath, ld, ogType: 'website', body, script });
}

for (const lang of LANGS) {
  for (const s of live) {
    const dir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'services', s.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), servicePage(s, lang));
  }
  const odir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'organizations');
  fs.mkdirSync(odir, { recursive: true });
  fs.writeFileSync(path.join(odir, 'index.html'), orgsPage(lang));
  const gdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'graveyard');
  fs.mkdirSync(gdir, { recursive: true });
  fs.writeFileSync(path.join(gdir, 'index.html'), graveyardPage(lang));
  const rkdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'ranking');
  fs.mkdirSync(rkdir, { recursive: true });
  fs.writeFileSync(path.join(rkdir, 'index.html'), rankingPage(lang));
  const edir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'essays');
  fs.mkdirSync(edir, { recursive: true });
  fs.writeFileSync(path.join(edir, 'index.html'), essaysIndex(lang));
  const abdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'about');
  fs.mkdirSync(abdir, { recursive: true });
  fs.writeFileSync(path.join(abdir, 'index.html'), aboutPage(lang));
  for (const e of ESSAYS) {
    fs.mkdirSync(path.join(edir, e.id), { recursive: true });
    fs.writeFileSync(path.join(edir, e.id, 'index.html'), essayPage(e, lang));
  }
  for (const g of GUIDES) {
    const gdir2 = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'guides', g.id);
    fs.mkdirSync(gdir2, { recursive: true });
    fs.writeFileSync(path.join(gdir2, 'index.html'), guidePage(g, lang));
  }
  { const wdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'guides', WRP.id); fs.mkdirSync(wdir, { recursive: true }); fs.writeFileSync(path.join(wdir, 'index.html'), wrpPage(lang)); }
  { const jdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'guides', JB.id); fs.mkdirSync(jdir, { recursive: true }); fs.writeFileSync(path.join(jdir, 'index.html'), jbPage(lang)); }
  { const hdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'ai'); fs.mkdirSync(hdir, { recursive: true }); fs.writeFileSync(path.join(hdir, 'index.html'), hubPage(lang)); }
  const qdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'shindan');
  fs.mkdirSync(qdir, { recursive: true });
  fs.writeFileSync(path.join(qdir, 'index.html'), quizPage(lang));
  for (const t of QUIZ.types) {
    fs.mkdirSync(path.join(qdir, t.id), { recursive: true });
    fs.writeFileSync(path.join(qdir, t.id, 'index.html'), quizResultPage(t, lang));
  }
  const cdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'calc');
  fs.mkdirSync(cdir, { recursive: true });
  fs.writeFileSync(path.join(cdir, 'index.html'), calcPage(lang));
  for (const c of CALC_WORLD) {
    fs.mkdirSync(path.join(cdir, c.id), { recursive: true });
    fs.writeFileSync(path.join(cdir, c.id, 'index.html'), calcCountryPage(lang, c));
  }
  fs.mkdirSync(path.join(cdir, 'countries'), { recursive: true });
  fs.writeFileSync(path.join(cdir, 'countries', 'index.html'), calcIndexPage(lang));
  fs.mkdirSync(path.join(cdir, 'map'), { recursive: true });
  fs.writeFileSync(path.join(cdir, 'map', 'index.html'), mapPage(lang));
  fs.mkdirSync(path.join(cdir, 'household'), { recursive: true });
  fs.writeFileSync(path.join(cdir, 'household', 'index.html'), hhPage(lang));
  fs.mkdirSync(path.join(cdir, 'ai-dividend'), { recursive: true });
  fs.writeFileSync(path.join(cdir, 'ai-dividend', 'index.html'), aidPage(lang));
  if (lang === DEFAULT_LANG) for (const l of LANGS) fs.writeFileSync(path.join(cdir, `app-${l}.js`), CALC_APP[l].js);
  const emdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'embed');
  fs.mkdirSync(path.join(emdir, 'calc'), { recursive: true });
  fs.writeFileSync(path.join(emdir, 'index.html'), embedInfoPage(lang));
  fs.writeFileSync(path.join(emdir, 'calc', 'index.html'), embedCalcPage(lang));
  for (const k of Object.keys(EMC_ID)) { fs.mkdirSync(path.join(emdir, EMC_ID[k]), { recursive: true }); fs.writeFileSync(path.join(emdir, EMC_ID[k], 'index.html'), emcPage(lang, k)); }
  for (const c of CALC_WORLD) { fs.mkdirSync(path.join(emdir, c.id), { recursive: true }); const html = ecPage(lang, c); if (Buffer.byteLength(html) > 20000) throw new Error(`embed card ${lang}/${c.id}: ${Buffer.byteLength(html)} bytes, over 20 KB`); fs.writeFileSync(path.join(emdir, c.id, 'index.html'), html); }
  const osdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'open-source');
  fs.mkdirSync(osdir, { recursive: true });
  fs.writeFileSync(path.join(osdir, 'index.html'), ossPage(lang));
  const bdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'badge');
  fs.mkdirSync(bdir, { recursive: true });
  fs.writeFileSync(path.join(bdir, 'index.html'), badgePage(lang));
  const ndir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'news');
  fs.mkdirSync(ndir, { recursive: true });
  fs.writeFileSync(path.join(ndir, 'index.html'), biNewsPage(lang));
  const tdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'timeline');
  fs.mkdirSync(tdir, { recursive: true });
  fs.writeFileSync(path.join(tdir, 'index.html'), timelinePage(lang));
  const udir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'pilots', 'us');
  fs.mkdirSync(udir, { recursive: true });
  fs.writeFileSync(path.join(udir, 'index.html'), usPilotsPage(lang));
  const vidir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'verify');
  fs.mkdirSync(vidir, { recursive: true });
  fs.writeFileSync(path.join(vidir, 'index.html'), verifyIndexPage(lang));
  for (const m of verifyPages) {
    const vdir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'verify', m);
    fs.mkdirSync(vdir, { recursive: true });
    fs.writeFileSync(path.join(vdir, 'index.html'), verifyPage(m, lang));
  }
}

if (mapDrift) console.warn(mapDrift);
if (billDrift) console.warn(billDrift);
if (gerDrift) console.warn(gerDrift);
if (jpnDrift) console.warn(jpnDrift);
if (usDrift) console.warn(usDrift);
for (const w of aipDrift) console.warn(`WARNING: ai-company-profits-per-person: ${w}`);
if (aijDrift) console.warn(aijDrift);
if (infDrift) console.warn(infDrift);
if (craftsDrift) console.warn(craftsDrift);
if (lotteryDrift) console.warn(lotteryDrift);
if (temptationDrift) console.warn(temptationDrift);
if (biaDrift) console.warn(biaDrift);
if (payDrift) console.warn(payDrift);
if (spDrift) console.warn(spDrift);
if (atDrift) console.warn(atDrift);
// ガイドが古くなっていないか（警告だけ。none の項目は「いまはない」という意味なので状態は比べない）: 更新日が7日より前、データファイルに更新日より新しい確認日がある、項目の状態がデータの状態と合わない
{
  const today = new Date().toISOString().slice(0, 10), DAY7 = 7 * 864e5;
  for (const [name, G, facts] of [['WRP', WRP, WRF.facts], ['JB', JB, require('./data/japan-benefits-2026.json').facts]]) {
    if (new Date(today) - new Date(G.updated) > DAY7) console.warn(`WARNING: ${name} (${G.id}) was last updated ${G.updated}, more than 7 days ago; check the news and update it`);
    const last = facts.map(f => f.asOf).sort().pop();
    if (last > G.updated) console.warn(`WARNING: ${name} (${G.id}): the data file was checked on ${last}, after the page's updated date ${G.updated}`);
  }
  for (const it of JB.items) { const st = require('./data/japan-benefits-2026.json').facts.filter(f => f.item === it.id).map(f => f.status); if (it.status !== 'none' && st.length && !st.includes(it.status)) console.warn(`WARNING: JB item ${it.id} is "${it.status}" but its facts are ${[...new Set(st)].join(', ')} in data/japan-benefits-2026.json`); }
}
{ const w = wrpDrift(); if (w) console.warn(w); else console.log(`worker relief payment: the page carries every figure of data/worker-relief-2026.json in ${LANGS.length} languages`); }
{ const w = jbDrift(); if (w) console.warn(w); else console.log(`japan benefits: the page carries every figure of data/japan-benefits-2026.json in ${LANGS.length} languages`); }
if (workDrift) console.warn(workDrift);
if (hhDrift) console.warn(hhDrift); else console.log(`household: the essay's ${HOUSEHOLD.check.length} households match (main, range, benefits now, basic income)`);
if (SEO_LOG.length) console.warn(`WARNING: service page title over the length guideline even when shortened: ${SEO_LOG.join(', ')}`);
// ---- フォント: 書き出した HTML から、言語ごと・書体ごとに実際に出る文字を集め、そのサブセットを用意して <!--@fonts@--> を埋める
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEnt = t => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
const textOf = h => decodeEnt(h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ''));
const innerAll = (h, re) => [...h.matchAll(re)].map(m => textOf(m[m.length - 1])).join('');
// CSS の content: で出す記号（::before / ::after）
const PSEUDO = '!›‹→←↑↓↗↩✓△✗?i+−Q✦…';
// 一部対応の言語のページを書く。?r= のカードと同じく、src/worker.js が使う行き先と 404 の文も書き出す（src/partial-langs.json）
for (const [p, html] of [[cbIdxPath('ja'), cbIndexPage()], ...cbPages.map(c => [cbPath(c)('ja'), cbCityPage(c)])]) { const d = path.join(OUT, p); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), html); }
for (const [p, html] of [[mcPath('ja'), moneyCalendarPage()], [hzPath('ja'), hikazeiPage()]]) { const d = path.join(OUT, p); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), html); }
fs.writeFileSync(path.join(OUT, mcPath('ja'), MC_ICS), MC.ics(mcAbs('ja')));
for (const l of CS.LANGS) { const d = path.join(OUT, csPath(l)); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), csPage(l)); }
for (const l of H27.LANGS) { const d = path.join(OUT, h27Path(l)); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), h27Page(l)); }
for (const l of PARTS) for (const [p, html] of [[hubPath(l), hubPage(l)], [aidPath(l), aidPage(l)], [ownPath(l), partPage(l)]]) { const d = path.join(OUT, p); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), html); }
{
  const list = Object.fromEntries(PARTS.map(l => { const P = PART[l]; return [l, { home: P.home, notFound: `<!doctype html><html lang="${P.tag}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(P.nf[0])} | Free Lunch Lab</title><style>body{margin:0;padding:48px 20px;background:#0A0F24;color:#EEF1FF;font:16px/1.8 system-ui,sans-serif;word-break:keep-all}main{max-width:36rem;margin:auto}h1{font-size:1.5rem}a{color:#FFD66B}li{margin:.5em 0}</style></head><body><main><h1>${esc(P.nf[0])}</h1><p>${esc(P.nf[1])}</p><ul>${P.nav.map(([, href, t]) => `<li><a href="${href}">${esc(t)}</a></li>`).join('')}</ul></main></body></html>` }]; }));
  const file = path.join(__dirname, 'src/partial-langs.json'), json = JSON.stringify(list) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
}
function htmlFiles(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) htmlFiles(p, out); else if (f.name.endsWith('.html')) out.push(p);
  }
  return out;
}
// 7 言語と一部対応の言語
const ALL_LANGS = [...LANGS, ...PARTS];
const TAG_LANG = Object.fromEntries(Object.entries(LANG_TAG).map(([k, v]) => [v, k]));
const pages = htmlFiles(OUT).map(file => { const html = fs.readFileSync(file, 'utf8'); return { file, html, lang: TAG_LANG[(html.match(/<html lang="([^"]+)"/) || [])[1]] }; });
const roles = Object.fromEntries(ALL_LANGS.map(l => [l, { body: new Set(), display: new Set(), ava: new Set('zZ'), dot: new Set(), home: { body: new Set(), display: new Set(), dot: new Set() } }]));
const add = (set, str) => { for (const c of str) set.add(c); };
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
// 一部対応の言語の名前（メニューの Português・한국어）は、ほかの言語のフォントに足さない（端末のフォントで出す）
const partLabel = PARTS.length ? new RegExp(`<a [^>]*hreflang="(?:${PARTS.map(l => LANG_TAG[l]).join('|')})"[^>]*>[^<]*</a>`, 'g') : /(?!)/g;
for (const { html: page, lang, file } of pages) {
  if (page.includes('<main class="c emc">')) continue; // 埋め込みカードは端末の書体
  const r = roles[lang], html = page.replace(partLabel, m => (m.includes(`hreflang="${LANG_TAG[lang]}"`) ? m : ''));
  const body = textOf(html) + PSEUDO;
  const display = innerAll(html, /<(h1|h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/g) + innerAll(html, /<div class="hanko">([\s\S]*?)<\/div>/g) + innerAll(html, /<div class="book-head"><b>([\s\S]*?)<\/b>/g) + innerAll(html, /<div class="tape-in">([\s\S]*?)<\/div>/g);
  const dotRe = lang === 'ja' || lang === 'en' ? /<(\w+)\b[^>]*\bclass="[^"]*\b(?:dot|gain)\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g : /<(\w+)\b[^>]*\bclass="[^"]*\bdot\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g;
  const dot = innerAll(html, dotRe) + ASCII + PSEUDO;
  add(r.body, body); add(r.display, display); add(r.dot, dot); add(r.ava, innerAll(html, /<span class="ava"[^>]*>([^<]*)<\/span>/g));
  if (file === (PART[lang] ? path.join(OUT, lang, 'ai', 'index.html') : path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'index.html'))) { add(r.home.body, body); add(r.home.display, display); add(r.home.dot, dot); }
}
// JS で出す文言（トーストなど）も本文の文字に入れる
for (const l of ALL_LANGS) for (const v of Object.values(T[l])) add(roles[l].body, textOf(String(v)));
// 就業者負担軽減支援金の計算機が JS で出す文言と「万」
for (const l of LANGS) add(roles[l].body, Object.values(WRP[l].calc).join('') + '万');
for (const l of H27.LANGS) add(roles[l].body, Object.values(H27.TEXT[l]).flat().join(''));
for (const l of CS.LANGS) add(roles[l].body, Object.values(CS.TEXT[l]).flat().join('') + '−+¥');
add(roles.ja.body, CB.BOOT);
// BI計算機が JS で出す国名・通貨名と、結果カード（og.js）の文字
for (const l of LANGS) {
  for (const c of CALC_WORLD) add(roles[l].body, c.name[l] + c.cur[l] + ((c.inName && c.inName[l]) || '') + cfill(T[l].calcCtyLink, { country: c.name[l] }));
  // ₹ はサイトの本文フォントに無い（Google Fonts が 400 を返す）ので、端末のフォントに任せる
  // 山分け計算機が JS で出す文と、結果カード・シェアの文の文字
  add(roles[l].body, [...Object.values(T[l].aid).flat(), ...Object.keys(AID_CTX[l].presets).flatMap(k => aidCard(l, k)), '×%()¥$€'].join('').replace(/₹|\{\w+\}/g, ''));
  for (const k of CALC_CARDS[l]) add(roles[l].body, [k.total, k.formula, k.place, k.who, k.text, ...k.rows.flat()].join('').replace(/₹/g, ''));
}
for (const l of PARTS) add(roles[l].body, [...AID_D[l].countries.flatMap(c => [c.name[l], c.cur[l]]), ...AID_D[l].groups.map(g => g.label), ...Object.values(T[l].aid).flat(), ...Object.keys(AID_CTX[l].presets).flatMap(k => aidCard(l, k)), PART[l].client || '', PART[l].hub.title, PART[l].hub.desc, PART[l].hub.eb, PART[l].page.title, PART[l].page.desc, PART[l].page.eb, PART[l].T.tagline, '×%()$€'].join('').replace(/₹|\{\w+\}/g, ''));
// 本文フォントに字がない記号（Google Fonts が取れない）は、端末のフォントに任せる: Noto Sans Arabic に ₹ がない（ar の一覧・インドのページ）
const NO_GLYPH = { ar: '₹' };
for (const [l, chars] of Object.entries(NO_GLYPH)) for (const ch of chars) roles[l].body.delete(ch);
const logoChars = new Set(LANGS.flatMap(l => [...textOf(T[l].brand)]));
const faceList = l => {
  const r = roles[l], disp = DISPLAY_FONT[l];
  const list = [
    { key: `${l}:body:400`, family: BODY_FONT[l], weight: 400, display: BODY_DISPLAY[l], chars: r.body, first: r.home.body, preload: true },
    { key: `${l}:body:700`, family: BODY_FONT[l], weight: 700, display: BODY_DISPLAY[l], chars: r.body, first: r.home.body, preload: !!BODY_DISPLAY[l] },
    { key: `${l}:dot`, family: 'DotGothic16', weight: 400, chars: r.dot, first: r.home.dot },
  ];
  if (disp && disp[0] === 'Dela Gothic One') list.push({ key: `${l}:display`, family: disp[0], weight: disp[1], display: disp[2], chars: new Set([...r.display, ...r.ava]), first: new Set([...r.home.display, ...r.ava]), preload: true });
  else {
    if (disp) list.push({ key: `${l}:display`, family: disp[0], weight: disp[1], display: disp[2], chars: r.display, first: r.home.display, preload: true });
    list.push({ key: `${l}:ava`, family: 'Dela Gothic One', weight: 400, chars: r.ava });
  }
  list.push({ key: 'logo', family: 'Zen Kaku Gothic New', cssFamily: 'FLL Logo', weight: 900, display: 'block', chars: logoChars, preload: true });
  return list;
};
const FACES = ensureFonts(ALL_LANGS.flatMap(faceList).filter((f, i, a) => a.findIndex(x => x.key === f.key) === i));
const fontHead = Object.fromEntries(ALL_LANGS.map(l => {
  const list = faceList(l);
  const pre = list.filter(f => f.preload && FACES[f.key] && FACES[f.key][0]).map(f => `<link rel="preload" href="/fonts/${FACES[f.key][0].file}" as="font" type="font/woff2" crossorigin>`);
  return [l, `${pre.join('\n')}\n<style>${fontFaceCss(FACES, list)}${PART[l] ? PART[l].fonts.css || '' : ''}</style>`];
}));
// ---- SNS 用の画像: フォントのサブセットがそろったところで og.js を呼び、足りない・変わった画像だけ作る。
// 失敗したら続きから最大3回やり直す。OG_SKIP=1 で飛ばす（Chrome が無ければ og.js が何もせず終わる）
if (process.env.OG_SKIP) console.warn('og: skipped (OG_SKIP=1)');
else for (let i = 1; i <= 3; i++) {
  try { execFileSync(process.execPath, [path.join(__dirname, 'og.js')], { stdio: 'inherit', timeout: 20 * 60000 }); break; }
  catch (e) { if (e.status === 2) break; console.warn(`og: attempt ${i} of 3 failed${i < 3 ? ', retrying' : ''}`); }
}
// BI計算機の結果カードの一覧（src/calc-cards.json）。src/worker.js が読み込み、/calc/?c=&w=&m= がこの組み合わせなら
// og:image・twitter:image・og:title・og:description をそのカードに差し替える。画像ができているものだけ載せる
{
  const list = Object.fromEntries(LANGS.map(l => [l, Object.fromEntries(CALC_CARDS[l].filter(k => fs.existsSync(path.join(OG_DIR, 'calc', l, `${k.id}.jpg`))).map(k => [k.id, [k.title, k.desc]]))]));
  const file = path.join(__dirname, 'src/calc-cards.json'), json = JSON.stringify(list) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
}
// タダ飯診断の結果カードの一覧（src/shindan-cards.json）。/shindan/?r={type} なら src/worker.js が og:image・og:title などをこのカードに差し替える
{
  const list = Object.fromEntries(LANGS.map(l => [l, Object.fromEntries(QUIZ.types.filter(t => fs.existsSync(path.join(OG_DIR, 'shindan', l, `${t.id}.jpg`))).map(t => [t.id, [qzShareTitle(l, t), t.desc[l]]]))]));
  const file = path.join(__dirname, 'src/shindan-cards.json'), json = JSON.stringify(list) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
}
// わが家のBI計算機の結果カードの一覧（src/household-cards.json）。/calc/household/?r={区分} なら src/worker.js が og:image・og:title などを区分のカードに差し替える
{
  const list = Object.fromEntries(LANGS.map(l => [l, Object.fromEntries(hhJs.BUCKETS.filter(([b]) => fs.existsSync(path.join(OG_DIR, 'hh', l, `${b}.jpg`))).map(([b, k]) => [b, [cfill(T[l].hhOgTitle, { b: T[l]['hhB_' + k] }), cfill(T[l].hhOgDesc, { sub: T[l]['hhBs_' + k] })]]))]));
  const file = path.join(__dirname, 'src/household-cards.json'), json = JSON.stringify(list) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
}
// エッセイのカード用の小さな画像（src/og/thumb/…、360x189）。元の OG 画像の中身（src/og/thumb/manifest.json のハッシュ）が変わったものだけ、
// macOS の sips か ImageMagick で作り直す（ファイルの日時は git で取り出すと変わるので使わない）。作れないときは元の OG 画像を使う
const THUMB_DIR = path.join(OG_DIR, 'thumb'), THUMB_MAN = path.join(THUMB_DIR, 'manifest.json');
const thumbMan = (() => { try { return JSON.parse(fs.readFileSync(THUMB_MAN, 'utf8')); } catch { return {}; } })();
const thumbSeen = {};
const mkThumb = (src, dst) => [['sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '60', '-Z', '360', src, '--out', dst]], ['magick', [src, '-resize', '360x', '-quality', '60', dst]], ['convert', [src, '-resize', '360x', '-quality', '60', dst]]].some(([c, a]) => { try { execFileSync(c, a, { stdio: 'ignore' }); return fs.existsSync(dst); } catch { return false; } });
const thumbResolve = html => html.replace(/@@thumb:([^@]+)@@/g, (m, rel) => {
  const src = path.join(OG_DIR, rel), dst = path.join(THUMB_DIR, rel);
  if (!fs.existsSync(src)) { ogMissing.push(rel); return `/og/${rel.split('/')[1]}.png`; }
  if (!(rel in thumbSeen)) {
    const h = crypto.createHash('sha1').update(fs.readFileSync(src)).digest('hex').slice(0, 16);
    thumbSeen[rel] = fs.existsSync(dst) && thumbMan[rel] === h;
    if (!thumbSeen[rel]) { fs.mkdirSync(path.dirname(dst), { recursive: true }); if (mkThumb(src, dst)) { thumbMan[rel] = h; thumbSeen[rel] = true; } }
  }
  return thumbSeen[rel] ? `/og/thumb/${rel}` : `/og/${rel}`;
});
// 人の閲覧を数える小さなビーコン（src/worker.js の /b）。ページが見えている状態で、本物の操作（ポインタ・キー・スクロール・タッチ）が
// あったときに1回だけ送る。操作が読み込みから1秒未満なら1秒まで待つ。navigator.webdriver（自動操作のブラウザ）では送らない。
// Cookie・localStorage・端末を見分ける ID は使わない。送るのはパス・言語・?s=・参照元のホスト名だけ。JS がなければ何も起きない
// サイトの中のリンクの印: ソースでは行き先に ?s=印 を付けて書き、書き出すときに moveMarks が href から外して data-s に移す（印の付いた URL が検索に載るのを防ぐ）。
// 押されたら sessionStorage の fllS に「行き先のパス 印」を置き、次のページが読んですぐ消す。参照元がこのサイトで、パスが合うときだけ s として送る
const beacon = lang => `<script>(function(){var d=document,n=navigator,w=window,L=location,t0=Date.now(),k=0,M='',E=['pointerdown','pointermove','keydown','scroll','wheel','touchstart'];try{var S=sessionStorage,m=(S.getItem('fllS')||'').split(' ');S.removeItem('fllS');if(m[0]===L.pathname&&new URL(d.referrer).host===L.host)M=m[1]||''}catch(x){}d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[data-s]');try{if(a&&a.pathname!==L.pathname&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey)S.setItem('fllS',a.pathname+' '+a.dataset.s)}catch(x){}});if(n.webdriver)return;function go(){if(d.visibilityState!=='visible'){k=0;return}var r='',q='';try{var u=new URL(d.referrer);r=u.host===L.host?'self':u.host}catch(x){}try{q=new URLSearchParams(L.search).get('s')||''}catch(x){}var b=JSON.stringify({p:L.pathname,l:${JSON.stringify(lang)},s:(q||M).slice(0,32),r:r.slice(0,100)});E.forEach(function(e){w.removeEventListener(e,f,true)});try{if(n.sendBeacon&&n.sendBeacon('/b',b))return}catch(x){}try{fetch('/b',{method:'POST',body:b,keepalive:true,credentials:'omit'})}catch(x){}}function f(e){if(k||!e.isTrusted||d.visibilityState!=='visible')return;k=1;setTimeout(go,Math.max(0,1000-(Date.now()-t0)))}E.forEach(function(e){w.addEventListener(e,f,{capture:true,passive:true})})})()</script>`;
for (const l of ALL_LANGS) if (Buffer.byteLength(beacon(l)) > 1536) throw new Error('beacon script over 1.5 KB');
const moveMarks = html => html.replace(/<a\b[^>]*>/g, tag => tag.replace(/\shref="(?![a-z][a-z0-9+.-]*:|\/\/)([^"?#]*)\?([^"#]*)(#[^"]*)?"/i, (m, p, q, h = '') => { const a = q.split(/&(?:amp;)?/), i = a.findIndex(x => /^s=/.test(x)); if (i < 0) return m; const [s] = a.splice(i, 1); if (!/^s=[\w-]{1,64}$/.test(s)) throw new Error(`odd mark in ${m}`); return ` href="${p}${a.length ? `?${a.join('&amp;')}` : ''}${h}" data-s="${s.slice(2, 34)}"`; }));
const withBeacon = (html, lang) => { if (html.includes('<main class="c emc">')) return html; const i = html.lastIndexOf('</body>'); return i < 0 ? html : html.slice(0, i) + beacon(lang) + '\n' + html.slice(i); };
for (const { file, html, lang } of pages) fs.writeFileSync(file, withBeacon(moveMarks(thumbResolve(ogResolve(html.replace('<!--@fonts@-->', fontHead[lang])))), lang));
if (Object.keys(thumbSeen).length) fs.writeFileSync(THUMB_MAN, JSON.stringify(Object.fromEntries(Object.keys(thumbMan).sort().map(k => [k, thumbMan[k]])), null, 1) + '\n');
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });
for (const f of fs.readdirSync(FONT_DIR)) if (f.endsWith('.woff2')) fs.copyFileSync(path.join(FONT_DIR, f), path.join(OUT, 'fonts', f));

// SNS 用の画像（og.js で src/og/ に作る）をそのままコピー
if (fs.existsSync(OG_DIR)) fs.cpSync(OG_DIR, path.join(OUT, 'og'), { recursive: true, filter: f => !f.endsWith('manifest.json') });
if (ogMissing.length) console.warn(`WARNING: ${new Set(ogMissing).size} share images are missing (pages fall back to the language image); run node build.js again on a machine with Chrome (or node og.js)`);
const STATIC_DIR = path.join(__dirname, 'src/static');
for (const f of fs.readdirSync(STATIC_DIR)) fs.copyFileSync(path.join(STATIC_DIR, f), path.join(OUT, f));
// バッジの SVG（src/badge.js で作る）
for (const [f, b] of Object.entries(BADGES)) fs.writeFileSync(path.join(OUT, 'badge', f), b.svg);

// ---- RSS 2.0（更新履歴 NEWS から）。guid は日付と英語の文から作るので、文が変わらないかぎり毎回同じ
const xesc = t => String(t).replace(/[\u2066-\u2069]/g, '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
function newsLink(n, lang) {
  const en = n.en || '';
  if (/roundup of Japan/i.test(en)) return jbAbs(lang);
  if (/Worker Burden Relief Payment/i.test(en) && !/essay/i.test(en)) return wrpAbs(lang);
  if (/about page/i.test(en)) return aboutAbs(lang);
  if (/cash-out ranking/i.test(en)) return rankAbs(lang);
  if (/basic income news page/i.test(en)) return biNewsAbs(lang);
  if (/badge/i.test(en)) return badgeAbs(lang);
  if (/world map/i.test(en)) return mapAbs(lang);
  if (/calculator/i.test(en) && /countries and territories/i.test(en)) return calcIdxAbs(lang);
  if (/calculator/i.test(en)) return calcAbs(lang);
  if (/quiz/i.test(en)) return qzAbs(lang);
  const guide = GUIDES.find(g => /guide/i.test(en) && en.includes(g.en.short));
  if (guide) return guideAbs(lang, guide);
  if (/open-source/i.test(en)) return ossAbs(lang);
  if (/essay/i.test(en)) return essayAbs(lang, ESSAYS.find(e => en.includes(e.title.en)) || ESSAYS[ESSAYS.length - 1]);
  if (/timeline/i.test(en)) return tlAbs(lang);
  if (/verification method/i.test(en)) return verifyAbs(lang, 'world-id');
  if (/graveyard/i.test(en)) return graveAbs(lang);
  if (/organizations/i.test(en)) return orgAbs(lang);
  if (/German version/i.test(en)) return abs('de');
  // 改名したサービスは nameEn の「(formerly 旧名)」でも古い更新履歴から辿れるようにする
  const formerly = x => ((x.nameEn || '').match(/\(formerly ([^)]+)\)/) || [])[1];
  const svc = live.slice().sort((a, b) => (b.nameEn || b.name).length - (a.nameEn || a.name).length)
    .find(x => en.includes((x.nameEn || x.name).split(' (')[0]) || en.includes(x.name.split('（')[0]) || (formerly(x) && en.includes(formerly(x))));
  if (svc) return svcAbs(lang, svc);
  return abs(lang);
}
function feedXml(lang) {
  const L = T[lang];
  const items = NEWS.map(n => {
    const title = n[lang] || n.en;
    const link = newsLink(n, lang);
    const guid = 'news-' + n.date + '-' + crypto.createHash('sha1').update(n.date + '|' + n.en).digest('hex').slice(0, 12);
    const svc = live.find(x => link === svcAbs(lang, x));
    const desc = svc ? `${title}: ${(svc[lang] || svc.en).gain}` : title;
    return `    <item>
      <title>${xesc(title)}</title>
      <link>${xesc(link)}</link>
      <guid isPermaLink="false">${guid}</guid>
      <pubDate>${new Date(n.date + 'T00:00:00Z').toUTCString()}</pubDate>
      <description>${xesc(desc)}</description>
    </item>`;
  }).join('\n');
  const last = new Date((NEWS[0] || { date: '2026-01-01' }).date + 'T00:00:00Z').toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xesc(L.title)}</title>
    <link>${xesc(abs(lang))}</link>
    <description>${xesc(L.metaDesc)}</description>
    <language>${LANG_TAG[lang]}</language>
    <lastBuildDate>${last}</lastBuildDate>
    <atom:link href="${xesc(feedAbs(lang))}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}
for (const lang of LANGS) fs.writeFileSync(path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'feed.xml'), feedXml(lang));
// ベーシックインカム・ニュースの RSS（/news/feed.xml）。更新履歴のフィードとは別。guid は項目の id なので文を直しても変わらない
function biNewsFeedXml(lang) {
  const L = T[lang];
  const items = BI_NEWS_ITEMS.map(x => `    <item>
      <title>${xesc(x.title[lang])}</title>
      <link>${xesc(biNewsAbs(lang) + '#n-' + x.id)}</link>
      <guid isPermaLink="false">bi-news-${x.id}</guid>
      <pubDate>${new Date(x.date + 'T00:00:00Z').toUTCString()}</pubDate>
      <category>${xesc(L['biNewsTag_' + x.tag])}</category>
      <description>${xesc(`${x.summary[lang]} ${L.biNewsSource}: ${x.sources.map(s => `${s.name} ${s.url}`).join(', ')}`)}</description>
    </item>`).join('\n');
  const last = new Date(((BI_NEWS[0] || {}).updated || '2026-01-01') + 'T00:00:00Z').toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xesc(`${L.biNewsTitle} | ${L.brandPlain}`)}</title>
    <link>${xesc(biNewsAbs(lang))}</link>
    <description>${xesc(L.biNewsDesc)}</description>
    <language>${LANG_TAG[lang]}</language>
    <lastBuildDate>${last}</lastBuildDate>
    <atom:link href="${xesc(biNewsFeedAbs(lang))}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}
for (const lang of LANGS) fs.writeFileSync(path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'news', 'feed.xml'), biNewsFeedXml(lang));

fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
// IndexNow の鍵ファイル（/{key}.txt に鍵そのものを置く）。鍵は src/indexnow-key.txt に一度だけ作ったもの。送信は indexnow.js
const INDEXNOW_KEY = fs.readFileSync(path.join(__dirname, 'src/indexnow-key.txt'), 'utf8').trim();
fs.writeFileSync(path.join(OUT, `${INDEXNOW_KEY}.txt`), `${INDEXNOW_KEY}\n`);
// ---- オープンデータ: 表示中のサービスと墓場を JSON で。data/（リポジトリに入れる）と public/（サイトで配る）の両方へ
// generatedAt は確認月の最新値にして、中身が変わらないかぎり再ビルドで差分が出ないようにする
const clean = t => String(t).replace(/[\u2066-\u2069\u200e\u200f\u202a-\u202e]/g, '');
const DATA_LICENSE = 'CC BY 4.0 (referral links excluded)';
const REGION = s => (s.onlyIn ? `only-${s.onlyIn}` : s.global ? 'global' : 'japan-only');
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const latest = [...live.map(s => s.checked)].sort().pop();
const badgeJson = (kind, x) => { const url = badgeTarget(kind, x, DEFAULT_LANG); return { url, image: badgeImg('listed.svg'), markdown: badgeMd(url), html: badgeHtml(url) }; };
const servicesJson = {
  name: DATASET_META['services.json'].name,
  description: DATASET_META['services.json'].description,
  source: SITE_URL + '/',
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: DATA_LICENSE,
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  generatedAt: latest,
  languages: LANGS,
  count: live.length,
  services: live.slice().sort(byId).map(s => ({
    id: s.id,
    name: clean(s.nameEn || s.name),
    nameJa: s.name,
    category: s.cat,
    categoryName: clean(CATS.en[s.cat]),
    payout: s.type,
    officialUrl: s.official,
    referral: s.ref || s.code ? { url: s.ref || null, code: s.code || null, note: "Maintainer's referral link; not covered by the content license" } : null,
    ...(s.contactRef ? { referralByDM: { contact: s.contactRef.url, handle: s.contactRef.handle, note: "No referral code is published. Ask the maintainer by DM on X; the maintainer, as referrer, also receives the referral reward" } } : {}),
    region: REGION(s),
    availableFromJapan: !s.onlyIn,
    inviteOnly: !!s.inviteOnly,
    verify: (s.verify || []).map(v => ({ method: v.method, optional: !!v.optional })),
    trust: s.trust || null,
    ease: s.ease ?? null,
    added: s.added || null,
    checked: s.checked,
    pageUrl: svcAbs(DEFAULT_LANG, s),
    pageUrls: Object.fromEntries(LANGS.map(l => [l, svcAbs(l, s)])),
    badge: badgeJson('svc', s),
    descriptions: Object.fromEntries(LANGS.filter(l => s[l]).map(l => [l, Object.fromEntries(['gain', 'note', 'need', 'warning', 'caution', 'contactRef'].filter(k => s[l][k]).map(k => [k, clean(s[l][k])]))])),
  })),
};
const graveJson = {
  name: DATASET_META['graveyard.json'].name,
  description: DATASET_META['graveyard.json'].description,
  source: graveAbs(DEFAULT_LANG),
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  generatedAt: [...GRAVE.map(g => g.endedOn)].sort().pop() || null,
  count: GRAVE.length,
  graveyard: GRAVE.slice().sort(byId).map(g => ({
    id: g.id,
    name: clean(g.name),
    endedOn: g.endedOn,
    sourceUrl: g.source,
    sourceLabel: clean(g.sourceLabel),
    pageUrl: graveAbs(DEFAULT_LANG) + '#grave-' + g.id,
    serviceId: g.svc || null,
    descriptions: Object.fromEntries(LANGS.map(l => [l, Object.fromEntries(['what', 'ended', 'why'].filter(k => g[k] && g[k][l]).map(k => [k, clean(g[k][l])]))])),
  })),
};
const ossJson = {
  name: DATASET_META['open-source.json'].name,
  description: DATASET_META['open-source.json'].description,
  source: ossAbs(DEFAULT_LANG),
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  generatedAt: ossFetchedOn,
  dormantAfterMonths: DORMANT_MONTHS,
  languages: LANGS,
  count: OSSP.length,
  groups: OSS_GROUPS.map(g => ({ id: g.id, name: g.name.en })),
  projects: OSSP.slice().sort(byId).map(p => ({
    id: p.id,
    name: p.name,
    group: p.group,
    groupName: OSS_GROUPS.find(g => g.id === p.group).name.en,
    repoUrl: p.url,
    host: p.host,
    repo: p.repo,
    language: p.language,
    license: p.license,
    stars: p.stars,
    lastCommit: p.lastCommit,
    archived: p.archived,
    dormant: p.dormant,
    serviceId: p.svc && live.some(x => x.id === p.svc) ? p.svc : null,
    servicePageUrl: p.svc && live.find(x => x.id === p.svc) ? svcAbs(DEFAULT_LANG, live.find(x => x.id === p.svc)) : null,
    organizationId: p.org || null,
    essayUrl: p.essay && ESSAYS.find(e => e.id === p.essay) ? essayAbs(DEFAULT_LANG, ESSAYS.find(e => e.id === p.essay)) : null,
    pageUrl: ossAbs(DEFAULT_LANG) + '#oss-' + p.id,
    badge: badgeJson('oss', p),
    descriptions: Object.fromEntries(LANGS.map(l => [l, clean(p.desc[l])])),
  })),
};
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const dataJson = {
  name: DATASET_META['open-data.json'].name,
  description: DATASET_META['open-data.json'].description,
  source: ossAbs(DEFAULT_LANG) + '#data',
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: 'CC BY 4.0 (this list only)',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  generatedAt: OPEN_DATA.map(x => x.checked).sort().pop() || null,
  languages: LANGS,
  count: OPEN_DATA.length,
  accessLevels: ACCESS,
  datasets: OPEN_DATA.slice().sort(byId).map(x => ({
    id: x.id,
    name: clean(x.name.en),
    country: clean(x.country.en),
    years: x.years || null,
    sampleSize: x.n ?? null,
    runBy: clean(x.by),
    archive: x.archive,
    url: x.url,
    doi: x.doi || null,
    access: x.access,
    license: x.license || null,
    checked: x.checked,
    pageUrl: ossAbs(DEFAULT_LANG) + '#data-' + x.id,
    names: Object.fromEntries(LANGS.map(l => [l, clean(x.name[l])])),
    countries: Object.fromEntries(LANGS.map(l => [l, clean(x.country[l])])),
    includes: Object.fromEntries(LANGS.map(l => [l, clean(x.includes[l])])),
  })),
};
const biNewsJson = {
  name: DATASET_META['news.json'].name,
  description: DATASET_META['news.json'].description,
  source: biNewsAbs(DEFAULT_LANG),
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  generatedAt: (BI_NEWS[0] || {}).updated || null,
  languages: LANGS,
  count: BI_NEWS_ITEMS.length,
  tags: Object.fromEntries(BI_NEWS_TAGS.map(t => [t, clean(T.en['biNewsTag_' + t])])),
  weeks: BI_NEWS.map(b => ({
    weekOf: weekOf(b.updated),
    updated: b.updated,
    items: b.items.map(x => ({
      id: x.id,
      date: x.date,
      region: x.region,
      regionName: clean(BI_NEWS_REGIONS[x.region].en),
      tag: x.tag,
      sources: x.sources.map(s => ({ name: clean(s.name), url: s.url })),
      pageUrl: biNewsAbs(DEFAULT_LANG) + '#n-' + x.id,
      timeline: [].concat(x.timeline || []).map(id => ({ id, url: tlAbs(DEFAULT_LANG) + '#tl-' + id })),
      essays: essayList(x.essays).map(e => ({ id: e.id, url: essayAbs(DEFAULT_LANG, e) })),
      titles: Object.fromEntries(LANGS.map(l => [l, clean(x.title[l])])),
      summaries: Object.fromEntries(LANGS.map(l => [l, clean(x.summary[l])])),
    })),
  })),
};
// BI計算機の国の表（countries.json）。人口・GDP・政府の数字・貧困ライン（1日3.00ドル）の月額と、それを全員に配ったときの年額の GDP 比
const countriesJson = {
  name: DATASET_META['countries.json'].name,
  description: DATASET_META['countries.json'].description,
  source: calcIdxAbs(DEFAULT_LANG),
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: 'CC BY 4.0 (World Bank data: CC BY 4.0, https://datacatalog.worldbank.org/public-licenses#cc-by)',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  generatedAt: WB.retrieved,
  languages: LANGS,
  count: CALC_WORLD.length,
  methods: {
    worldBank: `World Bank API (api.worldbank.org/v2), retrieved ${WB.retrieved}; latest non-empty year per indicator since ${WB.fromYear}. ${WB.methods.kids} ${WB.methods.gov} The calculator compares with government figures only when they are no more than ${calcWorld.GOV_MAX_AGE} years older than the GDP year (governmentUsedInCalculator).`,
    featured: 'For the seven featured countries (jp, us, cn, in, es, de, eg) population and GDP are the figures used in the calculator (official national statistics or UN WPP and World Bank, see sources); Japan also has its national budget.',
    povertyLine: 'povertyLine.monthly = US$3.00 a day (World Bank international poverty line, 2021 PPP, June 2025 update) x 365/12, converted into local currency with the World Bank PPP conversion factor for household consumption (PA.NUS.PRVT.PP) when it is from the GDP year or the year before and implies a price level between 0.1 and 2.5 times the exchange rate; otherwise with the exchange rate implied by GDP in local currency / GDP in US dollars (same year). Rounded to two significant figures.',
    defaultMonthly: 'The calculator default: povertyLine.monthly for World Bank countries; a round figure chosen by the editors for the seven featured countries.',
    cost: 'costAtPovertyLine.yearly = population x povertyLine.monthly x 12 (gross, local currency); pctGdp = yearly / GDP.',
    map: `costAtPovertyLine.revenueCompared is the government revenue the world map (/calc/map/) compares with: governmentUsedInCalculator.tax, else governmentUsedInCalculator.revenue, else (Japan) nationalBudget.tax; null if none. pctRevenue = pctGdp / revenueCompared.pctGdp x 100. mapBand: under10, 10to25, 25to50, 50to100 (up to and including 100), over100, noData.`,
    dropped: WB.dropped,
  },
  regions: Object.fromEntries(calcWorld.REGIONS.map(r => [r, clean(T.en['calcRegion_' + r])])),
  countries: CALC_WORLD.map(c => ({
    id: c.id, iso3: c.iso3, region: c.region, featured: !!c.featured, currency: c.currency,
    population: { total: c.pop.all, children: c.pop.kids, childrenUnderAge: c.pop.kidAge, adults: c.pop.adults, adultsFromAge: c.pop.adultAge, year: +calcPopYear(c), source: c.featured ? CALC.sources[c.pop.src].url : 'https://data.worldbank.org/indicator/SP.POP.TOTL' },
    gdp: { localCurrency: c.gdp.value, usd: Math.round(c.gdp.value * c.usd), year: c.gdp.year, source: c.featured ? CALC.sources[c.gdp.src].url : 'https://data.worldbank.org/indicator/NY.GDP.MKTP.CN' },
    government: c.wb.gov,
    governmentUsedInCalculator: c.gov ? Object.fromEntries(Object.entries(c.gov).map(([k, x]) => [{ exp: 'expense', rev: 'revenue', tax: 'tax' }[k], { pctGdp: x.p, year: x.year }])) : null,
    ...(c.budget ? { nationalBudget: { ...c.budget, source: CALC.sources[c.budget.src].url } } : {}),
    povertyLine: { usdPerDay: calcWorld.POVERTY_LINE, monthly: c.line.monthly, conversion: c.line.how === 'ppp' ? 'PA.NUS.PRVT.PP' : 'GDP LCU / GDP US$', factor: sig(c.line.factor), year: c.line.year },
    defaultMonthly: c.def,
    costAtPovertyLine: (r => ({ yearly: Math.round(c.pop.all * c.line.monthly * 12), pctGdp: +(calcLinePct(c) * 100).toFixed(3), revenueCompared: r.base ? { measure: { tax: 'tax', rev: 'revenue', budget: 'nationalBudget.tax' }[r.base.k], pctGdp: +(r.base.share * 100).toFixed(3), year: r.base.year || 'FY2026' } : null, pctRevenue: r.tax == null ? null : +(r.tax * 100).toFixed(2), mapBand: ['under10', '10to25', '25to50', '50to100', 'over100', 'noData'][r.bin] }))(MAP_ROWS.find(x => x.id === c.id)),
    pageUrl: calcCtyAbs(DEFAULT_LANG, c),
    names: Object.fromEntries(LANGS.map(l => [l, clean(c.name[l])])),
    currencyNames: Object.fromEntries(LANGS.map(l => [l, clean(c.cur[l])])),
  })),
};
// アメリカの保証所得パイロット（us-pilots.json）。年表の us を持つ項目
const usPilotsJson = {
  name: DATASET_META['us-pilots.json'].name,
  description: DATASET_META['us-pilots.json'].description,
  source: usAbs(DEFAULT_LANG),
  repository: 'https://github.com/eltociear/free-lunch-lab',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  languages: LANGS,
  count: US_TL.length,
  fields: {
    start: 'Month (YYYY-MM) or year of the first payment', end: 'Month or year of the last payment; null if ongoing or not confirmed', endEstimated: 'true when the sources give only the start and the length of payments, so the end year is calculated from them', ongoing: 'true if payments are still running, false if ended, null if the sources do not say',
    monthlyUsd: 'Main monthly payment in US dollars (see paid for amounts that vary)', months: 'Length of payments in months',
    recipients: 'Number of recipients (people or households, see unit); null if the sources give only a range', eligibility: 'Who could apply or was selected, in English', funders: 'public (city, county or state money), arpa (federal American Rescue Plan Act pandemic relief) or philanthropic',
    controlGroup: 'Whether the pilot had a randomized or comparison control group (null if the sources do not say)', evaluation: 'The main published evaluation, or null if none was found',
  },
  pilots: US_TL.map(i => ({
    id: i.id, name: i.name, city: i.us.city, state: i.us.state, years: i.years, start: i.us.start, end: i.us.end, endEstimated: !!i.us.endEstimated, ongoing: i.us.end ? false : i.us.status === 'unknown' ? null : true,
    monthlyUsd: i.us.monthly, months: i.us.months, recipients: i.us.recipients, unit: i.us.unit, eligibility: i.us.elig, funders: i.us.funders, controlGroup: i.us.control,
    operatorType: i.type === 'gov' ? 'government' : 'nonprofit or research',
    evaluation: i.us.eval ? { by: i.us.eval.by, year: i.us.eval.year, type: i.us.eval.type || null, url: i.us.eval.url } : null,
    sources: [i.source, i.source2, i.source3].filter(Boolean),
    pageUrl: `${tlAbs(DEFAULT_LANG)}#tl-${i.id}`,
    text: Object.fromEntries(LANGS.map(l => [l, { place: clean(i.place[l]), operator: clean(i.who[l]), paid: clean(i.paid[l]), result: clean(i.result[l]) || clean(T[l].tlNoEval) }])),
  })),
};
for (const [file, obj] of [['services.json', servicesJson], ['graveyard.json', graveJson], ['open-source.json', ossJson], ['open-data.json', dataJson], ['news.json', biNewsJson], ['countries.json', countriesJson], ['us-pilots.json', usPilotsJson]]) {
  const txt = JSON.stringify(obj, null, 2) + '\n';
  fs.writeFileSync(path.join(DATA_DIR, file), txt);
  fs.writeFileSync(path.join(OUT, file), txt);
}

// ---- オープンデータのページ（/data/、/{lang}/data/）: サイトが配っているデータを全部並べる。
// 計算の元にしているエッセイのデータ（data/*-2026.json）もサイトのルートで配り、表の形のものは CSV も作る（/countries.csv など）。
// CSV は UTF-8・見出し行あり。入れ子はドットでつなぎ、文字や数字のリストはセミコロン、オブジェクトのリストは JSON の文字で入れる
const csvCell = v => { if (v == null) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function flatRow(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = pre + k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatRow(v, key + '.', out);
    else if (Array.isArray(v)) out[key] = v.every(x => x == null || typeof x !== 'object') ? v.join(';') : JSON.stringify(v);
    else out[key] = v;
  }
  return out;
}
function toCsv(rows) {
  const flat = rows.map(r => flatRow(r));
  const cols = [];
  for (const r of flat) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  return { cols, text: [cols.map(csvCell).join(','), ...flat.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\r\n') + '\r\n' };
}
const readData = f => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
// エッセイの数字のファイル: 元のファイルに名前・ライセンスなどの見出しを付けて配る（作業用のメモ update・pending は外す）
const ESSAY_FILES = {
  'billionaires-2026.json': { essay: 'billionaire-wealth-per-person', license: 'CC BY 4.0 (sums of the Forbes World\'s Billionaires 2026 list by country of citizenship; Forbes is the source of the underlying figures)' },
  'ai-profits-2026.json': { essay: 'ai-company-profits-per-person', license: 'CC BY 4.0 (figures from the company filings and other sources named in each entry)' },
  'japan-2026.json': { essay: 'japan-basic-income-cost', license: 'CC BY 4.0 (figures from the official sources named in each entry)' },
  'germany-2026.json': { essay: 'germany-merz-basic-income-cost', license: 'CC BY 4.0 (figures from the official sources named in each entry)' },
  'us-2026.json': { essay: 'us-basic-income-cost', license: 'CC BY 4.0 (figures from the official sources named in each entry; pilot counts from this site\'s list)' },
  'inflation-2026.json': { essay: 'basic-income-inflation', license: 'CC BY 4.0 (figures from the papers and official sources named in each entry)' },
  'crafts-2026.json': { essay: 'traditional-crafts-basic-income', license: 'CC BY 4.0 (figures from the official sources named in each entry)' },
  'lottery-2026.json': { essay: 'lottery-winners-keep-working', license: 'CC BY 4.0 (figures from the papers and surveys named in each entry)' },
  'temptation-2026.json': { essay: 'cash-transfers-alcohol-gambling', license: 'CC BY 4.0 (figures from the papers, reports and surveys named in each entry)' },
  'ireland-bia-2026.json': { essay: 'ireland-basic-income-arts-lottery', license: 'CC BY 4.0 (figures from the Irish government, Dáil and other sources named in each entry)' },
  'japan-payments-2026.json': { essay: 'japan-uniform-payment-vs-targeted', license: 'CC BY 4.0 (figures from the Japanese government, Diet, research and news sources named in each entry)' },
  'ai-tokens-2026.json': { essay: 'altman-trillion-ai-tokens', license: 'CC BY 4.0 (figures from the podcasts, price list and study named in each entry)' },
  'support-payment-2026.json': { essay: 'support-payment-100000-yen-vs-basic-income', license: 'CC BY 4.0 (figures from the Japanese government, Diet, research and news sources named in each entry)' },
  'japan-benefits-2026.json': { page: () => jbAbs(DEFAULT_LANG), license: 'CC BY 4.0 (figures from the government, Diet, municipal and news sources named in each entry)' },
  'worker-relief-2026.json': { page: () => wrpAbs(DEFAULT_LANG), license: 'CC BY 4.0 (figures from the bill, the government documents, the Diet record and the news reports named in each entry)' },
};
const PUB = {};
for (const [file, meta] of Object.entries(ESSAY_FILES)) {
  const e = meta.page ? null : ESSAYS.find(x => x.id === meta.essay);
  if (!e && !meta.page) throw new Error(`ESSAY_FILES ${file}: unknown essay ${meta.essay}`);
  const { update, pending, ...rest } = readData(file);
  const ds = DATASETS.find(d => d.files.includes(file));
  if (!ds) throw new Error(`DATASETS: no entry for ${file}`);
  PUB[file] = { name: `Free Lunch Lab: ${ds.name.en}`, description: ds.desc.en, source: e ? essayAbs(DEFAULT_LANG, e) : meta.page(), repository: 'https://github.com/eltociear/free-lunch-lab', license: meta.license, licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', ...rest };
}
// 表の形の CSV: 国、アメリカのパイロット、億万長者（国ごと）、AI企業（会社 × 四半期）、日本・ドイツ・アメリカ（出典つきの数字ごとに1行。アメリカは置き換える制度の支出も）
const figureRows = j => Object.entries(j).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && 'value' in v).map(([k, v]) => ({ figure: k, value: v.value, year: v.year ?? null, date: v.date ?? null, age: v.age ?? null, note: v.note ?? null, source: v.source ?? null, asOf: v.asOf ?? null }));
const CSV_ROWS = {
  'countries.csv': countriesJson.countries.map(({ names, currencyNames, ...c }) => ({ id: c.id, name: names.en, currencyName: currencyNames.en, ...c })),
  'us-pilots.csv': usPilotsJson.pilots.map(({ text, ...p }) => ({ ...p, place: text.en.place, operator: text.en.operator, paid: text.en.paid, result: text.en.result })),
  'billionaires-2026.csv': PUB['billionaires-2026.json'].countries,
  'ai-profits-2026.csv': PUB['ai-profits-2026.json'].companies.flatMap(c => c.quarters.map(q => ({ company: c.id, name: c.name, ticker: c.ticker, country: c.country, ...q }))),
  'japan-2026.csv': figureRows(PUB['japan-2026.json']),
  'germany-2026.csv': figureRows(PUB['germany-2026.json']),
  'us-2026.csv': [...figureRows(PUB['us-2026.json']), ...PUB['us-2026.json'].offsets.map(o => ({ figure: `offsets.${o.id}`, value: o.value, year: o.year, date: null, age: null, note: o.note, source: o.source, asOf: o.asOf }))],
  'worker-relief-2026.csv': PUB['worker-relief-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value, unit: f.unit ?? null, status: f.status, date: f.date ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'japan-benefits-2026.csv': PUB['japan-benefits-2026.json'].facts.map(({ digits, value, sourceLabel, ...f }) => ({ figure: f.id, item: f.item, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, status: f.status, date: f.date ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, sourceLabelJa: sourceLabel.ja, sourceLabelEn: sourceLabel.en, asOf: f.asOf, sameAs: f.wrp ? `worker-relief-2026.json#${f.wrp}` : null })),
  'inflation-2026.csv': PUB['inflation-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'crafts-2026.csv': PUB['crafts-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'lottery-2026.csv': PUB['lottery-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'temptation-2026.csv': PUB['temptation-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'ireland-bia-2026.csv': PUB['ireland-bia-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'japan-payments-2026.csv': PUB['japan-payments-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, status: f.status ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
  'ai-tokens-2026.csv': PUB['ai-tokens-2026.json'].facts.map(({ id, digits, value, unit, date, note, source, asOf }) => ({ figure: id, value, unit, date, note, source, asOf })),
  'support-payment-2026.csv': PUB['support-payment-2026.json'].facts.map(({ digits, value, ...f }) => ({ figure: f.id, value: Array.isArray(value) ? value.join(';') : value, unit: f.unit ?? null, status: f.status ?? null, date: f.date ?? null, year: f.year ?? null, period: f.period ?? null, note: f.note ?? null, source: f.source, asOf: f.asOf })),
};
const CSV = {};
for (const [file, rows] of Object.entries(CSV_ROWS)) {
  if (!rows.length) throw new Error(`${file}: no rows`);
  CSV[file] = toCsv(rows);
  fs.writeFileSync(path.join(OUT, file), CSV[file].text);
}
for (const [file, obj] of Object.entries(PUB)) fs.writeFileSync(path.join(OUT, file), JSON.stringify(obj, null, 2) + '\n');
// データセットごとの行・項目（CSV があれば CSV の列、なければ JSON の1行目のキー）
const DS_ROWS = {
  countries: countriesJson.countries, 'us-pilots': usPilotsJson.pilots, news: biNewsJson.weeks.flatMap(w => w.items), services: servicesJson.services, graveyard: graveJson.graveyard,
  'ai-tokens-2026': CSV_ROWS['ai-tokens-2026.csv'], 'open-source': ossJson.projects, 'open-data': dataJson.datasets, 'billionaires-2026': CSV_ROWS['billionaires-2026.csv'], 'ai-profits-2026': CSV_ROWS['ai-profits-2026.csv'], 'japan-2026': CSV_ROWS['japan-2026.csv'], 'germany-2026': CSV_ROWS['germany-2026.csv'], 'us-2026': CSV_ROWS['us-2026.csv'], 'inflation-2026': CSV_ROWS['inflation-2026.csv'], 'crafts-2026': CSV_ROWS['crafts-2026.csv'], 'lottery-2026': CSV_ROWS['lottery-2026.csv'], 'temptation-2026': CSV_ROWS['temptation-2026.csv'], 'ireland-bia-2026': CSV_ROWS['ireland-bia-2026.csv'], 'japan-payments-2026': CSV_ROWS['japan-payments-2026.csv'], 'support-payment-2026': CSV_ROWS['support-payment-2026.csv'], 'worker-relief-2026': CSV_ROWS['worker-relief-2026.csv'], 'japan-benefits-2026': CSV_ROWS['japan-benefits-2026.csv'],
};
{
  const seen = new Set();
  for (const d of DATASETS) {
    if (seen.has(d.id) || !DS_ROWS[d.id]) throw new Error(`DATASETS ${d.id}: duplicate or unknown id`);
    seen.add(d.id);
    for (const f of d.files) if (!fs.existsSync(path.join(OUT, f))) throw new Error(`DATASETS ${d.id}: ${f} is not published`);
    for (const l of LANGS) for (const k of ['name', 'desc']) {
      if (!d[k][l]) throw new Error(`DATASETS ${d.id}: missing ${k}.${l}`);
      if (l === 'hi' && /[　-鿿⁦-⁩]/.test(d[k][l])) throw new Error(`DATASETS ${d.id}: hi ${k} has CJK or isolate characters`);
      if (l === 'ar' && /[A-Za-z$]/.test(d[k][l].replace(/⁦[^⁩]*⁩/g, ''))) throw new Error(`DATASETS ${d.id}: ar ${k} has Latin text outside LRI/PDI`);
    }
    if (d.lic && !T.en[d.lic]) throw new Error(`DATASETS ${d.id}: unknown license note ${d.lic}`);
  }
  for (const f of ['services.json', 'graveyard.json', 'open-source.json', 'open-data.json', 'news.json', 'countries.json', 'us-pilots.json', ...Object.keys(PUB), ...Object.keys(CSV)]) if (!DATASETS.some(d => d.files.includes(f))) throw new Error(`DATASETS: ${f} is published but not listed`);
}
const dsFields = d => { const csv = d.files.find(f => f.endsWith('.csv')); return csv ? CSV[csv].cols : Object.keys(DS_ROWS[d.id][0]); };
// 最終更新日: ファイルの中身のハッシュが変わった日（data/dataset-dates.json）。初めて載せたファイルは git の最後のコミットの日（無ければ今日）
const DS_DATES_FILE = path.join(DATA_DIR, 'dataset-dates.json');
const dsDatesOld = (() => { try { return JSON.parse(fs.readFileSync(DS_DATES_FILE, 'utf8')); } catch { return {}; } })();
const dsDates = {};
const buildDay = new Date().toISOString().slice(0, 10);
const gitDay = f => { try { return execFileSync('git', ['log', '-1', '--format=%cs', '--', path.join('data', f)], { cwd: __dirname, encoding: 'utf8' }).trim() || null; } catch { return null; } };
for (const d of DATASETS) for (const f of d.files) {
  const h = crypto.createHash('sha1').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 16);
  const o = dsDatesOld[f];
  dsDates[f] = o && o[0] === h ? o : [h, o ? buildDay : gitDay(f.replace(/\.csv$/, '.json')) || buildDay];
}
{ const json = JSON.stringify(Object.fromEntries(Object.keys(dsDates).sort().map(k => [k, dsDates[k]])), null, 1) + '\n'; if (!fs.existsSync(DS_DATES_FILE) || fs.readFileSync(DS_DATES_FILE, 'utf8') !== json) fs.writeFileSync(DS_DATES_FILE, json); }
const dsDate = d => d.files.map(f => dsDates[f][1]).sort().pop();
const dsPage = (lang, d) => `${urlPath(lang)}${d.page}`;
const dsCite = (lang, d) => cfill(T[lang].odCiteTpl, { year: dsDate(d).slice(0, 4), name: d.name[lang], url: isoRtl(lang, `${SITE_URL}/${d.files[0]}`), date: dsDate(d) });
const dsKind = f => (f.endsWith('.csv') ? 'CSV' : 'JSON');
const kb = f => { const n = fs.statSync(path.join(OUT, f)).size; return n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`; };
function dataPageLd(lang) {
  const L = T[lang];
  return [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: L.brandPlain, item: abs(lang) },
    { '@type': 'ListItem', position: 2, name: L.odTitle, item: dataAbs(lang) } ] },
  ...DATASETS.map(d => ({
    '@context': 'https://schema.org', '@type': 'Dataset', name: clean(d.name[lang]), description: clean(d.desc[lang]), url: `${dataAbs(lang)}#ds-${d.id}`,
    sameAs: SITE_URL + dsPage(DEFAULT_LANG, d), license: 'https://creativecommons.org/licenses/by/4.0/', isAccessibleForFree: true, creator: FLL_ORG, publisher: FLL_ORG,
    inLanguage: LANG_TAG[lang], dateModified: dsDate(d), creditText: clean(dsCite(lang, d)), variableMeasured: dsFields(d).slice(0, 40),
    distribution: d.files.map(f => ({ '@type': 'DataDownload', encodingFormat: f.endsWith('.csv') ? 'text/csv' : 'application/json', contentUrl: `${SITE_URL}/${f}` })),
  }))];
}
function dataPage(lang) {
  const L = T[lang], home = urlPath(lang), n = DATASETS.length, arrow = RTL.has(lang) ? '←' : '→';
  const num = x => new Intl.NumberFormat(LANG_TAG[lang]).format(x);
  const items = DATASETS.map(d => {
    const fields = dsFields(d);
    const lic = `CC BY 4.0${d.lic ? ` (${L[d.lic]})` : ''}`;
    return `<section class="g-sec od-set" id="ds-${d.id}" aria-labelledby="ds-${d.id}-h"><h2 id="ds-${d.id}-h">${esc(d.name[lang])}</h2><p>${esc(d.desc[lang])}</p>
<p class="od-dl">${d.files.map(f => `<a class="btn line od-f" href="/${f}" download><span class="od-k">${dsKind(f)}</span><span dir="ltr">${esc(f)}</span><span class="od-sz" dir="ltr">${kb(f)}</span></a>`).join('')}</p>
<dl class="od-meta"><div><dt>${esc(L.odRows)}</dt><dd>${num(DS_ROWS[d.id].length)}</dd></div><div><dt>${esc(L.odUpdated)}</dt><dd><time datetime="${dsDate(d)}">${esc(longDate(dsDate(d), lang))}</time></dd></div><div><dt>${esc(L.odLicense)}</dt><dd><a href="https://creativecommons.org/licenses/by/4.0/" rel="license">${esc(lic)}</a></dd></div><div><dt>${esc(L.odPage)}</dt><dd><a href="${dsPage(lang, d)}">${esc(d.name[lang])} ${arrow}</a></dd></div></dl>
<details class="od-fields"><summary>${esc(L.odFields)} <span class="dot">${fields.length}</span></summary><p dir="ltr">${fields.map(f => `<code>${esc(f)}</code>`).join(' ')}</p></details>
<div class="od-cite"><label class="od-cl" for="cite-${d.id}">${esc(L.odCite)}</label><textarea class="cx-emb-code od-ct" id="cite-${d.id}" readonly rows="3" spellcheck="false">${esc(dsCite(lang, d))}</textarea><div class="cx-emb-act"><button class="btn line cx-copy od-copy" type="button" data-for="cite-${d.id}">${esc(L.odCopy)}</button><span class="cx-copied" role="status" aria-live="polite"></span></div></div></section>`;
  }).join('\n');
  const feeds = [[feedPath(lang), L.odFeedSite], [biNewsFeedPath(lang), L.odFeedNews], ['/llms.txt', L.odLlms], ['/llms-full.txt', L.odLlmsFull], ['/sitemap.xml', L.odSitemap]];
  const body = `<nav class="crumbs" aria-label="${esc(L.crumbLabel)}"><ol><li><a href="${home}">${esc(L.brandPlain)}</a></li><li aria-current="page">${esc(L.odTitle)}</li></ol></nav>
<main class="cx od">
<header class="orgs-head"><h1>${esc(cfill(L.odH1, { n }))}</h1><p class="orgs-intro">${esc(L.odIntro)}</p>
<p class="oss-note"><a href="${aboutPath(lang)}#data">${esc(L.abLink)} ${arrow}</a></p>
<nav class="org-toc" aria-label="${esc(L.odToc)}">${DATASETS.map(d => `<a href="#ds-${d.id}">${esc(d.name[lang])}</a>`).join('')}<a href="#feeds">${esc(L.odFeedsH)}</a></nav></header>
${items}
<section class="g-sec od-feeds" id="feeds"><h2>${esc(L.odFeedsH)}</h2><ul class="od-fl">${feeds.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a> <code dir="ltr">${esc(href)}</code></li>`).join('')}</ul></section>
<section class="g-sec cx-note"><p>${esc(L.odNote)}</p></section>
</main>`;
  const script = `<script>(function(){[].forEach.call(document.querySelectorAll('.od-copy'),function(b){var t=document.getElementById(b.getAttribute('data-for')),o=b.nextElementSibling;function done(){o.textContent=${JSON.stringify(L.odCopied).replace(/</g, '\\u003c')}}function fb(){t.focus();t.select();try{if(document.execCommand('copy'))done()}catch(e){}}b.addEventListener('click',function(){try{navigator.clipboard.writeText(t.value).then(done,fb)}catch(e){fb()}})})})()</script>`;
  return shell(lang, { title: `${L.odMetaTitle} | ${L.title}`, desc: clip(cfill(L.odDesc, { n }), lang), hrefFor: dataAbs, pathFor: dataPath, ld: dataPageLd(lang), ogType: 'website', body, script });
}
for (const lang of LANGS) {
  const ddir = path.join(OUT, lang === DEFAULT_LANG ? '' : lang, 'data');
  fs.mkdirSync(ddir, { recursive: true });
  // このページはフォントの集計のあとで書くので、ここでフォントの <head> とビーコンを入れる（字は他のページとほぼ同じ。足りない字は端末のフォント）
  fs.writeFileSync(path.join(ddir, 'index.html'), withBeacon(moveMarks(dataPage(lang).replace('<!--@fonts@-->', fontHead[lang])), lang));
}

// ---- サイトマップ（オープンデータのページを書いたあと。lastmod はページのファイルの本文から）
const today = new Date().toISOString().slice(0, 10);
// lastmod はページの本文（content-hash.js: タイトル・説明・<main> の文字）が変わった日。ハッシュと日付を data/lastmod.json に持つ。
// テンプレートだけの変更やビルドしただけでは変わらない。初めて出たページはビルドした日
const LASTMOD_FILE = path.join(__dirname, 'data', 'lastmod.json');
const lastmodOld = (() => { try { return JSON.parse(fs.readFileSync(LASTMOD_FILE, 'utf8')); } catch { return {}; } })();
const lastmodNew = {};
const lastmodFor = url => {
  const p = new URL(url).pathname;
  if (!lastmodNew[p]) {
    const h = contentHash(fs.readFileSync(path.join(OUT, decodeURIComponent(p), 'index.html'), 'utf8'));
    const o = lastmodOld[p];
    lastmodNew[p] = o && o[0] === h ? o : [h, today];
  }
  return lastmodNew[p][1];
};
// 1ページ分の <url>。href(l) で各言語版の URL を返す
const langsAt = href => href.only || langsOf(l => href(l).slice(SITE_URL.length));
const sitemapUrls = (href, langs = langsAt(href)) => langs.map(l => `  <url>
    <loc>${href(l)}</loc>
    <lastmod>${lastmodFor(href(l))}</lastmod>
${langs.map(k => `    <xhtml:link rel="alternate" hreflang="${LANG_TAG[k]}" href="${href(k)}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${href(langs.includes(DEFAULT_LANG) ? DEFAULT_LANG : l)}"/>
  </url>`).join('\n');
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[sitemapUrls(abs), sitemapUrls(rankAbs), sitemapUrls(orgAbs), sitemapUrls(graveAbs), sitemapUrls(tlAbs), sitemapUrls(usAbs), sitemapUrls(biNewsAbs), sitemapUrls(ossAbs), sitemapUrls(badgeAbs), sitemapUrls(essaysAbs), sitemapUrls(aboutAbs), ...ESSAYS.map(e => sitemapUrls(l => essayAbs(l, e))), ...GUIDES.map(g => sitemapUrls(l => guideAbs(l, g))), sitemapUrls(wrpAbs), sitemapUrls(jbAbs), sitemapUrls(hubAbs), sitemapUrls(qzAbs), sitemapUrls(calcAbs), sitemapUrls(hhAbs), sitemapUrls(aidAbs), sitemapUrls(h27Abs), sitemapUrls(csAbs), sitemapUrls(mcAbs), sitemapUrls(hzAbs), sitemapUrls(cbIdxAbs), ...cbPages.map(c => sitemapUrls(cbAbs(c))), ...PARTS.map(l => sitemapUrls(ownAbs, [l])), sitemapUrls(calcIdxAbs), sitemapUrls(mapAbs), sitemapUrls(embedAbs), sitemapUrls(dataAbs), ...CALC_WORLD.map(c => sitemapUrls(l => calcCtyAbs(l, c))), sitemapUrls(verifyIdxAbs), ...QUIZ.types.map(t => sitemapUrls(l => qzTypeAbs(l, t))), ...verifyPages.map(m => sitemapUrls(l => verifyAbs(l, m))), ...live.map(s => sitemapUrls(l => svcAbs(l, s)))].join('\n')}
</urlset>
`);
{ const json = JSON.stringify(Object.fromEntries(Object.keys(lastmodNew).sort().map(k => [k, lastmodNew[k]])), null, 1) + '\n'; if (!fs.existsSync(LASTMOD_FILE) || fs.readFileSync(LASTMOD_FILE, 'utf8') !== json) fs.writeFileSync(LASTMOD_FILE, json); }

// ---- llms.txt / llms-full.txt（llmstxt.org の形式）。英語のみ、絶対 URL。日付は確認月の最新値なので再ビルドで差分が出ない
const REPO_URL = 'https://github.com/eltociear/free-lunch-lab';
const md = t => clean(t).replace(/\s+/g, ' ').trim();
const mdLink = t => md(t).replace(/[[\]]/g, '');
const firstSentence = t => { const m = md(t).match(/^.*?[.!?](?=\s|$)/); return m ? m[0].replace(/[.!?]$/, '') : md(t); };
const regionEn = s => s.onlyIn ? `${T.en['only_' + s.onlyIn]}, not available from Japan` : s.global ? 'available in Japan and worldwide' : 'Japan only';
const verifyEn = s => (s.verify || []).length ? s.verify.map(v => md(VERIFY[v.method].name.en) + (v.optional ? ' (optional)' : '')).join(', ') : 'not specified';
const llmsHead = full => `# Free Lunch Lab

> Free Lunch Lab ("There is such a thing as a free lunch.") is a curated directory of apps and projects that pay you a basic income or rewards just for existing: crypto UBI, passive apps, cashback and more. Every entry links to its official source and has a "last checked" month, and the risks and cautions are listed next to the rewards. The site is available in ${LANGS.length} languages (${LANGS.join(', ')}).

- Referral links: some sign-up links are the maintainer's referral links. They are marked in the data (\`referral\` in services.json)${full ? ' and labelled "Referral link" below' : ''}; official URLs are always given too.
- License: content is CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), referral links excluded.
- Data last checked: ${latest}
- ${full ? `Short index: ${SITE_URL}/llms.txt` : `Full text: ${SITE_URL}/llms-full.txt`}
- About, editorial policy, how to cite and corrections: ${aboutAbs(DEFAULT_LANG)}
`;
const ossFacts = p => [OSS_GROUPS.find(g => g.id === p.group).name.en, p.language, p.license && `license ${p.license}`, p.stars != null && `${p.stars} stars`, p.lastCommit && `last commit ${p.lastCommit}`, p.dormant && 'dormant', p.archived && 'archived'].filter(Boolean).map(md).join('; ');
const dataFacts = x => [x.country.en, x.years, x.n != null && `n = ${x.n}`, `run by ${x.by}`, x.archive, `access: ${x.access}`, x.license && `license ${x.license}`].filter(Boolean).map(md).join('; ');
const llmsTxt = `${llmsHead(false)}
## Data

- [services.json](${SITE_URL}/services.json): all visible services as JSON, with descriptions in every language, region, invite-only flag, verification, trust check and referral info
- [graveyard.json](${SITE_URL}/graveyard.json): ended basic-income-style programs, each with a source
- [open-source.json](${SITE_URL}/open-source.json): open-source code projects related to basic income, with license, language, stars, last commit and dormant flag
- [open-data.json](${SITE_URL}/open-data.json): open datasets and replication packages from basic income experiments, with archive, access level and license
- [news.json](${SITE_URL}/news.json): the weekly basic income news roundup, with headlines and summaries in every language, region, tag and source links
- [countries.json](${SITE_URL}/countries.json): every country and territory in the basic income cost calculator, with population (total, children, adults), GDP in local currency and US dollars, central government expense, revenue and tax as % of GDP, and the yearly cost of paying everyone the World Bank's $3.00-a-day poverty line (World Bank data, CC BY 4.0)
- [us-pilots.json](${SITE_URL}/us-pilots.json): ${US_TL.length} US guaranteed income pilots with city, state, operator, years, monthly amount, duration, recipients, funder type (public, ARPA, philanthropic), control group and the main published evaluation, with texts in every language (CC BY 4.0)
${DATASETS.filter(d => d.files.some(f => !['services.json', 'graveyard.json', 'open-source.json', 'open-data.json', 'news.json', 'countries.json', 'us-pilots.json'].includes(f))).map(d => `- ${d.files.filter(f => !['countries.json', 'us-pilots.json'].includes(f)).map(f => `[${f}](${SITE_URL}/${f})`).join(', ')}: ${md(d.name.en)}. ${md(d.desc.en)}`).join('\n')}
- [Open data](${dataAbs(DEFAULT_LANG)}): every dataset above with its row count, fields, last update, license and a citation
- [Basic income news RSS (en)](${biNewsFeedAbs(DEFAULT_LANG)}): the weekly news roundup as a feed (other languages at /{lang}/news/feed.xml)
${LANGS.map(l => `- [RSS feed (${l})](${feedAbs(l)}): update log in ${LANG_NAMES[l] === 'EN' ? 'English' : LANG_NAMES[l]}`).join('\n')}

## Services

${live.map(s => `- [${mdLink(s.nameEn || s.name)}](${svcAbs(DEFAULT_LANG, s)}): ${md(s.en.gain)}. ${firstSentence(s.en.note)} (${md(CATS.en[s.cat])}; ${regionEn(s)}${s.inviteOnly ? '; invite only' : ''}; verification: ${verifyEn(s)})`).join('\n')}

## Guides

${verifyPages.map(m => `- [${mdLink(VERIFY[m].title.en)}](${verifyAbs(DEFAULT_LANG, m)}): services that use ${md(VERIFY[m].name.en)}`).join('\n')}
- [${md(T.en.orgsH1)}](${orgAbs(DEFAULT_LANG)}): ${md(T.en.orgsDesc)}
- [${md(T.en.tlTitle)}](${tlAbs(DEFAULT_LANG)}): ${md(T.en.tlDesc)}
- [${md(cfill(T.en.usH1, { n: US_TL.length }))}](${usAbs(DEFAULT_LANG)}): ${md(cfill(T.en.usDesc, { n: US_TL.length }))}
- [${md(T.en.biNewsH1)}](${biNewsAbs(DEFAULT_LANG)}): ${md(T.en.biNewsDesc)}${BI_NEWS.length ? ` Last updated ${BI_NEWS[0].updated}.` : ''}
- [${md(rankFill('en', 'rankH1'))}](${rankAbs(DEFAULT_LANG)}): ${md(rankFill('en', 'rankDesc'))} Top group (${md(T.en.rankTier_easy)}): ${RANK.filter(x => x.tier === 'easy').map(x => md(sName(x.s, 'en'))).join(', ')}.
- [${md(T.en.graveTitle)}](${graveAbs(DEFAULT_LANG)}): ${md(T.en.graveDesc)}
- [${md(T.en.ossTitle)}](${ossAbs(DEFAULT_LANG)}): ${md(T.en.ossDesc)}
- [${md(T.en.badgeH1)}](${badgeAbs(DEFAULT_LANG)}): ${md(T.en.badgeDesc)} Image: ${badgeImg('listed.svg')}. Each entry in services.json and open-source.json has a \`badge\` object with the Markdown snippet and target URL.
${ESSAYS.map(e => `- [Essay: ${mdLink(e.title.en)}](${essayAbs(DEFAULT_LANG, e)}): ${md(e.desc.en)}`).join('\n')}
${GUIDES.map(g => `- [${mdLink(g.en.title)}](${guideAbs(DEFAULT_LANG, g)}): ${md(g.en.desc)} Last updated ${g.updated}.`).join('\n')}
- [${mdLink(WRP.en.title)}](${wrpAbs(DEFAULT_LANG)}) ([日本語](${wrpAbs('ja')})): ${md(WRP.en.desc)} Every figure is dated and marked as in the bill, under consideration, reported or not yet decided; the figures are in [worker-relief-2026.json](${SITE_URL}/worker-relief-2026.json). Household calculator inputs are reproducible from the URL: \`?w={working adults who may qualify}&c={children under 16}&o={other household members}&f={monthly food spending at home, yen, tax included}\`. Last updated ${WRP.updated}.
- [${mdLink(JB.en.title)}](${jbAbs(DEFAULT_LANG)}) ([日本語](${jbAbs('ja')})): ${md(JB.en.desc)} Each benefit is marked as decided and running, passed into law but not yet in force, under consideration, reported only, without a date yet, not decided or not planned, or ended, with its amount, who gets it, when, how to receive it and a dated source; the figures are in [japan-benefits-2026.json](${SITE_URL}/japan-benefits-2026.json). Last updated ${JB.updated}.
- [${md(T.en.shindanH1)}](${qzAbs(DEFAULT_LANG)}): ${md(T.en.shindanDesc)} Result types: ${QUIZ.types.map(t => `[${mdLink(t.name.en)}](${qzTypeAbs(DEFAULT_LANG, t)}) (${servicesFor(t, live).length} services)`).join(', ')}.
- [${md(T.en.calcH1)}](${calcAbs(DEFAULT_LANG)}): ${md(T.en.calcDesc)} ${CALC_WORLD.length} countries and territories (${CALC.countries.map(c => `${c.name.en} (${c.id})`).join(', ')} with national figures; the rest from World Bank data). Inputs are reproducible from the URL: \`?c={country id}&w=all|adults|kids&m={monthly amount in local currency}\`. Each country also has its own page at \`/calc/{country id}/\` (e.g. ${calcCtyAbs(DEFAULT_LANG, CALC_WORLD.find(c => c.id === 'br'))}), and [all countries are compared](${calcIdxAbs(DEFAULT_LANG)}) by the yearly cost of paying everyone the World Bank's $3.00-a-day poverty line, as a share of GDP. Figures: ${Object.values(CALC.sources).map(x => `[${mdLink(x.en.split('. ')[0])}](${x.url}) (${x.year})`).join('; ')}.
- [${md(T.en.hhH1)}](${hhAbs(DEFAULT_LANG)}): ${md(T.en.hhDesc)} For households in Japan, monthly, before any tax rise to fund it, with the assumptions of the essay [${mdLink(HH_ESSAY.title.en)}](${essayAbs(DEFAULT_LANG, HH_ESSAY)}) (child allowance under the FY2026 rules, pensions kept / only the basic pension replaced / replaced entirely, public assistance topping up or abolished, clawback from households earning ¥10 million or more). Inputs are reproducible from the URL: \`?a={adults}&u={of whom university-age children}&k={children 0-2}&c={children 3 to high-school age}&i={income band 0-${HOUSEHOLD.income.length - 1}: ${HOUSEHOLD.income.map(x => `¥${x / 100}m`).join(', ')}}&p={pension: 0 none, 1 one National Pension, 2 two, 3 model couple, 4 custom with pb= and pu=}&h=1&hs={monthly public assistance}&m={${HOUSEHOLD.amounts.join('|')}}\`, with optional assumptions \`sp=A|B|C\`, \`sh=A|B\`, \`sc=0|1\`, \`sk=0|1\`. The essay's five households: ${hhEssayRows('en').map((r, i) => { const X = HH_CTX.en, sm = X.summary(X.parse(HOUSEHOLD.check[i].q)); return `${md(r[0])}: ${md(X.sgn(sm.r.net))} a month by default (${md(sm.g.min === sm.g.max ? X.sgn(sm.g.min) : X.rangeText(sm.g))})`; }).join('; ')}.
- [${md(HUB.TEXT.en.title)}](${hubAbs(DEFAULT_LANG)}): ${md(HUB.TEXT.en.desc)} Last updated ${HUB.UPDATED}.
- [${md(T.en.aid.h1)}](${aidAbs(DEFAULT_LANG)}): ${md(T.en.aid.desc)} Inputs are reproducible from the URL: \`?w=world|{country id}&b=p|t&p={share paid out, 1-100}&g=1|2|5|10|100\` (\`b=p\`: profits, \`g\`: a hypothetical multiple; \`b=t\`: 8 quintillion AI tokens at list price, with \`x=0..3\` for the model). Company figures are in [ai-profits-2026.json](${SITE_URL}/ai-profits-2026.json).
- [${md(T.en.mapH1)}](${mapAbs(DEFAULT_LANG)}): ${md(cfill(T.en.mapDesc, { n: CALC_WORLD.length }))} Bands by cost as a share of central government tax revenue: ${MAP_COUNTS.slice(0, 5).map((k, b) => `${md(T.en['mapBin' + b])}: ${k}`).join('; ')}; no recent data: ${MAP_COUNTS[5]}.

## Open-source projects

${OSSP.map(p => `- [${mdLink(p.name)}](${p.url}): ${md(p.desc.en)} (${ossFacts(p)})`).join('\n')}

## Basic income experiment data

${OPEN_DATA.map(x => `- [${mdLink(x.name.en)}](${x.url}): ${md(x.includes.en)} (${dataFacts(x)})`).join('\n')}

## Other languages

${LANGS.filter(l => l !== DEFAULT_LANG).map(l => `- [${LANG_NAMES[l]}](${abs(l)})`).join('\n')}
${PARTS.map(l => `- ${LANG_LABEL[l]} (a few pages only): [${mdLink(PART[l].page.title)}](${ownAbs(l)}), [${mdLink(PART[l].hub.title)}](${hubAbs(l)}), [${mdLink(T[l].aid.h1)}](${aidAbs(l)})`).join('\n')}

## Optional

- [GitHub repository](${REPO_URL}): source code and data
- [X: @FreeLunchLab](https://x.com/FreeLunchLab)
- [CONTRIBUTING](${REPO_URL}/blob/main/CONTRIBUTING.md): how to suggest or correct a service
`;
const TRUSTK = [['cash', 'Cash out'], ['price', 'Market price'], ['operator', 'Public operator']];
const svcFull = s => {
  const d = s.en;
  const trustLine = s.trust ? TRUSTK.filter(([k]) => s.trust[k] && s.trust[k] !== 'na').map(([k, n]) => `${n}: ${T.en[TV[s.trust[k]]]}`).join('; ') : '';
  return [
    `### ${md(s.nameEn || s.name)}`,
    '',
    `- Page: ${svcAbs(DEFAULT_LANG, s)}`,
    `- Category: ${md(CATS.en[s.cat])}`,
    `- Payout: ${s.type === 'loop' ? 'recurring' : 'one-time'}`,
    `- Region: ${regionEn(s)}`,
    ...(s.inviteOnly ? ['- Sign-up: invite only (needs an invitation, code or approval from an existing member)'] : []),
    `- Verification: ${verifyEn(s)}`,
    ...(trustLine ? [`- Trust check: ${trustLine}`] : []),
    `- Last checked: ${s.checked}`,
    `- Official URL: ${s.official}`,
    ...(s.ref ? [`- Referral link (maintainer's own referral; not covered by the content license): ${s.ref}`] : []),
    ...(s.code ? [`- Referral code (maintainer's own): ${s.code}`] : []),
    ...(s.contactRef ? [`- Referral code: not published; available on request by DM to ${s.contactRef.handle} on X (${s.contactRef.url}). The maintainer, as referrer, also receives the referral reward`] : []),
    '',
    md(d.note),
    '',
    `What you get: ${md(d.gain)}`,
    '',
    `What you need: ${md(d.need)}`,
    ...(d.warning ? ['', `Warning: ${md(d.warning)}`] : []),
    ...(d.caution ? ['', `Cautions: ${md(d.caution)}`] : []),
    ...essayList(s.essays).flatMap(x => ['', `Related essay: ${essayAbs(DEFAULT_LANG, x)}`]),
  ].join('\n');
};
// llms-full.txt の「仕事への影響」の図: 表にする（列の名前か件数を「結果」に）
function workChartMd(t) {
  const [title, head, ...rows] = t.split('\n'); const cols = head.split(' | ');
  return [`**${md(title)}**`, '', '| Study | When / where | Result | Note |', '| --- | --- | --- | --- |', ...rows.map(r => { const [a, b, pos, n] = r.split(' | ');
    const res = pos.includes(',') ? pos.split(',').map((x, i) => `${cols[i]}: ${x}`).join(', ') : cols[Number(pos) + 1];
    return `| ${[a, b, res, n].map(md).join(' | ')} |`; })].join('\n');
}
const essayFull = e => [
  `### ${md(e.title.en)}`,
  '',
  `- Page: ${essayAbs(DEFAULT_LANG, e)}`,
  `- Published: ${e.date}`,
  '',
  ...e.blocks.en.map(([k, t]) => [k, t.replace(ESSAY_LINK, (_, txt, href) => `${txt} (${SITE_URL}${href})`)]).map(([k, t]) => k === 'w' ? workChartMd(t) : k === 'm' ? `[World map: ${md(T.en.mapSvgLabel)}](${mapAbs(DEFAULT_LANG)})` : k === 'k' ? `[${md(T.en.hhBoxH)}: ${md(T.en.hhTitle)}](${hhAbs(DEFAULT_LANG)})` : k === 'h' ? `#### ${md(t)}` : k === 'o' ? `Opinion: ${md(t)}` : k === 't' ? t.split('\n').map((r, i) => `| ${r.split(' | ').map(md).join(' | ')} |${i ? '' : `\n|${r.split(' | ').map(() => ' --- |').join('')}`}`).join('\n') : md(t)).flatMap(x => [x, '']),
  ...essayList(e.related).flatMap(x => [`Related essay: ${essayAbs(DEFAULT_LANG, x)}`, '']),
  'Sources:',
  '',
  ...e.sources.map(s => `${s.n}. ${md(s.label)}: ${s.url}${s.url2 ? ` (also ${s.url2})` : ''}`),
].join('\n');
const graveFull = g => [
  `### ${md(g.name)}`,
  '',
  `- Ended: ${g.endedOn}`,
  `- Source: ${md(g.sourceLabel)}, ${g.source}`,
  `- Page: ${graveAbs(DEFAULT_LANG)}#grave-${g.id}`,
  ...['what', 'ended', 'why'].filter(k => g[k] && g[k].en).flatMap(k => ['', `${{ what: 'What it was', ended: 'Ended', why: 'Why' }[k]}: ${md(g[k].en)}`]),
].join('\n');
const ossFull = p => {
  const svc = p.svc && live.find(x => x.id === p.svc);
  const essay = p.essay && ESSAYS.find(e => e.id === p.essay);
  return [
    `### ${md(p.name)}`,
    '',
    `- Repository: ${p.url}`,
    `- Group: ${md(OSS_GROUPS.find(g => g.id === p.group).name.en)}`,
    `- Language: ${p.language || 'unknown'}`,
    `- License: ${p.license || 'unknown'}`,
    ...(p.stars != null ? [`- Stars: ${p.stars}`] : []),
    ...(p.lastCommit ? [`- Last commit: ${p.lastCommit}${p.dormant ? ` (dormant: no commits in over ${DORMANT_MONTHS} months)` : ''}`] : []),
    ...(p.archived ? ['- Archived: yes'] : []),
    ...(svc ? [`- Service page: ${svcAbs(DEFAULT_LANG, svc)}`] : []),
    ...(essay ? [`- Related essay: ${essayAbs(DEFAULT_LANG, essay)}`] : []),
    '',
    md(p.desc.en),
  ].join('\n');
};
const dataFull = x => [
  `### ${md(x.name.en)}`,
  '',
  `- Country: ${md(x.country.en)}`,
  ...(x.years ? [`- Years: ${x.years}`] : []),
  ...(x.n != null ? [`- Sample size: ${x.n}`] : []),
  `- Run by: ${md(x.by)}`,
  `- Archive: ${md(x.archive)}`,
  `- Landing page: ${x.url}`,
  ...(x.doi ? [`- DOI: ${x.doi}`] : []),
  `- Access: ${x.access}`,
  ...(x.license ? [`- License or terms: ${md(x.license)}`] : []),
  `- Checked: ${x.checked}`,
  '',
  `What's in it: ${md(x.includes.en)}`,
].join('\n');
const llmsFull = `${llmsHead(true)}
## Services

${live.map(svcFull).join('\n\n')}

## Essays

${ESSAYS.map(essayFull).join('\n\n')}

## Open-source projects

${md(T.en.ossIntro)}${ossFetchedOn ? ` Metadata fetched on ${ossFetchedOn}.` : ''} Page: ${ossAbs(DEFAULT_LANG)}

${OSSP.map(ossFull).join('\n\n')}

## Basic income experiment data

${md(T.en.dataIntro)} Page: ${ossAbs(DEFAULT_LANG)}#data

${OPEN_DATA.map(dataFull).join('\n\n')}

## Basic income news

${md(T.en.biNewsIntro)} Page: ${biNewsAbs(DEFAULT_LANG)}

${BI_NEWS.map(b => [`### Week of ${weekOf(b.updated)} (updated ${b.updated})`, '', ...b.items.map(x => `- ${x.date}, ${md(BI_NEWS_REGIONS[x.region].en)} (${md(T.en['biNewsTag_' + x.tag])}): ${md(x.title.en)}. ${md(x.summary.en)} Source: ${x.sources.map(s => `${md(s.name)}, ${s.url}`).join('; ')}`)].join('\n')).join('\n\n')}

## US guaranteed income pilots

${md(cfill(T.en.usIntro, { n: US_TL.length }))} Page: ${usAbs(DEFAULT_LANG)}

${US_TL.map(i => `- ${md(i.name)} (${md(i.place.en)}; ${i.years}): Run by ${md(i.who.en)}. ${md(i.paid.en)}. Funding: ${i.us.funders.map(f => md(T.en['tlFund_' + f])).join(', ')}. Result: ${md(i.result.en) || md(T.en.tlNoEval)}. Source: ${[i.source, i.source2, i.source3].filter(Boolean).join(' ; ')}`).join('\n')}

## Cash-out ranking

${md(rankFill('en', 'rankIntro'))} ${md(T.en.rankNote)} Page: ${rankAbs(DEFAULT_LANG)}

Scoring (out of ${RANK_MAX}): ${[rankFill('en', 'rankM_cash', { yes: RANK_POINTS.cash.yes, partial: RANK_POINTS.cash.partial }), rankFill('en', 'rankM_price', { yes: RANK_POINTS.price.yes, partial: RANK_POINTS.price.partial }), rankFill('en', 'rankM_op', { yes: RANK_POINTS.operator.yes, partial: RANK_POINTS.operator.partial }), rankFill('en', 'rankM_ease', { per: RANK_POINTS.easePer, max: 5 * RANK_POINTS.easePer }), rankFill('en', 'rankM_invite', { n: RANK_POINTS.noInvite }), rankFill('en', 'rankM_fresh', { n: RANK_POINTS.fresh, m: RANK_FRESH_MONTHS })].map(md).join('; ')}. ${md(T.en.rankM_tiers)}

${RANK_TIERS.map(t => [`### ${md(T.en['rankTier_' + t])}`, '', ...RANK.filter(x => x.tier === t).map(x => `${x.rank}. [${mdLink(sName(x.s, 'en'))}](${svcAbs(DEFAULT_LANG, x.s)}): ${x.total}/${RANK_MAX}`)].join('\n')).join('\n\n')}

## Graveyard

${md(T.en.graveIntro)}

${GRAVE.map(graveFull).join('\n\n')}
`;
for (const [file, txt] of [['llms.txt', llmsTxt], ['llms-full.txt', llmsFull]]) {
  if (/[⁦-⁩‎‏‪-‮]/.test(txt)) throw new Error(`${file}: bidi control characters left`);
  fs.writeFileSync(path.join(OUT, file), txt);
}
// 書き出したページの、サイトの中へのリンク・canonical・hreflang・構造化データに印が残っていないか
for (const file of htmlFiles(OUT)) {
  const html = fs.readFileSync(file, 'utf8'), bad = [...html.matchAll(/<(?:a|link)\b[^>]*\shref="(?!https?:)[^"]*[?&;]s=[^"]*"/g), ...html.matchAll(/<link\b[^>]*[?&;]s=[^>]*>/g), ...[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].filter(m => /neteru-nyukin[^"]*[?&]s=/.test(m[1]))];
  if (bad.length) throw new Error(`${path.relative(OUT, file)}: a link inside the site still has ?s= in its URL: ${bad[0][0].slice(0, 160)}`);
}
// Cloudflare の静的アセットは .txt を charset なしの text/plain で返すので、_headers で utf-8 を明示する（_headers 自体は配信されない）
fs.writeFileSync(path.join(OUT, '_headers'), ['/llms.txt', '/llms-full.txt'].map(p => `${p}\n  Content-Type: text/plain; charset=utf-8\n`).join('') + `${mcPath('ja')}${MC_ICS}\n  Content-Type: text/calendar; charset=utf-8\n` + '/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n');

{ const max = SHARE_LOG.reduce((a, b) => (b.w > a.w ? b : a)); console.log(`share texts: ${SHARE_LOG.length} (X weighted max ${max.w}/${X_MAX}, ${SHARE_LOG.filter(x => x.cut).length} titles trimmed)`); }
// README.md のサービス表・団体一覧も同期する
require('./readme.js').updateReadme();
console.log(`built ${LANGS.length} pages + ${LANGS.length * live.length} service pages + ${LANGS.length} organization pages + ${LANGS.length} open-source pages (${OSSP.length} projects, ${OSSP.filter(p => p.dormant).length} dormant, ${OPEN_DATA.length} datasets), ${live.length} services shown (${SERVICES.length - live.length} hidden)`);
if (partMissing.size) console.warn(`WARNING: partial languages: missing strings, shown in English: ${[...partMissing].join(', ')}`);
