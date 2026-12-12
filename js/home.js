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
        (b ? '<p class="from">' + S.esc(b.carrier.name) + ' ' + S.esc(b.type.name) + ' 기기값</p><p class="price">' + S.won(S.round10k(b.device)) + '</p>'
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

  /* ----- 시세표 ----- */
  function initBoard(data) {
    const tabs = $('#carrier-tabs');
    const board = $('#board');
    let current = data.carriers[0].id;
    tabs.innerHTML = data.carriers.map((c) =>
      '<button type="button" role="tab" id="tab-' + c.id + '" aria-controls="board" data-c="' + c.id + '">' + S.esc(c.name) + '</button>'
    ).join('');

    function render() {
      [...tabs.children].forEach((b) => {
        const on = b.dataset.c === current;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      board.setAttribute('aria-labelledby', 'tab-' + current);
      const head = '<div class="board-head" aria-hidden="true"><div class="h-name">기종</div>' +
        S.TYPES.map((t) => '<div>' + t.name + '</div>').join('') + '</div>';
      // 이 통신사 칸에 정보가 하나도 없는 기종(그 통신사에서 안 파는 기종)은 숨김
      const list = data.phones.filter((p) => p.prices && p.prices[current] && Object.keys(p.prices[current]).length);
      const rows = list.map((p) =>
        '<div class="board-row" data-open="' + S.esc(p.id) + '">' +
        '<button type="button" class="name" data-open="' + S.esc(p.id) + '"><span>' + S.esc(p.name) +
        '<small>출고가 ' + (S.isNum(p.releasePrice) ? S.won(p.releasePrice) : S.ASK) + '</small></span><span class="more">계산 ›</span></button>' +
        S.TYPES.map((t) => {
          const d = S.devicePrice(p, current, t.id, 'support');
          if (d) return '<div class="cell" data-open="' + S.esc(p.id) + '" data-type="' + t.id + '"><span class="lbl">' + t.name + '</span>' + S.won(S.round10k(d.device)) + '</div>';
          const raw = p.prices[current][t.id];
          const common = raw && S.isNum(raw.common) ? '<span class="sub">공통 ' + S.won(raw.common) + '</span>' : '';
          return '<div class="cell ask" data-open="' + S.esc(p.id) + '" data-type="' + t.id + '"><span class="lbl">' + t.name + '</span>' + S.ASK + common + '</div>';
        }).join('') +
        '</div>'
      ).join('');
      board.innerHTML = head + (rows || '<p class="loading">이 통신사에 등록된 기종이 없습니다.</p>');
    }
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { current = b.dataset.c; render(); } });
    tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const ids = data.carriers.map((c) => c.id);
      current = ids[(ids.indexOf(current) + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
      render();
      tabs.querySelector('[data-c="' + current + '"]').focus();
    });
    render();
    return () => current;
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
        const inBoard = el.closest('#board');
        window.Detail.open(data, p, inBoard ? getCarrier() : null, el.dataset.type || 'mnp');
      });
    }).catch((err) => {
      S.showError($('#board'), err);
    });
  });
})();
