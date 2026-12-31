// 게시판: 문의에 답변하고 공지를 씀. 저장하면 바로 사이트에 보임 (작품·소개와 달리 한 건씩 저장)
export function makeBoard({ view, sb, esc, ask, toast, leaveOk }) {
  const $ = s => view.querySelector(s), day = t => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)).replace(/\. ?/g, '.').replace(/\.$/, '');
  const SAMPLE = { posts: [{ id: 1, created_at: '2026-12-12T03:00:00Z', kind: '의뢰', title: '전시 포스터 제작 의뢰', name: '예시 작성자', body: '3월에 여는 전시의 포스터를 부탁드리고 싶습니다.', contact: '', reply: '', replied_at: null }], notices: [{ id: 1, created_at: '2026-12-12T03:00:00Z', title: '문의 남기는 방법', body: '오른쪽 위의 글쓰기를 눌러 주세요.' }] };
  let posts = [], notices = [], tab = 'posts', ed = null, turn = 0;   // ed = { t:'posts'|'notices', id, v, was }
  const dirty = () => !!ed && JSON.stringify(ed.v) !== ed.was;
  const ok = async q => { const { data, error } = await q; if (error) throw error; return data; };
  const why = e => /JWT|permission|not_admin/.test(e?.message || '') ? '로그인이 풀렸습니다. 쓴 글을 복사해 두고 다시 로그인해 주세요.' : '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.';
  async function load() {
    if (!sb) { if (!posts.length && !notices.length) ({ posts, notices } = structuredClone(SAMPLE)); return; }
    [posts, notices] = await Promise.all([ok(sb.from('s133_posts').select('id,created_at,kind,title,name,body,contact,reply,replied_at').gt('created_at', new Date(Date.now() - 365 * 864e5).toISOString()).order('id', { ascending: false }).limit(500)), ok(sb.from('s133_notices').select('*').order('id', { ascending: false }))]);
  }
  const badge = () => { const n = posts.filter(p => !p.reply).length, b = document.querySelector('#bn'); b.textContent = n || ''; b.setAttribute('aria-label', n ? `답변 전 ${n}개` : ''); };
  const head = (h, btn = '') => `<div class="head"><h1>${h}</h1>${btn}</div>`;
  function list() {
    ed = null; const P = tab === 'posts', L = P ? posts : notices;
    view.innerHTML = head('게시판', P ? '' : '<button class="btn" data-b="new">공지 쓰기</button>') + `
      <div class="tabs">${[['posts', '문의', posts.length], ['notices', '공지사항', notices.length]].map(([k, t, n]) => `<button data-b="tab" data-k="${k}" aria-pressed="${k === tab}">${t}<small>${n}</small></button>`).join('')}</div>
      <ul class="blist">${L.map(x => `<li><button data-b="open" data-id="${x.id}">${P ? `<span>${x.id}</span><span>${esc(x.kind)}</span>` : ''}<b>${esc(x.title)}</b><span class="hint">${P ? esc(x.name) + ' · ' : ''}${day(x.created_at)}</span>${P ? `<span class="st${x.reply ? '' : ' no'}">${x.reply ? '답변 완료' : '답변 전'}</span>` : ''}</button></li>`).join('')}</ul>
      ${L.length ? '' : `<p style="padding:24px 0">${P ? '아직 문의가 없습니다.' : '아직 공지가 없습니다. 오른쪽 위의 공지 쓰기를 눌러 주세요.'}</p>`}
      <p class="hint" style="margin-top:16px">${P ? '사이트의 목록에는 종류, 날짜, 답변 여부만 보입니다. 문의는 작성 후 1년이 지나면 자동으로 삭제됩니다.' : '공지는 사이트 방문자 누구나 볼 수 있고, 문의보다 위에 보입니다.'}</p>`;
    badge();
  }
  function edit(id) {
    const P = tab === 'posts', x = (P ? posts : notices).find(x => x.id === id), v = P ? { reply: x.reply } : { title: x?.title || '', body: x?.body || '' };
    ed = { t: tab, id, v, was: JSON.stringify(v) };
    const fl = (k, label, tag, max, hint = '') => `<label class="f">${label}${hint && `<small>${hint}</small>`}${tag === 'input' ? `<input id="b-${k}" data-bf="${k}" maxlength="${max}" value="${esc(v[k])}">` : `<textarea id="b-${k}" data-bf="${k}" maxlength="${max}" rows="8">${esc(v[k])}</textarea>`}</label>`;
    view.innerHTML = head(P ? `${id}번 문의` : id ? '공지 수정' : '공지 쓰기') + `<div class="form bform">
      ${P ? `<dl>${[['종류', x.kind], ['날짜', day(x.created_at)], ['제목', x.title], ['닉네임', x.name], ['연락처', x.contact || '남기지 않음'], ['내용', x.body]].map(([k, t]) => `<dt>${k}</dt><dd>${esc(t)}</dd>`).join('')}</dl>${fl('reply', '답변', 'textarea', 5000, '저장하면 작성자가 비밀번호로 볼 수 있습니다. 작성자에게 알림은 가지 않습니다.')}`
        : fl('title', '제목', 'input', 80) + fl('body', '내용', 'textarea', 5000, '방문자 누구나 볼 수 있습니다.')}
      <p class="err" id="bErr" role="alert"></p>
      <div class="bar"><button class="btn" data-b="save">저장</button><button class="btn line" data-b="back">목록으로</button><span class="hint" id="bState"></span><span class="sp"></span>${id ? `<button class="link del" data-b="del">${P ? '문의 삭제' : '공지 삭제'}</button>` : ''}</div></div>`;
    view.scrollTop = 0;
  }
  async function save(b) {
    const E = ed, v = Object.fromEntries(Object.entries(E.v).map(([k, t]) => [k, t.trim()])), err = t => { if (ed === E) $('#bErr').textContent = t; };
    if (E.t === 'notices' && !(v.title && v.body)) return err('제목과 내용을 모두 적어 주세요.');
    if (!dirty()) return err('바뀐 내용이 없습니다.');
    b.disabled = true; b.textContent = '저장 중';
    try {
      const row = E.t === 'posts' ? { reply: v.reply, replied_at: v.reply ? new Date().toISOString() : null } : v, table = E.t === 'posts' ? 's133_posts' : 's133_notices';
      if (!sb) { const L = E.t === 'posts' ? posts : notices; if (E.id) Object.assign(L.find(x => x.id === E.id), row); else L.unshift({ id: Date.now(), created_at: new Date().toISOString(), ...row }); }
      else { const got = await ok(E.id ? sb.from(table).update(row).eq('id', E.id).select('id') : sb.from(table).insert(row).select('id')); if (!got.length) throw new Error('gone'); await load().catch(() => {}); }
      if (ed === E) list();
      toast(E.t === 'posts' ? (v.reply ? '답변을 저장했습니다.' : '답변을 지웠습니다.') : '공지를 저장했습니다. 사이트에 바로 보입니다.');
    } catch (e) { err(e.message === 'gone' ? '이미 삭제된 글이라 저장하지 못했습니다.' : why(e)); b.disabled = false; b.textContent = '저장'; }
  }
  async function del() {
    const E = ed, P = E.t === 'posts';
    if (!await ask(P ? `${E.id}번 문의와 답변을 삭제할까요? 되돌릴 수 없습니다.` : '이 공지를 삭제할까요? 되돌릴 수 없습니다.', '삭제')) return;
    try { if (sb) await ok(sb.from(P ? 's133_posts' : 's133_notices').delete().eq('id', E.id)); posts = P ? posts.filter(x => x.id !== E.id) : posts; notices = P ? notices : notices.filter(x => x.id !== E.id); list(); toast('삭제했습니다.'); }
    catch (e) { if (ed === E) $('#bErr').textContent = why(e).replace('저장', '삭제'); }
  }
  view.addEventListener('click', async e => {
    const b = e.target.closest('[data-b]'); if (!b) return; const D = b.dataset;
    if (D.b === 'tab') { tab = D.k; list(); } else if (D.b === 'open') edit(+D.id); else if (D.b === 'new') edit(0);
    else if (D.b === 'back') { if (await leaveOk()) list(); } else if (D.b === 'save') save(b); else if (D.b === 'del') del();
  });
  view.addEventListener('input', e => { const k = e.target.dataset.bf; if (!k || !ed) return; ed.v[k] = e.target.value; $('#bErr').textContent = ''; $('#bState').textContent = dirty() ? '저장하지 않은 내용이 있습니다.' : ''; });
  return {
    dirty, reset() { ed = null; turn++; },
    async draw() {
      const t = ++turn; view.innerHTML = head('게시판') + '<p>불러오는 중입니다.</p>';
      try { await load(); if (t === turn) list(); } catch { if (t === turn) view.innerHTML = head('게시판') + '<p>게시판을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.</p>'; }
    },
    count: () => load().then(badge).catch(() => {}),
  };
}
