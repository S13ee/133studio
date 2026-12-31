// 문의 남기기, 내 문의 확인: 예시 화면. 저장이나 전송 없이 이 창에서만 동작함
{
  const $ = s => document.querySelector(s), ask = $('#ask'), mine = $('#mine'), form = $('#askForm');
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())]; };
  const posts = [{ num: '1228-1330', pw: '1234', date: '2026.12.28', kind: '의뢰', title: '전시 포스터 제작 의뢰', name: '예시 작성자', body: '3월에 여는 전시의 포스터를 부탁드리고 싶습니다. A2 크기이고, 일정과 견적이 궁금합니다.', re: '문의 감사합니다. 전시 기간과 장소, 필요한 수량을 알려 주시면 일정과 견적을 정리해 드리겠습니다.' }];
  let last = '';
  const open = d => { d.showModal(); d.querySelector('.pv').scrollTop = 0; };
  document.querySelectorAll('#ask,#mine,#noAgree').forEach(d => d.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === d && d !== ask)) d.close(); }));   // 쓰던 글이 날아가지 않게 문의 창은 바깥을 눌러도 닫지 않음
  addEventListener('hashchange', () => [ask, mine, $('#noAgree')].forEach(d => d.close()));

  $('#askGo').onclick = () => { $('#askWrite').hidden = false; $('#askDone').hidden = true; open(ask); };
  $('#qNo').onchange = () => { form.agree.value = ''; $('#qNo').checked = false; open($('#noAgree')); };
  form.onsubmit = e => {
    e.preventDefault(); const [y, m, d] = today();
    last = m + d + '-' + String(1000 + Math.floor(Math.random() * 9000));
    posts.push({ num: last, pw: $('#qPw').value, date: [y, m, d].join('.'), kind: form.kind.value, title: $('#qTitle').value, name: $('#qName').value, body: $('#qBody').value });
    form.reset(); $('#askNum').textContent = last; $('#askWrite').hidden = true; $('#askDone').hidden = false; ask.querySelector('.pv').scrollTop = 0;
  };

  const find = () => { $('#mineForm').reset(); $('#mErr').textContent = ''; $('#mNum').value = last; $('#mineForm').hidden = false; $('#mineView').hidden = true; };
  $('#mineGo').onclick = () => { find(); open(mine); };
  $('#askSee').onclick = () => { ask.close(); find(); open(mine); $('#mPw').focus(); };
  $('#mineBack').onclick = () => { last = ''; find(); };
  $('#mineForm').onsubmit = e => {
    e.preventDefault(); const n = $('#mNum').value.replace(/\D/g, ''), p = posts.find(p => p.num.replace('-', '') === n && p.pw === $('#mPw').value);
    if (!p) { $('#mErr').textContent = '접수번호나 비밀번호가 맞지 않습니다.'; return; }
    $('#mineInfo').replaceChildren(...[['종류', p.kind], ['날짜', p.date], ['제목', p.title], ['닉네임', p.name], ['내용', p.body]].flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
    $('#mineRe').textContent = p.re || '아직 답변 전입니다. 확인 후 답변드리겠습니다.';
    $('#mineForm').hidden = true; $('#mineView').hidden = false; mine.querySelector('.pv').scrollTop = 0;
  };
}
