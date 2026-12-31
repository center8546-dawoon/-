/* 기종 상세 카드: 조건 고르기 + 한 달에 내는 돈 자동 계산 */
(function () {
  'use strict';
  const S = window.Store;
  let dlg, data, phone, state;

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'sheet';
    dlg.setAttribute('aria-labelledby', 'dt-title');
    dlg.innerHTML =
      '<div class="sheet-head"><h2 id="dt-title"></h2><button type="button" class="sheet-close" aria-label="닫기">✕</button></div>' +
      '<div class="sheet-body">' +
      '<fieldset class="field"><legend>통신사</legend><div class="seg" data-g="carrier"></div></fieldset>' +
      '<fieldset class="field"><legend>가입 유형</legend><div class="seg" data-g="type"></div></fieldset>' +
      '<fieldset class="field"><legend>약정 방식</legend><div class="seg" data-g="contract"></div></fieldset>' +
      '<div class="field"><label class="lbl" for="dt-plan">요금제</label><select id="dt-plan" class="input"></select>' +
      '<div class="chips" data-g="addons"></div><p class="chip-note" data-g="addon-note"></p></div>' +
      '<div class="calc" data-g="calc" aria-live="polite"></div>' +
      '</div>' +
      '<div class="sheet-foot"><a class="btn btn-primary btn-block" data-g="reserve" href="/reserve/">이 조건으로 상담 예약</a></div>';
    document.body.appendChild(dlg);

    dlg.querySelector('.sheet-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name === 'dt-carrier') { state.carrier = t.value; state.plan = null; state.addons = []; renderPlans(); }
      if (t.name === 'dt-type') state.type = t.value;
      if (t.name === 'dt-contract') state.contract = t.value;
      if (t.id === 'dt-plan') state.plan = t.value;
      calc();
    });
    dlg.querySelector('[data-g="addons"]').addEventListener('click', (e) => {
      const b = e.target.closest('.chip');
      if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      const id = b.dataset.id;
      state.addons = on ? state.addons.concat(id) : state.addons.filter((x) => x !== id);
      calc();
    });
  }

  function seg(group, items, current) {
    return items.map((it) =>
      '<input type="radio" id="dt-' + group + '-' + it.id + '" name="dt-' + group + '" value="' + S.esc(it.id) + '"' + (it.id === current ? ' checked' : '') + '>' +
      '<label for="dt-' + group + '-' + it.id + '">' + S.esc(it.name) + '</label>'
    ).join('');
  }

  function plansOf(c) { return (data.plans && data.plans[c]) || []; }
  function addonsOf(c) { return (data.addons && data.addons[c]) || []; }

  function renderPlans() {
    const plans = plansOf(state.carrier);
    const sel = dlg.querySelector('#dt-plan');
    if (!plans.length) {
      sel.innerHTML = '<option value="">요금제 정보 준비 중 (매장 문의)</option>';
      state.plan = null;
    } else {
      if (!state.plan || !plans.some((p) => p.id === state.plan)) state.plan = plans[0].id;
      sel.innerHTML = plans.map((p) =>
        '<option value="' + S.esc(p.id) + '"' + (p.id === state.plan ? ' selected' : '') + '>' +
        S.esc(p.name) + (S.isNum(p.price) ? ' · 월 ' + S.won(p.price) : ' · 매장 문의') + (p.data ? ' · ' + S.esc(p.data) : '') + '</option>'
      ).join('');
    }
    const adds = addonsOf(state.carrier);
    dlg.querySelector('[data-g="addons"]').innerHTML = adds.map((a) =>
      '<button type="button" class="chip" data-id="' + S.esc(a.id) + '" aria-pressed="false">' + S.esc(a.name) +
      '<span class="p">' + (S.isNum(a.price) ? '월 ' + S.won(a.price) : (a.note || '매장 문의')) + (a.period ? ' · ' + S.esc(a.period) : '') + '</span></button>'
    ).join('');
    dlg.querySelector('[data-g="addon-note"]').textContent = adds.length
      ? '부가서비스는 필수가 아닙니다. 누르면 아래 계산에 더해서 보여 드려요.'
      : '';
  }

  function calc() {
    const set = data.settings || {};
    const months = set.installmentMonths || 24;
    const rate = S.isNum(set.installmentAnnualRate) ? set.installmentAnnualRate : 0;
    const selRate = S.isNum(set.selectDiscountRate) ? set.selectDiscountRate : 0;
    const box = dlg.querySelector('[data-g="calc"]');
    const d = S.devicePrice(phone, state.carrier, state.type, state.contract);
    const plan = plansOf(state.carrier).find((p) => p.id === state.plan);
    const addons = addonsOf(state.carrier).filter((a) => state.addons.indexOf(a.id) > -1);

    const row = (k, v, cls) => '<dt' + (cls ? ' class="' + cls + '"' : '') + '>' + k + '</dt><dd' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</dd>';
    let html = '<dl>';
    if (!d) {
      html += row('출고가', S.isNum(phone.releasePrice) ? S.won(phone.releasePrice) : S.ASK);
      const raw = phone.prices && phone.prices[state.carrier] && phone.prices[state.carrier][state.type];
      if (state.contract !== 'select' && raw && S.isNum(raw.common)) html += row('공통지원금', '−' + S.won(raw.common), 'minus');
      html += row('추가지원금', S.ASK);
      html += '</dl><p class="ask-box">추가지원금은 ' + S.ASK + '입니다.<br>상담 예약을 남겨 주시면 정확히 안내해 드려요.</p>';
      box.innerHTML = html;
      updateReserve();
      return;
    }
    const isSel = state.contract === 'select';
    html += row('출고가', S.won(d.release));
    html += row('공통지원금', isSel ? '해당 없음' : '−' + S.won(d.common), isSel ? '' : 'minus');
    html += row('추가지원금', '−' + S.won(d.extra), 'minus');
    if (d.store) html += row('매장지원금', '−' + S.won(d.store), 'minus');
    html += row('기기값 (실구매가)', S.won(S.cut10k(d.device)), 'sum');
    if (d.raw < 0) html += row('추가 지원 (기기값 0원 + 지원)', S.won(S.round10k(-d.raw)), 'minus');

    const inst = S.monthlyInstallment(d.device, months, rate);
    html += row('월 할부금 (' + months + '개월' + (rate ? ', 연 ' + rate + '%' : '') + ')', S.won(inst));

    let planFee = null;
    if (plan && S.isNum(plan.price)) {
      planFee = isSel ? plan.price * (1 - selRate) : plan.price;
      html += row('월 요금' + (isSel && selRate ? ' (선택약정 ' + Math.round(selRate * 100) + '% 할인)' : ''), S.won(planFee));
    } else {
      html += row('월 요금', S.ASK);
    }
    let addFee = 0;
    let addAsk = false;
    addons.forEach((a) => { if (S.isNum(a.price)) addFee += a.price; else addAsk = true; });
    if (addons.length) html += row('부가서비스 (선택)', addAsk ? S.ASK : S.won(addFee));
    html += '</dl>';

    if (planFee === null || addAsk) {
      html += '<div class="total-box"><span>한 달에 내는 돈</span><span class="muted">' + S.ASK + '</span></div>';
    } else {
      html += '<div class="total-box"><span>한 달에 내는 돈</span><strong>' + S.won(inst + planFee + addFee) + '</strong></div>';
    }
    html += '<p class="calc-note">기기값은 천원 단위 이하를 생략해 보여 드리며, 월 할부금은 생략 전 금액으로 계산합니다. 월 금액은 매장이 등록한 요금 기준의 참고 금액이며, 실제 청구액은 통신사 정책·할인 조건에 따라 달라질 수 있습니다.</p>';
    box.innerHTML = html;
    updateReserve();
  }

  function updateReserve() {
    const q = new URLSearchParams({
      phone: phone.id, carrier: state.carrier, type: state.type, contract: state.contract
    });
    if (state.plan) q.set('plan', state.plan);
    if (state.addons.length) q.set('addons', state.addons.join(','));
    dlg.querySelector('[data-g="reserve"]').href = '/reserve/?' + q.toString();
  }

  window.Detail = {
    open: function (d, p, carrier, type) {
      data = d; phone = p;
      if (!dlg) build();
      state = { carrier: carrier || data.carriers[0].id, type: type || 'mnp', contract: 'support', plan: null, addons: [] };
      dlg.querySelector('#dt-title').textContent = p.name;
      dlg.querySelector('[data-g="carrier"]').innerHTML = seg('carrier', data.carriers, state.carrier);
      dlg.querySelector('[data-g="type"]').innerHTML = seg('type', S.TYPES, state.type);
      dlg.querySelector('[data-g="contract"]').innerHTML = seg('contract', [
        { id: 'support', name: '공시지원금' }, { id: 'select', name: '선택약정' }
      ], state.contract);
      renderPlans();
      calc();
      dlg.showModal();
      dlg.querySelector('.sheet-body').scrollTop = 0;
    }
  };
})();
