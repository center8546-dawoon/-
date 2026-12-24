/* 첫 화면: 추천 슬라이드, 시세표, 공식 링크, 보험표, 후기, 지점 */
(function () {
  'use strict';
  const S = window.Store;
  const $ = (sel) => document.querySelector(sel);

  /* 그 기종에서 가장 낮은 기기값(공시지원금 기준)을 찾음 */
  function bestPrice(phone, carriers) {
    let best = null;
    carriers.forEach((c) => S.TYPES.forEach((t) => {
      const d = S.devicePrice(phone, c.id, t.id, 'support');
      if (d && (!best || d.device < best.device)) best = { device: d.device, carrier: c, type: t };
    }));
    return best;
  }

  function media(p) {
    return p.image
      ? '<img src="' + S.esc(p.image) + '" alt="' + S.esc(p.name) + '" loading="lazy" width="300" height="400">'
      : '<div class="phone-ph" aria-hidden="true"></div>';
  }

  /* ----- 슬라이드 ----- */
  function initSlider(data) {
    const wrap = $('#slider');
    const list = data.phones.filter((p) => p.featured);
    const phones = list.length ? list : data.phones.slice(0, 3);
    if (!phones.length) { wrap.hidden = true; return; }
    const track = wrap.querySelector('.slider-track');
    track.innerHTML = phones.map((p, i) => {
      const b = bestPrice(p, data.carriers);
      return '<article class="slide" role="group" aria-roledescription="slide" aria-label="' + (i + 1) + ' / ' + phones.length + '">' +
        '<div class="slide-media">' + media(p) + '</div><div>' +
        '<span class="badge">이번 주 추천</span><h3>' + S.esc(p.name) + '</h3>' +
        (b ? '<p class="from">' + S.esc(b.carrier.name) + ' ' + S.esc(b.type.name) + ' 기기값</p><p class="price">' + S.won(S.cut10k(b.device)) + '</p>'
           : '<p class="from">기기값</p><p class="price">' + S.ASK + '</p>') +
        '<button type="button" class="btn btn-outline" data-open="' + S.esc(p.id) + '">조건 계산해 보기</button>' +
        '</div></article>';
    }).join('');

    const dots = wrap.querySelector('.dots');
    dots.innerHTML = phones.map((p, i) => '<button type="button" aria-label="' + (i + 1) + '번째 기종 보기"></button>').join('');
    const pauseBtn = wrap.querySelector('[data-act="pause"]');
    let idx = 0;
    let timer = null;
    let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function go(i) {
      idx = (i + phones.length) % phones.length;
      track.style.transform = 'translateX(' + (-100 * idx) + '%)';
      [...dots.children].forEach((d, k) => d.setAttribute('aria-current', String(k === idx)));
      [...track.children].forEach((s, k) => { s.inert = k !== idx; });
    }
    function play() {
      clearInterval(timer);
      if (!paused && phones.length > 1) timer = setInterval(() => go(idx + 1), 4500);
      pauseBtn.setAttribute('aria-label', paused ? '자동 넘김 다시 시작' : '자동 넘김 일시정지');
      pauseBtn.innerHTML = paused
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
    }
    wrap.querySelector('[data-act="prev"]').addEventListener('click', () => { go(idx - 1); play(); });
    wrap.querySelector('[data-act="next"]').addEventListener('click', () => { go(idx + 1); play(); });
    pauseBtn.addEventListener('click', () => { paused = !paused; play(); });
    dots.addEventListener('click', (e) => { const i = [...dots.children].indexOf(e.target); if (i > -1) { go(i); play(); } });
    // 손으로 밀어서 넘기기
    let x0 = null;
    track.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    track.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { go(idx + (dx < 0 ? 1 : -1)); play(); }
      x0 = null;
    });
    // 키보드로 슬라이드 안을 볼 때는 멈춤
    wrap.addEventListener('focusin', () => clearInterval(timer));
    wrap.addEventListener('focusout', () => play());
    go(0);
    play();
  }

  /* ----- 시세표: 기종 × 통신사 × 가입유형 한 표 (단위 만원) ----- */
  function brandOf(p) { return p.brand || (/아이폰|iPhone/i.test(p.name) ? '아이폰' : '갤럭시'); }
  function shortName(p) { return p.shortName || p.name.replace(/^갤럭시\s*/, ''); }

  function initBoard(data) {
    const tabs = $('#carrier-tabs');
    const board = $('#board');
    let current = 'all';
    const choices = [{ id: 'all', name: '전체' }].concat(data.carriers);
    tabs.innerHTML = choices.map((c) =>
      '<button type="button" role="tab" id="tab-' + c.id + '" aria-controls="board" data-c="' + c.id + '">' + S.esc(c.name) + '</button>'
    ).join('');

    function cell(p, cid, tid, first) {
      const k = " c-" + cid + (first ? " cfirst" : "");
      const attrs = ' data-open="' + S.esc(p.id) + '" data-c="' + cid + '" data-type="' + tid + '"';
      const has = p.prices && p.prices[cid] && Object.keys(p.prices[cid]).length;
      if (!has) return '<td class="v na' + k + '">–</td>';
      const d = S.devicePrice(p, cid, tid, 'support');
      if (!d) return '<td class="v ask' + k + '"' + attrs + ' title="매장 문의"><button type="button">문의</button></td>';
      const man = d.raw < 0 ? Math.round(d.raw / 10000) : Math.floor(d.raw / 10000);
      return '<td class="v' + k + (man < 0 ? ' neg' : '') + '"' + attrs + '><button type="button" aria-label="' +
        S.esc(p.name) + ' 기기값 ' + man + '만원">' + man + '</button></td>';
    }

    function render() {
      [...tabs.children].forEach((b) => {
        const on = b.dataset.c === current;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      board.setAttribute('aria-labelledby', 'tab-' + current);
      const carriers = current === 'all' ? data.carriers : data.carriers.filter((c) => c.id === current);
      const types = current === 'all' ? S.TYPES.filter((t) => t.id !== 'new') : S.TYPES;
      const phones = data.phones.filter((p) => carriers.some((c) => p.prices && p.prices[c.id] && Object.keys(p.prices[c.id]).length));
      const cols = carriers.length * types.length + 1;

      let html = '<table class="ptable ' + (current === 'all' ? 'mode-all' : 'mode-one') + '">' +
        '<caption class="sr-only">기종별 기기값 시세표 (단위 만원)</caption><thead><tr>' +
        '<th rowspan="2" scope="col" class="pt-model">모델 · 출고가</th>' +
        carriers.map((c) => '<th colspan="' + types.length + '" scope="colgroup" class="pt-carrier cfirst c-' + c.id + '">' + S.esc(c.name) +
          (c.planLabel ? '<small>' + S.esc(c.planLabel) + '</small>' : '') + '</th>').join('') +
        '</tr><tr>' +
        carriers.map((c) => types.map((t, i) => '<th scope="col" class="pt-type c-' + c.id + (i === 0 ? ' cfirst' : '') + '">' + t.name.replace(/^(..)(..)$/, '$1<br>$2') + '</th>').join('')).join('') +
        '</tr></thead><tbody>';

      const groups = [];
      phones.forEach((p) => {
        const b = brandOf(p);
        let g = groups.find((x) => x.name === b);
        if (!g) { g = { name: b, items: [] }; groups.push(g); }
        g.items.push(p);
      });
      groups.forEach((g) => {
        html += '<tr class="pt-grp"><th colspan="' + cols + '" scope="rowgroup">' + S.esc(g.name) + '</th></tr>';
        g.items.forEach((p) => {
          html += '<tr><th scope="row" class="pt-model"><button type="button" data-open="' + S.esc(p.id) + '"' +
            (current !== 'all' ? ' data-c="' + current + '"' : '') + '>' +
            '<span class="pt-name"><b>' + S.esc(shortName(p)) + '</b>' + (p.featured ? '<i class="tag">추천</i>' : '') +
            '<small>' + (S.isNum(p.releasePrice) ? p.releasePrice.toLocaleString('ko-KR') : S.ASK) + '</small></span>' +
            (p.image ? '<img class="pt-thumb" src="' + S.esc(p.image) + '" alt="" loading="lazy" width="30" height="40">' : '') + '</button></th>' +
            carriers.map((c) => types.map((t, i) => cell(p, c.id, t.id, i === 0)).join('')).join('') + '</tr>';
        });
      });
      html += '</tbody></table>';
      board.innerHTML = phones.length ? html : '<p class="loading">등록된 기종이 없습니다.</p>';
    }
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { current = b.dataset.c; render(); } });
    tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const ids = choices.map((c) => c.id);
      current = ids[(ids.indexOf(current) + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
      render();
      tabs.querySelector('[data-c="' + current + '"]').focus();
    });
    render();
    return () => (current === 'all' ? null : current);
  }

  /* ----- 공식 확인 링크 ----- */
  function initLinks(data) {
    const labels = { support: '공통지원금(공시지원금)', plans: '요금제', addons: '부가서비스', wired: '유선(인터넷·TV)', cards: '제휴카드' };
    $('#official-links').innerHTML = data.carriers.map((c) => {
      const l = (data.officialLinks || {})[c.id] || {};
      return '<div class="card"><span class="carrier-tag">' + S.esc(c.name) + '</span><ul class="link-list">' +
        Object.keys(labels).map((k) => l[k]
          ? '<li><a href="' + S.esc(l[k]) + '" target="_blank" rel="noopener">' + labels[k] + '</a></li>'
          : '').join('') + '</ul></div>';
    }).join('');
  }

  /* ----- 인터넷 · TV 결합 안내 (data.json의 bundles) ----- */
  function initBundles(data) {
    const b = data.bundles, box = $('#bundle');
    if (!box || !b || !(b.items || []).length) return;
    const set = (id, v) => { const el = $(id); if (v) el.textContent = v; else el.hidden = true; };
    set('#bundle-eyebrow', b.eyebrow); set('#bundle-title', b.title); set('#bundle-lead', b.lead); set('#bundle-note', b.note);
    $('#bundle-cards').innerHTML = b.items.map((x) =>
      '<article class="bcard bcard-' + S.esc(x.carrier) + '">' +
        '<p class="bcard-carrier">' + S.esc(x.label || '') + '</p>' +
        '<p class="bcard-plan"><span>' + S.esc(x.speed || '') + '</span><span class="plus">+</span><span>' + S.esc(x.tv || '') + '</span></p>' +
        '<p class="bcard-price"><small>월</small> ' + (S.isNum(x.price) ? '<b>' + x.price.toLocaleString('ko-KR') + '</b>원' : S.ASK) + '</p>' +
        '<p class="bcard-benefit"><span>지원금</span><b>' + S.esc(x.benefit || '매장 문의') + '</b></p>' +
      '</article>').join('');
    box.hidden = false;
  }

  /* ----- 요금제 · 부가서비스 안내 ----- */
  function initPlans(data) {
    const pt = $('#plan-table'), at = $('#addon-table');
    if (!pt || !at) return;
    const cname = (id) => (data.carriers.find((c) => c.id === id) || {}).name || id;
    const plans = data.carriers.flatMap((c) => (data.plans[c.id] || []).map((p) => ({ c: c.id, p })));
    const period = S.esc(data.planPeriod || '');
    pt.insertAdjacentHTML('beforeend', '<thead><tr><th scope="col">통신사</th><th scope="col">요금제명</th><th scope="col" class="r">월 요금</th><th scope="col">유지 기간</th></tr></thead><tbody>' +
      plans.map((x, i) => '<tr class="c-' + x.c + '"><th scope="row" class="cn">' + S.esc(cname(x.c)) +
        (/번호이동/.test(x.p.name) ? ' 이동' : /기기변경/.test(x.p.name) ? ' 기변' : '') + '</th><td>' +
        S.esc(x.p.name.replace(/\s*\((번호이동|기기변경) 기준\)/, '')) + '</td><td class="r">' + (S.isNum(x.p.price) ? S.won(x.p.price) : S.ASK) + '</td>' +
        (i === 0 ? '<td rowspan="' + plans.length + '" class="mid">' + period + '</td>' : '') + '</tr>').join('') + '</tbody>');

    const extra = (a) => S.isNum(a.surcharge) ? '+' + (a.surcharge % 10000 === 0 ? (a.surcharge / 10000) + '만원' : S.won(a.surcharge)) : '–';
    at.insertAdjacentHTML('beforeend', '<thead><tr><th scope="col">통신사</th><th scope="col">부가서비스</th><th scope="col" class="r">월 요금</th><th scope="col">기간</th><th scope="col" class="r hl">미가입 시 추가금</th></tr></thead><tbody>' +
      data.carriers.map((c) => {
        const list = data.addons[c.id] || [];
        return list.map((a, i) => '<tr class="c-' + c.id + (i === 0 ? ' gstart' : '') + '">' +
          (i === 0 ? '<th scope="rowgroup" rowspan="' + list.length + '" class="cn">' + S.esc(c.name) + '</th>' : '') +
          '<td>' + S.esc(a.name) + '</td><td class="r">' + (S.isNum(a.price) ? S.won(a.price) : (a.note ? S.esc(a.note) : S.ASK)) + '</td><td class="c">' +
          S.esc(a.period || '') + '</td><td class="r hl"><b>' + extra(a) + '</b></td></tr>').join('');
      }).join('') + '</tbody>');

    const rate = data.settings && S.isNum(data.settings.installmentAnnualRate) ? data.settings.installmentAnnualRate : '';
    $('#addon-notes').innerHTML = (data.addonNotes || []).map((n) =>
      '<li' + (n.strong ? ' class="strong"' : '') + '>' + S.esc(n.text.replace('{rate}', rate)) + '</li>').join('');
    if (!data.addonNotes || !data.addonNotes.length) $('#addon-notes').hidden = true;
    initBundles(data);
    const disc = $('#price-disclaimer');
    if (data.priceDisclaimer) disc.textContent = data.priceDisclaimer; else disc.hidden = true;
  }

  /* ----- 보험·케어 ----- */
  function initInsurance(data) {
    // 상품 묶음(group)마다 접이식으로: 첫 묶음만 펼쳐 두고 나머지는 눌러서 보기
    const price = (i) => S.isNum(i.price) ? S.won(i.price) : (i.note ? '<span class="note">' + S.esc(i.note) + '</span>' : S.ASK);
    $('#insurance').innerHTML = data.carriers.map((c) => {
      const list = (data.insurance || {})[c.id] || [];
      const groups = [];
      list.forEach((i) => {
        const g = i.group || '상품';
        let last = groups[groups.length - 1];
        if (!last || last.name !== g) { last = { name: g, items: [] }; groups.push(last); }
        last.items.push(i);
      });
      const body = groups.map((g, k) =>
        '<details class="ins-grp"' + (k === 0 ? ' open' : '') + '><summary>' + S.esc(g.name) + ' <span class="cnt">' + g.items.length + '개</span></summary>' +
        '<table class="ins-table"><tbody>' + g.items.map((i) => '<tr><td>' + S.esc(i.name) + '</td><td class="r">' + price(i) + '</td></tr>').join('') + '</tbody></table></details>'
      ).join('');
      return '<div class="card"><span class="carrier-tag">' + S.esc(c.name) + '</span>' + (list.length ? body : '<p class="muted">' + S.ASK + '</p>') + '</div>';
    }).join('');
  }

  /* ----- 후기 (data.json에 실제로 받은 후기만 넣기) ----- */
  function initReviews(data) {
    const list = data.reviews || [];
    $('#reviews').innerHTML = list.length
      ? '<div class="grid-cards c3">' + list.map((r) =>
          '<article class="review"><div class="meta"><span>' + S.esc(r.author) + (r.branch ? ' · ' + S.esc(r.branch) : '') + '</span><span>' + S.esc(S.fmtDate(r.date)) + '</span></div>' +
          '<p>' + S.esc(r.text) + '</p>' + (r.source ? '<p class="muted" style="margin-top:6px">출처: ' + S.esc(r.source) + '</p>' : '') + '</article>'
        ).join('') + '</div>'
      : '<div class="empty-box">아직 등록된 후기가 없습니다.<br>상담·개통 후 남겨 주신 실제 후기만 손님 동의를 받아 올립니다.</div>';
  }

  function initBranches(data) {
    $('#branch-list').innerHTML = (data.store.branches || []).map(S.branchCard).join('');
  }

  document.addEventListener('DOMContentLoaded', () => {
    S.loadData().then((data) => {
      initSlider(data);
      const getCarrier = initBoard(data);
      initPlans(data);
      initLinks(data);
      initInsurance(data);
      if (data.priceNote) { const n = document.getElementById("price-note"); if (n) n.textContent = data.priceNote; }
      initReviews(data);
      initBranches(data);
      document.addEventListener('click', (e) => {
        const el = e.target.closest('[data-open]');
        if (!el) return;
        const p = data.phones.find((x) => x.id === el.dataset.open);
        if (!p) return;
        const carrier = el.dataset.c || (el.closest("#board") ? getCarrier() : null);
        window.Detail.open(data, p, carrier, el.dataset.type || "mnp");
      });
    }).catch((err) => {
      S.showError($('#board'), err);
    });
  });
})();
