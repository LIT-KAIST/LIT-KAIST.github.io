/* ==========================================================================
   LIT @ KAIST — 공용 움직임 (여러 페이지가 같이 쓰는 동작만 모음)
   - 시간·곡선은 style.css :root 의 토큰(--d1…--d4, --out, --io, --spring)을 읽어 씀.
     "움직임 줄이기" 설정에서는 CSS 가 토큰을 0ms 로 덮고, 여기서도 모든 동작이 즉시 전환으로 바뀜.
   - shake 는 오류에만 씀: 틀린 암호, 검색 결과 없음, 저장 실패, 틀린 토큰, 복사 실패.
   - 기본 창(confirm · prompt · alert)을 대신하는 것: 알림 띠 toast, 제자리 되묻기 ask.
   window.LitMotion = { reduced, ms, ease, play, after, t, shake, roll, rollBox, tabInk, flip, flash, closeThen,
                        toast, ask, collapse, submitState }
   2차(시안 14–23)는 파일 아래쪽 "2차" 묶음에 있고 같은 LitMotion 에 더해짐.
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
  // 움직임 줄이기에서는 CSS 가 --d3·--d4 를 0 으로 두므로 큰 움직임은 0, 짧은 반응(--d1·--d2)은 그대로 나옴
  function ms(name, mult) {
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

  /* ---- 알림 띠 (alert 대신) ----
     toast("글") — 화면 아래에서 올라와 3초 뒤 닫힘(남은 시간은 아래 선이 줄어들며 보여 줌).
     toast("글", { error: true }) — 붉은 띠. 올라온 뒤 한 번 흔들리고, 닫기를 누를 때까지 남음 */
  var TOAST_MS = 3000;   // 읽는 시간(움직임이 아니라 머무는 시간)
  function toast(text, opts) {
    opts = opts || {};
    var err = !!opts.error;
    Array.prototype.forEach.call(doc.querySelectorAll(".toast"), function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
    var el = doc.createElement("div");
    el.className = "toast" + (err ? " err" : "");
    el.setAttribute("role", err ? "alert" : "status");
    var span = doc.createElement("span"); span.textContent = text;
    var x = doc.createElement("button"); x.type = "button"; x.className = "toast-x"; x.textContent = "×";
    x.setAttribute("aria-label", t("닫기", "Close"));
    el.appendChild(span); el.appendChild(x);
    var bar = null;
    if (!err) { bar = doc.createElement("i"); el.appendChild(bar); }
    doc.body.appendChild(el);
    var gone = false;
    function bye() {
      if (gone) return; gone = true;
      play(el, [{ transform: "translate(-50%,0)", opacity: 1 }, { transform: "translate(-50%,8px)", opacity: 0 }], "d1", "ease-in",
        function () { if (el.parentNode) el.parentNode.removeChild(el); }, { fill: "forwards" });
    }
    x.addEventListener("click", bye);
    play(el, [{ transform: "translate(-50%,14px)", opacity: 0 }, { transform: "translate(-50%,0)", opacity: 1 }], "d3", null, function () {
      if (!err) return;
      play(el, [{ transform: "translate(-50%,0)" }, { transform: "translate(calc(-50% - 6px),0)" }, { transform: "translate(calc(-50% + 5px),0)" },
        { transform: "translate(calc(-50% - 3px),0)" }, { transform: "translate(-50%,0)" }], ms("d3", 1.15), "ease");
    });
    if (!err) {
      if (bar && bar.animate && !reduced()) bar.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: TOAST_MS, easing: "linear", fill: "forwards" });
      else if (bar) bar.style.display = "none";
      setTimeout(bye, TOAST_MS);
    }
    return { close: bye, el: el };
  }

  /* ---- 제자리 되묻기 (confirm · prompt 대신) ----
     ask(btn, { text, yes, no, password: { placeholder }, onYes(value, ctl) })
     누른 버튼 자리에 "삭제할까요? [취소] [삭제]" 가 나타남. password 를 주면 그 줄 안에 암호 칸이 들어감.
     ctl.fail()  — 암호 칸을 붉게 + 흔들고 다시 입력받음(틀린 암호)
     ctl.restore() — 원래 버튼으로 되돌림 / ctl.busy(true) — 처리 중 버튼 잠금 */
  function ask(btn, opts) {
    opts = opts || {};
    if (!btn || !btn.parentNode) return null;
    var box = doc.createElement("span"); box.className = "ask"; box.setAttribute("role", "group");
    var q = doc.createElement("span"); q.className = "ask-q"; q.textContent = opts.text || t("삭제할까요?", "Delete this?");
    box.appendChild(q);
    var input = null;
    if (opts.password) {
      input = doc.createElement("input"); input.type = "password"; input.className = "ask-in"; input.autocomplete = "off";
      input.placeholder = opts.password.placeholder || ""; input.setAttribute("aria-label", opts.password.placeholder || "");
      input.addEventListener("input", function () { input.classList.remove("bad"); });
      box.appendChild(input);
    }
    var no = doc.createElement("button"); no.type = "button"; no.className = "ask-no"; no.textContent = opts.no || t("취소", "Cancel");
    var yes = doc.createElement("button"); yes.type = "button"; yes.className = "ask-yes"; yes.textContent = opts.yes || t("삭제", "Delete");
    box.appendChild(no); box.appendChild(yes);
    btn.parentNode.replaceChild(box, btn);
    play(box, [{ opacity: 0, transform: "translateX(10px)" }, { opacity: 1, transform: "none" }], "d2");
    (input || yes).focus();
    var ctl = {
      el: box, input: input,
      restore: function () { if (box.parentNode) { box.parentNode.replaceChild(btn, box); } },
      busy: function (on) { yes.disabled = no.disabled = !!on; if (input) input.disabled = !!on; },
      fail: function () {
        ctl.busy(false);
        if (input) { input.classList.add("bad"); shake(input); input.focus(); input.select(); } else shake(box);
      }
    };
    function go() { if (opts.onYes) opts.onYes(input ? input.value.trim() : "", ctl); }
    function cancel() { ctl.restore(); try { btn.focus(); } catch (e) {} }
    yes.addEventListener("click", function (e) { e.stopPropagation(); go(); });
    no.addEventListener("click", function (e) { e.stopPropagation(); cancel(); });
    box.addEventListener("click", function (e) { e.stopPropagation(); });   // 카드 전체가 눌리는 곳(뉴스 칸)에서 새지 않게
    box.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.stopPropagation(); cancel(); }
      else if (e.key === "Enter" && e.target === input) { e.preventDefault(); go(); }
    });
    return ctl;
  }

  /* ---- 행 접힘: 지운 줄이 높이를 잃으며 사라지고 아래 줄이 올라옴. 끝나면 done ---- */
  function collapse(row, done) {
    if (!row) { if (done) done(); return; }
    var h = row.offsetHeight;
    row.style.overflow = "hidden";
    play(row, [{ height: h + "px", opacity: 1 }, { height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, opacity: 0 }],
      "d3", null, done, { fill: "forwards" });
  }

  /* ---- 저장 버튼: 원으로 변형 ----
     submitState(btn, "busy")  — 폭이 줄어 원이 되고 그 안에서 돌아감
     submitState(btn, "done")  — 원 안에 체크가 그려짐
     submitState(btn, "fail")  — 원래 폭으로 돌아오며 붉어지고 흔들림 (저장 실패)
     submitState(btn, "")      — 처음 모양으로 */
  var SUB_ICONS =
    '<svg class="sm-sp" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>' +
    '<svg class="sm-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function submitState(btn, state) {
    if (!btn) return;
    if (!btn.querySelector(".sm-lb")) {           // 글자만 있는 버튼을 한 번 감쌈(다른 코드가 글자를 바꿨으면 다시)
      var txt = btn.textContent;
      btn.textContent = "";
      var lb = doc.createElement("span"); lb.className = "sm-lb"; lb.textContent = txt;
      btn.appendChild(lb); btn.insertAdjacentHTML("beforeend", SUB_ICONS);
      btn.classList.add("sub-m");
    }
    var was = btn.classList.contains("busy") || btn.classList.contains("done");
    clearTimeout(btn._subT);
    if (state === "busy") {
      if (!was) { btn._w = btn.offsetWidth; btn.style.width = btn._w + "px"; void btn.offsetWidth; }
      btn.classList.remove("done", "fail"); btn.classList.add("busy");
      btn.style.width = btn.offsetHeight + "px";
      btn.setAttribute("aria-busy", "true");
      return;
    }
    btn.removeAttribute("aria-busy");
    if (state === "done") { btn.classList.remove("busy", "fail"); btn.classList.add("done"); return; }
    btn.classList.remove("busy", "done");
    btn.classList.toggle("fail", state === "fail");
    if (was && btn._w) {
      btn.style.width = btn._w + "px";
      btn._subT = setTimeout(function () { btn.style.width = ""; }, ms("d3") + 40);
    } else btn.style.width = "";
    if (state === "fail") shake(btn);
  }

  global.LitMotion = {
    reduced: reduced, ms: ms, ease: ease, play: play, after: after, t: t,
    shake: shake, roll: roll, rollBox: rollBox, tabInk: tabInk, flip: flip, flash: flash, closeThen: closeThen,
    toast: toast, ask: ask, collapse: collapse, submitState: submitState
  };
})(window);

