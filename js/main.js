(function () {
  /* ===== 설정 =====
     카카오톡 채널 주소 (향기청소 채널: https://pf.kakao.com/_swukX) */
  var KAKAO_CHANNEL_URL = 'https://pf.kakao.com/_swukX/chat';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 헤더 테두리 + PC 플로팅 버튼 표시
  var header = document.querySelector('.site-header');
  var quick = document.querySelector('.quick');
  function onScroll() {
    var y = window.scrollY;
    header.classList.toggle('scrolled', y > 8);
    quick.classList.toggle('show', y > 400);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // 메뉴: 지금 보고 있는 섹션 표시
  var navLinks = document.querySelectorAll('.nav a[href^="#"]');
  if ('IntersectionObserver' in window && navLinks.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        navLinks.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('href') === '#' + en.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (a) {
      var sec = document.querySelector(a.getAttribute('href'));
      if (sec) spy.observe(sec);
    });
  }

  // 카카오톡 버튼
  var toast = document.querySelector('.toast');
  var toastTimer;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2600);
  }
  document.querySelectorAll('[data-kakao]').forEach(function (a) {
    if (KAKAO_CHANNEL_URL) {
      a.href = KAKAO_CHANNEL_URL;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    } else {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        showToast('카카오톡 채널은 준비 중입니다. 전화나 문자로 문의해 주세요.');
      });
    }
  });

  // 숫자 카운트업
  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = '1';
    var target = parseFloat(el.getAttribute('data-count'));
    var dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
    if (reduce) { el.textContent = target.toFixed(dec); return; }
    var dur = 1300, start = null;
    function step(t) {
      if (!start) start = t;
      var p = Math.min((t - start) / dur, 1);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * e).toFixed(dec);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    setTimeout(function () { el.textContent = target.toFixed(dec); }, dur + 300);
  }
  // 히어로 숫자는 헤드라인 등장 후 바로
  setTimeout(function () {
    document.querySelectorAll('[data-count]:not([data-when])').forEach(countUp);
  }, 1500);

  // 스크롤 리빌 (같은 묶음 안에서는 순서대로) + 화면에 들어올 때 숫자 카운트업
  var items = document.querySelectorAll('.reveal');
  var viewCounters = document.querySelectorAll('[data-count][data-when="view"]');
  if (!('IntersectionObserver' in window) || reduce) {
    items.forEach(function (el) { el.classList.add('in'); });
    viewCounters.forEach(countUp);
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    var batch = entries.filter(function (e) { return e.isIntersecting; });
    batch.forEach(function (entry, i) {
      var el = entry.target;
      el.style.setProperty('--rd', (i * 110) + 'ms');
      el.classList.add('in');
      el.querySelectorAll('[data-count][data-when="view"]').forEach(function (c) {
        setTimeout(function () { countUp(c); }, i * 110 + 200);
      });
      io.unobserve(el);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  items.forEach(function (el) { io.observe(el); });
})();
