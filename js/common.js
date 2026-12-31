/* 모든 페이지 공통: data.json 읽기, 금액 표시, 매장 정보 채우기 */
(function () {
  'use strict';

  /* 스크롤 위치 고정 방지
     - 새로고침하거나 다시 들어왔을 때 예전 위치(맨 아래 등)로 내려가지 않고 맨 위에서 시작
     - 주소 끝에 #branches 같은 표시가 남아 있으면 그 칸으로 한 번만 이동하고 표시는 지움
       (그래야 새로고침·공유 때 자동으로 아래로 내려가지 않음)
     - 같은 페이지 안의 메뉴(#가격표, #지점 안내)는 주소를 바꾸지 않고 부드럽게 이동 */
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  function clearHash() {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
  window.addEventListener('load', () => {
    // 우리 사이트 안의 다른 페이지에서 메뉴를 눌러 온 경우에만 해당 칸으로 이동.
    // 주소창 자동완성·즐겨찾기·외부 링크로 '#…'가 붙어 들어온 경우는 맨 위에서 시작.
    let fromOurSite = false;
    try { fromOurSite = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (e) {}
    const el = location.hash && fromOurSite ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (location.hash) clearHash();
    if (el) el.scrollIntoView();
    else window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
    const el = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const TYPES = [
    { id: 'mnp', name: '번호이동' },
    { id: 'change', name: '기기변경' },
    { id: 'new', name: '신규' }
  ];
  const ASK = '매장 문의';
  const EXTRA_SHOWN = 200000; // 추가지원금으로 표시하는 금액

  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';
  const round10k = (n) => Math.round(n / 10000) * 10000;
  const cut10k = (n) => Math.floor(n / 10000) * 10000; // 기기값: 천원 단위 이하 생략
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const telHref = (t) => 'tel:' + String(t || '').replace(/[^0-9+]/g, '');

  let dataPromise = null;
  function loadData() {
    if (!dataPromise) {
      dataPromise = fetch('/data.json', { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error('data.json을 불러오지 못했습니다 (' + r.status + ')');
        return r.json();
      });
    }
    return dataPromise;
  }

  /**
   * 기기값 계산. 값이 하나라도 없으면 null → 화면에는 "매장 문의".
   * contract: 'support'(공시지원금) | 'select'(선택약정: 공통지원금 없음)
   */
  function devicePrice(phone, carrierId, typeId, contract) {
    const p = phone && phone.prices && phone.prices[carrierId] && phone.prices[carrierId][typeId];
    if (!p || !isNum(phone.releasePrice)) return null;
    const common = contract === 'select' ? 0 : p.common;
    const extra = contract === 'select' ? (isNum(p.selectExtra) ? p.selectExtra : p.extra) : p.extra;
    if (!isNum(common) || !isNum(extra)) return null;
    return {
      release: phone.releasePrice,
      common: common,
      extra: Math.min(extra, EXTRA_SHOWN),          // 추가지원금은 20만원까지 표시
      store: Math.max(0, extra - EXTRA_SHOWN),      // 나머지는 매장지원금으로 표시
      raw: phone.releasePrice - common - extra,
      device: Math.max(0, phone.releasePrice - common - extra)
    };
  }

  /** 월 할부금 (원리금 균등). 연 이율 0이면 단순 나눔 */
  function monthlyInstallment(principal, months, annualRate) {
    if (!principal || !months) return 0;
    const r = (annualRate || 0) / 100 / 12;
    if (!r) return principal / months;
    return (principal * r) / (1 - Math.pow(1 + r, -months));
  }

  function fmtDate(s) {
    if (!s) return '';
    const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[1] + '.' + m[2] + '.' + m[3] : s;
  }

  function mapLinks(b) {
    const q = encodeURIComponent((b.mapQuery || b.address || '').trim());
    const map = b.naverMap || ('https://map.naver.com/p/search/' + q);
    // 길찾기: 좌표(lat,lng)가 있으면 카카오맵 길찾기로 바로, 없으면 지도 검색 화면
    const route = b.routeUrl ||
      (isNum(b.lat) && isNum(b.lng)
        ? 'https://map.kakao.com/link/to/' + encodeURIComponent(b.name || '매장') + ',' + b.lat + ',' + b.lng
        : 'https://map.kakao.com/link/search/' + q);
    return { map: map, route: route };
  }

  /* 페이지 안의 data-store="..." 자리에 매장 정보를 채움 */
  function fillStore(data) {
    const s = data.store || {};
    const main = (s.branches || [])[0] || {};
    document.querySelectorAll('[data-store="name"]').forEach((el) => { el.textContent = s.name || ''; });
    document.querySelectorAll('[data-store="region"]').forEach((el) => { el.textContent = s.region || ''; });
    document.querySelectorAll('[data-store="updated"]').forEach((el) => { el.textContent = fmtDate(data.updated); });
    // 주소가 비어 있으면 그 링크는 숨김 (예: 네이버 예약을 아직 안 쓰는 경우)
    document.querySelectorAll('[data-href="kakao"]').forEach((el) => { if (s.kakao) el.href = s.kakao; else el.hidden = true; });
    document.querySelectorAll('[data-href="booking"]').forEach((el) => { if (s.naverBooking) el.href = s.naverBooking; else el.hidden = true; });
    document.querySelectorAll('[data-href="tel"]').forEach((el) => { if (main.phone) el.href = telHref(main.phone); });
    document.querySelectorAll('[data-store="biz"]').forEach((el) => {
      const b = s.business || {};
      el.textContent = [b.company && '상호 ' + b.company, b.ceo && '대표 ' + b.ceo, b.regNo && '사업자등록번호 ' + b.regNo].filter(Boolean).join(' · ');
    });
    const fb = document.querySelector('[data-store="footer-branches"]');
    if (fb) {
      fb.innerHTML = (s.branches || []).map((b) =>
        '<li><a href="/' + esc(b.slug) + '/">' + esc(b.name) + '</a> · <a href="' + telHref(b.phone) + '">' + esc(b.phone) + '</a>' +
        (b.precon ? '<br>' + preconLink(b, 'precon-link small') : '') + '</li>'
      ).join('');
    }
  }

  // 사전승낙서: 지점의 precon(사전승낙 번호, PRE로 시작)이 있으면 KAIT 공식 확인 링크를 만듦
  function preconUrl(id) { return 'https://ictmarket.or.kr:8443/precon/pop_CertIcon.do?PRECON_REQ_ID=' + encodeURIComponent(id) + '&YN=1'; }
  function preconLink(b, cls) {
    if (!b.precon) return '';
    return '<a class="' + (cls || 'precon-link') + '" href="' + esc(preconUrl(b.precon)) + '" target="_blank" rel="noopener" title="방송통신위원회·KAIT 사전승낙서 확인">' +
      (b.preconMark ? '<img class="precon-mark" src="https://ictmarket.or.kr:8443/getCertIcon.do?cert_icon=' + encodeURIComponent(b.preconMark) + '" alt="사전승낙 인증마크" width="40" height="40" loading="lazy">' : '') +
      '<span class="precon-check" aria-hidden="true">✓</span> 사전승낙서 확인 <span class="precon-id">(' + esc(b.precon) + ')</span> <span aria-hidden="true">↗</span></a>';
  }

  // 매장 사진: data.json 지점의 photo 경로가 있으면 카드 오른쪽(모바일은 아래)에 표시
  function storePhoto(b) {
    if (!b.photo) return '';
    return '<figure class="branch-photo"><img src="' + esc(b.photo) + '" alt="' + esc(b.name) + ' 매장 정면 사진" loading="lazy" decoding="async"></figure>';
  }

  function branchCard(b) {
    const l = mapLinks(b);
    const m = storePhoto(b);
    return '<article class="card branch-card' + (m ? ' has-map' : '') + '"><div class="branch-body">' +
      '<h3><span>' + esc(b.name) + '</span><a class="muted" href="/' + esc(b.slug) + '/">자세히 ›</a></h3>' +
      '<dl>' +
      '<dt>주소</dt><dd>' + esc(b.address) + '</dd>' +
      '<dt>전화</dt><dd><a href="' + telHref(b.phone) + '">' + esc(b.phone) + '</a></dd>' +
      '<dt>영업</dt><dd>' + (b.hours || []).map(esc).join('<br>') + '</dd>' +
      '</dl>' +
      '<div class="actions">' +
      '<a class="btn btn-outline" href="' + esc(l.map) + '" target="_blank" rel="noopener">지도 보기</a>' +
      '<a class="btn btn-outline" href="' + esc(l.route) + '" target="_blank" rel="noopener">길찾기</a>' +
      '<a class="btn btn-outline" href="' + telHref(b.phone) + '">전화하기</a>' +
      '<a class="btn btn-primary" href="/reserve/?branch=' + encodeURIComponent(b.slug) + '">상담 예약</a>' +
      '</div>' + preconLink(b) + '</div>' + m + '</article>';
  }

  function showError(el, err) {
    if (!el) return;
    el.innerHTML = '<p class="notice-error">정보를 불러오지 못했습니다. 잠시 후 다시 열어 주세요. 계속 안 되면 전화로 문의해 주세요.</p>';
    console.error(err);
  }

  window.Store = { TYPES, ASK, isNum, won, round10k, cut10k, esc, telHref, loadData, devicePrice, monthlyInstallment, fmtDate, mapLinks, fillStore, branchCard, showError };

  document.addEventListener('DOMContentLoaded', () => {
    // 지금 보는 메뉴 표시
    const path = location.pathname.replace(/index\.html$/, '');
    document.querySelectorAll('.nav a').forEach((a) => {
      if (a.getAttribute('href') === path) a.setAttribute('aria-current', 'page');
    });
    const y = document.querySelector('[data-year]');
    if (y) y.textContent = new Date().getFullYear();
    loadData().then(fillStore).catch((e) => console.error(e));
  });
})();
