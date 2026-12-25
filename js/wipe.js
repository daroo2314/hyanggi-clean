/* 메인 모션그래픽: 얼룩진 유리를 밀대가 S자로 닦아내면 로고가 드러남.
   마우스·손가락으로 직접 문질러 닦을 수도 있음. */
(function () {
  var root = document.querySelector('[data-wipe]');
  if (!root) return;
  var canvas = root.querySelector('.wipe-canvas');
  var ctx = canvas.getContext('2d');
  var sq = root.querySelector('.squeegee');
  var sparkBox = root.querySelector('.wipe-sparkles');
  var rag = root.querySelector('.rag');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduce || !ctx) { canvas.style.display = 'none'; if (rag) rag.style.display = 'none'; return; }

  var W, H, dpr, grime;
  var state = 'idle';      // idle | auto | user | clean
  var timers = [];
  var rafId = null;

  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; if (rafId) cancelAnimationFrame(rafId); rafId = null; }

  // ---------- 얼룩 텍스처 만들기 ----------
  function rand(a, b) { return a + Math.random() * (b - a); }
  function makeGrime() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    var base = g.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, 'rgb(128,116,98)');
    base.addColorStop(.5, 'rgb(104,96,82)');
    base.addColorStop(1, 'rgb(86,80,70)');
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    var u = Math.max(W, H);
    // 큰 얼룩
    for (var i = 0; i < 26; i++) {
      var x = rand(0, W), y = rand(0, H), r = rand(.06, .22) * u;
      var rg = g.createRadialGradient(x, y, 0, x, y, r);
      var dark = Math.random() < .6;
      rg.addColorStop(0, dark ? 'rgba(52,44,34,.38)' : 'rgba(176,164,140,.30)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // 흘러내린 물때 자국
    for (i = 0; i < 46; i++) {
      var sx = rand(0, W), sy = rand(-.1, .7) * H, len = rand(.08, .4) * H;
      g.strokeStyle = 'rgba(190,178,154,' + rand(.08, .22).toFixed(2) + ')';
      g.lineWidth = rand(1, 3.2) * dpr;
      g.beginPath(); g.moveTo(sx, sy);
      g.bezierCurveTo(sx + rand(-6, 6) * dpr, sy + len * .3, sx + rand(-6, 6) * dpr, sy + len * .7, sx + rand(-4, 4) * dpr, sy + len);
      g.stroke();
      g.fillStyle = 'rgba(200,188,164,.25)';
      g.beginPath(); g.arc(sx, sy + len, g.lineWidth * .9, 0, Math.PI * 2); g.fill();
    }
    // 손자국 같은 둥근 자국
    for (i = 0; i < 7; i++) {
      var fx = rand(.1, .9) * W, fy = rand(.1, .9) * H;
      for (var k = 0; k < 7; k++) {
        g.strokeStyle = 'rgba(160,148,126,.16)'; g.lineWidth = 1.2 * dpr;
        g.beginPath(); g.ellipse(fx, fy, (8 + k * 4) * dpr, (11 + k * 5) * dpr, rand(-.4, .4), 0, Math.PI * 2); g.stroke();
      }
    }
    // 먼지 알갱이
    var n = Math.round(W * H / (180 * dpr * dpr));
    for (i = 0; i < n; i++) {
      g.fillStyle = Math.random() < .5 ? 'rgba(40,34,26,.35)' : 'rgba(210,198,176,.30)';
      var s = rand(.6, 2.2) * dpr;
      g.fillRect(rand(0, W), rand(0, H), s, s);
    }
    return c;
  }

  function size() {
    var r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(r.width * dpr));
    H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W; canvas.height = H;
    grime = makeGrime();
  }

  function paintDirty() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(grime, 0, 0);
  }

  // ---------- 닦기 ----------
  function erase(x0, y0, x1, y1, width) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  function clearedRatio() {
    var step = 12;
    var data = ctx.getImageData(0, 0, W, H).data;
    var clear = 0, total = 0;
    for (var y = 0; y < H; y += step * dpr) {
      for (var x = 0; x < W; x += step * dpr) {
        var idx = ((y | 0) * W + (x | 0)) * 4 + 3;
        total++; if (data[idx] < 40) clear++;
      }
    }
    return total ? clear / total : 0;
  }

  function setSqueegee(xCss, yCss, ang, L) {
    sq.style.setProperty('--L', L + 'px');
    sq.style.transform = 'translate(' + xCss + 'px,' + yCss + 'px) rotate(' + ang + 'rad)';
  }

  // S자 경로: 3줄을 왼→오, 오→왼, 왼→오 로 닦고 끝에서 반원으로 꺾음
  function autoWipe() {
    state = 'auto';
    root.classList.remove('done', 'show-hint');
    var cw = W / dpr, ch = H / dpr;
    var rows = 3, rowH = ch / rows, L = rowH * 1.18;
    var r = rowH / 2;
    var segs = [];
    var xL = -L * .35, xR = cw + L * .35;
    for (var i = 0; i < rows; i++) {
      var y = rowH * (i + .5);
      var ltr = i % 2 === 0;
      segs.push({ type: 'line', x0: ltr ? xL : xR, x1: ltr ? xR : xL, y: y, len: xR - xL });
      if (i < rows - 1) segs.push({ type: 'arc', cx: ltr ? xR : xL, cy: y + r, r: r, dir: ltr ? 1 : -1, len: Math.PI * r });
    }
    var total = segs.reduce(function (a, s) { return a + s.len; }, 0);
    var dur = 3600, start = null, prev = null;
    sq.classList.add('on');

    function pointAt(d) {
      for (var i = 0; i < segs.length; i++) {
        var s = segs[i];
        if (d <= s.len || i === segs.length - 1) {
          var t = Math.min(d / s.len, 1);
          if (s.type === 'line') {
            return { x: s.x0 + (s.x1 - s.x0) * t, y: s.y, a: s.x1 > s.x0 ? 0 : Math.PI };
          }
          var th = -Math.PI / 2 + Math.PI * t; // 위에서 아래로 반원
          var x = s.cx + s.dir * s.r * Math.cos(th);
          var y = s.cy + s.r * Math.sin(th);
          var a = s.dir > 0 ? th + Math.PI / 2 : Math.PI - (th + Math.PI / 2);
          return { x: x, y: y, a: a };
        }
        d -= s.len;
      }
    }
    function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

    function frame(ts) {
      if (state !== 'auto') return;
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var pt = pointAt(ease(p) * total);
      if (prev) erase(prev.x * dpr, prev.y * dpr, pt.x * dpr, pt.y * dpr, L * .98 * dpr);
      prev = pt;
      setSqueegee(pt.x, pt.y, pt.a, L);
      trailSpark(pt.x - Math.cos(pt.a) * 12, pt.y - Math.sin(pt.a) * 12);
      if (p < 1) rafId = requestAnimationFrame(frame);
      else finishClean();
    }
    rafId = requestAnimationFrame(frame);
  }

  // 다 닦였을 때: 크고 잘 보이는 반짝임 + 유리 위 빛 지나감
  function sparkles() {
    sparkBox.innerHTML = '';
    var pw = root.clientWidth || 300;
    var colors = ['', 'gold', 'mint', 'gold'];
    for (var i = 0; i < 22; i++) {
      var el = document.createElement('i');
      el.style.left = rand(6, 94) + '%';
      el.style.top = rand(6, 94) + '%';
      el.style.setProperty('--s', Math.round(rand(.06, .16) * pw) + 'px');
      el.style.setProperty('--dl', (i * 60) + 'ms');
      el.className = colors[i % 4];
      sparkBox.appendChild(el);
    }
    root.classList.remove('flash');
    void root.offsetWidth;
    root.classList.add('flash');
  }

  // 닦는 동안 걸레·밀대 뒤로 작은 반짝임이 따라옴
  var lastTrail = 0;
  function trailSpark(cx, cy) {
    var now = Date.now();
    if (now - lastTrail < 90) return;
    var pw = root.clientWidth || 300, ph = root.clientHeight || 300;
    if (cx < 0 || cy < 0 || cx > pw || cy > ph) return;
    lastTrail = now;
    var el = document.createElement('i');
    el.className = 'trail' + (Math.random() < .5 ? ' gold' : '');
    el.style.left = (cx + rand(-.07, .07) * pw) + 'px';
    el.style.top = (cy + rand(-.07, .07) * pw) + 'px';
    el.style.setProperty('--s', Math.round(rand(.04, .08) * pw) + 'px');
    el.style.setProperty('--dl', '0ms');
    sparkBox.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1000);
  }

  function finishClean() {
    state = 'clean';
    sq.classList.remove('on');
    canvas.classList.add('fade');          // 남은 얼룩까지 부드럽게 사라짐
    root.classList.add('done');
    sparkles();
    later(function () { root.classList.add('show-hint'); }, 900);
    later(resetDirty, 2600);             // 반짝임이 끝나면 다시 얼룩진 유리로
  }

  // 얼룩진 상태에서 안내 문구를 띄우고 손님이 닦기를 기다림.
  // 3초 동안 아무 동작이 없으면 자동으로 닦는 장면을 보여 줌.
  var WAIT_MS = 3000;
  function waitForUser() {
    clearTimers();
    state = 'waiting';
    root.classList.add('show-hint');
    later(autoWipe, WAIT_MS);
  }

  function resetDirty() {
    if (state === 'user') return;
    root.classList.remove('done');
    paintDirty();
    canvas.classList.remove('fade');
    waitForUser();
  }

  // ---------- 직접 닦기 (손걸레) ----------
  var last = null, idleTimer = null, lastCss = null, tilt = 0;
  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr, cx: e.clientX - r.left, cy: e.clientY - r.top };
  }
  function ragWidth() { return (rag.offsetWidth || 80) * .9 * dpr; }
  function moveRag(p) {
    if (lastCss) {
      var vx = p.cx - lastCss.cx;
      tilt = tilt * .7 + Math.max(-18, Math.min(18, vx * 1.2)) * .3;
    }
    lastCss = p;
    var w = rag.offsetWidth || 80;
    rag.style.transform = 'translate(' + (p.cx - w / 2) + 'px,' + (p.cy - w * .4) + 'px) rotate(' + tilt.toFixed(1) + 'deg)';
  }

  canvas.addEventListener('pointerdown', function (e) {
    clearTimers();
    if (state === 'clean' || canvas.classList.contains('fade')) { // 깨끗하면 다시 더럽혀서 닦게
      canvas.classList.remove('fade'); paintDirty(); root.classList.remove('done');
    }
    state = 'user';
    sq.classList.remove('on');
    root.classList.remove('show-hint');
    if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
    last = pos(e);
    moveRag(last);
    rag.classList.add('on', 'press');
    erase(last.x, last.y, last.x + .1, last.y, ragWidth());
  });
  canvas.addEventListener('pointermove', function (e) {
    var p = pos(e);
    if (e.pointerType === 'mouse') { rag.classList.add('on'); moveRag(p); }
    if (state === 'waiting') waitForUser();   // 마우스를 움직이는 동안은 자동 닦기를 미룸
    if (state !== 'user' || !last) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { last = null; rag.classList.remove('press'); return; }
    moveRag(p);
    erase(last.x, last.y, p.x, p.y, ragWidth());
    last = p;
    trailSpark(p.cx, p.cy);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(checkUser, 500);
  });
  function endStroke(e) {
    last = null;
    rag.classList.remove('press');
    if (!e || e.pointerType !== 'mouse' || e.type === 'pointerleave') { rag.classList.remove('on'); lastCss = null; }
    if (state !== 'user') return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(checkUser, 300);
  }
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointerleave', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  // 휴대폰: 닦는 동안 페이지가 같이 스크롤되지 않게 터치 기본 동작을 막음
  ['touchstart', 'touchmove'].forEach(function (t) {
    canvas.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
  });

  function checkUser() {
    if (state !== 'user') return;
    if (clearedRatio() > .62) { finishClean(); }
    else {
      // 손을 떼고 3초가 지나면 자동으로 마저 닦음
      later(function () { if (state === 'user' && !last) { autoWipe(); } }, WAIT_MS);
    }
  }

  // ---------- 시작 ----------
  function start() {
    clearTimers();
    size();
    paintDirty();
    canvas.classList.remove('fade');
    state = 'idle';
    later(autoWipe, 1400);   // 화면 등장 모션이 끝난 뒤 시작
  }

  var resizeT;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var r = canvas.getBoundingClientRect();
      if (Math.round(r.width * dpr) !== W) start();
    }, 250);
  });

  // 메인 화면이라 바로 시작 (등장 모션 뒤)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
