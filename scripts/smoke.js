// デプロイのあとの確かめ: 主なページが 200 を返し、2つの給付金ガイドに src/data.js の更新日が出ているか（反映の遅れに備えて何度か試す）
const { SITE_URL, WRP, JB } = require('../src/data.js');
const guide = (id, day) => [`/guides/${id}/`, `/ja/guides/${id}/`].map(p => [p, `datetime="${day}"`]);
const checks = [['/', '</html>'], ['/ja/', '</html>'], ['/ar/', '</html>'], ['/services.json', '{'], ['/sitemap.xml', '<urlset'], ['/ja/money-calendar-2027/money-calendar-2027.ics', 'BEGIN:VCALENDAR'], ['/ja/juminzei-hikazei-2027/', '</html>'], ...guide(WRP.id, WRP.updated), ...guide(JB.id, JB.updated)];
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let left = checks;
  for (let i = 1; i <= 6 && left.length; i++) {
    if (i > 1) await wait(10000);
    const bad = [];
    for (const [p, text] of left) {
      let why = '';
      try { const r = await fetch(`${SITE_URL}${p}`, { redirect: 'manual', headers: { 'user-agent': 'free-lunch-lab-smoke-bot', 'cache-control': 'no-cache' } }); if (r.status !== 200) why = `HTTP ${r.status}`; else if (!(await r.text()).includes(text)) why = `does not contain ${text}`; } catch (e) { why = e.message; }
      if (why) { bad.push([p, text]); console.log(`try ${i}: ${p} ${why}`); } else console.log(`ok ${p}`);
    }
    left = bad;
  }
  if (left.length) { console.error(`smoke check failed: ${left.map(x => x[0]).join(', ')}`); process.exit(1); }
})();
