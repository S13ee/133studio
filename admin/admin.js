// 133studio 관리자. config.js 의 key 가 비어 있으면 시안 모드(바꾼 내용은 이 화면 안에서만 남음)
import { loadStats } from './sample.js';
import { makeBoard } from './board.js';
import { shape, fromDay, koreaToday } from './stats.js';
const SB = globalThis.S133, DEMO = !SB?.key, sb = DEMO ? null : globalThis.supabase.createClient(SB.url, SB.key);
const $ = s => document.querySelector(s), BASE = document.documentElement.dataset.base;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const view = $('#view');

/* ---------- 내용: 사이트의 content.json 을 읽어 고치기 쉬운 모양으로 ---------- */
const C = await fetch(BASE + 'content.json').then(r => r.json());
const pic = s => /^(https?|blob):/.test(s) ? s : BASE + s;   // 저장된 주소 → 이 화면에서 여는 주소
const YEAR = '2026';                               // 연도 칸이 생기기 전에 저장한 작품의 연도
const toItem = (r, cat) => ({ id: r.img, cat, title: r.title, year: r.year || YEAR, category: r.category || (cat === 'web' ? 'Website' : 'Poster'), client: r.client || '', summary: r.summary || '',
  scope: r.scope || (cat === 'web' ? '기획, UI 디자인, 개발, 배포' : ''), url: r.url || '', ar: r.ar || 1.6, bg: r.bg || '', dark: !!r.dark, fictional: !!r.fictional, show: true,
  img: `works/${r.img}.jpg`, thumb: `works/${r.img}_t.jpg`, more: (r.more || []).map(([name, ar, w, src]) => ({ name, ar, wide: !!w, src })) });
let works = [...C.design.map(r => toItem(r, 'design')), ...C.web.map(r => toItem(r, 'web'))];
let about = { text: C.about.text.map(t => t.body), info: C.about.info.map(p => [...p]) };
let contact = { info: [['Email', C.contact.email], ['의뢰 안내', C.contact.note]] };
// 사이트가 읽는 모양(content.json)으로
const blobs = {};                                  // 새로 올린 이미지: 주소 → 파일
const toSite = w => ({ img: w.id, src: w.img, thumb: w.thumb, title: w.title, year: w.year, category: w.category, client: w.client, summary: w.summary, scope: w.scope, url: w.url || undefined, ar: w.ar, bg: w.bg, dark: w.dark, fictional: w.fictional, more: w.more.map(m => [m.name, m.ar, m.wide ? 'w' : '', m.src]) });
const siteContent = () => ({ about: { text: about.text.map(body => ({ body })), info: about.info }, contact, design: works.filter(w => w.show && w.cat === 'design').map(toSite), web: works.filter(w => w.show && w.cat === 'web').map(toSite) });
const FRAMED = parent !== self;

