// 市の給付金のページ（/ja/city/ と /ja/city/{slug}/、ja だけ）の文と、締め切りの判定。中身は data/city-benefits.json（市の公式サイトだけを出典にする）。
// 判定はビルドとブラウザの両方で同じ関数を使う（日本時間）。JavaScript が無いときも、期限の日付は文で読める。
const CLIENT = `function cbToday(){return new Date(Date.now()+324e5).toISOString().slice(0,10)}function cbState(from,until,closed,d){return (closed&&closed<=d)||(until&&until<d)?'ended':from&&from>d?'soon':'open'}`;
const { cbState } = new Function(`${CLIENT};return{cbState}`)();
// 終わったものは「終わったもの」へ移し、受付中・受付前・残り日数を出す。一覧では、過ぎた期限の行を消す
const BOOT = `var d=cbToday(),L={open:'受付中',soon:'受付前',ended:'終了'},E=document.getElementById('cbEnded'),n=0;
[].forEach.call(document.querySelectorAll('.cb-i'),function(x){var a=x.dataset,s=cbState(a.from,a.until,a.closed,d),c=x.querySelector('.cb-s');c.textContent=a.use&&s==='open'?'利用できる期間':L[s];c.className='cb-s '+s;if(s==='open'&&a.until){var k=Math.round((Date.parse(a.until)-Date.parse(d))/864e5);if(k<=30)c.textContent+=k?'・あと'+k+'日':'・今日まで'}if(s==='ended'&&E&&!E.contains(x))E.appendChild(x);if(s!=='ended')n++});
if(E)E.parentNode.hidden=!E.children.length;
[].forEach.call(document.querySelectorAll('.cb-n li[data-until]'),function(x){if(x.dataset.until<d)x.remove()});
[].forEach.call(document.querySelectorAll('.cb-n'),function(u){[].slice.call(u.children,3).forEach(function(x){x.hidden=true})});`;
const TEXT = {
  short: '市の給付金', eb: '政令指定都市の給付金・補助',
  h1: '市の給付金・補助：20の政令指定都市で、いま申請できるもの',
  desc: '札幌から熊本まで、20の政令指定都市の給付金・補助を、市の公式サイトだけで確認してまとめました。金額、対象、申請の期限、問い合わせ先と、確認した日を載せています。',
  intro: '国の給付金のほかに、市が独自に行う給付や補助があります。市の公式サイトで確認できたものだけを載せました。すべての制度ではありません。',
  scamH: '申請の前に',
  scam: ['内容と期限は変わります。申請の前に、必ず市の公式ページか窓口で確認してください。', '市の職員が、ATMの操作や手数料の振り込みを求めることはありません。あやしい電話やメールは、警察相談専用電話 #9110 か消費者ホットライン 188 へ。', 'このサイトは市とは関係がなく、申請は受け付けていません。'],
  city: '市の制度', cityN: '国の交付金を使うものも含みます。', nat: '国の制度（市が窓口）', natN: 'ほかの市区町村にもある制度です。', ended: '終わったもの',
  f: { amount: '金額', who: '対象', when: '期限', how: '申請', contact: '問い合わせ', src: '出典', checked: '確認した日' },
  srcL: '市の公式ページ', until: '期限', nextL: '近い期限', more: '{city}の一覧を見る', tel: '市の総合窓口', site: '公式サイト',
  howH: '調べ方と更新', how: ['出典は、それぞれの市の公式サイトだけです。金額と期限は、公式ページをもう一度取り直して照合しました。', '市の制度のうち、個人が申請できる給付・補助を中心に選びました。事業者だけの補助金、貸付、減免の多くは載せていません。', '期限を過ぎたものは、日本時間で自動的に「終わったもの」へ移ります。予算が終わって早く締め切られることもあります。'],
  otherH: 'ほかの市',
  findH: '20の市のほかに住んでいる人：自分の市区町村の給付の探し方',
  find: ['市区町村の公式サイトの検索欄に「物価高騰 給付金」「重点支援地方交付金」「生活応援」などと入れます。見つかったページの年度と申請期限を、先に見てください。', '広報紙の最新号を見ます。多くは公式サイトでも読めます。', '見つからないときは、役所の代表電話か窓口で「いま申請できる給付金や補助はありますか。うちは〇〇（子育て中、非課税世帯など）です」と聞きます。'], guide: '国の給付金はいつ・いくら？ 2026〜2027年の一覧', noCity: 'ページを作れなかった市',
};
module.exports = { CLIENT, BOOT, cbState, TEXT };
