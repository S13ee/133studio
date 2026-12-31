// 시안용 예시 통계. 실제 연결 때 이 파일은 지우고 저장된 방문 기록을 읽는다.
const at = (n, d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);
const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const DAYS = Array.from({ length: 400 }, (_, n) => { const d = at(n), wk = d.getDay() % 6 ? 1 : .6;   // 주말은 적게
  return { d, v: Math.round((5 + 17 * (1 - n / 400) + rnd(n) * 12) * wk) }; });

const REGION = [['서울', .43], ['경기', .21], ['부산', .09], ['대구', .06], ['인천', .05], ['그 밖의 국내', .08], ['해외', .05], ['알 수 없음', .03]];
// [이름, 방문자 1명당 본 횟수, 평균 머문 시간(초)]
const PAGE = [['첫 화면', .96, 14], ['Work 목록', .71, 31], ['보이는 것은 보이지 않는다 (Ver. 2)', .38, 58], ['About', .29, 36], ['Blurred Garden', .22, 27],
  ['In Layers Seeing What Stays', .19, 24], ['Website 목록', .17, 19], ['GWON Jaei Solo Exhibition', .13, 33], ['Contact', .12, 22], ['보이는 것은 보이지 않는다 (Ver. 1)', .11, 21], ['Vibe for Two', .07, 18], ['133 STUDIO Portfolio (Ver. 1)', .06, 16]];

function split(total, parts) {                     // 합이 정확히 total 이 되게 나눔
  const raw = parts.map(([k, p]) => [k, Math.floor(total * p), total * p % 1]);
  let left = total - raw.reduce((s, r) => s + r[1], 0);
  [...raw].sort((a, b) => b[2] - a[2]).forEach(r => { if (left-- > 0) r[1]++; });
  return raw.map(([k, n]) => [k, n]);
}
const sum = a => a.reduce((s, x) => s + x.v, 0);

// period: 7 | 30 | 'm'(최근 12개월)
export function loadStats(period) {
  const now = new Date(), month = (y, m) => sum(DAYS.filter(x => x.d.getFullYear() === y && x.d.getMonth() === m));
  const series = period === 'm'
    ? Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return { short: d.getMonth() + 1 + '월', long: `${d.getFullYear()}년 ${d.getMonth() + 1}월`, v: month(d.getFullYear(), d.getMonth()) }; })
    : DAYS.slice(0, period).reverse().map(({ d, v }) => ({ short: `${d.getMonth() + 1}/${d.getDate()}`, long: `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, v }));
  const total = sum(series), last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const pages = PAGE.map(([name, r, sec]) => ({ name, views: Math.round(total * r), sec }));
  return { today: DAYS[0].v, yesterday: DAYS[1].v, month: month(now.getFullYear(), now.getMonth()), lastMonth: month(last.getFullYear(), last.getMonth()),
    total, series, regions: split(total, REGION), pages, stay: Math.round(pages.reduce((s, p) => s + p.views * p.sec, 0) / total) };
}