/* ---------- 저장하고 불러오기 (Supabase) ---------- */
let seen = null, chain = Promise.resolve();        // seen = 내가 마지막으로 본 저장 시각. 다른 기기에서 먼저 저장했으면 막음
const BUCKET = 's133-files';
async function load() {
  const { data, error } = await sb.from('s133_content').select('data,updated_at').eq('key', 'admin').maybeSingle();
  if (error) throw error;
  if (data) { ({ works, about, contact } = data.data); works = works.map(w => ({ ...w, year: w.year || YEAR })); seen = data.updated_at; }
}
async function push() {                            // 새 이미지를 올리고, 관리자용과 공개용 내용을 함께 저장
  if (DEMO) { if (FRAMED) parent.postMessage({ content: siteContent(), blobs }, '*'); return; }
  const up = async s => {
    if (!blobs[s]) return s;
    const name = crypto.randomUUID() + '.jpg', { error } = await sb.storage.from(BUCKET).upload(name, blobs[s], { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    return sb.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
  };
  const done = {}, once = async s => done[s] ??= await up(s);
  for (const w of works) { delete w.imgInfo; w.img = await once(w.img); w.thumb = await once(w.thumb); for (const m of w.more) m.src = await once(m.src); }
  const { data, error } = await sb.rpc('s133_save', { p_admin: { works, about, contact }, p_public: siteContent(), p_seen: seen });
  if (error) throw error;
  seen = data;
}
const publish = () => { const p = chain.then(push); chain = p.catch(() => {}); return p; };   // 차례대로 하나씩
const why = e => { const m = String(e?.message || e); return m.includes('stale') ? '다른 창이나 기기에서 먼저 저장한 내용이 있습니다. 덮어쓰지 않도록 저장을 멈췄습니다. 고친 글을 복사해 두고 새로고침해 주세요.'
  : m.includes('not_admin') || m.includes('JWT') ? '로그인이 풀렸습니다. 고친 글을 복사해 두고 다시 로그인해 주세요.' : '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'; };
async function tidy() {                            // 어디에도 쓰지 않는 이미지 정리 (하루 지난 것만)
  const used = JSON.stringify(works), { data } = await sb.storage.from(BUCKET).list('', { limit: 1000 });
  const old = (data || []).filter(f => f.id && Date.now() - new Date(f.created_at) > 864e5 && !used.includes(f.name)).map(f => f.name);
  if (old.length) await sb.storage.from(BUCKET).remove(old);
}
const copy = o => JSON.parse(JSON.stringify(o));

/* ---------- 알림과 확인 창 ---------- */
let toastT;
function toast(text, undo, ms) {
  const t = $('#toast'); t.textContent = text; clearTimeout(toastT);
  if (undo) { const b = document.createElement('button'); b.textContent = '되돌리기'; b.onclick = () => { undo(); t.classList.remove('on'); }; t.append(b); }
  t.classList.add('on'); toastT = setTimeout(() => t.classList.remove('on'), ms || (undo ? 7000 : 3000));
}
function ask(text, yes, no = '취소') {
  $('#dlgText').textContent = text; $('#dlgYes').textContent = yes; $('#dlgNo').textContent = no;
  const d = $('#dlg'); d.showModal();
  return new Promise(res => { const end = v => { d.onclose = null; if (d.open) d.close(); res(v); };
    $('#dlgYes').onclick = () => end(true); $('#dlgNo').onclick = () => end(false); d.onclose = () => { if (!d.open) end(false); }; });
}

/* ---------- 이미지: 올리면 웹용 크기로 자동 축소 (긴 변 1800px, 1MB 이하 JPG) ---------- */
const mb = n => n < 1e5 ? Math.max(1, Math.round(n / 1e3)) + 'KB' : (n / 1e6).toFixed(1) + 'MB';
async function shrink(f) {
  let bm; try { bm = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new Error(`'${f.name}' 파일을 열 수 없습니다. JPG나 PNG로 바꿔서 올려 주세요.`); }
  const k = Math.min(1, 1800 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
  const jpg = async (cv, q = .88) => { let b; do { b = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); q -= .1; } while (b.size > 1e6 && q > .4); const u = URL.createObjectURL(b); blobs[u] = b; return [u, b]; };
  const [src, b] = await jpg(c), s = Math.min(1, 960 / Math.max(c.width, c.height)), c2 = document.createElement('canvas');
  c2.width = Math.round(c.width * s); c2.height = Math.round(c.height * s); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height);
  const [thumb] = await jpg(c2, .82);              // 목록용 작은 이미지
  const t = document.createElement('canvas').getContext('2d'); t.drawImage(c, 0, 0, 1, 1); const [r, g, l] = t.getImageData(0, 0, 1, 1).data;   // 사진이 뜨기 전 바탕색
  return { src, thumb, ar: +(c.width / c.height).toFixed(4), bg: `rgb(${r},${g},${l})`, dark: r + g + l < 330, info: `${mb(f.size)} → ${mb(b.size)}` };
}

/* ---------- 작품 목록 ---------- */
let cat = 'design';
const inCat = () => works.filter(w => w.cat === cat);
const thumb = w => w.thumb ? `<img class="th" src="${esc(pic(w.thumb))}" alt="">` : '<span class="th none">없음</span>';
function drawWorks() {
  const n = c => works.filter(w => w.cat === c).length, L = inCat();
  view.innerHTML = `<div class="head"><h1>작품</h1><button class="btn" data-act="new">작품 추가</button></div>
    <div class="tabs">${[['design', 'Design'], ['web', 'Website']].map(([k, t]) => `<button data-cat="${k}" aria-pressed="${k === cat}">${t}<small>${n(k)}</small></button>`).join('')}</div>
    <ul class="list">${L.map((w, i) => `<li draggable="true" data-id="${w.id}" class="${w.show ? '' : 'off'}">
      <span class="ord"><button class="ic" data-act="up" aria-label="${esc(w.title)} 위로" ${i ? '' : 'disabled'}>↑</button><button class="ic" data-act="down" aria-label="${esc(w.title)} 아래로" ${i < L.length - 1 ? '' : 'disabled'}>↓</button></span>
      ${thumb(w)}<div class="nm"><b>${esc(w.title)}</b><span class="hint">${esc(w.year)} · ${esc(w.category)}${w.fictional ? ' · 가상 프로젝트' : ''}</span></div>
      <button class="sw" role="switch" data-act="show" aria-checked="${w.show}" aria-label="${esc(w.title)} 사이트에 공개"><i></i>${w.show ? '공개' : '숨김'}</button>
      <button class="btn line go" data-act="edit">수정</button></li>`).join('')}</ul>
    ${L.length ? '' : '<p style="padding:24px 0">아직 작품이 없습니다. 오른쪽 위의 작품 추가를 눌러 주세요.</p>'}
    <p class="hint" style="margin-top:16px">위에 있는 작품이 사이트에서 먼저 보입니다. 화살표를 누르거나 줄을 끌어서 순서를 바꿀 수 있습니다.</p>`;
}
const redraw = () => { if (page() === 'works' && !ed) drawWorks(); };
async function commit(next, msg, back) {           // 목록에서 바로 저장. 실패하면 저장된 상태로 되돌림
  const before = works; works = next; redraw();
  try { await publish(); toast(msg, back ? null : () => commit(before, '되돌렸습니다.', true)); }
  catch (e) { works = before; try { await load(); } catch {} redraw(); toast(why(e), null, 9000); }
}
function place(id, to) {                           // 같은 분류 안에서 to 번째로
  const L = inCat(), i = L.findIndex(w => w.id === id); if (to < 0 || to >= L.length || to === i) return;
  L.splice(to, 0, L.splice(i, 1)[0]);
  commit(cat === 'design' ? [...L, ...works.filter(w => w.cat !== cat)] : [...works.filter(w => w.cat !== cat), ...L], '순서를 바꿨습니다.');
}

/* ---------- 고치기 (작품·소개·연락처 공통: ed.v 를 고치다가 저장할 때 반영) ---------- */
let ed = null;                                     // { kind, v, was, isNew }
const start = (kind, v, isNew) => { ed = { kind, v: copy(v), was: JSON.stringify(v), isNew }; drawEdit(); view.scrollTop = 0; };
const dirty = () => board.dirty() || (ed && JSON.stringify(ed.v) !== ed.was);
const fld = (k, label, o = {}) => `<label class="f">${label}${o.hint ? `<small>${o.hint}</small>` : ''}${o.area ? `<textarea id="f-${k}" data-f="${k}">${esc(ed.v[k])}</textarea>` : `<input id="f-${k}" data-f="${k}" value="${esc(ed.v[k])}" ${o.attr || ''}>`}</label>`;
const saveBar = (extra = '') => `<p class="err" id="err" role="alert"></p><div class="bar"><button class="btn" data-act="save">저장</button><button class="btn line" data-act="cancel">취소</button><span class="hint" id="state"></span><span class="sp"></span>${extra}</div>`;
// 칸마다 붙는 ↑ ↓ ✕ (k = 'text' 문단 | 'info' 항목 줄)
const tools = (k, i, name) => { const n = ed.v[k].length; return `<span class="tools"><button class="ic" data-move="${k},${i},-1" aria-label="${esc(name)} 위로" ${i ? '' : 'disabled'}>↑</button><button class="ic" data-move="${k},${i},1" aria-label="${esc(name)} 아래로" ${i < n - 1 ? '' : 'disabled'}>↓</button><button class="ic" data-drop1="${k},${i}" aria-label="${esc(name)} 지우기" ${n > 1 ? '' : 'disabled'}>✕</button></span>`; };
const pairs = (a, b) => ed.v.info.map(([k, x], i) => `<div class="pair"><label class="f">항목<textarea class="one" rows="1" id="ik-${i}" data-i="${i},0" placeholder="${a}">${esc(k)}</textarea></label><label class="f">내용<textarea class="one" rows="1" id="iv-${i}" data-i="${i},1" placeholder="${b}">${esc(x)}</textarea></label>${tools('info', i, k || `${i + 1}번째 칸`)}</div>`).join('') + '<div><button class="btn line" data-add="info">칸 추가</button></div>';
const DRAW = {
  work() {
    const v = ed.v, web = v.cat === 'web';
    return `<div class="head"><h1>${ed.isNew ? '작품 추가' : '작품 수정'}</h1></div><div class="edit"><div class="form">
      <div class="tabs" aria-label="분류">${[['design', 'Design'], ['web', 'Website']].map(([k, t]) => `<button data-setcat="${k}" aria-pressed="${k === v.cat}">${t}</button>`).join('')}</div>
      <label class="pick" data-drop="cover">${v.img ? `<img src="${esc(pic(v.img))}" alt="대표 이미지">` : ''}<span><b>${v.img ? '대표 이미지 바꾸기' : '대표 이미지 고르기'}</b>누르거나 사진을 여기로 끌어 오세요. 큰 사진은 웹용 크기로 자동으로 줄입니다.${v.imgInfo ? `<br>줄인 크기: ${v.imgInfo}` : ''}</span><input type="file" id="f-cover" accept="image/*" data-up="cover"></label>
      ${fld('title', '제목')}
      ${fld('summary', '설명', { area: 1 })}
      <div class="two">${fld('year', '연도', { hint: '작품을 만든 해', attr: 'inputmode="numeric" maxlength="4"' })}${fld('category', '종류', { hint: '예: Poster · Exhibition' })}</div>
      ${fld('client', '의뢰인', { hint: '사이트에는 Client로 표시' })}
      ${fld('scope', '맡은 일', { hint: '사이트에는 Scope로 표시' })}
      ${web ? fld('url', '웹사이트 주소', { hint: '사이트에서 Visit를 누르면 열리는 곳', attr: 'inputmode="url" placeholder="https://"' }) : ''}
      <label class="chk"><input type="checkbox" id="f-fictional" data-f="fictional" ${v.fictional ? 'checked' : ''}>가상 프로젝트로 표시</label>
      <section><h2 style="margin-bottom:12px">추가 이미지</h2>
        <ul class="more">${v.more.map((m, i) => `<li><img src="${esc(pic(m.src))}" alt=""><div><input id="m-${i}" data-m="${i}" value="${esc(m.name)}" aria-label="${i + 1}번 이미지 이름" placeholder="이미지 이름"><label class="chk" style="font-size:14px"><input type="checkbox" id="mw-${i}" data-mw="${i}" ${m.wide ? 'checked' : ''}>한 줄 전체로 넓게</label></div>
          <span class="row" style="gap:0"><button class="ic" data-mv="${i},-1" aria-label="위로" ${i ? '' : 'disabled'}>↑</button><button class="ic" data-mv="${i},1" aria-label="아래로" ${i < v.more.length - 1 ? '' : 'disabled'}>↓</button><button class="ic" data-mdel="${i}" aria-label="이미지 빼기">✕</button></span></li>`).join('')}</ul>
        <label class="pick add" data-drop="more" style="margin-top:14px"><b>이미지 추가</b>여러 장을 한 번에 고를 수 있습니다.<input type="file" id="f-more" accept="image/*" multiple data-up="more"></label></section>
      <label class="chk"><input type="checkbox" id="f-show" data-f="show" ${v.show ? 'checked' : ''}>사이트에 공개</label>
      ${saveBar(ed.isNew ? '' : '<button class="link del" data-act="del">작품 삭제</button>')}</div>
      <aside class="pv"><h2>사이트에서 보이는 모습</h2><div class="site" id="pv"></div></aside></div>`;
  },
  about() {
    const T = ed.v.text;
    return `<div class="head"><h1>소개</h1></div><div class="edit"><div class="form">
      ${T.map((t, i) => `<div class="para"><label class="f">${i + 1}번째 문단${i ? '' : '<small>사이트에서 조금 굵게 보입니다</small>'}<textarea id="t-${i}" data-t="${i}">${esc(t)}</textarea></label>${tools('text', i, `${i + 1}번째 문단`)}</div>`).join('')}
      <div><button class="btn line" data-add="text">문단 추가</button></div>
      <h2>정보</h2>${pairs('예: 분야', '예: 전시·공간 디자인')}
      ${saveBar()}</div><aside class="pv"><h2>사이트에서 보이는 모습</h2><div class="site abt" id="pv"></div></aside></div>`;
  },
  contact() {
    return `<div class="head"><h1>연락처</h1></div><div class="edit"><div class="form">${pairs('예: Instagram', '예: @아이디')}${saveBar()}</div>
      <aside class="pv"><h2>사이트에서 보이는 모습</h2><div class="site" id="pv"></div></aside></div>`;
  }
};
const dl = rows => `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
const PV = {
  work: v => `${v.img ? `<img src="${esc(pic(v.img))}" alt="">` : '<div class="none">대표 이미지</div>'}<h3>${esc(v.title || '제목')}</h3><p class="meta">${esc(v.year)} · ${esc(v.category)}${v.fictional ? ' · 가상 프로젝트' : ''}</p><p class="sum">${esc(v.summary)}</p>${dl([['Client', v.client], ['Scope', v.scope], ...(v.cat === 'web' && v.url ? [['Site', 'Visit ↗']] : [])])}${v.more.length ? `<div class="mini">${v.more.map(m => `<img class="${m.wide ? 'w' : ''}" src="${esc(pic(m.src))}" alt="${esc(m.name)}">`).join('')}</div>` : ''}`,
  about: v => v.text.map(t => `<p>${esc(t)}</p>`).join('') + dl(v.info),
  contact: v => dl(v.info)
};
function drawEdit() { const y = view.scrollTop; view.innerHTML = DRAW[ed.kind](); view.scrollTop = y; preview(); }
function preview() { $('#pv').innerHTML = PV[ed.kind](ed.v); $('#state').textContent = dirty() ? '저장하지 않은 내용이 있습니다.' : ''; }
const fail = (msg, sel) => { $('#err').textContent = msg; $(sel)?.focus(); };
async function save() {
  if (ed.busy) return;
  const v = ed.v, E = ed, old = { works, about, contact };
  if (ed.kind === 'work') {
    if (!v.title.trim()) return fail('제목을 적어 주세요.', '#f-title');
    v.year = v.year.trim(); if (!/^(19|20)\d\d$/.test(v.year)) return fail('연도는 숫자 네 자리로 적어 주세요. 예: 2027', '#f-year');
    if (v.show && !v.img) return fail('공개하려면 대표 이미지가 필요합니다. 이미지를 고르거나 공개 표시를 꺼 주세요.', '#f-cover');
    if (v.cat === 'web' && v.url && !/^(https?:\/\/|\/)/.test(v.url)) return fail('웹사이트 주소는 https:// 로 시작해야 합니다.', '#f-url');
    works = ed.isNew ? [copy(v), ...works] : works.map(w => w.id === v.id ? copy(v) : w);
  } else {
    v.info = v.info.map(p => p.map(x => x.trim())).filter(p => p[0] || p[1]);      // 둘 다 빈 칸은 저장하지 않음
    if (v.text) v.text = v.text.map(t => t.trim()).filter(Boolean);
    if (v.text && !v.text.length) { v.text = ['']; drawEdit(); return fail('소개 글을 한 문단 이상 적어 주세요.', '#t-0'); }
    if (!v.info.length) v.info = [['', '']];
    const h = v.info.findIndex(p => !p[0] || !p[1]); drawEdit();
    if (h >= 0) return fail('항목 이름과 내용을 모두 적어 주세요.', v.info[h][0] ? `#iv-${h}` : `#ik-${h}`);
    const m = v.info.findIndex(p => /^(e-?mail|이메일|메일)$/i.test(p[0]) && !/^\S+@\S+\.\S+$/.test(p[1])); if (m >= 0) return fail('메일 주소를 확인해 주세요.', `#iv-${m}`);
    if (ed.kind === 'about') about = copy(v); else contact = copy(v);
  }
  const btn = view.querySelector('[data-act=save]'); btn.disabled = E.busy = true; btn.textContent = '저장 중'; $('#err').textContent = '';
  try { await publish(); }
  catch (e) { ({ works, about, contact } = old); E.busy = false; btn.disabled = false; btn.textContent = '저장'; if (ed === E) fail(why(e)); else toast(why(e), null, 9000); return; }
  if (ed === E) { if (E.kind === 'work') { cat = v.cat; ed = null; drawWorks(); view.scrollTop = 0; } else start(E.kind, E.kind === 'about' ? about : contact); }
  toast(!DEMO ? '저장했습니다. 사이트에 바로 보입니다.' : FRAMED ? '저장했습니다. 사이트 보기를 누르면 바뀐 모습이 보입니다.' : '저장했습니다. (시안이라 실제 사이트는 그대로입니다)');
}
const leaveOk = async () => !dirty() || ask('저장하지 않은 내용이 있습니다. 저장하지 않고 나갈까요?', '나가기', '계속 고치기');
const board = makeBoard({ view, sb, esc, ask, toast, leaveOk });
async function upload(kind, files) {
  files = [...files]; if (!files.length || !ed) return; const E = ed; $('#err').textContent = '';
  let bad = '';
  for (const f of kind === 'cover' ? files.slice(0, 1) : files) try {
    const { src, thumb, info, ar, bg, dark } = await shrink(f);
    if (kind === 'cover') Object.assign(E.v, { img: src, thumb, imgInfo: info, ar, bg, dark }); else E.v.more.push({ name: '', wide: false, ar, src });
  } catch (e) { bad = e.message; }
  if (ed === E) { drawEdit(); if (bad) fail(bad); }
}

