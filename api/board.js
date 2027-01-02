// 문의 게시판: 글쓰기, 비밀글 열기, 자기 글 지우기. 사이트 → 이 서버 → Supabase
// 비밀번호는 알아볼 수 없게 바꿔서 보내고, IP 주소는 하루 횟수를 세는 데만 바꾼 값으로 씀
// 통계 열쇠 STATS_KEY 는 Vercel 환경 변수에만 둠. 공개 사이트(Production)와 확인용 화면(Preview) 양쪽에 있어야 하고, 바꾼 뒤에는 새로 배포해야 적용됨
// 새 글 메일 알림: Resend 열쇠 RESEND_API_KEY 와 받을 주소 NOTIFY_EMAIL 도 Vercel 환경 변수에만 둠. 없거나 발송이 실패해도 글은 그대로 등록됨
const { createHmac, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const SB = require('../config.js');
const mix = promisify(scrypt);
const hash = async pw => { const s = randomBytes(16).toString('hex'); return s + ':' + (await mix(pw, s, 32)).toString('hex'); };
const same = async (pw, saved) => { const [s, h] = saved.split(':'); return timingSafeEqual(await mix(pw, s, 32), Buffer.from(h, 'hex')); };

// 메일에는 글 번호와 관리자 화면 링크만 담음(제목·내용·닉네임·연락처는 넣지 않음). 결과는 'sent' 또는 실패 이유
const notify = async id => {
  const key = (process.env.RESEND_API_KEY || '').match(/re_\w+/)?.[0], to = (process.env.NOTIFY_EMAIL || '').match(/[^\s"'<>]+@[^\s"'<>]+/)?.[0];
  if (!key || !to) return key ? 'no_email' : 'no_key';
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ from: '133studio 알림 <onboarding@resend.dev>', to: [to], subject: `새 문의가 올라왔습니다 (${id}번)`, text: `133studio 게시판에 새 문의가 올라왔습니다.\n\n글 번호: ${id}번\n관리자 화면: https://www.133studio.co.kr/admin/#board\n` }) });
    if (r.ok) return 'sent';
    console.error('notify', r.status);              // 오류 문장에는 메일 주소가 들어 있을 수 있어 번호만 남김
    return String(r.status);
  } catch (e) { console.error('notify', e.name); return 'net'; }
};

module.exports = async (req, res) => {
  const H = req.headers, KEY = (process.env.STATS_KEY || '').match(/[0-9a-f]{64}/)?.[0];   // 열쇠는 64글자. 붙여 넣을 때 섞인 빈칸·따옴표는 뺌
  const end = (code, o) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(o)); };
  if (req.method !== 'POST') return end(405, { error: 'method' });
  if (!/^https:\/\/(www\.)?133studio\.co\.kr$/.test(H.origin || '') && H.origin !== 'https://' + H.host) return end(403, { error: 'origin' });   // 우리 사이트에서 온 것만
  if (!KEY || !SB.key) return end(503, { error: process.env.STATS_KEY ? 'form' : 'setup' });
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return end(400, { error: 'input' }); }
  const text = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
  if (!b || typeof b !== 'object' || typeof b.pw !== 'string' || b.pw.length < 4 || b.pw.length > 100) return end(400, { error: 'input' });
  const ip = H['x-real-ip'] || String(H['x-forwarded-for'] || '').split(',')[0], p_device = createHmac('sha256', KEY).update('board|' + ip).digest('hex');
  const rpc = async (name, args) => {
    const r = await fetch(SB.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: SB.key, 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ p_key: KEY, p_device, ...args }) });
    const o = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(o?.message || 'supabase'), { status: r.status, code: o?.code });
    return o;
  };
  try {
    if (b.do === 'write') {
      if (!['의뢰', '문의'].includes(b.kind) || !text(b.title, 1, 80) || !text(b.name, 1, 10) || !text(b.body, 1, 3000) || !text(b.contact ?? '', 0, 80) || b.agree !== true) return end(400, { error: 'input' });
      if (b.site || !(b.took > 2500)) return end(400, { error: 'spam' });          // 숨은 칸을 채웠거나 사람이 쓰기엔 너무 빠를 때
      const id = await rpc('s133_board_write', { p_kind: b.kind, p_title: b.title.trim(), p_name: b.name.trim(), p_pw: await hash(b.pw), p_body: b.body.trim(), p_contact: (b.contact || '').trim() }), mail = await notify(id);
      return end(200, process.env.VERCEL_ENV === 'preview' ? { id, mail } : { id });   // 메일 결과는 확인용 화면에만 알려 줌
    }
    if (!['read', 'remove'].includes(b.do) || !Number.isSafeInteger(b.id) || b.id < 1) return end(400, { error: 'input' });
    const o = await rpc('s133_board_open', { p_id: b.id });
    if (!o || !await same(b.pw, o.pw)) return end(403, { error: 'wrong' });
    if (b.do === 'read') return end(200, o.post);
    return end(200, { ok: await rpc('s133_board_remove', { p_id: b.id, p_pw: o.pw }) });
  } catch (e) {
    if (e.message === 'limit') return end(429, { error: 'limit' });
    console.error('board', e.status, e.code, e.message);
    if (e.message === 'bad_key') return end(502, { error: 'key' });              // Vercel 의 STATS_KEY 와 Supabase 의 값이 다름
    end(502, e.status ? { error: 'db', code: String(e.code || e.status).slice(0, 12) } : { error: 'net' });
  }
};
