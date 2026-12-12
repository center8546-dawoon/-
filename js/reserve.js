/* 상담 예약: 지점 고르기 → 이름·연락처 → 완료. 저장은 Netlify Forms(접수 시 이메일 알림) */
(function () {
  'use strict';
  const S = window.Store;
  const $ = (sel) => document.querySelector(sel);

  function describe(data, q) {
    const phone = data.phones.find((p) => p.id === q.get('phone'));
    if (!phone) return '';
    const c = data.carriers.find((x) => x.id === q.get('carrier'));
    const t = S.TYPES.find((x) => x.id === q.get('type'));
    const plan = c && ((data.plans || {})[c.id] || []).find((p) => p.id === q.get('plan'));
    const addIds = (q.get('addons') || '').split(',').filter(Boolean);
    const adds = c ? ((data.addons || {})[c.id] || []).filter((a) => addIds.indexOf(a.id) > -1) : [];
    return [
      phone.name,
      c && c.name,
      t && t.name,
      q.get('contract') === 'select' ? '선택약정' : '공시지원금',
      plan && plan.name,
      adds.length ? '부가: ' + adds.map((a) => a.name).join(', ') : ''
    ].filter(Boolean).join(' / ');
  }

  function setStep(n) {
    document.querySelectorAll('.step-panel').forEach((p) => { p.hidden = Number(p.dataset.step) !== n; });
    document.querySelectorAll('.steps li').forEach((li, i) => {
      li.classList.toggle('done', i + 1 < n);
      if (i + 1 === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    const panel = document.querySelector('.step-panel[data-step="' + n + '"]');
    const h = panel && panel.querySelector('h2');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const form = $('#reserve-form');
    const q = new URLSearchParams(location.search);

    S.loadData().then((data) => {
      const branches = data.store.branches || [];
      $('#branch-pick').innerHTML = branches.map((b, i) =>
        '<input type="radio" name="branch" id="br-' + i + '" value="' + S.esc(b.name) + '" data-slug="' + S.esc(b.slug) + '"' +
        (q.get('branch') === b.slug || branches.length === 1 ? ' checked' : '') + ' required>' +
        '<label for="br-' + i + '"><strong>' + S.esc(b.name) + '</strong><span>' + S.esc(b.address) + '</span><span>' + (b.hours || []).map(S.esc).join(' · ') + '</span></label>'
      ).join('');
      const cond = describe(data, q);
      if (cond) {
        $('#cond-box').hidden = false;
        $('#cond-text').textContent = cond;
        form.elements.conditions.value = cond;
      }
    }).catch((err) => S.showError($('#branch-pick'), err));

    $('#to-step2').addEventListener('click', () => {
      if (!form.querySelector('input[name="branch"]:checked')) {
        $('#err1').textContent = '방문하실 지점을 골라 주세요.';
        return;
      }
      $('#err1').textContent = '';
      setStep(2);
    });
    $('#back-step1').addEventListener('click', () => setStep(1));

    // 연락처 자동 하이픈
    form.elements.phone.addEventListener('input', (e) => {
      const d = e.target.value.replace(/\D/g, '').slice(0, 11);
      e.target.value = d.length < 4 ? d : d.length < 8 ? d.slice(0, 3) + '-' + d.slice(3) : d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = $('#err2');
      const name = form.elements.name.value.trim();
      const phone = form.elements.phone.value.replace(/\D/g, '');
      if (name.length < 2) { err.textContent = '이름을 2글자 이상 적어 주세요.'; form.elements.name.focus(); return; }
      if (!/^01\d{8,9}$/.test(phone)) { err.textContent = '휴대폰 번호를 정확히 적어 주세요. (예: 010-1234-5678)'; form.elements.phone.focus(); return; }
      if (!form.elements.agree.checked) { err.textContent = '개인정보 수집·이용에 동의해 주셔야 예약할 수 있어요.'; form.elements.agree.focus(); return; }
      err.textContent = '';
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      btn.textContent = '보내는 중…';
      const body = new URLSearchParams(new FormData(form)).toString();
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
        .then((r) => {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          $('#done-branch').textContent = form.querySelector('input[name="branch"]:checked').value;
          $('#done-name').textContent = name;
          form.reset();
          setStep(3);
        })
        .catch((e2) => {
          console.error(e2);
          err.textContent = '접수가 되지 않았어요. 잠시 후 다시 누르거나 전화·카카오톡으로 문의해 주세요.';
        })
        .finally(() => { btn.disabled = false; btn.textContent = '예약 신청하기'; });
    });
  });
})();
