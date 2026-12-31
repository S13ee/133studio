// 저장된 방문 기록을 통계 화면이 쓰는 모양으로
const KR = { 11: '서울', 26: '부산', 27: '대구', 28: '인천', 29: '광주', 30: '대전', 31: '울산', 41: '경기', 42: '강원', 51: '강원', 43: '충북', 44: '충남', 45: '전북', 52: '전북', 46: '전남', 47: '경북', 48: '경남', 49: '제주', 50: '세종' };
const PAGE = { home: '첫 화면', work: 'Work 목록', website: 'Website 목록', about: 'About', contact: 'Contact', inquiry: 'Inquiry' };
const land = c => { try { return new Intl.DisplayNames('ko', { type: 'region' }).of(c) || c; } catch { return c; } };
const pad = n => String(n).padStart(2, '0'), key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// period: 7 | 30 | 'm'(최근 12개월). now = 한국 날짜
export const fromDay = (period, now) => key(period === 'm' ? new Date(now.getFullYear(), now.getMonth() - 11, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - period + 1));
export const koreaToday = () => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()).split('-').map(Number); return new Date(y, m - 1, d); };
export function shape(raw, period, titleOf) {
  const [Y, M, D] = raw.today.split('-').map(Number), now = new Date(Y, M - 1, D), ago = n => new Date(Y, M - 1, D - n), of = d => raw.days[key(d)] || 0;
  const month = back => { const p = key(new Date(Y, M - 1 - back, 1)).slice(0, 7); return Object.entries(raw.days).reduce((s, [k, n]) => s + (k.startsWith(p) ? n : 0), 0); };
  const series = period === 'm'
    ? Array.from({ length: 12 }, (_, i) => { const d = new Date(Y, M - 12 + i, 1); return { short: d.getMonth() + 1 + '월', long: `${d.getFullYear()}년 ${d.getMonth() + 1}월`, v: month(11 - i) }; })
    : Array.from({ length: period }, (_, i) => { const d = ago(period - 1 - i); return { short: `${d.getMonth() + 1}/${d.getDate()}`, long: `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`, v: of(d) }; });
  const total = series.reduce((s, x) => s + x.v, 0), R = new Map();
  for (const r of raw.regions) { const k = r.country === 'KR' ? KR[r.region] || '국내 (지역 모름)' : r.country ? land(r.country) : '알 수 없음'; R.set(k, (R.get(k) || 0) + r.n); }
  const all = [...R].sort((a, b) => b[1] - a[1]), rest = all.slice(10).reduce((s, r) => s + r[1], 0);
  const pages = raw.pages.map(p => ({ name: PAGE[p.page] || titleOf(p.page.slice(5)) || '지운 작품', views: p.views, sec: Math.round(p.secs / Math.max(1, p.views)) }));
  return { today: of(now), yesterday: of(ago(1)), month: month(0), lastMonth: month(1), total, series, pages, regions: [...all.slice(0, 10), ...(rest ? [['그 밖', rest]] : [])], stay: Math.round(raw.pages.reduce((s, p) => s + p.secs, 0) / Math.max(1, total)) };
}