/* ==========================================================================
   2차 (시안 14–23) — 위의 LitMotion 에 더함
   ========================================================================== */
(function (global) {
  var M = global.LitMotion, doc = document, root = doc.documentElement;
  if (!M) return;

  /* ---- 페이지 이동 진행 띠 ----
     같은 사이트의 다른 페이지로 가는 링크를 누르면 맨 위 띠가 70%까지 가고(떠나는 페이지),
     새 페이지에서 끝까지 찬 뒤 사라진다. 누른 시각을 sessionStorage 로 넘겨 이어 붙임 */
  (function navBar() {
    if (M.reduced() || !doc.body) return;
    var KEY = "lit-nav", bar = doc.createElement("i");
    bar.className = "nav-bar"; bar.setAttribute("aria-hidden", "true");
    doc.body.appendChild(bar);
    function clear() { if (bar.getAnimations) bar.getAnimations().forEach(function (a) { a.cancel(); }); }
    function finish() {
      if (!bar.animate) return;
      clear();
      var d = M.ms("d2");
      var a = bar.animate([{ transform: "scaleX(.7)", opacity: 1 }, { transform: "scaleX(1)", opacity: 1 }], { duration: d, fill: "forwards" });
      M.after(a, d, function () {
        bar.animate([{ transform: "scaleX(1)", opacity: 1 }, { transform: "scaleX(1)", opacity: 0 }], { duration: d, fill: "forwards" });
      });
    }
    var at = 0;
    try { at = +global.sessionStorage.getItem(KEY) || 0; global.sessionStorage.removeItem(KEY); } catch (e) {}
    if (at && Date.now() - at < 8000) finish();
    doc.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== global.location.origin) return;
      if (a.pathname === global.location.pathname && a.search === global.location.search) return;   // 같은 페이지 안 이동
      try { global.sessionStorage.setItem(KEY, String(Date.now())); } catch (err) {}
      if (!bar.animate) return;
      clear();
      bar.animate([{ transform: "scaleX(0)", opacity: 1 }, { transform: "scaleX(.7)", opacity: 1 }],
        { duration: M.ms("d4", 1.5), easing: M.ease("out"), fill: "forwards" });
    });
    // 뒤로 가기로 저장된 화면이 다시 뜰 때 띠가 남아 있지 않게
    global.addEventListener("pageshow", function (e) { if (e.persisted) clear(); });
  })();

  /* ---- 처음 한 번만: 같은 대상·같은 이름으로 다시 부르면 false ---- */
  function first(el, key) { key = "_m1_" + key; if (!el || el[key]) return false; el[key] = true; return true; }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  /* ---- 로딩 자리표시 ----
     skeleton(mount, n, kind): CSV 를 받기 전 mount 에 빛이 흐르는 줄을 채움. kind: "" 줄 / "grid" 카드 격자 / "min" 짧은 줄(댓글) */
  M.skeleton = function (mount, n, kind) {
    if (!mount) return;
    var h = '<div class="sk' + (kind ? " sk-" + kind : "") + '" role="status"><span class="sk-sr">' + M.t("불러오는 중…", "Loading…") + "</span>";
    for (var i = 0; i < (n || 6); i++) h += "<i></i>";
    mount.innerHTML = h + "</div>";
  };

  /* ---- 목록 등장 ----
     enter(mount, sel): mount 를 처음 그렸을 때 한 번만. 화면에 보이는 항목 최대 8개가 차례로 올라옴.
     탭·검색·필터로 다시 그릴 때는(같은 mount 로 다시 부르면) 아무 일도 하지 않음 */
  M.enter = function (mount, sel, max) {
    if (!first(mount, "enter") || M.reduced()) return;
    var vh = global.innerHeight, n = 0, picked = [];
    max = max || 8;
    each(mount.querySelectorAll(sel), function (el) {
      if (n >= max) return;
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh || !r.height) return;
      el.style.setProperty("--i", n++); el.classList.add("stg"); picked.push(el);
    });
    setTimeout(function () {
      picked.forEach(function (el) { el.classList.remove("stg"); el.style.removeProperty("--i"); });
    }, M.ms("d4") + n * M.ms("d1") * 0.45 + 120);
  };

  /* ---- 숫자 세기 ----
     countUp(root, sel): root 안의 순수한 숫자(뒤에 '개'·'명' 같은 짧은 단위는 허용)를 0 에서 올려 셈. root 당 한 번만.
     세는 동안 다른 코드가 값을 바꾸면(검색으로 개수가 바뀌는 등) 바로 멈추고 그 값을 둠 */
  function countEl(el) {
    var m = /^(\d{1,6})(\D{0,2})$/.exec((el.textContent || "").trim());
    if (!m || !+m[1]) return;
    var to = +m[1], suf = m[2], dur = M.ms("d4", 2.1) || 1100, t0 = 0, last = null;   // 가벼운 움직임: 움직임 줄이기에서도 셈
    var w = el.getBoundingClientRect().width;
    el.classList.add("cnt-run"); el.style.minWidth = w + "px";
    function done() { el.classList.remove("cnt-run"); el.style.minWidth = ""; }
    function frame(now) {
      if (!t0) t0 = now;
      if (last !== null && el.textContent !== last) { done(); return; }
      var k = Math.min(1, (now - t0) / dur);
      el.textContent = last = Math.round(to * (1 - Math.pow(1 - k, 4))) + suf;
      if (k < 1) global.requestAnimationFrame(frame); else done();
    }
    el.textContent = last = "0" + suf;
    global.requestAnimationFrame(frame);
  }
  M.countUp = function (root, sel) {
    if (!first(root, "count")) return;
    each(root.querySelectorAll(sel || ".tab-count"), countEl);
  };

  /* ---- 사진 로딩: 흐림에서 선명하게 ----
     blurIn(el): 지금 흐린 상태에서 선명해짐. watchImgs(root, sel): 아직 받는 중인 img 만 골라, 다 받아지면 blurIn.
     캐시에서 바로 뜬 사진(이미 complete 이거나 60ms 안에 뜬 것)은 효과 없이 그대로 둠 */
  M.blurIn = function (el) {
    if (!el || M.reduced()) return;
    el.classList.add("img-ld"); void el.offsetWidth;
    el.classList.add("img-in"); el.classList.remove("img-ld");
    clearTimeout(el._blurT);
    el._blurT = setTimeout(function () { el.classList.remove("img-in"); }, M.ms("d4", 1.5) + 80);
  };
  M.watchImgs = function (root, sel) {
    if (!root || M.reduced()) return;
    var t0 = Date.now();
    each(root.querySelectorAll(sel), function (img) {
      if (img.complete || img._blurW) return;
      img._blurW = true;
      img.addEventListener("load", function () { if (Date.now() - t0 > 60) M.blurIn(img); }, { once: true });
    });
  };

  /* ---- 사진 등장: 커튼 + 줌아웃 ----
     curtain(frames): 사진 틀(안에 img·video 가 바로 들어 있는 요소)이 화면에 처음 들어오고 사진이 준비되면 한 번 걷힘.
     같이 들어온 틀은 --i 순서로 조금씩 늦게. 4초가 지나도 준비되지 않으면 그냥 보여 줌 */
  M.curtain = function (frames) {
    if (M.reduced() || !("IntersectionObserver" in global)) return;
    if (frames && frames.nodeType) frames = [frames];
    var io = new global.IntersectionObserver(function (es) {
      var k = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        open(e.target, k++);
      });
    }, { threshold: 0.15 });
    function open(el, i) {
      var media = el.querySelector("img, video"), gone = false;
      function go() {
        if (gone) return; gone = true;
        el.style.setProperty("--i", Math.min(i, 8));
        el.classList.remove("cur-w"); el.classList.add("cur"); void el.offsetWidth;
        el.classList.add("cur-in");
        setTimeout(function () { el.classList.remove("cur", "cur-in"); el.style.removeProperty("--i"); },
          M.ms("d4", 2.6) + 8 * M.ms("d1") * 0.45 + 120);
      }
      if (!media || media.complete || media.readyState >= 2 || media.tagName === "VIDEO") go();
      else { media.addEventListener("load", go, { once: true }); media.addEventListener("error", go, { once: true }); setTimeout(go, 4000); }
    }
    each(frames || [], function (el) {
      if (!first(el, "cur")) return;
      el.classList.add("cur-w"); io.observe(el);   // 기다리는 동안은 투명하게만(잘라 두면 관찰자가 '안 보임'으로 봄)
    });
  };

  /* ---- 손을 따라온 것이 제자리로 돌아가는 감쇠 진동 (바운스·끌기 공용) ----
     springBack(from, set): set(값) 을 매 프레임 부르며 from → 0 으로 한 번 넘쳤다 돌아옴. 다시 부르면 앞의 것은 멈춤 */
  function springBack(from, set) {
    var id = (set._g = (set._g || 0) + 1), t0 = 0;
    if (M.reduced() || !from) { set(0); return; }
    global.requestAnimationFrame(function f(now) {
      if (set._g !== id) return;
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      if (t < 1.15) { set(from * Math.exp(-6.5 * t) * Math.cos(10 * t)); global.requestAnimationFrame(f); }
      else set(0);
    });
  }
  M.springBack = springBack;

  /* ---- 바닥 바운스 (고무줄) ----
     페이지 끝에서 더 내리면 본문+푸터가 저항을 받으며 따라 올라오고(최대 90px), 손을 떼면 한 번 넘쳤다 돌아온다.
     · transform 은 헤더를 뺀 본문(main)과 푸터에만 건다 — 헤더까지 포함한 조상에 걸면 sticky·fixed 가 깨짐
     · 모달·라이트박스가 열려 있거나(스크롤 잠금) 안쪽 스크롤 영역·입력칸 위에서는 동작하지 않음
     · macOS·iOS 는 브라우저 자체 탄성이 있어 겹치지 않게 끈다(휠이 있는 Windows·Linux 에서만 동작).
       주소에 ?bounce=on 을 붙이면 Apple 기기에서도 켜고, 그때는 브라우저 탄성을 끈다(overscroll-behavior)
     M.bounce(deltaY, targets): 직접 휠을 다루는 홈(index.html)이 마지막 구획에서 부름. 처리했으면 true */
  (function () {
    var ua = global.navigator || {}, apple = /Mac|iPhone|iPad|iPod/.test(ua.platform || "") || /Macintosh|iPhone|iPad/.test(ua.userAgent || "");
    var force = /[?&]bounce=on\b/.test(global.location.search);
    var on = !M.reduced() && (force || !apple);
    var MAX = 90, pull = 0, timer = 0, els = null;
    if (on && force && apple) root.style.overscrollBehaviorY = "none";
    function set(p) {
      pull = p;
      for (var i = 0; i < els.length; i++) els[i].style.transform = p ? "translateY(" + (-p).toFixed(1) + "px)" : "";
    }
    function release() { var f = pull; pull = 0; springBack(f, set); }
    function add(d) {
      set._g = (set._g || 0) + 1;                      // 돌아가던 중이면 멈추고 다시 손을 따라감
      var p = Math.max(0, pull);
      set(Math.max(0, Math.min(MAX, p + d * (d > 0 ? 1 - p / MAX : 1))));   // 당길수록 저항이 커짐
      clearTimeout(timer); timer = setTimeout(release, 130);
    }
    M.bounce = function (dy, targets) {
      if (!on || !(dy > 0 || pull > 0)) return false;
      if (!els || targets) els = targets || doc.querySelectorAll("main, .site-footer");
      if (!els.length) return false;
      add(dy * 0.3);
      return true;
    };
    function blocked(e) {
      if (M.bounceManual || doc.body.style.overflow === "hidden") return true;   // 홈은 직접 부름 / 모달이 스크롤을 잠근 동안
      if (doc.querySelector('.lightbox[aria-hidden="false"], .news-modal[aria-hidden="false"], .admin-modal[aria-hidden="false"], .acm-modal[aria-hidden="false"], .nav-open')) return true;
      for (var n = e.target; n && n !== doc.body && n.nodeType === 1; n = n.parentNode) {
        if (n.tagName === "TEXTAREA" || n.tagName === "SELECT") return true;
        if (n.scrollHeight > n.clientHeight + 1) {
          var oy = global.getComputedStyle(n).overflowY;
          if (oy === "auto" || oy === "scroll") return true;
        }
      }
      return false;
    }
    if (on) global.addEventListener("wheel", function (e) {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      var dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      var end = global.innerHeight + global.pageYOffset >= root.scrollHeight - 1;
      if (!((dy > 0 && end) || pull > 0) || blocked(e)) return;
      M.bounce(dy);
    }, { passive: true });   // passive: 휠 스크롤이 스크립트를 기다리지 않게(Windows 에서 스크롤이 끊기던 원인). 바닥에서는 어차피 더 내려갈 곳이 없어 막을 필요가 없음
  })();

  /* ---- 연도 띠 고정 + 숫자 굴림 (논문·특허 목록) ----
     yearBar(mount): 지금 읽는 연도를 헤더 바로 아래에 붙여 두고, 다음 연도로 넘어가면 숫자가 스크롤 방향으로 굴러 바뀜.
     첫 연도 제목이 헤더 밑으로 들어간 뒤에만 나타나므로 탭·검색칸과 겹치지 않음. mount 를 다시 그려도 그대로 동작 */
  M.yearBar = function (mount) {
    if (!first(mount, "ybar") || !mount.parentNode) return;
    var header = doc.querySelector(".site-header");
    var wrap = doc.createElement("div"); wrap.className = "year-bar"; wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML = '<div class="yb-in"><span class="roll"><span></span></span></div>';
    mount.parentNode.insertBefore(wrap, mount);
    var rollEl = wrap.querySelector(".roll"), cur = "", lastY = global.pageYOffset, ticking = false;
    function hh() { return header ? header.offsetHeight : 0; }
    function fit() { wrap.style.top = hh() + "px"; }
    function paint() {
      ticking = false;
      var y = global.pageYOffset, dir = y >= lastY ? 1 : -1; lastY = y;
      var line = hh() + wrap.firstChild.offsetHeight, hs = mount.querySelectorAll(".year"), now = "";
      for (var i = 0; i < hs.length; i++) {
        if (hs[i].getBoundingClientRect().top <= line) now = (hs[i].firstChild && hs[i].firstChild.nodeValue || "").trim(); else break;
      }
      var show = !!now && mount.getBoundingClientRect().bottom > line + 40;
      wrap.classList.toggle("on", show);
      if (show && now !== cur) {
        if (cur && wrap._was) M.roll(rollEl, now, dir); else rollEl.innerHTML = "<span></span>", rollEl.firstChild.textContent = now;
        cur = now;
      }
      wrap._was = show;
    }
    function onScroll() { if (!ticking) { ticking = true; global.requestAnimationFrame(paint); } }
    fit(); paint();
    global.addEventListener("scroll", onScroll, { passive: true });
    global.addEventListener("resize", function () { fit(); onScroll(); });
  };

  /* ---- 드롭다운 판 ----
     한 장의 판(.nav-pane)이 열린 메뉴 뒤로 옮겨 다니며 크기를 바꾼다. 메뉴(.dropdown-menu) 자체는 제자리에 있어
     링크 순서와 키보드 이동(Tab 으로 들어가면 열림)이 그대로다. 좁은 화면(980px 이하)에서는 모바일 메뉴가 대신함 */
  (function navPane() {
    var nav = doc.querySelector(".site-header .nav"); if (!nav) return;
    var drops = [].slice.call(nav.querySelectorAll(".dropdown")); if (!drops.length) return;
    var narrow = global.matchMedia ? global.matchMedia("(max-width: 980px) and (pointer: coarse)") : { matches: false };
    var pane = doc.createElement("i"); pane.className = "nav-pane"; pane.setAttribute("aria-hidden", "true");
    nav.appendChild(pane); nav.classList.add("has-pane");
    var cur = -1, closeT = 0;
    function open(i) {
      clearTimeout(closeT);
      if (narrow.matches || i === cur) return;
      var d = drops[i], menu = d.querySelector(".dropdown-menu");
      if (cur < 0) {                       // 처음 열 때: 미끄러지지 않고 제자리에서 나타남
        pane.classList.add("snap"); void pane.offsetWidth;
        global.requestAnimationFrame(function () { global.requestAnimationFrame(function () { pane.classList.remove("snap"); }); });
      }
      // 판은 메뉴가 실제로 놓이는 자리(그 메뉴 제목의 왼쪽 아래)를 따라간다. 창이 좁아 메뉴가 두 줄로 접혀도 맞고,
      // 메뉴가 화면 오른쪽 밖으로 나가면 메뉴와 판을 함께 안쪽으로 당김
      var x = d.offsetLeft, y = d.offsetTop + d.offsetHeight, w = menu.offsetWidth;
      var over = nav.getBoundingClientRect().left + x + w - (doc.documentElement.clientWidth - 8);
      var shift = over > 0 ? -Math.min(over, nav.getBoundingClientRect().left + x - 8) : 0;
      menu.style.left = shift ? shift + "px" : "";
      pane.style.width = w + "px"; pane.style.height = menu.offsetHeight + "px";
      pane.style.transform = "translate(" + (x + shift) + "px," + y + "px)";
      pane.classList.add("open");
      drops.forEach(function (x, k) {
        x.querySelector(".dropdown-menu").style.setProperty("--dir", cur < 0 ? 0 : (k < i ? -1 : 1));   // 왼쪽 메뉴는 왼쪽으로, 오른쪽 메뉴는 오른쪽으로 밀려 나감
        x.classList.toggle("is-open", k === i);
      });
      cur = i;
    }
    function close(now) {
      clearTimeout(closeT);
      closeT = setTimeout(function () {
        pane.classList.remove("open");
        drops.forEach(function (x) { x.classList.remove("is-open"); x.querySelector(".dropdown-menu").style.setProperty("--dir", 0); });
        cur = -1;
      }, now ? 0 : 140);
    }
    drops.forEach(function (d, i) {
      d.addEventListener("mouseenter", function () { open(i); });
      d.addEventListener("mouseleave", function () { close(); });
      d.addEventListener("focusin", function () { open(i); });
      d.addEventListener("focusout", function (e) { if (!d.contains(e.relatedTarget)) close(); });
    });
    doc.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || cur < 0) return;
      var d = drops[cur], inMenu = d.querySelector(".dropdown-menu").contains(doc.activeElement);
      if (inMenu) d.querySelector(".drop-toggle").focus();    // 포커스가 메뉴 안에 있으면 그 메뉴 제목으로 돌려보냄
      close(true);
    });
    global.addEventListener("resize", function () { if (cur >= 0) close(true); });
  })();

  /* ---- 모바일 메뉴 (980px 이하) ----
     헤더에 두 줄 버튼을 넣고, 누르면 메뉴(.nav)가 버튼 자리에서 원으로 퍼져 화면을 덮는다.
     aria-expanded · Esc 닫기 · 포커스 가두기 · 본문 스크롤 잠금 · 언어 전환(메뉴 안에 그대로 있음) */
  (function mobileNav() {
    var header = doc.querySelector(".site-header"), nav = header && header.querySelector(".nav"), brand = header && header.querySelector(".brand");
    if (!nav || !brand) { root.classList.remove("js-nav"); return; }   // 버튼을 넣을 수 없는 페이지는 예전처럼 여러 줄 메뉴
    var narrow = global.matchMedia ? global.matchMedia("(max-width: 980px) and (pointer: coarse)") : null;
    var btn = doc.createElement("button"); btn.type = "button"; btn.className = "nav-btn";
    btn.innerHTML = "<i></i><i></i>";
    if (!nav.id) nav.id = "siteNav";
    btn.setAttribute("aria-controls", nav.id); btn.setAttribute("aria-expanded", "false");
    brand.parentNode.insertBefore(btn, brand.nextSibling);
    root.classList.add("js-nav");
    [].forEach.call(nav.children, function (el, i) { el.style.setProperty("--i", i); });
    var isOpen = false, prevOverflow = "";
    function label() { btn.setAttribute("aria-label", isOpen ? M.t("메뉴 닫기", "Close menu") : M.t("메뉴 열기", "Open menu")); }
    function place() {                      // 메뉴 면의 위치(헤더 바로 아래)와 원이 퍼지는 중심(버튼)
      var hb = header.getBoundingClientRect().bottom, r = btn.getBoundingClientRect();
      nav.style.setProperty("--nav-top", Math.max(0, hb) + "px");
      nav.style.setProperty("--nav-x", (r.left + r.width / 2) + "px");
      nav.style.setProperty("--nav-y", (r.top + r.height / 2 - hb) + "px");
    }
    function set(open, keepFocus) {
      if (open === isOpen) return;
      isOpen = open;
      if (open) { place(); prevOverflow = doc.body.style.overflow; doc.body.style.overflow = "hidden"; nav.scrollTop = 0; }
      else doc.body.style.overflow = prevOverflow;
      root.classList.toggle("nav-open", open);
      btn.setAttribute("aria-expanded", String(open)); label();
      if (!open && !keepFocus) btn.focus();
    }
    function items() {
      return [btn].concat([].filter.call(nav.querySelectorAll("a[href], button"), function (el) { return el.getClientRects().length > 0; }));
    }
    label(); doc.addEventListener("lit:lang", label);
    doc.addEventListener("DOMContentLoaded", label);   // i18n.js 가 뒤에 실행되므로, 저장된 언어가 정해진 뒤 한 번 더
    btn.addEventListener("click", function () { set(!isOpen, true); });
    nav.addEventListener("click", function (e) { if (isOpen && e.target.closest("a[href]")) set(false, true); });   // 링크를 누르면 닫고 이동
    doc.addEventListener("keydown", function (e) {
      if (!isOpen) return;
      if (e.key === "Escape") { e.preventDefault(); set(false); return; }
      if (e.key !== "Tab") return;
      var list = items(), firstEl = list[0], lastEl = list[list.length - 1], a = doc.activeElement;
      if (list.indexOf(a) < 0) { e.preventDefault(); firstEl.focus(); }
      else if (e.shiftKey && a === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && a === lastEl) { e.preventDefault(); firstEl.focus(); }
    });
    function onMq() { if (isOpen && narrow && !narrow.matches) set(false, true); }
    if (narrow) { if (narrow.addEventListener) narrow.addEventListener("change", onMq); else if (narrow.addListener) narrow.addListener(onMq); }
    global.addEventListener("resize", function () { if (isOpen) place(); });
    global.addEventListener("pageshow", function (e) { if (e.persisted) set(false, true); });
  })();

  /* ---- 끌어 넘기기: 관성 + 끝에서 고무줄 (가로 스크롤 목록) ----
     dragScroll(track): 마우스로 잡고 끌면 손을 따라오고, 놓으면 던진 속도로 미끄러지다 멈춘다(프레임마다 ×0.94).
     끝을 넘겨 끌면 35%만 따라오고 놓으면 되돌아온다. 터치는 브라우저의 스크롤을 그대로 쓴다.
     돌려주는 kick(dir): 버튼으로 끝에 닿았을 때 가던 쪽으로 14px 밀렸다 돌아오는 같은 '끝' 표시 */
  M.dragScroll = function (track) {
    if (!track) return null;
    var down = false, drag = false, x0 = 0, lx = 0, lt = 0, v = 0, over = 0, raf = 0, pid = null;
    function max() { return track.scrollWidth - track.clientWidth; }
    function setOver(p) { over = p; track.style.transform = p ? "translateX(" + p.toFixed(1) + "px)" : ""; }
    function kick(dir, px) {
      if (M.reduced() || !track.animate) return;
      track.animate([{ transform: "none" }, { transform: "translateX(" + (-(px || 14) * dir) + "px)" }, { transform: "none" }],
        { duration: M.ms("d3"), easing: M.ease("out") });
    }
    function end() { track.classList.remove("is-drag"); }
    function glide() {
      var m = max(), s = track.scrollLeft - v * 16;
      v *= 0.94;
      if (s <= 0 || s >= m) {                          // 미끄러지다 끝에 닿음 → 남은 속도만큼 밀렸다 돌아옴
        track.scrollLeft = s <= 0 ? 0 : m;
        var hit = Math.min(28, Math.abs(v) * 30);
        if (hit > 3) kick(s <= 0 ? -1 : 1, hit);
        end(); return;
      }
      track.scrollLeft = s;
      if (Math.abs(v) > 0.02) raf = global.requestAnimationFrame(glide); else end();
    }
    track.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true; drag = false; pid = e.pointerId; x0 = lx = e.clientX; lt = global.performance.now(); v = 0;
      global.cancelAnimationFrame(raf); setOver._g = (setOver._g || 0) + 1;
    });
    track.addEventListener("pointermove", function (e) {
      if (!down || e.pointerId !== pid) return;
      var now = global.performance.now(), dx = e.clientX - lx;
      if (!drag) {
        if (Math.abs(e.clientX - x0) < 5) return;
        drag = true; track.classList.add("is-drag");
        try { track.setPointerCapture(pid); } catch (err) {}
        var sel = global.getSelection && global.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges();
      }
      var m = max(), s = track.scrollLeft - dx;
      if (over || s < 0 || s > m) {                    // 끝을 넘겨 끌기: 35%만 따라옴
        var o = over + dx * 0.35;
        if ((track.scrollLeft <= 0 && o > 0) || (track.scrollLeft >= m && o < 0)) { if (!M.reduced()) setOver(o); }
        else { setOver(0); track.scrollLeft = s; }
      } else track.scrollLeft = s;
      v = dx / Math.max(1, now - lt); lx = e.clientX; lt = now;
    });
    function up(e) {
      if (!down || (e && e.pointerId !== pid)) return;
      down = false;
      if (!drag) return;
      // 끌고 난 뒤에 따라오는 click 은 한 번 막음 (끌기가 링크·버튼을 누른 것이 되지 않게)
      var stop = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
      track.addEventListener("click", stop, true);
      setTimeout(function () { track.removeEventListener("click", stop, true); }, 0);
      if (over) { springBack(over, setOver); end(); return; }
      if (M.reduced() || global.performance.now() - lt > 80) { end(); return; }   // 멈췄다 놓으면 관성 없음
      raf = global.requestAnimationFrame(glide);
    }
    track.addEventListener("pointerup", up);
    track.addEventListener("pointercancel", up);
    track.addEventListener("dragstart", function (e) { e.preventDefault(); });
    return { kick: kick };
  };

  /* ---- 끌어서 닫기 ----
     dragClose(o): o.handle 을 위아래로 끌면 o.panel 이 따라오며 작아지고 o.dim(값 1→0) 으로 배경이 옅어진다.
     70px 넘게 끌고 놓으면 o.close() 를 부르고(창은 끌린 자리에 그대로 → 닫힘 연출이 거기서 이어짐), 덜 끌면 되돌아온다.
     o.can(e): 지금 끌어도 되는지. 돌려주는 reset(): 닫힌 뒤 창을 제자리로 */
  M.dragClose = function (o) {
    var h = o.handle, p = o.panel, y0 = null, x0 = 0, dy = 0, drag = false, pid = null;
    function set(v) {
      dy = v;
      p.style.transform = v ? "translateY(" + v.toFixed(1) + "px) scale(" + (1 - Math.min(0.3, Math.abs(v) / 500)).toFixed(3) + ")" : "";
      o.dim(v ? 1 - Math.min(1, Math.abs(v) / 170) : 1);
    }
    function reset() { set._g = (set._g || 0) + 1; p.style.transition = ""; set(0); h.classList.remove("is-drag"); }
    if (M.reduced()) return { reset: reset };
    h.addEventListener("pointerdown", function (e) {
      if (e.button || (o.can && !o.can(e))) return;
      y0 = e.clientY; x0 = e.clientX; drag = false; pid = e.pointerId; set._g = (set._g || 0) + 1;
    });
    h.addEventListener("pointermove", function (e) {
      if (y0 === null || e.pointerId !== pid) return;
      var ddy = e.clientY - y0, ddx = e.clientX - x0;
      if (!drag) {
        if (Math.abs(ddy) < 8) return;
        if (Math.abs(ddx) > Math.abs(ddy)) { y0 = null; return; }    // 가로로 움직이면 끌어 닫기가 아님
        drag = true; h.classList.add("is-drag");
        try { h.setPointerCapture(pid); } catch (err) {}
      }
      set(ddy);
    });
    function up(e) {
      if (y0 === null || (e && e.pointerId !== pid)) return;
      y0 = null;
      if (!drag) return;
      h.classList.remove("is-drag");
      var stop = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
      h.addEventListener("click", stop, true);
      setTimeout(function () { h.removeEventListener("click", stop, true); }, 0);
      if (Math.abs(dy) > 70) o.close(dy); else springBack(dy, set);
    }
    h.addEventListener("pointerup", up);
    h.addEventListener("pointercancel", up);
    h.addEventListener("dragstart", function (e) { e.preventDefault(); });
    return { reset: reset };
  };

  /* ---- 스포트라이트 카드: .spots 묶음 위에서 커서 위치를 각 .spot 에 알려 줌 (마우스가 있는 기기에서만) ---- */
  if (global.matchMedia && global.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    doc.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || !e.target.closest) return;
      var g = e.target.closest(".spots"); if (!g) return;
      each(g.querySelectorAll(".spot"), function (c) {
        var r = c.getBoundingClientRect();
        c.style.setProperty("--mx", (e.clientX - r.left) + "px");
        c.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    }, { passive: true });
  }
})(window);
