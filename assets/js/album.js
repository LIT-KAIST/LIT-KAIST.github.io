/* ==========================================================================
   LIT @ KAIST — Album (연도별 정사각 타일 그리드 + 라이트박스 갤러리)
   - data/album.csv 를 pubs.js 파서로 읽습니다.
   - image_files 는 '|' 로 구분된 상대경로 (베이스: assets/img/album/)
   - status === 'publish' 만 표시합니다.
   - 영어 화면에서는 title_en / content_en 을 쓰고, 비어 있으면 한국어를 보여 줍니다
     (영어 칸은 .github/workflows/translate.yml 이 자동으로 채움).
   ========================================================================== */
(function (global) {
  var P = global.Pubs;
  var BASE = "assets/img/album/";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function imgList(row) {
    return (row.image_files || "")
      .split("|")
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  // 현재 언어의 제목·설명 (영어가 비어 있으면 한국어로)
  function tx(row, field) {
    var en = global.LitI18n && global.LitI18n.get() === "en";
    return (en && (row[field + "_en"] || "").trim()) || row[field] || "";
  }

  function isVideo(path) { return /\.(mp4|webm|mov|m4v)$/i.test(path || ""); }
  function albumKey(row) { return "album#" + String((row && row.date) || "").replace(/[^0-9]/g, ""); }

  function dateLabel(row) {
    // "2026-05-28 15:13:04" → "2026.05.28"
    var d = (row.date || "").trim().slice(0, 10);
    return d ? d.replace(/-/g, ".") : (row.year || "");
  }

  function init(cfg) {
    var mount = document.getElementById(cfg.mount);
    var filterEl = document.getElementById(cfg.filterEl);
    var albums = [];
    var years = [];
    var active = "all";

    // CSV 를 받기 전 자리표시(빛이 흐르는 칸). motion.js 가 없으면 글자로
    if (global.LitMotion) global.LitMotion.skeleton(mount, 6, "grid");
    else mount.innerHTML = '<p class="muted" style="padding:24px 0">불러오는 중…</p>';
    var shownOnce = false;

    fetch(cfg.csv, { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error(cfg.csv + " (HTTP " + r.status + ")");
        return r.text();
      })
      .then(function (t) {
        var rows = P._rowsToObjects(P._parseCSV(t));
        albums = rows
          .filter(function (r) { return (r.status || "").trim() === "publish"; })
          .filter(function (r) { return (r.title || "").trim() && imgList(r).length; })
          .sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
        years = [];
        albums.forEach(function (r) {
          var y = (r.year || "").trim();
          if (y && years.indexOf(y) < 0) years.push(y);
        });
        years.sort(function (a, b) { return b - a; });
        buildFilter();
        render();
        buildLightbox();
        // 한/영 전환 시 카드와 열린 앨범 설명을 다시 그림
        document.addEventListener("lit:lang", function () {
          render();
          if (curRow && lb && lb.getAttribute("aria-hidden") === "false") updateMeta();
        });
        // 뉴스 등에서 넘어온 딥링크(?a=<date>) → 해당 앨범 자동 열기
        var qa = null;
        try { qa = new URLSearchParams(location.search).get("a"); } catch (e) {}
        if (qa) {
          for (var qi = 0; qi < albums.length; qi++) {
            if ((albums[qi].date || "").trim() === qa.trim()) { openLightbox(qi, null); break; }
          }
        }
      })
      .catch(function (err) {
        mount.innerHTML =
          '<div class="error">앨범 데이터를 불러오지 못했습니다. 로컬에서는 ' +
          "<code>python3 -m http.server</code> 로 열어주세요.<br>" + esc(err.message) + "</div>";
      });

    /* ---------- 연도 필터 ---------- */
    function buildFilter() {
      filterEl.innerHTML = "";
      var all = ["all"].concat(years);
      all.forEach(function (y) {
        var b = document.createElement("button");
        b.className = "tab" + (y === active ? " active" : "");
        b.type = "button";
        b.textContent = y === "all" ? "All" : y;
        b.addEventListener("click", function () {
          active = y;
          Array.prototype.forEach.call(filterEl.querySelectorAll(".tab"), function (el) {
            el.classList.toggle("active", el === b);
          });
          if (global.LitMotion) global.LitMotion.tabInk(filterEl, { key: "album" });
          render();
          if (history.replaceState) history.replaceState(null, "", y === "all" ? "#" : "#" + y);
        });
        filterEl.appendChild(b);
      });
      if (global.LitMotion) global.LitMotion.tabInk(filterEl, { key: "album" });
    }

    /* ---------- 카드 / 연도 섹션 ---------- */
    var ICO_MULTI = '<svg class="ac-badge" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 3h10a3 3 0 0 1 3 3v10a1 1 0 0 1-2 0V6a1 1 0 0 0-1-1H8a1 1 0 0 1 0-2z"/><rect x="3" y="7" width="14" height="14" rx="3"/></svg>';
    var ICO_PLAY = '<svg class="ac-badge" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l13-7.5a1 1 0 0 0 0-1.72l-13-7.5A1 1 0 0 0 7 4.5z"/></svg>';

    // 인스타그램식 정사각 타일: 사진만 보이고, 제목·날짜·좋아요·댓글 수는 호버(포커스) 시 오버레이
    function card(row, idx) {
      var thumb = (row.thumbnail_file || imgList(row)[0] || "").trim();
      var n = imgList(row).length;
      var vid = isVideo(thumb);
      var media = !thumb ? ""
        : (vid
            ? '<video class="ac-vid" src="' + esc(BASE + thumb) + '#t=0.1" muted preload="metadata" playsinline></video>'
            : '<img src="' + esc(BASE + thumb) + '" alt="" loading="lazy" onerror="this.classList.add(\'p-imgerr\')">');
      return (
        '<button class="album-card reveal" type="button" data-idx="' + idx + '">' +
          media +
          (vid ? ICO_PLAY : (n > 1 ? ICO_MULTI : "")) +
          '<span class="ac-over">' +
            '<span class="ac-title">' + esc(tx(row, "title")) + "</span>" +
            '<span class="ac-date">' + esc(dateLabel(row)) + "</span>" +
            '<span class="ac-stats">' +
              '<span class="ac-like" data-key="' + esc(albumKey(row)) + '"></span>' +
              '<span class="ac-cmt" data-key="' + esc(albumKey(row)) + '"></span>' +
            "</span>" +
          "</span>" +
        "</button>"
      );
    }

    function gridHtml(list) {
      return '<div class="album-grid">' +
        list.map(function (r) { return card(r, albums.indexOf(r)); }).join("") + "</div>";
    }

    function render() {
      var html = "";
      if (active === "all") {
        years.forEach(function (y) {
          var list = albums.filter(function (r) { return (r.year || "").trim() === y; });
          if (!list.length) return;
          html += '<section class="album-year">' +
            '<h2 class="year">' + esc(y) +
            ' <span class="year-count">' + list.length + "</span></h2>" +
            gridHtml(list) + "</section>";
        });
      } else {
        var list = albums.filter(function (r) { return (r.year || "").trim() === active; });
        html = gridHtml(list);
      }
      mount.innerHTML = html || '<p class="muted" style="padding:24px 0">표시할 앨범이 없습니다.</p>';
      // 대표 사진: 처음 그렸을 때만, 화면에 들어오는 칸마다 한 번 커튼이 걷힘 (연도 탭·언어 전환으로 다시 그릴 때는 그대로)
      if (global.LitMotion && !shownOnce) { shownOnce = true; global.LitMotion.curtain(mount.querySelectorAll(".album-card")); }
      Array.prototype.forEach.call(mount.querySelectorAll(".album-card"), function (el) {
        el.addEventListener("click", function () {
          var im = el.querySelector("img, video");
          openLightbox(+el.getAttribute("data-idx"), im ? im.getBoundingClientRect() : null);
        });
      });
      if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
      if (global.LitLikes && global.LitLikes.count) {
        Array.prototype.forEach.call(mount.querySelectorAll(".ac-like[data-key]"), function (el) {
          global.LitLikes.count(el, el.getAttribute("data-key"));
        });
      }
      if (global.LitComments && global.LitComments.count) {
        Array.prototype.forEach.call(mount.querySelectorAll(".ac-cmt[data-key]"), function (el) {
          global.LitComments.count(el, el.getAttribute("data-key"));
        });
      }
    }

    /* ---------- 라이트박스 ---------- */
    var lb, lbImg, lbVid, lbFig, lbCap, lbDesc, lbCounter, lbPrev, lbNext, lbLiken, albumPanel, albumLikeEl;
    var lbModal = null, dragCtl = null;   // 끌어서 닫기(motion.js dragClose)
    var curImgs = [], curPos = 0, curRow = null, curIdx = -1, likeN = 0;
    var M = global.LitMotion || null;
    var thumbEl = null;     // 열 때 숨겨 둔 썸네일(사진이 거기서 자라난 것처럼 보이게) — 닫으면 되돌림
    var sliding = false;    // 사진 넘김 전환 중
    function thumbOf(idx) { return mount.querySelector('.album-card[data-idx="' + idx + '"] img'); }
    function showThumb() { if (thumbEl) { thumbEl.style.visibility = ""; thumbEl = null; } }

    var ICO_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    var ICO_PREV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    var ICO_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
    var ICO_CMT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20l1.2-4.1A8.5 8.5 0 1 1 20.5 11.5z"/></svg>';

    function isEn() { return !!(global.LitI18n && global.LitI18n.get() === "en"); }
    function paintLikes() {
      if (!lbLiken) return;
      lbLiken.textContent = likeN > 0
        ? (isEn() ? likeN + (likeN === 1 ? " like" : " likes") : "좋아요 " + likeN + "개")
        : "";
    }

    // 포스트 모달: 왼쪽 사진 / 오른쪽 제목 → 설명 → 댓글 → 좋아요 → 한 줄 입력
    function buildLightbox() {
      if (lb) return;
      lb = document.createElement("div");
      lb.className = "lightbox";
      lb.setAttribute("aria-hidden", "true");
      lb.innerHTML =
        '<button class="lb-close lb-close-out" type="button" aria-label="닫기">' + ICO_X + "</button>" +
        '<div class="lb-modal" role="dialog" aria-modal="true">' +
          '<div class="lb-stage">' +
            '<figure class="lb-figure">' +
              '<img class="lb-img" alt="">' +
              '<video class="lb-vid" controls playsinline preload="metadata" style="display:none"></video>' +
            "</figure>" +
            '<button class="lb-nav lb-prev" type="button" aria-label="이전">' + ICO_PREV + "</button>" +
            '<button class="lb-nav lb-next" type="button" aria-label="다음">' + ICO_NEXT + "</button>" +
            '<div class="lb-counter"></div>' +
          "</div>" +
          '<aside class="lb-side">' +
            '<div class="lb-head">' +
              '<div class="lb-caption"></div>' +
              '<button class="lb-close lb-close-in" type="button" aria-label="닫기">' + ICO_X + "</button>" +
            "</div>" +
            '<div class="lb-scroll"><p class="lb-desc"></p><div class="lb-cmts"></div></div>' +
            '<div class="lb-acts">' +
              '<div class="lb-actrow"><span class="lb-like" id="albumLike"></span>' +
              '<button class="lb-cmtbtn" type="button" aria-label="댓글 쓰기">' + ICO_CMT + "</button></div>" +
              '<div class="lb-liken"></div>' +
            "</div>" +
            '<div class="lb-comp"></div>' +
          "</aside>" +
        "</div>";
      document.body.appendChild(lb);
      lbImg = lb.querySelector(".lb-img");
      lbVid = lb.querySelector(".lb-vid");
      lbFig = lb.querySelector(".lb-figure");
      lbCap = lb.querySelector(".lb-caption");
      lbDesc = lb.querySelector(".lb-desc");
      lbCounter = lb.querySelector(".lb-counter");
      lbPrev = lb.querySelector(".lb-prev");
      lbNext = lb.querySelector(".lb-next");
      lbLiken = lb.querySelector(".lb-liken");
      albumLikeEl = lb.querySelector("#albumLike");
      if (global.LitComments && global.LitComments.mountPanel) {
        albumPanel = global.LitComments.mountPanel(lb.querySelector(".lb-cmts"), null, lb.querySelector(".lb-comp"));
      }

      Array.prototype.forEach.call(lb.querySelectorAll(".lb-close"), function (b) {
        b.addEventListener("click", closeLightbox);
      });
      lb.querySelector(".lb-cmtbtn").addEventListener("click", function () {
        var t = lb.querySelector(".cf-body"); if (t) t.focus();
      });
      lbPrev.addEventListener("click", function (e) { e.stopPropagation(); step(-1); });
      lbNext.addEventListener("click", function (e) { e.stopPropagation(); step(1); });
      lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
      // 끌어서 닫기: 사진 영역을 위아래로 끌면 창이 따라오며 작아지고 배경이 옅어짐. 70px 넘게 끌고 놓으면 닫힘
      // (첫 사진이면 그 자리에서 썸네일로 돌아가는 closeLightbox 의 연출로 이어짐), 덜 끌면 되돌아옴
      if (M && M.dragClose) {
        lbModal = lb.querySelector(".lb-modal");
        dragCtl = M.dragClose({
          handle: lb.querySelector(".lb-stage"), panel: lbModal,
          can: function (e) { return !sliding && !lb.classList.contains("is-closing") && !e.target.closest(".lb-nav, .lb-vid"); },
          dim: function (k) { if (k >= 1) lb.style.removeProperty("--dim"); else lb.style.setProperty("--dim", k.toFixed(3)); },
          close: function () { closeLightbox(); }
        });
      }
      document.addEventListener("keydown", function (e) {
        if (lb.getAttribute("aria-hidden") === "true") return;
        var tag = (e.target && e.target.tagName || "").toLowerCase();
        if (e.key === "Escape") return closeLightbox();
        if (tag === "input" || tag === "textarea") return;   // 댓글 입력 중엔 화살표로 넘기지 않음
        if (e.key === "ArrowLeft") step(-1);
        else if (e.key === "ArrowRight") step(1);
      });
    }

    function openLightbox(idx, originRect) {
      curRow = albums[idx];
      if (!curRow) return;
      curIdx = idx;
      clearTimeout(lb._closeT);
      lb.classList.remove("is-closing", "is-flying");
      curImgs = imgList(curRow);
      curPos = 0; sliding = false;
      updateMeta();
      // 앨범 단위 댓글·좋아요 (사진을 넘겨도 동일 유지)
      if (albumPanel) albumPanel.setKey(albumKey(curRow));
      likeN = 0; paintLikes();
      if (albumLikeEl && global.LitLikes) {
        global.LitLikes.mount(albumLikeEl, albumKey(curRow), {
          icon: true,
          onCount: function (n) { likeN = n; paintLikes(); }
        });
      }
      lb.setAttribute("aria-hidden", "false");   // 페이드는 CSS (.lightbox 의 opacity + visibility)
      document.body.style.overflow = "hidden";
      showImg(originRect ? { type: "flip", rect: originRect } : { type: "zoom" });
    }

    // 닫힘: 첫 사진을 보고 있고 그 썸네일이 화면에 있으면 사진이 썸네일로 돌아가고, 아니면 그냥 사라짐.
    // 사진·영상은 사라지는 전환이 끝난 뒤에 비움
    function closeLightbox() {
      if (lb.getAttribute("aria-hidden") === "true" || lb.classList.contains("is-closing")) return;
      document.body.style.overflow = "";
      try { if (lbVid) lbVid.pause(); } catch (e) {}
      function clear() { lbImg.src = ""; stopVideo(); lbFig.classList.remove("is-stack"); showThumb(); if (dragCtl) dragCtl.reset(); }
      var th = thumbEl || thumbOf(curIdx), r = th ? th.getBoundingClientRect() : null;
      var f = lbImg.getBoundingClientRect();
      // 끌어서 닫는 중이면 창이 줄어든 상태 — 사진의 이동량은 창의 배율만큼 보정
      var ps = lbModal && lbModal.offsetWidth ? lbModal.getBoundingClientRect().width / lbModal.offsetWidth : 1;
      var canFly = M && !M.reduced() && lbImg.animate && curPos === 0 && lbImg.style.display !== "none" &&
        r && r.width && f.width && r.bottom > 0 && r.top < global.innerHeight;
      if (!canFly) {
        lb.setAttribute("aria-hidden", "true");
        if (M) M.closeThen(lb, clear); else clear();
        return;
      }
      lb.classList.add("is-closing", "is-flying");
      var dx = (r.left + r.width / 2 - (f.left + f.width / 2)) / ps, dy = (r.top + r.height / 2 - (f.top + f.height / 2)) / ps;
      var a = lbImg.animate(
        [{ transform: "none" }, { transform: "translate(" + dx + "px," + dy + "px) scale(" + Math.max(0.05, r.width / f.width) + ")" }],
        { duration: M.ms("d2"), easing: M.ease("out"), fill: "forwards" });
      M.after(a, M.ms("d2"), function () {
        lb.style.transition = "none";              // 이미 다 사라졌으므로 덮개는 전환 없이 닫음
        lb.setAttribute("aria-hidden", "true");
        lb.classList.remove("is-closing", "is-flying");
        clear(); a.cancel();
        void lb.offsetWidth; lb.style.transition = "";
      });
    }

    function stopVideo() {
      if (!lbVid) return;
      try { lbVid.pause(); } catch (e) {}
      lbVid.removeAttribute("src"); lbVid.load();
      lbVid.style.display = "none";
    }

    function step(d) {
      if (curImgs.length < 2 || sliding) return;
      curPos = (curPos + d + curImgs.length) % curImgs.length;
      updateMeta(d > 0 ? 1 : -1);
      showImg({ type: "slide", dir: d > 0 ? 1 : -1 });
    }

    // 제목/날짜/설명/카운터/네비 표시 (이미지와 무관, 즉시)
    function updateMeta(dir) {
      var n = curImgs.length, multi = n > 1;
      var desc = tx(curRow, "content");
      lbImg.alt = tx(curRow, "title") + " (" + (curPos + 1) + ")";
      lbCap.innerHTML =
        "<strong>" + esc(tx(curRow, "title")) + "</strong>" +
        '<span class="lb-date">' + esc(dateLabel(curRow)) +
          (multi ? " · " + (isEn() ? n + " photos" : "사진 " + n + "장") : "") + "</span>";
      lbDesc.textContent = desc;
      lbDesc.style.display = desc ? "" : "none";
      // 번호는 넘기는 방향으로 굴러 바뀜 (dir 없이 부르면 바로 바꿈)
      if (!multi) lbCounter.textContent = "";
      else if (dir && M && lbCounter.querySelector(".roll")) {
        M.roll(lbCounter.querySelector(".roll"), curPos + 1, dir);
        lbCounter.lastChild.textContent = " / " + n;
      } else lbCounter.innerHTML = '<span class="roll"><span>' + (curPos + 1) + "</span></span><span> / " + n + "</span>";
      lbPrev.style.display = multi ? "" : "none";
      lbNext.style.display = multi ? "" : "none";
      paintLikes();
    }

    // 이미지 교체 + 애니메이션 (flip=썸네일에서 다가옴, zoom=가운데서 확대, slide=좌우 이동)
    function showImg(anim) {
      var src = BASE + curImgs[curPos];

      // 동영상: lb-vid 로 재생, lb-img 숨김
      if (isVideo(curImgs[curPos])) {
        lbImg.style.display = "none";
        lbFig.classList.remove("is-stack");
        if (lbVid) {
          lbVid.style.display = "";
          lbVid.src = src;
          if (M) M.play(lbVid, [{ opacity: 0 }, { opacity: 1 }], "d3", "ease");
        }
        return;
      }
      stopVideo();
      lbImg.style.display = "";

      if (!M || M.reduced() || !lbImg.animate) { lbImg.src = src; return; }

      // 사진 넘김: 지금 사진이 넘기는 쪽으로 빠지고(--d1), 다음 사진이 반대쪽에서 들어옴(--d2)
      if (anim && anim.type === "slide") {
        lbFig.classList.remove("is-stack");
        var d = anim.dir;
        sliding = true;
        var out = lbImg.animate(
          [{ opacity: 1 }, { transform: "translateX(" + (-40 * d) + "px)", opacity: 0 }],
          { duration: M.ms("d1"), easing: "ease-in", fill: "forwards" });
        M.after(out, M.ms("d1"), function () {
          var done = false;
          function enter() {
            if (done) return; done = true;
            lbImg.onload = lbImg.onerror = null;
            out.cancel();
            lbImg.animate(
              [{ transform: "translateX(" + (40 * d) + "px)", opacity: 0 }, { transform: "none", opacity: 1 }],
              { duration: M.ms("d2"), easing: M.ease("out") });
            sliding = false;
          }
          lbImg.onload = lbImg.onerror = enter;
          lbImg.src = src;
          if (lbImg.complete && lbImg.naturalWidth) enter();
          setTimeout(enter, 1200);   // 느린 연결에서도 빈 화면으로 멈춰 있지 않게
        });
        return;
      }

      // flip / zoom 은 최종 크기를 알아야 하므로 로드 후 실행
      lbImg.style.visibility = "hidden";
      lbImg.onload = function () {
        lbImg.onload = null;
        lbImg.style.visibility = "";
        var f = lbImg.getBoundingClientRect();
        var a;
        if (anim && anim.type === "flip" && anim.rect && f.width) {
          var r = anim.rect;
          var dx = r.left + r.width / 2 - (f.left + f.width / 2);
          var dy = r.top + r.height / 2 - (f.top + f.height / 2);
          var s = Math.max(0.05, r.width / f.width);
          // 썸네일에서 자라남: 그 자리의 썸네일은 숨겨 두고(닫을 때 되돌림), 날아오는 동안은 창 밖에서도 잘리지 않게
          showThumb();
          thumbEl = thumbOf(curIdx);
          if (thumbEl) thumbEl.style.visibility = "hidden";
          lb.classList.add("is-flying");
          a = lbImg.animate(
            [{ transform: "translate(" + dx + "px," + dy + "px) scale(" + s + ")" },
             { transform: "none" }],
            { duration: M.ms("d3"), easing: M.ease("out") }
          );
        } else {
          a = lbImg.animate(
            [{ transform: "scale(.84)", opacity: 0 },
             { transform: "none", opacity: 1 }],
            { duration: M.ms("d3"), easing: M.ease("out") }
          );
        }
        // 다가오는 동안만 "뭉탱이", 도착하면 깔끔한 한 장으로
        if (curImgs.length > 1) lbFig.classList.add("is-stack"); else lbFig.classList.remove("is-stack");
        M.after(a, M.ms("d3"), function () { lbFig.classList.remove("is-stack"); lb.classList.remove("is-flying"); });
      };
      lbImg.src = src;
      if (lbImg.complete && lbImg.naturalWidth && lbImg.onload) lbImg.onload();
    }
  }

  global.Album = { init: init };
})(window);