/* ---------- 방문자 통계 ---------- */
let period = 30, lastW = 0, nowS = null;
const getStats = async () => { if (DEMO) return loadStats(period); const p = period, { data, error } = await sb.rpc('s133_stats', { p_from: fromDay(p, koreaToday()) }); if (error) throw error; return shape(data, p, id => works.find(w => w.id === id)?.title); };
const mmss = s => s >= 60 ? `${Math.floor(s / 60)}<small>분</small> ${s % 60}<small>초</small>` : `${s}<small>초</small>`;
const plain = s => mmss(s).replace(/<[^>]+>/g, ''), num = n => n.toLocaleString('ko-KR');
async function drawStats() {
  const want = period; view.setAttribute('aria-busy', 'true');
  if (!$('#ch')) view.innerHTML = '<div class="head"><h1>방문자 통계</h1></div><p>불러오는 중입니다.</p>';
  let S; try { S = await getStats(); } catch { if (here === 'stats' && period === want) view.innerHTML = '<div class="head"><h1>방문자 통계</h1></div><p>통계를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.</p>'; return; } finally { view.removeAttribute('aria-busy'); }
  if (here !== 'stats' || period !== want) return;
  nowS = S; const NONE = '<tr><td colspan="3">아직 기록이 없습니다.</td></tr>', unit = period === 'm' ? '달' : '날', name = period === 'm' ? '최근 12개월' : `최근 ${period}일`;
  const rows = (L, max) => !L.length ? NONE : L.map(([k, n, x]) => `<tr><td>${esc(k)}<span class="b" style="width:${n / max * 100}%"></span></td><td class="n">${num(n)}</td>${x ? `<td class="n">${x}</td>` : ''}</tr>`).join('');
  const P = [...S.pages].sort((a, b) => b.views - a.views);
  view.innerHTML = `<div class="head"><div><h1>방문자 통계</h1>${DEMO ? '<p class="hint" style="margin-top:8px">화면을 보여 드리기 위한 예시 숫자입니다.</p>' : ''}</div></div>
    <div class="tabs" aria-label="기간" style="margin-bottom:10px">${[[7, '최근 7일'], [30, '최근 30일'], ['m', '월별']].map(([k, t]) => `<button data-period="${k}" aria-pressed="${k === period}">${t}</button>`).join('')}</div>
    <div class="tiles"><div>오늘<b>${num(S.today)}<small>명</small></b><span class="hint">어제 ${num(S.yesterday)}명</span></div><div>이번 달<b>${num(S.month)}<small>명</small></b><span class="hint">지난달 ${num(S.lastMonth)}명</span></div><div>머문 시간<b>${mmss(S.stay)}</b><span class="hint">${name} 평균</span></div></div>
    <section class="sec chart"><h2>${name} 방문자 ${num(S.total)}명</h2><svg id="ch" role="group" aria-label="${name} 방문자 막대그래프"></svg>
      <details><summary>숫자로 보기</summary><table><thead><tr><th>${unit === '달' ? '달' : '날짜'}</th><th class="n">방문자</th></tr></thead><tbody>${[...S.series].reverse().map(d => `<tr><td>${d.long}</td><td class="n">${num(d.v)}</td></tr>`).join('')}</tbody></table></details></section>
    <div class="half"><section class="sec"><h2>방문 지역</h2><table><thead><tr><th>지역</th><th class="n">방문자</th></tr></thead><tbody>${rows(S.regions, Math.max(...S.regions.map(r => r[1])))}</tbody></table></section>
      <section class="sec"><h2>본 페이지와 작품</h2><table><thead><tr><th>이름</th><th class="n">본 횟수</th><th class="n">머문 시간</th></tr></thead><tbody>${rows(P.map(p => [p.name, p.views, plain(p.sec)]), Math.max(1, P[0]?.views))}</tbody></table></section></div>
    <h2 style="margin-bottom:12px">숫자를 세는 기준</h2><ul class="notes"><li>같은 기기로 하루에 여러 번 와도 한 명으로 셉니다.</li><li>한 달 방문자는 하루 방문자를 더한 숫자입니다. 다른 날 다시 온 사람은 또 세어집니다.</li><li>지역은 인터넷 접속 위치로 추정해서 실제와 다를 수 있습니다.</li><li>관리자로 로그인한 적이 있는 기기의 방문은 세지 않습니다.</li></ul>`;
  chart(S.series);
}
function chart(D) {
  const svg = $('#ch'); if (!svg) return; const W = lastW = svg.clientWidth, H = 240, L = 40, B = 26, T = 22, pw = W - L, ph = H - B - T;
  const m = Math.max(...D.map(d => d.v), 1), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(s => m / s <= 4) || Math.ceil(m / 4), top = Math.ceil(m / step) * step;
  const y = v => T + ph - v / top * ph, bw = pw / D.length, w = Math.min(24, Math.max(3, bw - Math.max(2, bw * .3))), hi = D.findIndex(d => d.v === m), every = Math.ceil(D.length / Math.max(2, Math.floor(pw / 56)));
  let h = ''; for (let v = 0; v <= top; v += step) h += `<line class="g" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
  D.forEach((d, i) => { const x = L + bw * i + (bw - w) / 2, hh = ph * d.v / top, r = Math.min(4, w / 2, hh), Y = y(d.v), base = T + ph;
    h += `<g tabindex="0" role="img" aria-label="${d.long} ${d.v}명" data-tip="${i}"><rect x="${L + bw * i}" y="${T}" width="${bw}" height="${ph}" fill="transparent"/>${d.v ? `<path class="c" d="M${x} ${base}V${Y + r}Q${x} ${Y} ${x + r} ${Y}H${x + w - r}Q${x + w} ${Y} ${x + w} ${Y + r}V${base}Z"/>` : ''}</g>`;
    if ((D.length - 1 - i) % every === 0) h += `<text x="${Math.min(L + bw * (i + .5), W - 20)}" y="${H - 6}" text-anchor="middle">${d.short}</text>`;
    if (i === hi) h += `<text class="top" x="${Math.min(L + bw * (i + .5), W - 18)}" y="${Y - 7}" text-anchor="middle">${num(d.v)}명</text>`; });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = h;
  const tip = $('#tip'), on = e => { const g = e.target.closest('[data-tip]'); if (!g) return tip.classList.remove('on'); const d = D[g.dataset.tip], b = g.getBoundingClientRect();
    tip.innerHTML = `<b>${num(d.v)}명</b>${d.long}`; tip.classList.add('on'); tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, b.left + b.width / 2 - tip.offsetWidth / 2))}px,${Math.max(8, b.top - tip.offsetHeight - 4)}px)`; };
  svg.onpointermove = svg.onpointerdown = on; svg.onfocusin = on; svg.onpointerleave = svg.onfocusout = () => tip.classList.remove('on');
}
const ro = new ResizeObserver(() => { const s = $('#ch'); if (s?.clientWidth && s.clientWidth !== lastW && nowS) chart(nowS.series); }); ro.observe(view);

