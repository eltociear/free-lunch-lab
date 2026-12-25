// 一部のページだけがある言語（ポルトガル語・韓国語など）。LANGS（全ページがある 7 言語）には入れない。
// ・ページは P.paths に書いたものだけ作る。sitemap・hreflang・言語メニューにも、そのページがある言語だけが出る
// ・ない行き先へのリンクは、build.js の partFix が英語のページに向け、「（英語）」の印を付ける
// ・文言が足りないときは英語で補い、ビルドの最後に「missing strings」と警告する（ビルドは止めない。週次の更新でここを直す必要はない）
// 言語を足すときは src/partial/{lang}.js を作り、下の PART に1行足す。フォントは fonts と css に書く
const { T } = require('../data.js');
const PART = { pt: require('./pt.js'), ko: require('./ko.js') };
const missing = new Set();
for (const [l, P] of Object.entries(PART)) {
  if (T[l]) throw new Error(`partial language ${l} is already a full language`);
  P.paths = new Set([`/${l}/ai/`, `/${l}/calc/ai-dividend/`, `/${l}/${P.page.path}/`]);
  P.home = `/${l}/ai/`;
  T[l] = new Proxy(P.T, { get(o, k) {
    if (typeof k === 'symbol' || k in o) return o[k];
    if (T.en[k] === undefined) return undefined;
    missing.add(`${l}.${String(k)}`);
    return T.en[k];
  } });
}
module.exports = { PART, PARTS: Object.keys(PART), partMissing: missing };
