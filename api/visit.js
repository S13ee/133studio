// 방문 기록 받기: 사이트 → 이 서버 → Supabase. 접속 지역은 Vercel 이 알려 주는 값(나라, 시·도)만 씀
// IP 주소는 저장하지 않음: 열쇠로 바꾼 값만 보내고, Supabase 에서 매일 바뀌는 값으로 한 번 더 바꿈
const { createHmac } = require('node:crypto');
const SB = require('../config.js');
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|kakaotalk-scrap|yeti|headless|lighthouse|monitor|curl|python|axios/i;

module.exports = async (req, res) => {
  const end = code => { res.statusCode = code; res.end(); }, H = req.headers, STATS_KEY = (process.env.STATS_KEY || '').match(/[0-9a-f]{64}/)?.[0];
  if (req.method !== 'POST') return end(405);
  if (!/^https:\/\/(www\.)?133studio\.co\.kr$/.test(H.origin || '') || BOT.test(H['user-agent'] || 'bot')) return end(204);
  if (!STATS_KEY || !SB.key) return end(503);                        // 설정이 빠졌을 때
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return end(400); }
  if (!b || typeof b.p !== 'string' || !/^[a-z0-9-]{1,45}$/.test(b.p)) return end(400);
  const ip = H['x-real-ip'] || String(H['x-forwarded-for'] || '').split(',')[0];
  const p_visitor = createHmac('sha256', STATS_KEY).update(ip + '|' + H['user-agent']).digest('hex');
  try {
    const r = await fetch(SB.url + '/rest/v1/rpc/s133_track', { method: 'POST', headers: { apikey: SB.key, 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ p_key: STATS_KEY, p_visitor, p_country: H['x-vercel-ip-country'] || '', p_region: H['x-vercel-ip-country-region'] || '', p_page: b.p, p_view: b.v === 1, p_secs: Math.round(Number(b.s)) || 0 }) });
    if (!r.ok) { console.error('visit', r.status, (await r.text()).slice(0, 200)); return end(502); }
  } catch (e) { console.error('visit', e.message); return end(502); }
  end(204);
};
