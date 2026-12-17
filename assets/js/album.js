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

    mount.innerHTML = '<p class="muted" style="padding:24px 0">불러오는 중…</p>';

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
          buildFilter();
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

    /* ---------- 연도 필터: 공용 필터 줄(.nf-bar) + 드롭다운 — News 와 같은 부품 ---------- */
    var ICO_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    var ICO_CLEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    var filterWired = false;
    function countOf(y) { return y === "all" ? albums.length : albums.filter(function (r) { return (r.year || "").trim() === y; }).length; }
    function setYear(y) {
      active = y;
      buildFilter();
      render();
      if (history.replaceState) history.replaceState(null, "", y === "all" ? "#" : "#" + y);
    }
    function buildFilter() {
      var en = !!(global.LitI18n && global.LitI18n.get() === "en");
      var allLabel = en ? "All" : "전체";
      var shown = countOf(active);
      filterEl.className = "nf-bar";
      filterEl.innerHTML =
        '<div class="nf-dd' + (active !== "all" ? " on" : "") + '">' +
          '<button type="button" class="nf-btn" aria-haspopup="listbox" aria-expanded="false">' +
            '<span class="nf-label">' + (en ? "Year" : "연도") + '</span><span class="nf-val">' + (active === "all" ? allLabel : esc(active)) + "</span>" + ICO_DOWN +
          "</button>" +
          '<div class="nf-menu" role="listbox" hidden>' +
            ["all"].concat(years).map(function (y) {
              return '<button type="button" class="nf-opt" role="option" data-val="' + esc(y) + '" aria-selected="' + (y === active) + '">' +
                "<span>" + (y === "all" ? allLabel : esc(y)) + "</span><b>" + countOf(y) + "</b></button>";
            }).join("") +
          "</div></div>" +
        (active !== "all" ? '<button type="button" class="nf-clear">' + ICO_CLEAR + (en ? "Clear filter" : "필터 지우기") + "</button>" : "") +
        '<span class="nf-count">' + (en ? shown + (shown === 1 ? " album" : " albums") : shown + "개") + "</span>";
      if (filterWired) return;
      filterWired = true;
      function closeMenu() {
        var m = filterEl.querySelector(".nf-menu"), bt = filterEl.querySelector(".nf-btn");
        if (m) m.hidden = true; if (bt) bt.setAttribute("aria-expanded", "false");
      }
      filterEl.addEventListener("click", function (e) {
        if (e.target.closest(".nf-clear")) { setYear("all"); return; }
        var opt = e.target.closest(".nf-opt");
        if (opt) { setYear(opt.getAttribute("data-val")); var again = filterEl.querySelector(".nf-btn"); if (again) again.focus(); return; }
        var btn = e.target.closest(".nf-btn"); if (!btn) return;
        var menu = filterEl.querySelector(".nf-menu");
        menu.hidden = !menu.hidden;
        btn.setAttribute("aria-expanded", menu.hidden ? "false" : "true");
      });
      document.addEventListener("click", function (e) { if (!filterEl.contains(e.target)) closeMenu(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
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
    var curImgs = [], curPos = 0, curRow = null, likeN = 0;
    var reduceMotion = global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
      curImgs = imgList(curRow);
      curPos = 0;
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
      lb.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      if (!reduceMotion && lb.animate) {
        lb.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease" });
      }
      showImg(originRect ? { type: "flip", rect: originRect } : { type: "zoom" });
    }

    function closeLightbox() {
      lb.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      lbImg.src = "";
      stopVideo();
      lbFig.classList.remove("is-stack");
    }

    function stopVideo() {
      if (!lbVid) return;
      try { lbVid.pause(); } catch (e) {}
      lbVid.removeAttribute("src"); lbVid.load();
      lbVid.style.display = "none";
    }

    function step(d) {
      if (curImgs.length < 2) return;
      curPos = (curPos + d + curImgs.length) % curImgs.length;
      updateMeta();
      showImg({ type: "slide", dir: d > 0 ? 1 : -1 });
    }

    // 제목/날짜/설명/카운터/네비 표시 (이미지와 무관, 즉시)
    function updateMeta() {
      var n = curImgs.length, multi = n > 1;
      var desc = tx(curRow, "content");
      lbImg.alt = tx(curRow, "title") + " (" + (curPos + 1) + ")";
      lbCap.innerHTML =
        "<strong>" + esc(tx(curRow, "title")) + "</strong>" +
        '<span class="lb-date">' + esc(dateLabel(curRow)) +
          (multi ? " · " + (isEn() ? n + " photos" : "사진 " + n + "장") : "") + "</span>";
      lbDesc.textContent = desc;
      lbDesc.style.display = desc ? "" : "none";
      lbCounter.textContent = multi ? (curPos + 1) + " / " + n : "";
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
          if (!reduceMotion && lbVid.animate) lbVid.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease" });
        }
        return;
      }
      stopVideo();
      lbImg.style.display = "";

      if (reduceMotion || !lbImg.animate) { lbImg.src = src; return; }

      if (anim && anim.type === "slide") {
        lbFig.classList.remove("is-stack");
        lbImg.src = src;
        var x = anim.dir > 0 ? 64 : -64;
        lbImg.animate(
          [{ transform: "translateX(" + x + "px)", opacity: 0 },
           { transform: "none", opacity: 1 }],
          { duration: 480, easing: "cubic-bezier(.2,.7,.2,1)" }
        );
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
          a = lbImg.animate(
            [{ transform: "translate(" + dx + "px," + dy + "px) scale(" + s + ")", opacity: 0.45 },
             { transform: "none", opacity: 1 }],
            { duration: 400, easing: "cubic-bezier(.2,.7,.2,1)" }
          );
        } else {
          a = lbImg.animate(
            [{ transform: "scale(.84)", opacity: 0 },
             { transform: "none", opacity: 1 }],
            { duration: 340, easing: "cubic-bezier(.2,.7,.2,1)" }
          );
        }
        // 다가오는 동안만 "뭉탱이", 도착하면 깔끔한 한 장으로
        if (curImgs.length > 1) {
          lbFig.classList.add("is-stack");
          if (a) a.onfinish = function () { lbFig.classList.remove("is-stack"); };
          else lbFig.classList.remove("is-stack");
        } else {
          lbFig.classList.remove("is-stack");
        }
      };
      lbImg.src = src;
      if (lbImg.complete && lbImg.naturalWidth && lbImg.onload) lbImg.onload();
    }
  }

  global.Album = { init: init };
})(window);
