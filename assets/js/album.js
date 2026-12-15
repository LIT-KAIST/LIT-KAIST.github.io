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
          render();
          if (history.replaceState) history.replaceState(null, "", y === "all" ? "#" : "#" + y);
        });
        filterEl.appendChild(b);
      });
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
    var lb, lbImg, lbVid, lbFig, lbCap, lbCounter, lbPrev, lbNext, lbSide, albumPanel, albumLikeEl;
    var curImgs = [], curPos = 0, curRow = null;
    var reduceMotion = global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function buildLightbox() {
      if (lb) return;
      lb = document.createElement("div");
      lb.className = "lightbox";
      lb.setAttribute("aria-hidden", "true");
      lb.innerHTML =
        '<div class="lb-stage">' +
          '<button class="lb-close" type="button" aria-label="닫기">&times;</button>' +
          '<button class="lb-nav lb-prev" type="button" aria-label="이전">&#10094;</button>' +
          '<figure class="lb-figure">' +
            '<img class="lb-img" alt="">' +
            '<video class="lb-vid" controls playsinline preload="metadata" style="display:none"></video>' +
            '<figcaption class="lb-caption"></figcaption>' +
          "</figure>" +
          '<button class="lb-nav lb-next" type="button" aria-label="다음">&#10095;</button>' +
          '<div class="lb-counter"></div>' +
        "</div>" +
        '<aside class="lb-side">' +
          '<div class="lb-side-head"><span class="lb-side-title">이 앨범</span><span class="lb-like" id="albumLike"></span></div>' +
          '<div class="lb-side-inner"></div>' +
        "</aside>";
      document.body.appendChild(lb);
      lbImg = lb.querySelector(".lb-img");
      lbVid = lb.querySelector(".lb-vid");
      lbFig = lb.querySelector(".lb-figure");
      lbCap = lb.querySelector(".lb-caption");
      lbCounter = lb.querySelector(".lb-counter");
      lbPrev = lb.querySelector(".lb-prev");
      lbNext = lb.querySelector(".lb-next");
      lbSide = lb.querySelector(".lb-side-inner");
      albumLikeEl = lb.querySelector("#albumLike");
      if (global.LitComments && global.LitComments.mountPanel) albumPanel = global.LitComments.mountPanel(lbSide, null);

      lb.querySelector(".lb-close").addEventListener("click", closeLightbox);
      lbPrev.addEventListener("click", function (e) { e.stopPropagation(); step(-1); });
      lbNext.addEventListener("click", function (e) { e.stopPropagation(); step(1); });
      lb.addEventListener("click", function (e) {
        if (e.target === lb || e.target.classList.contains("lb-stage")) closeLightbox();
      });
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
      if (albumLikeEl && global.LitLikes) global.LitLikes.mount(albumLikeEl, albumKey(curRow));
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

    // 제목/날짜/설명/카운터/네비/스택 표시 (이미지와 무관, 즉시)
    function updateMeta() {
      var multi = curImgs.length > 1;
      lbImg.alt = tx(curRow, "title") + " (" + (curPos + 1) + ")";
      lbCap.innerHTML =
        "<strong>" + esc(tx(curRow, "title")) + "</strong>" +
        '<span class="lb-date">' + esc(dateLabel(curRow)) + "</span>" +
        (tx(curRow, "content") ? '<span class="lb-desc">' + esc(tx(curRow, "content")) + "</span>" : "");
      lbCounter.textContent = multi ? (curPos + 1) + " / " + curImgs.length : "";
      lbPrev.style.display = multi ? "" : "none";
      lbNext.style.display = multi ? "" : "none";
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
