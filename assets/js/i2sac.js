/* ==========================================================================
   LIT @ KAIST — I²SAC(지능통감융합연구센터) 페이지
   - data/i2sac_members.csv 를 읽어 (1) 참여연구원 세부별 목록,
     (2) 연구 체계 세부 항목의 "참여" 줄, (3) 상단 참여교수 수를 채웁니다.
   - 링크: http(s) 는 새 탭(바깥 화살표 아이콘), 사이트 내부 경로는 같은 탭, 비어 있으면 숨김.
   - 연구 기간 파노라마: 지난 차년도/올해/남은 차년도를 구분하고, 좌우 버튼으로
     넘기며, 처음에는 올해(진행 중) 차년도가 보이도록 스크롤해 둡니다.
   - 시나리오 그림 속 (N세부) 박스·조직도의 세부를 누르면 해당 세부과제로 이동해 잠깐 강조합니다.
   - 메뉴(I²SAC ▾)의 섹션 링크는 바로 점프하지 않고 부드럽게 스크롤해 도착합니다.
     다른 페이지에서 들어올 때는 i2sac.html <head> 가 해시를 잠시 떼어 두고(__i2Hash), 여기서 위에서부터 스크롤.
   ========================================================================== */
(function (global) {
  var P = global.Pubs;
  var rows = null;
  var reduceMotion = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function lang() { return global.LitI18n ? global.LitI18n.get() : "ko"; }
  // 한/영 칸 중 현재 언어 우선, 없으면 다른 언어로 폴백
  function pick(r, k) {
    var ko = r[k] || "", en = r[k + "_en"] || "";
    return lang() === "en" ? (en || ko) : (ko || en);
  }
  // [주 이름, 보조 이름] — 현재 언어 이름을 앞에
  function names(r) {
    var ko = r.name_korean || "", en = r.name_english || "";
    return lang() === "en" ? [en || ko, ko] : [ko || en, en];
  }
  function subLabel(n) { return lang() === "en" ? "Sub-project " + n : "제" + n + "세부"; }
  // 세부 제목은 연구 체계 항목(.i2-sub-title)의 문구를 그대로 사용 — 한 곳만 고치면 됨
  function subTitle(n) {
    var h = document.querySelector('.i2-sub[data-sub="' + n + '"] .i2-sub-title');
    return h ? (h.getAttribute("data-" + lang()) || h.textContent) : "";
  }

  var EXT_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';
  function link(r) {
    var u = (r["링크"] || "").trim();
    if (!u) return "";
    var label = (r["연구실"] || "").trim() || (lang() === "en" ? "Homepage" : "홈페이지");
    var ext = /^https?:\/\//i.test(u);
    return '<a class="i2-link" href="' + esc(u) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">" +
      "<span>" + esc(label) + "</span>" + (ext ? EXT_ICON : "") + "</a>";
  }

  // People 과 같은 모양: 명함판(5:7) 사진 위, 대문자 영문 이름 · 한글 이름, 각진 표시
  function card(r) {
    var company = (r["구분"] || "").trim() === "기업";
    var ko = r.name_korean || "", en = r.name_english || "";
    var aff = pick(r, "소속"), role = pick(r, "역할");
    var tag = pick(r, "배지") || (company ? (lang() === "en" ? "Participating company" : "참여기업") : "");
    var img = r.photo_path
      ? '<img src="' + esc(r.photo_path) + '" alt="' + esc(en || ko) + '" loading="lazy">' : "";
    return '<article class="i2-pc' + (company ? " is-company" : "") + '">' +
      '<div class="i2-pc-photo">' + img + "</div>" +
      '<h4 class="i2-pc-name">' + esc(en || ko) +
        (en && ko && ko !== en ? '<span class="i2-pc-alt">' + esc(ko) + "</span>" : "") + "</h4>" +
      (tag ? '<p class="i2-pc-tag">' + esc(tag) + "</p>" : "") +
      (aff ? '<p class="i2-pc-aff">' + esc(aff) + "</p>" : "") +
      (role ? '<p class="i2-pc-role">' + esc(role) + "</p>" : "") +
      link(r) +
      "</article>";
  }

  function render() {
    if (!rows) return;
    var subs = [];
    rows.forEach(function (r) { var s = r["세부"]; if (s && subs.indexOf(s) < 0) subs.push(s); });
    subs.sort();

    var mount = document.getElementById("i2People");
    if (mount) {
      mount.innerHTML = subs.map(function (s) {
        var list = rows.filter(function (r) { return r["세부"] === s; });
        return '<section class="i2-group" id="i2-team-' + esc(s) + '">' +
          '<h3 class="i2-group-head"><span class="i2-kicker">' + esc(subLabel(s)) + "</span>" +
            "<span>" + esc(subTitle(s)) + "</span></h3>" +
          '<div class="i2-pc-grid">' + list.map(card).join("") + "</div></section>";
      }).join("");
    }

    // 연구 체계 세부 항목의 "참여" 줄 (CSV 순서 유지)
    Array.prototype.forEach.call(document.querySelectorAll(".i2-sub-people"), function (dd) {
      var s = dd.getAttribute("data-sub");
      var list = rows.filter(function (r) { return r["세부"] === s; });
      if (list.length) dd.textContent = list.map(function (r) { return names(r)[0]; }).join(" · ");
    });

    var cnt = document.getElementById("i2ProfCount");
    if (cnt) cnt.textContent = rows.filter(function (r) { return (r["구분"] || "").trim() === "교수"; }).length + (lang() === "en" ? "" : "명");
    // 첫 화면 수치(세부과제·참여교수): 순수한 숫자만 처음 한 번 0 에서 올라감 (기간·기관명은 그대로)
    if (global.LitMotion) global.LitMotion.countUp(document.querySelector(".i2-facts"), "dd");
  }

  /* ---- 연구 기간 파노라마 ---- */
  function initPano() {
    var track = document.getElementById("i2Roadmap");
    if (!track) return;
    var today = new Date(), y = today.getFullYear(), now = null;
    Array.prototype.forEach.call(track.children, function (li) {
      var ly = parseInt(li.getAttribute("data-year"), 10);
      li.classList.toggle("is-past", ly < y);
      li.classList.toggle("is-now", ly === y);
      if (ly === y) now = li;
    });
    // 올해 차년도의 선은 올해가 지난 만큼만 채움
    if (now) {
      var p = (today - new Date(y, 0, 1)) / (new Date(y + 1, 0, 1) - new Date(y, 0, 1));
      now.style.setProperty("--p", Math.round(p * 100) + "%");
    }

    var btns = document.querySelectorAll(".i2-pano-btn");
    function stepWidth() {
      var li = track.firstElementChild;
      var gap = parseFloat(global.getComputedStyle(track).columnGap) || 0;
      return li ? li.getBoundingClientRect().width + gap : track.clientWidth;
    }
    function sync() {
      var max = track.scrollWidth - track.clientWidth - 2;
      Array.prototype.forEach.call(btns, function (b) {
        b.disabled = b.getAttribute("data-step") === "-1" ? track.scrollLeft <= 2 : track.scrollLeft >= max;
      });
    }
    // 마우스로 잡고 끌기 + 관성 + 끝에서 고무줄 (motion.js dragScroll). 터치는 원래의 스크롤 그대로
    var dragCtl = global.LitMotion && global.LitMotion.dragScroll ? global.LitMotion.dragScroll(track) : null;
    // 끝에서 튕김: 이번 이동으로 맨 끝에 닿으면, 닿은 뒤 목록이 가던 쪽으로 14px 밀렸다 돌아와 "여기가 끝"임을 알림
    // (끌어서 끝에 닿았을 때와 같은 동작 — dragCtl.kick)
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener("click", function () {
        var dir = parseInt(b.getAttribute("data-step"), 10) || 1;
        var max = track.scrollWidth - track.clientWidth;
        var to = Math.max(0, Math.min(max, track.scrollLeft + dir * stepWidth()));
        track.scrollTo({ left: to, behavior: reduceMotion ? "auto" : "smooth" });
        if ((to <= 0 || to >= max) && !reduceMotion && track.animate) {
          setTimeout(function () {
            if (dragCtl) { dragCtl.kick(dir); return; }
            track.animate([{ transform: "none" }, { transform: "translateX(" + (-14 * dir) + "px)" }, { transform: "none" }],
              { duration: tokenMs("--d3", 320), easing: tokenStr("--out", "cubic-bezier(.2,.7,.2,1)") });
          }, tokenMs("--d3", 320));
        }
      });
    });
    var tick = false;
    track.addEventListener("scroll", function () {
      if (!tick) { global.requestAnimationFrame(function () { sync(); tick = false; }); tick = true; }
    }, { passive: true });
    global.addEventListener("resize", sync);

    // 처음 화면: 진행 중인 차년도가 온전히 보이게. 자리가 되면 바로 앞 차년도부터 보여 줌(넓은 화면)
    if (now) {
      var prev = now.previousElementSibling;
      var lead = prev && (now.offsetLeft + now.offsetWidth - prev.offsetLeft) <= track.clientWidth ? prev : now;
      track.scrollLeft = lead.offsetLeft - track.firstElementChild.offsetLeft;
    }
    sync();

    // 진행선 채움(한 번): 첫 칸에 선 하나(.i2-fill)를 두고 올해 지점까지의 폭을 잰 뒤,
    // 이 구획이 처음 화면에 들어올 때 왼쪽에서 올해까지 긋는다. 끝나면 올해 점이 채워지며 한 번 번짐.
    var first = track.firstElementChild, lastPast = null;
    Array.prototype.forEach.call(track.children, function (li) { if (li.classList.contains("is-past")) lastPast = li; });
    if (!first || (!now && !lastPast)) return;
    var fill = document.createElement("span");
    fill.className = "i2-fill"; fill.setAttribute("aria-hidden", "true");
    first.insertBefore(fill, first.firstChild);
    function measure() {
      var gap = parseFloat(global.getComputedStyle(track).columnGap) || 0, w;
      if (now) w = now.offsetLeft - first.offsetLeft + (now.offsetWidth + (now.nextElementSibling ? gap : 0)) * p;
      else w = lastPast.offsetLeft - first.offsetLeft + lastPast.offsetWidth + (lastPast.nextElementSibling ? gap : 0);
      fill.style.setProperty("--w", Math.max(0, Math.round(w)) + "px");
    }
    measure();
    global.addEventListener("resize", measure);
    track.classList.add("has-fill");
    if (reduceMotion || !("IntersectionObserver" in global)) return;   // 움직임 줄이기: 처음부터 다 그어진 상태
    track.classList.add("is-armed", "is-wait");
    var io = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      track.classList.remove("is-armed");
      setTimeout(function () { track.classList.remove("is-wait"); track.classList.add("is-drawn"); }, tokenMs("--d4", 520) * 2);
    }, { threshold: 0.6 });
    io.observe(track);
  }
  // style.css :root 의 움직임 토큰 읽기 (이 페이지는 motion.js 를 쓰지 않음)
  function tokenStr(name, fallback) {
    try { return global.getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch (e) { return fallback; }
  }
  function tokenMs(name, fallback) { var v = parseFloat(tokenStr(name, "")); return isNaN(v) ? fallback : v; }

  /* ---- 그림 속 세부 박스·조직도 → 해당 세부과제로 이동하며 강조 ---- */
  function initSubLinks() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#i2-sub-"]');
      if (!a) return;
      var box = document.getElementById(a.getAttribute("href").slice(1));
      if (!box) return;
      e.preventDefault();
      box.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      box.classList.remove("is-flash");
      void box.offsetWidth;   // 같은 박스를 다시 눌러도 강조가 다시 보이게 (모양은 style.css '이동 후 강조')
      box.classList.add("is-flash");
      clearTimeout(box._flashT);
      box._flashT = setTimeout(function () { box.classList.remove("is-flash"); }, 2200);
    });
  }

  /* ---- 이 페이지 섹션으로 가는 링크 → 부드럽게 스크롤 ----
     스크롤 중 글꼴·CSV·이미지로 높이가 바뀌어도 매 프레임 목적지를 다시 재서 정확히 멈춤.
     휠·터치·키·클릭 입력이 들어오면 바로 멈추고 사용자에게 맡김. */
  var glide = null;
  function destY(el) {
    if (!el) return 0;   // 해시 없는 링크(Overview) → 맨 위
    var y = el.getBoundingClientRect().top + global.pageYOffset -
      (parseFloat(global.getComputedStyle(el).scrollMarginTop) || 0);
    return Math.max(0, Math.min(document.documentElement.scrollHeight - global.innerHeight, y));
  }
  function endGlide() {
    if (!glide) return;
    var g = glide; glide = null;
    global.cancelAnimationFrame(g.raf);
    if (g.done) g.done();
  }
  function glideTo(el, done) {
    endGlide();
    var y0 = global.pageYOffset, dist = Math.abs(destY(el) - y0);
    if (reduceMotion || dist < 2) { global.scrollTo(0, destY(el)); if (done) done(); return; }
    var dur = Math.min(1000, 350 + dist * 0.2), t0 = null;
    var g = glide = { done: done };
    g.raf = global.requestAnimationFrame(function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / dur);
      var k = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;   // easeInOutCubic
      global.scrollTo(0, y0 + (destY(el) - y0) * k);
      if (p < 1) g.raf = global.requestAnimationFrame(step);
      else endGlide();
    });
  }
  function samePage(a) {
    function strip(p) { return p.replace(/\.html$/, ""); }   // /i2sac 과 /i2sac.html 은 같은 페이지
    return a.origin === location.origin && a.search === location.search &&
      strip(a.pathname) === strip(location.pathname);
  }
  function initSectionLinks() {
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.target === "_blank" || !samePage(a)) return;
      var el = a.hash ? document.getElementById(decodeURIComponent(a.hash.slice(1))) : null;
      if (a.hash && !el) return;
      e.preventDefault();
      a.blur();      // :focus-within 으로 열린 드롭다운 닫기
      endGlide();    // 이전 스크롤의 마무리(해시 복원)가 새 주소를 덮지 않도록 먼저 끝냄
      var url = location.pathname + location.search + a.hash;
      if (url !== location.pathname + location.search + location.hash) history.pushState(null, "", url);
      glideTo(el);
    });
    ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (t) {
      global.addEventListener(t, endGlide, { passive: true });
    });

    // 다른 페이지 메뉴에서 i2sac.html#… 로 들어온 경우: 위에서부터 스크롤하고, 도착하면 주소에 해시를 되돌림
    var h = global.__i2Hash;
    if (!h) return;
    var el = document.getElementById(decodeURIComponent(h.slice(1)));
    var restore = function () { history.replaceState(null, "", location.pathname + location.search + h); };
    if (el) glideTo(el, restore); else restore();
  }

  function load() {
    initPano();
    initSubLinks();
    initSectionLinks();
    fetch("data/i2sac_members.csv", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (t) {
        rows = P._rowsToObjects(P._parseCSV(t)).filter(function (r) {
          return ((r.name_korean || "") + (r.name_english || "")).trim();
        });
        render();
        document.addEventListener("lit:lang", render);
      })
      .catch(function () {
        var m = document.getElementById("i2People");
        if (m) m.innerHTML = '<p class="muted">—</p>';
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
  else load();
})(window);
