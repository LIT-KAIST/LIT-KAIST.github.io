/* ==========================================================================
   LIT @ KAIST — 공용 움직임 (여러 페이지가 같이 쓰는 동작만 모음)
   - 시간·곡선은 style.css :root 의 토큰(--d1…--d4, --out, --io, --spring)을 읽어 씀.
     "움직임 줄이기" 설정에서는 CSS 가 토큰을 0ms 로 덮고, 여기서도 모든 동작이 즉시 전환으로 바뀜.
   - shake 는 오류에만 씀: 틀린 암호, 검색 결과 없음, 저장 실패, 틀린 토큰, 복사 실패.
   window.LitMotion = { reduced, ms, ease, play, after, shake, roll, rollBox, tabInk, flip, flash, closeThen, t }
   ========================================================================== */
(function (global) {
  var doc = document, root = doc.documentElement;
  var mq = global.matchMedia ? global.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var FALLBACK = { d1: 120, d2: 200, d3: 320, d4: 520,
    out: "cubic-bezier(.2,.7,.2,1)", io: "cubic-bezier(.6,0,.2,1)", spring: "cubic-bezier(.3,1.6,.5,1)" };

  function reduced() { return !!(mq && mq.matches); }
  function token(name) {
    try { return global.getComputedStyle(root).getPropertyValue("--" + name).trim(); } catch (e) { return ""; }
  }
  // 토큰 시간(ms). mult 로 배수를 줄 수 있음: ms("d4", 2)
  function ms(name, mult) {
    if (reduced()) return 0;
    var raw = token(name), v = parseFloat(raw);
    if (isNaN(v)) v = FALLBACK[name] || 0;
    else if (/[0-9.]s$/.test(raw) && !/ms$/.test(raw)) v *= 1000;
    return v * (mult || 1);
  }
  function ease(name) { return token(name) || FALLBACK[name] || "ease"; }

  // 애니메이션이 끝나면 fn 을 한 번만 부름. finish 이벤트는 탭이 뒤에 있으면 늦게 오므로 타이머로도 받침
  function after(anim, dur, fn) {
    var called = false;
    function once() { if (called) return; called = true; fn(); }
    if (anim) anim.onfinish = once;
    setTimeout(once, (dur || 0) + 60);
  }
  // Web Animations 한 번 재생. 움직임 줄이기·미지원이면 재생 없이 done 만 부름
  function play(el, frames, name, easing, done, opts) {
    var d = typeof name === "number" ? (reduced() ? 0 : name) : ms(name);
    if (!el || !el.animate || d <= 0) { if (done) done(); return null; }
    var o = { duration: d, easing: easing || ease("out") };
    if (opts) for (var k in opts) o[k] = opts[k];
    var a = el.animate(frames, o);
    if (done) after(a, d, done);
    return a;
  }

  function lang() { return global.LitI18n ? global.LitI18n.get() : (root.lang === "en" ? "en" : "ko"); }
  function t(ko, en) { return lang() === "en" ? en : ko; }

  /* ---- 흔들림 (오류) ---- */
  function shake(el) {
    if (!el || reduced()) return;
    el.classList.remove("shake");
    void el.offsetWidth;                // 같은 칸을 다시 틀려도 다시 흔들리게
    el.classList.add("shake");
    clearTimeout(el._shakeT);
    el._shakeT = setTimeout(function () { el.classList.remove("shake"); }, ms("d3", 1.15) + 60);
  }

  /* ---- 글자 굴림 ----
     rollBox(host): host 의 글자를 <span class="roll"><span>글자</span></span> 로 감싸 돌려줌(이미 있으면 그대로).
     roll(box, txt, dir): 새 글자가 dir=1 이면 아래에서, -1 이면 위에서 들어오고 옛 글자는 반대로 밀려 나감 */
  function rollBox(host) {
    var box = host.querySelector(".roll");
    if (box) return box;
    box = doc.createElement("span"); box.className = "roll";
    var s = doc.createElement("span"); s.textContent = host.textContent;
    host.textContent = ""; box.appendChild(s); host.appendChild(box);
    return box;
  }
  function roll(box, txt, dir) {
    if (!box) return;
    txt = String(txt); dir = dir || 1;
    var old = box.lastElementChild;
    if (old && old.textContent === txt) return;
    var d = ms("d2");
    if (!d || !box.animate) { box.innerHTML = ""; var only = doc.createElement("span"); only.textContent = txt; box.appendChild(only); return; }
    var nw = doc.createElement("span"); nw.textContent = txt; box.appendChild(nw);
    var e = ease("out");
    nw.animate([{ transform: "translateY(" + dir * 100 + "%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: d, easing: e });
    Array.prototype.forEach.call(box.children, function (o) {
      if (o === nw) return;
      var a = o.animate([{ opacity: 1 }, { transform: "translateY(" + (-dir * 100) + "%)", opacity: 0 }], { duration: d, easing: e, fill: "forwards" });
      after(a, d, function () { if (o.parentNode) o.parentNode.removeChild(o); });
    });
  }

  /* ---- 탭 밑줄 ----
     tabInk(box, { sel: ".tab", key: "이름" }) — 탭을 그리거나 고른 탭이 바뀐 뒤에 부름.
     box 안에 막대(.tab-ink)를 하나 두고 .active 탭 아래로 미끄러뜨림. 탭 줄을 통째로 다시 그리는 곳(뉴스·앨범)은
     key 로 직전 위치를 기억해, 새로 만든 막대가 그 자리에서 출발하게 함. 글꼴 로드·창 크기 변경 때 다시 잼 */
  var inks = [], inkPos = {};
  function inkPlace(bar, p, instant) {
    if (instant) bar.style.transition = "none";
    bar.style.width = p.w + "px";
    bar.style.transform = "translate(" + p.x + "px," + p.y + "px)";
    if (instant) { void bar.offsetWidth; bar.style.transition = ""; }
  }
  function tabInk(box, opts) {
    if (!box) return;
    opts = opts || {};
    var sel = opts.sel || ".tab", key = opts.key || box.id || "";
    var bar = null;
    Array.prototype.forEach.call(box.children, function (c) { if (c.className === "tab-ink") bar = c; });
    var fresh = !bar;
    if (fresh) {
      bar = doc.createElement("i"); bar.className = "tab-ink"; bar.setAttribute("aria-hidden", "true");
      box.appendChild(bar); box.classList.add("has-ink");
    }
    var act = box.querySelector(sel + ".active");
    if (!act) { bar.style.width = "0px"; return; }
    var p = { x: act.offsetLeft, y: act.offsetTop + act.offsetHeight - 2, w: act.offsetWidth };
    var prev = box._ink || (key ? inkPos[key] : null);
    if (fresh || opts.instant) inkPlace(bar, (!opts.instant && prev) || p, true);
    inkPlace(bar, p, false);
    box._ink = p; if (key) inkPos[key] = p;
    if (!inks.some(function (it) { return it.box === box; })) inks.push({ box: box, opts: { sel: sel, key: key } });
  }
  function inkRefit() {
    inks = inks.filter(function (it) { return it.box.isConnected !== false && doc.body.contains(it.box); });
    inks.forEach(function (it) { tabInk(it.box, { sel: it.opts.sel, key: it.opts.key, instant: true }); });
  }
  global.addEventListener("resize", inkRefit);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(inkRefit);
  global.addEventListener("load", inkRefit);

  /* ---- 자리 옮김(FLIP) ----
     flip(items, mutate): mutate() 가 items 의 hidden 을 바꾸면, 남은 것은 옛 자리에서 새 자리로 미끄러지고
     새로 나타난 것은 살짝 작게 시작해 나타남 */
  function flip(items, mutate) {
    items = Array.prototype.slice.call(items);
    var first = items.map(function (x) { return x.getBoundingClientRect(); });
    mutate();
    if (reduced()) return;
    var e = ease("out"), d = ms("d3");
    items.forEach(function (x, i) {
      if (x.hidden || !x.animate) return;
      var a = first[i], l = x.getBoundingClientRect();
      if (!a.width) x.animate([{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: d, easing: e });
      else if (a.left !== l.left || a.top !== l.top)
        x.animate([{ transform: "translate(" + (a.left - l.left) + "px," + (a.top - l.top) + "px)" }, { transform: "none" }], { duration: d, easing: e });
    });
  }

  /* ---- 한 번 강조: cls 를 붙였다가 애니메이션이 끝나면 뗌 (같은 곳을 다시 강조해도 처음부터) ---- */
  function flash(el, cls) {
    if (!el) return;
    cls = cls || "mk";
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el._flashT);
    el._flashT = setTimeout(function () { el.classList.remove(cls); }, Math.max(ms("d4", 3.4), 1800) + 80);
  }

  /* ---- 모달 닫힘: 사라지는 전환(--d2)이 끝난 뒤에 내용 비우기. 그 사이 다시 열리면 취소 ---- */
  function closeThen(modal, fn) {
    clearTimeout(modal._closeT);
    modal._closeT = setTimeout(function () {
      if (modal.getAttribute("aria-hidden") !== "false") fn();
    }, ms("d2") + 30);
  }

  /* ---- 화살표 발사: .arr 를 누르면 화살표가 오른쪽으로 나갔다 왼쪽에서 돌아옴 ---- */
  doc.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest(".arr");
    if (!a || reduced()) return;
    a.classList.remove("go"); void a.offsetWidth; a.classList.add("go");
    setTimeout(function () { a.classList.remove("go"); }, ms("d4") + 40);
  });

  global.LitMotion = {
    reduced: reduced, ms: ms, ease: ease, play: play, after: after, t: t,
    shake: shake, roll: roll, rollBox: rollBox, tabInk: tabInk, flip: flip, flash: flash, closeThen: closeThen
  };
})(window);
