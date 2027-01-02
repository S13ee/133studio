// 문의 게시판: 목록은 Supabase 에서 바로 읽고(비밀글의 제목·내용은 오지 않음), 쓰기·읽기·지우기는 api/board.js 로
{
  const $ = s => document.querySelector(s), SB = globalThis.S133, ask = $('#ask'), post = $('#post'), no = $('#noAgree'), form = $('#askForm'), PAGE = 20;
  let data = { notices: [], posts: [] }, shown = PAGE, cur = null, pw = '', opened = 0, busy = false;
  const el = (tag, text, cls) => { const x = document.createElement(tag); x.textContent = text; if (cls) x.className = cls; return x; };
  const open = d => { d.showModal(); d.querySelector('.pv').scrollTop = 0; };
  const WHY = { setup: '게시판 설정이 아직 끝나지 않아 연결할 수 없습니다. 메일로 문의해 주세요.', limit: '오늘 할 수 있는 횟수를 넘었습니다. 내일 다시 하시거나 메일로 문의해 주세요.', wrong: '비밀번호가 맞지 않습니다.', spam: '등록하지 못했습니다. 잠시 뒤 다시 눌러 주세요. 계속 안 되면 메일로 문의해 주세요.', input: '빈칸이나 너무 긴 칸이 없는지 확인해 주세요.' };
  const call = async o => {
    let r, j; try { r = await fetch('/api/board/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }); j = await r.json(); } catch {}
    if (r?.ok && j) return j;
    const why = { form: '열쇠 모양이 다름', key: '열쇠 불일치', db: '저장소 오류 ' + (j?.code || ''), net: '저장소 연결 실패', origin: '주소 확인 실패' }[j?.error] || (r ? '서버 응답 ' + r.status : '인터넷 연결');   // 원인을 찾기 위한 구분. 열쇠나 글 내용은 담지 않음
    throw new Error(WHY[j?.error] || '연결하지 못했습니다. 잠시 뒤 다시 해 주세요. 계속 안 되면 메일로 문의해 주세요. (' + why.trim() + ')');
  };
  const run = async (btn, say, f) => {              // 두 번 눌리지 않게, 실패하면 이유를 보여 줌
    if (busy) return; busy = true; btn.disabled = true; say.textContent = '';
    try { await f(); } catch (e) { say.textContent = e.message; } finally { busy = false; btn.disabled = false; }
  };

  /* 목록 */
  const row = (cells, cls, f) => { const li = el('li', '', cls), b = el('button', ''); b.setAttribute('aria-haspopup', 'dialog'); b.append(...cells); b.onclick = f; li.append(b); return li; };
  const draw = () => {
    const { notices, posts } = data, none = !notices.length && !posts.length;
    $('#bNone').hidden = !none; $('#bNone').textContent = '아직 등록된 글이 없습니다.'; $('#bList').hidden = none; $('#bMore').hidden = posts.length <= shown;
    $('#bList').replaceChildren(
      ...notices.map(n => row([el('span', '공지', 'k'), el('span', n.title, 't'), el('span', n.date, 'd')], 'notice', () => notice(n))),
      ...posts.slice(0, shown).map(p => row([el('span', p.id, 'n'), el('span', p.kind), el('span', '비밀글입니다', 't'), el('span', p.date, 'd'), el('span', p.done ? '답변 완료' : '답변 전', p.done ? 's y' : 's')], '', () => locked(p.id))));
  };
  const load = async () => {
    try {
      const r = await fetch(SB.url + '/rest/v1/rpc/s133_board', { headers: { apikey: SB.key }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0;
      data = await r.json(); draw();
    } catch { if (!data.notices.length && !data.posts.length) { $('#bNone').hidden = false; $('#bNone').textContent = '게시판을 불러오지 못했습니다. 잠시 뒤 다시 열어 주시거나 메일로 문의해 주세요.'; } }
  };
  $('#bMore').onclick = () => { shown += PAGE; draw(); };
  const enter = () => { [ask, post, no].forEach(d => d.close()); if (location.hash === '#board') load(); };
  addEventListener('hashchange', enter); enter();
  [ask, post, no].forEach(d => d.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === d && d !== ask)) d.close(); }));   // 쓰던 글이 날아가지 않게 글쓰기 창은 바깥을 눌러도 닫지 않음
  post.addEventListener('close', () => { pw = ''; cur = null; $('#postInfo').replaceChildren(); $('#postRe').textContent = ''; });

  /* 글쓰기 */
  $('#askGo').onclick = () => { $('#askWrite').hidden = false; $('#askDone').hidden = true; $('#askErr').textContent = ''; opened ||= Date.now(); open(ask); };
  $('#qNo').onchange = () => { $('#qNo').checked = false; open(no); };
  form.onsubmit = e => {
    e.preventDefault();
    run($('#askBtn'), $('#askErr'), async () => {
      const { id, mail } = await call({ do: 'write', kind: form.kind.value, title: $('#qTitle').value, name: $('#qName').value, pw: $('#qPw').value, body: $('#qBody').value, contact: $('#qTel').value, agree: form.agree.value === 'yes', site: $('#qSite').value, took: Date.now() - opened });
      form.reset(); opened = 0; $('#askNum').textContent = id + '번'; $('#askMail').hidden = !mail; $('#askMail').textContent = mail === 'sent' ? '확인용: 알림 메일을 보냈습니다.' : `확인용: 알림 메일을 보내지 못했습니다. (${{ no_key: 'RESEND_API_KEY 없음', no_email: 'NOTIFY_EMAIL 없음', net: '메일 서비스 연결 실패', 401: '열쇠가 맞지 않음', 403: '열쇠 또는 받는 주소가 Resend 가입 메일과 다름', 429: '메일 발송 한도 초과' }[mail] || '메일 서비스 응답 ' + mail})`; $('#askWrite').hidden = true; $('#askDone').hidden = false; ask.querySelector('.pv').scrollTop = 0; load();
    });
  };

  /* 읽기 */
  const show = (title, form, view, note) => { $('#postT').textContent = title; $('#postForm').hidden = !form; $('#postView').hidden = !view; $('#postNote').hidden = !note; };
  const notice = n => { show(n.title, 0, 0, 1); $('#noteDate').textContent = n.date; $('#noteBody').textContent = n.body; open(post); };
  const locked = id => { cur = id; $('#postForm').reset(); $('#mErr').textContent = ''; show(id + '번 비밀글', 1, 0, 0); open(post); $('#mPw').focus(); };
  $('#postForm').onsubmit = e => {
    e.preventDefault(); const id = cur, tried = $('#mPw').value;
    run($('#mBtn'), $('#mErr'), async () => {
      const p = await call({ do: 'read', id, pw: tried }); if (cur !== id) return;
      pw = tried; show(p.title, 0, 1, 0); $('#delErr').textContent = ''; $('#delBtn').textContent = '글 삭제'; post.querySelector('.pv').scrollTop = 0;
      $('#postInfo').replaceChildren(...[['종류', p.kind], ['날짜', p.date], ['닉네임', p.name], ['내용', p.body]].flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
      $('#postRe').textContent = p.reply || '아직 답변 전입니다. 확인 후 답변드리겠습니다.';
    });
  };
  $('#delBtn').onclick = () => {                    // 한 번 더 눌러야 지움
    const b = $('#delBtn'); if (b.textContent === '글 삭제') { b.textContent = '한 번 더 누르면 글과 답변이 삭제됩니다'; return; }
    run(b, $('#delErr'), async () => { await call({ do: 'remove', id: cur, pw }); post.close(); load(); });
  };
}
