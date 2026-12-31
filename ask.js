// 문의 게시판: 예시 화면. 저장이나 전송 없이 이 창에서만 동작함
{
  const $ = s => document.querySelector(s), ask = $('#ask'), post = $('#post'), no = $('#noAgree'), form = $('#askForm');
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())].join('.'); };
  const S = (kind, date, title, body, re) => ({ kind, date, title, body, re, name: '예시 작성자', pw: '1234' });
  const SAMPLE = [
    S('의뢰', '2026.12.12', '전시 포스터 제작 의뢰', '3월에 여는 전시의 포스터를 부탁드리고 싶습니다. A2 크기이고, 일정과 견적이 궁금합니다.', '문의 감사합니다. 전시 기간과 장소, 필요한 수량을 알려 주시면 일정과 견적을 정리해 드리겠습니다.'),
    S('문의', '2026.12.18', '작업 기간 문의', '리플렛 작업은 보통 얼마나 걸리나요?', '쪽수와 자료 준비 상태에 따라 달라집니다. 분량을 알려 주시면 예상 일정을 말씀드리겠습니다.'),
    S('의뢰', '2026.12.23', '전시 공간 디자인 의뢰', '작은 갤러리의 전시 구성을 상담받고 싶습니다.', '공간 도면과 전시 날짜를 알려 주시면 검토 후 답변드리겠습니다.'),
    S('문의', '2026.12.28', '도록 편집 문의', '도록 편집만 따로 맡길 수 있는지 궁금합니다.'),
    S('의뢰', '2026.12.30', '행사 현수막 의뢰', '행사 현수막 두 장이 필요합니다. 가능한 날짜를 알려 주세요.')];
  let posts = [...SAMPLE], cur;
  const el = (tag, text, cls) => { const x = document.createElement(tag); x.textContent = text; if (cls) x.className = cls; return x; };
  const open = d => { d.showModal(); d.querySelector('.pv').scrollTop = 0; };
  const draw = () => {
    $('#bNone').hidden = posts.length > 0; $('#bList').hidden = !posts.length;
    $('#bList').replaceChildren(...posts.map((p, i) => { const li = el('li', ''), b = el('button', ''); b.setAttribute('aria-haspopup', 'dialog');
      b.append(el('span', i + 1, 'n'), el('span', p.kind), el('span', '비밀글입니다', 't'), el('span', p.date, 'd'), el('span', p.re ? '답변 완료' : '답변 전', p.re ? 's y' : 's'));
      b.onclick = () => read(p, i + 1); li.append(b); return li; }).reverse());   // 새 글이 위로
  };
  const demo = many => { posts = many ? [...SAMPLE] : []; $('#demoMany').setAttribute('aria-pressed', many); $('#demoNone').setAttribute('aria-pressed', !many); draw(); };
  $('#demoMany').onclick = () => demo(true); $('#demoNone').onclick = () => demo(false);

  [ask, post, no].forEach(d => d.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === d && d !== ask)) d.close(); }));   // 쓰던 글이 날아가지 않게 글쓰기 창은 바깥을 눌러도 닫지 않음
  addEventListener('hashchange', () => [ask, post, no].forEach(d => d.close()));

  $('#askGo').onclick = () => { $('#askWrite').hidden = false; $('#askDone').hidden = true; open(ask); };
  $('#qNo').onchange = () => { $('#qNo').checked = false; open(no); };
  form.onsubmit = e => {
    e.preventDefault();
    posts.push({ pw: $('#qPw').value, date: today(), kind: form.kind.value, title: $('#qTitle').value, name: $('#qName').value, body: $('#qBody').value }); draw();
    form.reset(); $('#askNum').textContent = posts.length + '번'; $('#askWrite').hidden = true; $('#askDone').hidden = false; ask.querySelector('.pv').scrollTop = 0;
  };

  const read = (p, n) => { cur = p; $('#postForm').reset(); $('#mErr').textContent = ''; $('#postT').textContent = n + '번 비밀글'; $('#postForm').hidden = false; $('#postView').hidden = true; open(post); $('#mPw').focus(); };
  $('#postForm').onsubmit = e => {
    e.preventDefault(); if (cur.pw !== $('#mPw').value) { $('#mErr').textContent = '비밀번호가 맞지 않습니다.'; return; }
    $('#postT').textContent = cur.title;
    $('#postInfo').replaceChildren(...[['종류', cur.kind], ['날짜', cur.date], ['닉네임', cur.name], ['내용', cur.body]].flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
    $('#postRe').textContent = cur.re || '아직 답변 전입니다. 확인 후 답변드리겠습니다.';
    $('#postForm').hidden = true; $('#postView').hidden = false; post.querySelector('.pv').scrollTop = 0;
  };
  draw();
}
