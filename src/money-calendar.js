// 2027年のお金のカレンダー（/ja/money-calendar-2027/、ja だけ）。中身は data/money-calendar-2027.json、ここは文と、予定表ファイル（.ics）の作り方
const D = require('../data/money-calendar-2027.json');
const WD = '日月火水木金土', day = iso => WD[new Date(iso + 'T00:00:00Z').getUTCDay()];
const STATUS = { decided: '決定', planned: '予定', reported: '報道のみ' }, KIND = { start: '始まる', end: '終わる', do: '手続き', pay: '入金' };
const TEXT = {
  short: '2027年のお金のカレンダー', eb: '給付金のまとめ',
  title: '2027年のお金のカレンダー：年金・児童手当・給付金・確定申告の日付',
  h1: '2027年のお金のカレンダー：いつ入る、何をいつまでに',
  desc: '2027年の年金と児童手当の支給月、確定申告（3月15日まで）、食料品の消費税1%（4月1日から）、公金受取口座の登録（5月31日まで）、就業者負担軽減支援金（秋以降の予定）を月ごとに。出典つき。スマホの予定表にも入れられます。',
  ansH: '忘れるとお金に響く日',
  ans: [['2027-03-15', '確定申告の期限。自営業や副業の収入がある人は、支援金を受け取るにも、確定申告か住民税の申告が必要です'], ['2027-04-01', '食料品の消費税が8%から1%に。手続きはいりません'], ['2027-05-31', '公金受取口座の登録期限。年末調整か申告も済ませておくと、支援金を申請なしで受け取れます']],
  icsBtn: '予定表アプリに入れる（{n}件）', icsN: '日付の決まった終日の予定だけを入れた .ics ファイルです（Google カレンダー、iPhone、Outlook などで開けます）。日付の決まっていないものは入れていません。あとで日付が変わっても、入れた予定は自動では変わりません。',
  monthsH: '月をえらぶ', legend: '札の意味：「決定」は法律や公的機関の公表で決まっているもの、「予定」は公的機関が予定として示したものです。',
  openH: '日付がまだないもの',
  open: ['就業者負担軽減支援金の最初の支給。公式サイトは「2027年秋以降」とだけ書いています。[faq]', '支援金の金額と年収の線を正式に決める政令。公式サイトは、基準額を「年明け以降」に示すとしています。[faq]', 'ガソリン補助の終わり。首相は「春先まで」据え置くとしましたが、終わる日は示していません。[kantei]', '全員に一律で配る給付金や、住民税非課税世帯への国の新しい給付金。2027年度予算案の「予算のポイント」には載っていません。[mof]'],
  cityN: '市区町村の給付は、期限がそれぞれ違うので、ここには入れていません。',
  noteH: 'このカレンダーについて', notes: ['日付と内容は、2027年1月2日にそれぞれの公式サイトで確かめました。申請の前に、公式ページで最新の情報を見てください。', '年金の支払日は、日本年金機構の決まり（偶数月の15日、土日・祝日なら直前の平日）から出した日付です。', '児童手当は支給する月だけが国の案内にあるので、日付は入れていません。'],
  related: ['jb', 'wrp', 'h27', 'hikazei', 'city'],
};
// 予定表ファイル: 終日の予定だけ（DTSTART/DTEND は VALUE=DATE、DTEND は翌日）。RFC 5545 のとおり CRLF、1行75オクテットで折り返す。中身が同じなら毎回同じファイルになる
const icsEsc = t => String(t).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
function fold(line) {
  const out = []; let cur = '', n = 0;
  for (const ch of line) { const b = Buffer.byteLength(ch); if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n ');
}
function ics(url) {
  const ymd = iso => iso.replace(/-/g, ''), next = iso => new Date(Date.parse(iso + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10), src = id => D.sources.find(s => s.id === id).url;
  const ev = D.events.filter(e => e.ics).flatMap(e => ['BEGIN:VEVENT', `UID:${e.date}-${e.kind}@free-lunch-lab`, `DTSTAMP:${ymd(D.updated)}T000000Z`, `DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(next(e.date))}`, `SUMMARY:${icsEsc(e.ics)}`, `DESCRIPTION:${icsEsc(`${e.text}\n出典: ${src(e.src[0])}\n${D.updated} に確認。最新の情報は公式ページで。`)}`, `URL:${url}`, 'TRANSP:TRANSPARENT', 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Free Lunch Lab//Money Calendar 2027//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEsc(TEXT.short)}`, ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
// 照合: 出典、状態、日付と文が合うか。年金の日は決まりから計算し直す
{
  const bad = [], ids = new Set(D.sources.map(s => s.id)), used = new Set(), iso = /^2027-\d\d-\d\d$/;
  for (const e of D.events) {
    const at = `${e.month}月 ${e.title}`;
    if (!STATUS[e.status] || !KIND[e.kind] || !e.text || !e.src.length || !e.checked || e.checked > D.updated) bad.push(`${at}: status, kind, text, src or checked`);
    for (const s of e.src) { used.add(s); if (!ids.has(s)) bad.push(`${at}: unknown source ${s}`); }
    if (!!e.date !== !!e.ics) bad.push(`${at}: date and ics go together`);
    if (e.date && (!iso.test(e.date) || e.status !== 'decided' || e.when !== `${+e.date.slice(5, 7)}月${+e.date.slice(8)}日` || +e.date.slice(5, 7) !== e.month)) bad.push(`${at}: date`);
    if (!e.date && /^\d+月\d+日/.test(e.when)) bad.push(`${at}: a day without date`);
    if (/^年金の支払い/.test(e.title)) { let t = Date.parse(`2027-${String(e.month).padStart(2, '0')}-15T00:00:00Z`); while ([0, 6].includes(new Date(t).getUTCDay())) t -= 864e5; if (new Date(t).toISOString().slice(0, 10) !== e.date) bad.push(`${at}: the 15th or the weekday before`); }
  }
  for (const t of TEXT.open) for (const m of t.matchAll(/\[(\w+)\]/g)) { used.add(m[1]); if (!ids.has(m[1])) bad.push(`open: unknown source ${m[1]}`); }
  for (const s of D.sources) if (!/^https:\/\//.test(s.url) || !s.label || !used.has(s.id)) bad.push(`source ${s.id}`);
  for (const [d] of TEXT.ans) if (!D.events.some(e => e.date === d)) bad.push(`answer ${d}`);
  if (new Set(D.events.filter(e => e.ics).map(e => e.date + e.kind)).size !== D.events.filter(e => e.ics).length) bad.push('duplicate UID');
  if (bad.length) throw new Error(`money-calendar-2027: ${bad.join('; ')}`);
}
module.exports = { D, TEXT, STATUS, KIND, day, ics };
