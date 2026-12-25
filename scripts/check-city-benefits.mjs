// 市の給付金（data/city-benefits.json）を、市の公式ページともう一度照合する。週1回の点検用（読むだけ。ファイルは書き換えない）
//   node scripts/check-city-benefits.mjs [市のslug ...]
// 項目ごとに公式ページを取り直し、must の語句（期限・金額・電話番号）が本文にあるかを見る。無い・開けない項目だけを人が見て、直すか checked を更新する。
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync(new URL('../data/city-benefits.json', import.meta.url), 'utf8'));
const pick = process.argv.slice(2);
const norm = s => s.normalize('NFKC').replace(/[〜～~]/g, '~').replace(/[‐‑‒–—―−ー－]/g, '-').replace(/[「」【】\s]/g, '');
const text = h => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '')
  .replace(/&#x([\da-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, x) => String.fromCodePoint(+x)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const jst = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
let bad = 0, n = 0;
for (const c of data.cities.filter(c => !pick.length || pick.includes(c.slug))) for (const it of c.items) {
  n++;
  let page = '', err = '';
  for (let i = 0; i < 2 && !page; i++) {
    try { const r = await fetch(it.url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) }); if (!r.ok) err = `HTTP ${r.status}`; else page = norm(text(await r.text())); } catch (e) { err = e.name; }
  }
  const miss = page ? it.must.filter(m => !page.includes(norm(m))) : [];
  const ended = it.closed || (it.until && it.until < jst);
  if (!page || miss.length) { bad++; console.log(`CHECK ${c.slug}/${it.id}${ended ? ' (ended)' : ''}: ${page ? `not on the page: ${miss.join(' | ')}` : `could not open (${err})`}\n      ${it.url}`); }
  await new Promise(r => setTimeout(r, 700));
}
console.log(`${n - bad} of ${n} items still match the city's page (${jst}, Japan time)`);
process.exitCode = bad ? 1 : 0;