/* ---------- 누르기와 입력 ---------- */
view.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const D = b.dataset, id = b.closest('li')?.dataset.id;
  if (D.cat) { cat = D.cat; return drawWorks(); }
  if (D.period) { period = D.period === 'm' ? 'm' : +D.period; return drawStats(); }
  if (D.setcat) { ed.v.cat = D.setcat; if (['Poster', 'Website', ''].includes(ed.v.category)) ed.v.category = D.setcat === 'web' ? 'Website' : 'Poster'; return drawEdit(); }
  if (D.mv) { const [i, d] = D.mv.split(',').map(Number), M = ed.v.more; [M[i], M[i + d]] = [M[i + d], M[i]]; return drawEdit(); }
  if (D.mdel) { ed.v.more.splice(+D.mdel, 1); return drawEdit(); }
  if (D.add) { const L = ed.v[D.add]; L.push(D.add === 'text' ? '' : ['', '']); drawEdit(); return $(`#${D.add === 'text' ? 't' : 'ik'}-${L.length - 1}`).focus(); }
  if (D.move) { const [k, i, d] = D.move.split(','), L = ed.v[k], a = +i, z = a + +d; [L[a], L[z]] = [L[z], L[a]]; drawEdit(); return view.querySelector(`[data-move="${k},${z},${d}"]:enabled`)?.focus(); }
  if (D.drop1) { const [k, i] = D.drop1.split(','), E = ed, L = E.v[k], x = L.splice(+i, 1)[0]; drawEdit(); return x.length && x.join?.('') !== '' ? toast('칸을 지웠습니다.', () => { if (ed === E) { L.splice(+i, 0, x); drawEdit(); } }) : null; }
  switch (D.act) {
    case 'new': return start('work', { id: 'n' + Date.now(), cat, title: '', year: String(koreaToday().getFullYear()), category: cat === 'web' ? 'Website' : 'Poster', client: '', summary: '', scope: '', url: '', fictional: false, show: true, img: '', thumb: '', more: [] }, true);
    case 'edit': return start('work', works.find(w => w.id === id));
    case 'up': case 'down': { const act = D.act; place(id, inCat().findIndex(w => w.id === id) + (act === 'up' ? -1 : 1)); return view.querySelector(`[data-id="${id}"] [data-act=${act}]:enabled`)?.focus(); }
    case 'show': { const w = works.find(w => w.id === id); if (!w.show && !w.img) return toast('공개하려면 대표 이미지가 필요합니다.'); return commit(works.map(x => x === w ? { ...w, show: !w.show } : x), w.show ? '사이트에서 숨겼습니다.' : '사이트에 공개했습니다.'); }
    case 'save': return save();
    case 'cancel': if (!await leaveOk()) return; if (ed.kind === 'work') { ed = null; drawWorks(); } else start(ed.kind, ed.kind === 'about' ? about : contact); return;
    case 'del': { const v = ed.v; if (!await ask(`'${v.title || '제목 없는 작품'}'을 삭제할까요? 잠시 안 보이게만 하려면 삭제 대신 숨김을 쓰시면 됩니다.`, '삭제')) return; ed = null; return commit(works.filter(w => w.id !== v.id), '작품을 삭제했습니다.'); }
  }
});
view.addEventListener('input', e => { const t = e.target, D = t.dataset; if (!ed || D.up) return; const val = t.type === 'checkbox' ? t.checked : t.value;
  if (D.f) ed.v[D.f] = val; else if (D.m) ed.v.more[D.m].name = val; else if (D.mw) ed.v.more[D.mw].wide = val; else if (D.t) ed.v.text[D.t] = val; else if (D.i) { const [i, k] = D.i.split(','); ed.v.info[i][k] = val; }
  $('#err').textContent = ''; preview(); });
