/* ==========================================================================
   LIT @ KAIST — 뉴스·앨범 댓글과 좋아요 (공용 암호 방식 · Supabase 백엔드)
   - 읽기: 누구나 / 쓰기·삭제: '연구실 암호'가 맞아야 (서버 함수에서 검증)
   - 암호는 코드에 없음(사용자가 입력 → Supabase 함수가 확인). anon 키/URL 은 공개해도 안전.
   - 값(SUPABASE_URL / SUPABASE_ANON)을 채우면 활성화됩니다.
   ========================================================================== */
(function (global) {
  // ▼▼ Supabase 프로젝트 값 넣기 (둘 다 공개용 — 커밋 OK) ▼▼
  var SUPABASE_URL = "https://pvzpiunlnuxzkqhticvw.supabase.co";
  var SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB2enBpdW5sbnV4emtxaHRpY3Z3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc1Mzk1NjgsImV4cCI6MjEwMzExNTU2OH0.7ozGn3RoUhKHmWFIuXWFSn5weLG6P9zkQP01QgGlGY4";
  // ▲▲ 비어 있으면 댓글 UI 는 표시되지 않습니다 ▲▲

  var sb = null;
  function client() {
    if (sb) return sb;
    if (!global.supabase || !SUPABASE_URL || !SUPABASE_ANON) return null;
    try { sb = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON); } catch (e) { return null; }
    return sb;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  // 이스케이프 → URL 자동 하이퍼링크 → 줄바꿈
  function richText(s) {
    var e = esc(s);
    e = e.replace(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/g, function (u) {
      var tail = "";
      var mt = u.match(/[),.!?]+$/);
      if (mt) { tail = mt[0]; u = u.slice(0, -tail.length); }
      var href = /^www\./i.test(u) ? "http://" + u : u;
      return '<a href="' + href + '" target="_blank" rel="noopener nofollow">' + u + "</a>" + tail;
    });
    return e.replace(/\r?\n/g, "<br>");
  }
  // 첨부 사진: 브라우저에서 리사이즈+JPEG 압축 → data URI (용량 절감)
  function resizeImage(file, maxW, quality) {
    // HEIC(아이폰 사진)는 브라우저가 읽을 수 있는 형식으로 먼저 바꿈 (heic.js)
    var ready = window.LitImage ? window.LitImage.prepare(file) : Promise.resolve(file);
    return ready.then(function (blob) { return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxW / img.width);
        var w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        var c = document.createElement("canvas"); c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        try { resolve(c.toDataURL("image/jpeg", quality)); } catch (e) { reject(e); }
        URL.revokeObjectURL(img.src);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(blob);
    }); });
  }
  function fmt(ts) {
    var d = new Date(ts); if (isNaN(d)) return "";
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "." + p(d.getMonth() + 1) + "." + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  // 한 댓글의 사진 목록 (신규: images 배열 / 구버전: image 단일)
  function imagesOf(r) {
    if (Array.isArray(r.images) && r.images.length) return r.images.filter(Boolean);
    if (r.image) return [r.image];
    return [];
  }

  var ICO_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICO_PREV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var ICO_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  var ICO_PHOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>';

  // 댓글 첨부 사진 확대(앨범 포스트 모달과 같은 모양) + 사진별 댓글 — 페이지에 하나만 생성해 공유
  var lb = null, lbPanel = null, lbState = { imgs: [], idx: 0, parent: "" };
  function photoKey() { return lbState.parent + "#" + lbState.idx; }
  function lbOpen() { return !!lb && lb.getAttribute("aria-hidden") === "false"; }
  function ensureLightbox() {
    if (lb) return lb;
    lb = document.createElement("div");
    lb.className = "lightbox cm-lb";
    lb.setAttribute("aria-hidden", "true");
    lb.innerHTML =
      '<button class="lb-close lb-close-out" type="button" aria-label="닫기">' + ICO_X + "</button>" +
      '<div class="lb-modal" role="dialog" aria-modal="true">' +
        '<div class="lb-stage">' +
          '<figure class="lb-figure"><img class="lb-img" alt="첨부 이미지"></figure>' +
          '<button class="lb-nav lb-prev" type="button" aria-label="이전">' + ICO_PREV + "</button>" +
          '<button class="lb-nav lb-next" type="button" aria-label="다음">' + ICO_NEXT + "</button>" +
          '<div class="lb-counter"></div>' +
        "</div>" +
        '<aside class="lb-side">' +
          '<div class="lb-head"><div class="lb-caption"><strong>이 사진의 댓글</strong></div>' +
            '<button class="lb-close lb-close-in" type="button" aria-label="닫기">' + ICO_X + "</button></div>" +
          '<div class="lb-scroll"><div class="lb-cmts"></div></div>' +
          '<div class="lb-comp"></div>' +
        "</aside>" +
      "</div>";
    document.body.appendChild(lb);

    var imgEl = lb.querySelector(".lb-img");
    var countEl = lb.querySelector(".lb-counter");
    var prevEl = lb.querySelector(".lb-prev"), nextEl = lb.querySelector(".lb-next");
    lbPanel = mountPanel(lb.querySelector(".lb-cmts"), null, lb.querySelector(".lb-comp"));

    function show() {
      var multi = lbState.imgs.length > 1;
      imgEl.src = lbState.imgs[lbState.idx] || "";
      countEl.textContent = multi ? (lbState.idx + 1) + " / " + lbState.imgs.length : "";
      prevEl.style.display = multi ? "" : "none";
      nextEl.style.display = multi ? "" : "none";
      lbPanel.setKey(photoKey());
    }
    function close() {
      lb.setAttribute("aria-hidden", "true");
      // 사진은 사라지는 전환이 끝난 뒤에 비움 (그 사이 다시 열면 취소)
      function clear() { lbState.imgs = []; imgEl.removeAttribute("src"); }
      if (global.LitMotion) global.LitMotion.closeThen(lb, clear); else clear();
    }
    function step(d) { if (lbState.imgs.length) { lbState.idx = (lbState.idx + d + lbState.imgs.length) % lbState.imgs.length; show(); } }

    lb.addEventListener("click", function (e) {
      if (e.target.closest(".lb-close")) return close();
      if (e.target.closest(".lb-prev")) return step(-1);
      if (e.target.closest(".lb-next")) return step(1);
      if (e.target === lb) return close();
    });
    // 캡처 단계에서 먼저 받아, Esc 가 아래에 깔린 뉴스 글 모달까지 닫지 않게 함
    global.addEventListener("keydown", function (e) {
      if (!lbOpen()) return;
      var tag = (e.target && e.target.tagName || "").toLowerCase();
      if (e.key === "Escape") { e.stopImmediatePropagation(); return close(); }
      if (tag === "input" || tag === "textarea") return;   // 입력 중엔 화살표로 넘기지 않음
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    }, true);

    lb.openWith = function (list, start, parent) {
      lbState.imgs = list.slice(); lbState.idx = start || 0; lbState.parent = String(parent || "");
      clearTimeout(lb._closeT);
      lb.setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden"; show();
    };
    return lb;
  }
  function openGallery(list, start, parent) { if (list && list.length) ensureLightbox().openWith(list, start, parent); }

  // ============ 포스트 모달용 댓글 (목록 + 한 줄 입력) — 앨범·뉴스·댓글 사진 공용 ============
  // listEl: 댓글 목록이 들어갈 곳 / formEl: 입력창이 들어갈 곳
  // opts.news: 뉴스 댓글(comments 테이블, 사진 첨부 가능). 없으면 앨범·사진 댓글(photo_comments 테이블).
  // 이름·암호 칸은 입력창에 포커스가 가거나 내용이 있을 때만 펼쳐짐.
  // "이름 기억" 체크 → 등록 시 이 브라우저(localStorage)에 이름 저장, 체크 해제 → 저장된 이름 삭제.
  var NAME_KEY = "lit-cmt-name", KEEP_KEY = "lit-cmt-keep", MAX_PHOTOS = 6;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function fmtDay(ts) { return fmt(ts).slice(0, 10); }
  // 새로 보이는 문구는 한국어·영어 둘 다 (LitI18n 의 현재 언어)
  function T(ko, en) { return global.LitI18n && global.LitI18n.get() === "en" ? en : ko; }

  function postItem(r) {
    var imgs = imagesOf(r);
    var gallery = imgs.length
      ? '<button type="button" class="cf-imgs" aria-label="사진 보기"><img src="' + esc(imgs[0]) + '" alt="첨부 이미지" loading="lazy">' +
        (imgs.length > 1 ? '<span class="cf-more">+' + (imgs.length - 1) + "</span>" : "") + "</button>"
      : "";
    return '<div class="cf-item" data-id="' + r.id + '">' +
      '<p class="cf-text"><b class="cf-who-name">' + esc(r.name) + "</b>" + (r.body && r.body.trim() ? richText(r.body) : "") + "</p>" +
      gallery +
      '<div class="cf-meta"><span title="' + esc(fmt(r.created_at)) + '">' + esc(fmtDay(r.created_at)) + "</span>" +
      '<button type="button" class="cf-del">삭제</button></div>' +
    "</div>";
  }

  function mountPanel(listEl, key, formEl, opts) {
    opts = opts || {};
    var isNews = !!opts.news;
    var TABLE = isNews ? "comments" : "photo_comments";
    var COL = isNews ? "news_id" : "photo_key";
    formEl.innerHTML =
      '<form class="cf-form" autocomplete="off">' +
        '<div class="fold cf-fold"><div><div class="cf-who">' +
          '<input class="cf-name" maxlength="40" placeholder="이름" aria-label="이름" autocomplete="off">' +
          '<input class="cf-pass" type="password" inputmode="numeric" maxlength="20" placeholder="연구실 암호" aria-label="연구실 암호" autocomplete="off">' +
          '<label class="cf-keep"><input type="checkbox" class="cf-keepbox"><span>이름 기억</span></label>' +
        "</div></div></div>" +
        (isNews ? '<div class="cf-preview" hidden></div>' : "") +
        '<div class="cf-line">' +
          '<textarea class="cf-body" rows="1" maxlength="2000" placeholder="댓글 달기…" aria-label="댓글"></textarea>' +
          (isNews ? '<button type="button" class="cf-photo" aria-label="사진 첨부" title="사진 첨부">' + ICO_PHOTO + "</button>" +
                    '<input type="file" class="cf-file" accept="image/*,.heic,.heif" multiple hidden>' : "") +
          '<button type="submit" class="cf-send" disabled>게시</button>' +
        "</div>" +
        '<p class="cf-msg"></p>' +
      "</form>";
    var form = formEl.querySelector(".cf-form");
    var nameEl = form.querySelector(".cf-name");
    var passEl = form.querySelector(".cf-pass");
    var keepEl = form.querySelector(".cf-keepbox");
    var bodyEl = form.querySelector(".cf-body");
    var sendEl = form.querySelector(".cf-send");
    var msg = form.querySelector(".cf-msg");
    var preview = form.querySelector(".cf-preview");
    var fileInput = form.querySelector(".cf-file");
    var curKey = key || "";
    var rows = [];
    var pendingImgs = [];
    var justPosted = false;   // 방금 등록한 댓글 → 목록을 다시 그린 뒤 그 줄이 올라오며 한 번 강조됨
    // 틀린 칸: 붉은 밑줄 + 흔들림. 다시 입력하면 표시를 지움
    function bad(el) { el.classList.add("bad"); if (global.LitMotion) global.LitMotion.shake(el); }
    [nameEl, passEl].forEach(function (el) {
      el.addEventListener("input", function () { el.classList.remove("bad"); msg.textContent = ""; });
    });

    nameEl.value = lsGet(NAME_KEY) || "";
    keepEl.checked = lsGet(KEEP_KEY) !== "0";

    function sync() {
      var has = !!bodyEl.value.trim() || pendingImgs.length > 0;
      sendEl.disabled = !has;
      form.classList.toggle("has", has);
      bodyEl.style.height = "auto";
      bodyEl.style.height = Math.min(bodyEl.scrollHeight, 96) + "px";
    }
    bodyEl.addEventListener("input", sync);
    // Enter = 게시, Shift+Enter = 줄바꿈 (한글 조합 중 Enter 는 무시)
    bodyEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (form.requestSubmit) form.requestSubmit(); else sendEl.click();
      }
    });

    // ── 사진 첨부(뉴스 댓글만): 파일 선택 → 리사이즈 → 미리보기 ──
    function renderPreview() {
      if (!preview) return;
      preview.hidden = !pendingImgs.length;
      preview.innerHTML = pendingImgs.map(function (u, i) {
        return '<span class="cf-thumb"><img src="' + esc(u) + '" alt=""><button type="button" class="cf-imgdel" data-i="' + i + '" aria-label="사진 제거">✕</button></span>';
      }).join("");
      sync();
    }
    if (isNews) {
      form.querySelector(".cf-photo").addEventListener("click", function () { fileInput.click(); });
      fileInput.addEventListener("change", function () {
        var files = fileInput.files ? Array.prototype.slice.call(fileInput.files) : [];
        fileInput.value = "";
        if (!files.length) return;
        var room = MAX_PHOTOS - pendingImgs.length;
        if (room <= 0) { msg.textContent = "사진은 최대 " + MAX_PHOTOS + "장까지예요."; return; }
        msg.textContent = files.length > room ? "최대 " + MAX_PHOTOS + "장까지만 담겼어요." : "사진 처리 중…";
        Promise.all(files.slice(0, room).map(function (f) {
          return resizeImage(f, 1000, 0.82)
            .then(function (uri) { return uri.length > 850000 ? resizeImage(f, 760, 0.72) : uri; })
            .catch(function () { return null; });
        })).then(function (uris) {
          var added = 0;
          uris.forEach(function (u) { if (u && u.length <= 850000) { pendingImgs.push(u); added++; } });
          if (!added && !pendingImgs.length) msg.textContent = "이미지를 처리하지 못했어요(JPG·PNG·HEIC).";
          else if (msg.textContent === "사진 처리 중…") msg.textContent = "";
          renderPreview();
        });
      });
      preview.addEventListener("click", function (e) {
        var del = e.target.closest && e.target.closest(".cf-imgdel"); if (!del) return;
        pendingImgs.splice(Number(del.getAttribute("data-i")), 1);
        renderPreview();
      });
    }

    function load() {
      var c = client(); if (!c || !curKey) { rows = []; listEl.innerHTML = ""; return; }
      var key0 = curKey;
      if (global.LitMotion) global.LitMotion.skeleton(listEl, 3, "min");   // 불러오는 동안 자리표시
      else listEl.innerHTML = '<div class="cf-empty">불러오는 중…</div>';
      c.from(TABLE).select("*").eq(COL, key0).order("created_at", { ascending: true })
        .then(function (res) {
          if (curKey !== key0) return;
          rows = res.data || [];
          listEl.innerHTML = rows.length ? rows.map(postItem).join("") : '<div class="cf-empty">첫 댓글을 남겨보세요.</div>';
          var M = global.LitMotion, last = listEl.lastElementChild;
          if (justPosted && M && last && last.classList.contains("cf-item")) {
            if (last.scrollIntoView) last.scrollIntoView({ block: "nearest" });
            M.play(last, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], "d3");
            M.flash(last, "mk");
          }
          justPosted = false;
        });
    }
    listEl.addEventListener("click", function (e) {
      var it = e.target.closest && e.target.closest(".cf-item"); if (!it) return;
      var id = it.getAttribute("data-id");
      if (e.target.closest(".cf-imgs")) {
        var row = rows.filter(function (x) { return String(x.id) === id; })[0];
        if (row) openGallery(imagesOf(row), 0, row.id);
        return;
      }
      var delBtn = e.target.closest(".cf-del");
      if (!delBtn || !id) return;
      var c = client(); if (!c) return;
      var M = global.LitMotion;
      // 제자리 되묻기: "삭제" 자리에 암호 칸 + [취소][삭제] 가 나타남. 암호가 틀리면 그 칸이 흔들리고, 지워지면 그 줄이 접힘
      function run(pass, ctl) {
        c.rpc(isNews ? "delete_comment" : "delete_photo_comment", { p_id: Number(id), p_passcode: pass }).then(function (res) {
          if (res.error) {
            var wrong = /invalid_passcode/i.test(res.error.message || "");
            if (wrong && ctl) { ctl.fail(); return; }
            if (ctl) ctl.restore();
            var m = wrong ? T("암호가 올바르지 않습니다.", "That passcode is not correct.") : T("댓글을 삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", "Could not delete the comment. Please try again in a moment.");
            if (M && M.toast) M.toast(m, { error: true }); else global.alert(m);
            return;
          }
          if (M && M.collapse) M.collapse(it, load); else load();
        });
      }
      if (M && M.ask) {
        M.ask(delBtn, {
          text: T("삭제할까요?", "Delete this?"),
          password: { placeholder: T("연구실 암호", "Lab passcode") },
          yes: T("삭제", "Delete"), no: T("취소", "Cancel"),
          onYes: function (pass, ctl) { if (!pass) { ctl.fail(); return; } ctl.busy(true); run(pass, ctl); }
        });
        return;
      }
      var pass = global.prompt("삭제하려면 연구실 암호를 입력하세요."); if (pass == null) return;
      run(pass.trim(), null);
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = nameEl.value.trim(), pass = passEl.value.trim(), body = bodyEl.value.trim();
      if (!body && !pendingImgs.length) return;
      if (!name || !pass) {
        msg.textContent = "이름과 연구실 암호를 입력하세요.";
        form.classList.add("has");
        if (!name) bad(nameEl);
        if (!pass) bad(passEl);
        (name ? passEl : nameEl).focus();
        return;
      }
      var c = client(); if (!c || !curKey) return;
      var params;
      if (isNews) {
        params = { p_news_id: curKey, p_name: name, p_body: body, p_passcode: pass };
        if (pendingImgs.length) params.p_images = pendingImgs;   // 사진 있을 때만 전송(구버전 함수와도 호환)
      } else {
        params = { p_photo_key: curKey, p_name: name, p_body: body, p_passcode: pass };
      }
      sendEl.disabled = true; msg.textContent = "등록 중…";
      c.rpc(isNews ? "add_comment" : "add_photo_comment", params).then(function (res) {
        if (res.error) {
          sendEl.disabled = false;
          var m = res.error.message || "";
          if (/invalid_passcode/i.test(m)) { bad(passEl); passEl.focus(); passEl.select(); }
          msg.textContent = /invalid_passcode/i.test(m) ? "암호가 올바르지 않습니다."
            : /too_many_images/i.test(m) ? "사진은 최대 " + MAX_PHOTOS + "장까지예요."
            : /image_too_large/i.test(m) ? "사진 용량이 너무 큽니다. 더 작은 이미지를 사용하세요."
            : /p_image|schema cache|find the function|photo_comments/i.test(m) ? "댓글 기능이 아직 설정 전이에요(관리자: comments-photos.sql 실행 필요)."
            : "등록 실패: " + m;
          return;
        }
        // 이름 기억: 체크 → 저장, 해제 → 저장된 이름 삭제
        if (keepEl.checked) { lsSet(NAME_KEY, name); lsSet(KEEP_KEY, "1"); }
        else { lsSet(NAME_KEY, null); lsSet(KEEP_KEY, "0"); }
        bodyEl.value = ""; passEl.value = ""; msg.textContent = "";
        pendingImgs = []; renderPreview();
        sync();
        justPosted = true;
        load();
      });
    });
    load();
    return {
      setKey: function (k) {
        curKey = k || "";
        passEl.value = ""; bodyEl.value = ""; msg.textContent = "";
        nameEl.classList.remove("bad"); passEl.classList.remove("bad");
        pendingImgs = []; renderPreview();
        sync();
        load();
      },
      reload: load
    };
  }

  // ============ 좋아요 (브라우저별 1회 · localStorage 클라이언트 ID) ============
  function clientId() {
    var id = null;
    try { id = localStorage.getItem("lit-client-id"); } catch (e) {}
    if (!id) {
      id = "c-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { localStorage.setItem("lit-client-id", id); } catch (e) {}
    }
    return id;
  }
  function likedMap() { try { return JSON.parse(localStorage.getItem("lit-liked") || "{}"); } catch (e) { return {}; } }
  function setLikedLocal(key, on) { var s = likedMap(); if (on) s[key] = 1; else delete s[key]; try { localStorage.setItem("lit-liked", JSON.stringify(s)); } catch (e) {} }

  var ICO_HEART_LINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.9c0 5.4-7.5 10-7.5 10z"/></svg>';

  // opts.icon: 알약 버튼 대신 하트 아이콘만 (앨범 포스트 모달) / opts.onCount(n, liked): 개수 바뀔 때 호출
  function mountLike(el, key, opts) {
    opts = opts || {};
    var c = client();
    el.innerHTML = opts.icon
      ? '<span class="like-btn like-icon" role="button" tabindex="0" aria-pressed="false" aria-label="좋아요">' +
        ICO_HEART_LINE + '<span class="like-n" hidden></span></span>'
      : '<span class="like-btn" role="button" tabindex="0" aria-pressed="false" aria-label="좋아요">' +
        '<span class="like-ic">♥</span><span class="like-n"></span></span>';
    var btn = el.querySelector(".like-btn");
    var nEl = el.querySelector(".like-n");
    var liked = !!likedMap()[key];
    var count = 0, busy = false;
    function paint() { btn.classList.toggle("on", liked); nEl.textContent = count > 0 ? count : ""; btn.setAttribute("aria-pressed", liked ? "true" : "false"); if (opts.onCount) opts.onCount(count, liked); }
    paint();
    if (c) {
      c.from("likes").select("client_id", { count: "exact", head: true }).eq("target_key", key)
        .then(function (res) { if (res.count != null) { count = res.count; paint(); } });
    }
    // 선 터짐: 켤 때만. 하트가 살짝 튕기고, 둘레로 짧은 선 여섯 개가 퍼졌다 사라짐
    function burst() {
      var M = global.LitMotion; if (!M || !btn.animate) return;   // 가벼운 반응: 움직임 줄이기에서도 나옴
      var ic = btn.querySelector("svg, .like-ic");
      if (ic) ic.animate([{ transform: "scale(.8)" }, { transform: "scale(1.25)", offset: 0.5 }, { transform: "none" }],
        { duration: M.ms("d3") || 320, easing: M.ease("spring") });
      // 선 8개는 버튼을 감싼 래퍼(.lkw)에 붙임 — 처음 터질 때 한 번 감쌈
      var w = btn.parentNode;
      if (!w || !w.classList || !w.classList.contains("lkw")) {
        w = document.createElement("span"); w.className = "lkw";
        btn.parentNode.insertBefore(w, btn); w.appendChild(btn);
      }
      var dur = M.ms("d4", 1.25) || 650;
      for (var i = 0; i < 8; i++) (function (i) {
        var l = document.createElement("i"); w.appendChild(l);
        var a = "rotate(" + i * 45 + "deg) ";
        l.animate([
          { transform: a + "translateY(-18px) scaleY(.3)", opacity: 1 },
          { transform: a + "translateY(-34px) scaleY(1)", opacity: 1, offset: 0.5 },
          { transform: a + "translateY(-44px) scaleY(0)", opacity: 0 }
        ], { duration: dur, easing: M.ease("out") });
        setTimeout(function () { if (l.parentNode) l.parentNode.removeChild(l); }, dur + 40);
      })(i);
    }
    function toggle(e) {
      if (e) { e.stopPropagation(); e.preventDefault(); }
      if (busy || !c) return;
      busy = true;
      var next = !liked;
      liked = next; count = Math.max(0, count + (next ? 1 : -1)); setLikedLocal(key, next); paint();
      if (next) burst();
      c.rpc("set_like", { p_key: key, p_client: clientId(), p_on: next }).then(function (res) {
        busy = false;
        // 서버가 받지 않으면 되돌리고 흔들어 알림
        if (res.error) { liked = !next; count = Math.max(0, count + (next ? -1 : 1)); setLikedLocal(key, !next); paint(); if (global.LitMotion) global.LitMotion.shake(btn); return; }
        if (typeof res.data === "number") { count = res.data; paint(); }
      });
    }
    btn.addEventListener("click", toggle);
    btn.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") toggle(e); });
  }

  // 앨범 타일 호버 오버레이용 숫자(아이콘 + 개수). 0 이면 아무것도 그리지 않음
  var ICO_HEART = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.8s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7.3a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/></svg>';
  var ICO_BUBBLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20l1.2-4.1A8.5 8.5 0 1 1 20.5 11.5z"/></svg>';
  function statHtml(icon, n) { return n > 0 ? '<span class="ac-stat">' + icon + n + "</span>" : ""; }

  // 특정 키(앨범 등)의 댓글 수
  function mountCommentCount(el, key) {
    var c = client(); if (!c || !key) { el.textContent = ""; return; }
    c.from("photo_comments").select("id", { count: "exact", head: true }).eq("photo_key", key)
      .then(function (res) { if (res.count != null) el.innerHTML = statHtml(ICO_BUBBLE, res.count); });
  }

  // 특정 키의 좋아요 수 (읽기 전용 — 누르는 건 라이트박스 안의 버튼에서)
  function mountLikeCount(el, key) {
    var c = client(); if (!c || !key) { el.textContent = ""; return; }
    c.from("likes").select("client_id", { count: "exact", head: true }).eq("target_key", key)
      .then(function (res) { if (res.count != null) el.innerHTML = statHtml(ICO_HEART, res.count); });
  }

  // 뉴스 댓글 수 배지 (comments 테이블, news_id 기준)
  function mountNewsCount(el, newsId) {
    var c = client(); if (!c || !newsId) { el.textContent = ""; return; }
    c.from("comments").select("id", { count: "exact", head: true }).eq("news_id", newsId)
      .then(function (res) { if (res.count != null) el.innerHTML = statHtml(ICO_BUBBLE, res.count); });
  }

  global.LitComments = { mountPanel: mountPanel, count: mountCommentCount, newsCount: mountNewsCount, client: client };
  global.LitLikes = { mount: mountLike, count: mountLikeCount };
})(window);
