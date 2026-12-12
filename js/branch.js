/* 지점 하위 페이지: <body data-branch="지점slug"> 의 지점 정보를 data.json에서 채움 */
(function () {
  'use strict';
  const S = window.Store;
  document.addEventListener('DOMContentLoaded', () => {
    const slug = document.body.dataset.branch;
    const box = document.getElementById('branch-info');
    S.loadData().then((data) => {
      const list = data.store.branches || [];
      const b = list.find((x) => x.slug === slug);
      if (!b) { box.innerHTML = '<p class="notice-error">지점 정보가 없습니다. data.json의 slug를 확인하세요.</p>'; return; }
      document.querySelectorAll('[data-branch-name]').forEach((el) => { el.textContent = b.name; });
      box.innerHTML = S.branchCard(b) +
        '<div class="card"><h3>찾아오시는 길</h3><p>' + S.esc(b.directions || '지도 보기·길찾기 단추를 눌러 주세요.') + '</p>' +
        (b.parking ? '<p class="muted">주차: ' + S.esc(b.parking) + '</p>' : '') + '</div>';
      // 아래 고정 전화 단추를 이 지점 번호로
      document.querySelectorAll('[data-href="tel"]').forEach((el) => { el.href = S.telHref(b.phone); });
      const others = list.filter((x) => x.slug !== slug);
      const o = document.getElementById('other-branches');
      if (o) {
        if (others.length) o.innerHTML = others.map(S.branchCard).join('');
        else o.closest('section').hidden = true; // 지점이 하나뿐이면 "다른 지점" 칸을 숨김
      }
    }).catch((err) => S.showError(box, err));
  });
})();