view.addEventListener('change', e => { const k = e.target.dataset.up; if (k) upload(k, e.target.files); });

// 끌어서 놓기: 파일은 이미지 칸에, 작품 줄은 순서 바꾸기
let dragId = null;
const mark = el => { view.querySelectorAll('.over').forEach(x => x.classList.remove('over')); el?.classList.add('over'); };
view.addEventListener('dragstart', e => { const li = e.target.closest?.('li[draggable]'); if (!li) return; dragId = li.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); li.classList.add('drag'); });
view.addEventListener('dragover', e => { e.preventDefault(); mark(dragId ? e.target.closest('li[draggable]') : e.target.closest('[data-drop]')); });
view.addEventListener('drop', e => { e.preventDefault(); mark(); const z = e.target.closest('[data-drop]'), li = e.target.closest('li[draggable]');
  if (dragId && li) { const to = inCat().findIndex(w => w.id === li.dataset.id); place(dragId, to); } else if (z && !dragId) upload(z.dataset.drop, e.dataTransfer.files); });
view.addEventListener('dragend', () => { dragId = null; mark(); view.querySelectorAll('.drag').forEach(x => x.classList.remove('drag')); });

/* ---------- 화면 이동 ---------- */
const PAGES = ['works', 'about', 'contact', 'board', 'stats'], page = () => PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'works';
let here = '';
function route() {
  if ($('#app').hidden) return;
  here = page(); ed = null; board.reset(); $('#tip').classList.remove('on'); $('#toast').classList.remove('on');
  document.querySelectorAll('#nav a').forEach(a => a.hash === '#' + here ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  ({ works: drawWorks, about: () => start('about', about), contact: () => start('contact', contact), board: board.draw, stats: drawStats })[here]();
  view.scrollTop = 0;
}
$('#nav').addEventListener('click', async e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); if (!await leaveOk()) return; if (location.hash === a.hash) route(); else location.hash = a.hash; });
addEventListener('hashchange', async () => { if (page() === here && !ed) return; if (dirty()) { const to = location.hash; history.replaceState(null, '', '#' + here); if (!await leaveOk()) return; ed = null; board.reset(); history.replaceState(null, '', to); } route(); });
addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
// 사이트로: 보고 있던 화면에 맞는 곳으로 (작품 → 작품 목록, 소개 → About)
document.querySelectorAll('.toSite').forEach(a => a.addEventListener('click', async e => { const h = $('#app').hidden ? '' : { works: cat === 'web' ? 'website' : 'work', about: 'about', contact: 'contact', board: 'board', stats: '' }[here];
  e.preventDefault(); if (!await leaveOk()) return; if (ed || board.dirty()) route();
  if (FRAMED) parent.postMessage({ go: 'site', hash: h }, '*'); else location.href = BASE + (h && '#' + h); }));
if (DEMO) { document.querySelectorAll('.demoOnly').forEach(x => { x.hidden = FRAMED && x.matches('.demo'); }); $('#lgEmail').type = 'text'; $('#lgEmail').value = '예시 계정'; $('#lgPw').value = '--------'; $('#lgEmail').readOnly = $('#lgPw').readOnly = true; }
const enter = on => { $('#login').hidden = on; $('#app').hidden = !on; if (on) { route(); view.focus(); } };
// 로그인: 계정이 맞아도 관리자로 지정된 계정이 아니면 들어올 수 없음 (저장하는 쪽에서도 같은 확인을 함)
async function admit() {
  const { data, error } = await sb.rpc('s133_is_admin'); if (error) throw error;
  if (!data) { await sb.auth.signOut({ scope: 'local' }); return false; }
  await load(); try { localStorage.setItem('s133-admin', '1'); } catch {}
  enter(true); if (here !== 'board') board.count(); tidy().catch(() => {}); return true;
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); if (DEMO) return enter(true);
  const b = $('#lgBtn'), say = t => { $('#lgErr').textContent = t; }; say(''); b.disabled = true;
  try {
    const { error } = await sb.auth.signInWithPassword({ email: $('#lgEmail').value.trim(), password: $('#lgPw').value });
    if (error) say(error.code === 'invalid_credentials' || error.status === 400 ? '이메일이나 비밀번호가 맞지 않습니다.' : error.status === 429 ? '여러 번 시도해 잠시 막혔습니다. 몇 분 뒤에 다시 해 주세요.' : '로그인하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    else { $('#lgPw').value = ''; if (!await admit()) say('이 계정은 관리자로 지정되어 있지 않습니다.'); }
  } catch { say('저장된 내용을 불러오지 못했습니다. 잠시 뒤 다시 해 주세요.'); }
  b.disabled = false;
});
if (!DEMO) sb.auth.getSession().then(({ data }) => data.session && admit()).catch(() => {});
$('#logout').addEventListener('click', async () => { if (!await leaveOk()) return; ed = null; board.reset(); if (!DEMO) await sb.auth.signOut({ scope: 'local' }); enter(false); });
