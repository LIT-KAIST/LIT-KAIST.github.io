/* ==========================================================================
   LIT @ KAIST — News / Board
   - data/news.csv (date,year,forum,title,title_en,content,content_en,links,status)
   - 이중언어: 현재 언어(LitI18n)에 따라 _en 필드 사용, 언어 토글 시 재렌더
   - News.initPage(): 뉴스 목록 페이지 (+ GitHub 토큰 기반 관리자 등록)
   - News.renderRecent(): 홈페이지 최근 N개 제목 블록
   - News.renderLatest(): 홈 첫 화면(히어로) 최신 소식 패널 — 유형 제외 가능(부고 등)
   ========================================================================== */
(function (global) {
  var P = global.Pubs;

  // ▼ 저장소 정보 (관리자 등록이 커밋할 대상)
  // 보통은 자동 감지되므로 손댈 필요 없습니다.
  // 커스텀 도메인(예: lit.kaist.ac.kr)을 쓰면 아래 REPO_OVERRIDE 에 "owner/repo" 를 적어주세요.
  var REPO_OVERRIDE = ""; // 예: "litlab/litlab.github.io"
  var FILE = "data/news.csv";
  var BRANCH = "main";

  // <계정>.github.io 호스팅이면 호스트명에서 저장소를 자동 추론.
  // (다른 연구실 공용 계정으로 옮겨도 코드 수정 없이 그대로 동작)
  function resolveRepo() {
    if (REPO_OVERRIDE) return REPO_OVERRIDE;
    var h = (global.location.hostname || "").toLowerCase();
    if (/\.github\.io$/.test(h)) return h.replace(/\.github\.io$/, "") + "/" + h;
    return "LIT-KAIST/LIT-KAIST.github.io"; // 로컬/커스텀도메인 fallback
  }
  var COLS = ["date", "year", "forum", "title", "title_en", "content", "content_en", "links", "status"];

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function lang() { return global.LitI18n ? global.LitI18n.get() : "ko"; }
  function pick(row, field) {
    if (lang() === "en") return (row[field + "_en"] || "").trim() || row[field] || "";
    return row[field] || "";
  }
  function slug(date) {
    return "n-" + String(date || "").replace(/[^0-9]/g, "");
  }
  function dateLabel(row) {
    var d = (row.date || "").trim().slice(0, 10);
    return d ? d.replace(/-/g, ".") : (row.year || "");
  }
  function nl2br(s) { return esc(s).replace(/\r?\n/g, "<br>"); }

  // 뉴스 유형 자동 분류 (forum 값이 유형키와 같으면 우선, 아니면 제목 키워드로 추정)
  var TYPES = [
    { key: "obituary", ko: "부고", en: "Obituary", emoji: "🕯", re: /부고|별세|영면|조의|조문|부친상|모친상|빙모상|빈소|passed\s*away|obituary|condolence|funeral|in\s*memoriam/i },
    { key: "award", ko: "수상", en: "Award", emoji: "🏆", re: /수상|우승|입상|대상|최우수|우수상|장려상|금상|은상|동상|챌린지|공모전|선정.*(우수|최우수)|award|prize|best\s*paper|honorable/i },
    { key: "paper", ko: "논문 게재", en: "Publication", emoji: "📄", re: /논문|게재|채택|등재|accept|\bpaper\b|journal|conference|proceedings/i },
    { key: "people", ko: "인사·축하", en: "People", emoji: "🎉", re: /축하|진급|임용|임관|조교수|부교수|정교수|취임|합격|졸업|입학|학위|수료|입사|취업|joined|graduat|professor|faculty|appoint/i },
    { key: "event", ko: "행사·활동", en: "Event", emoji: "📅", re: /세미나|워크숍|워크샵|엠티|\bMT\b|행사|회식|체육대회|개최|참가|참석|발표회|튜토리얼|탐방|현장|방문|간담회|모임|workshop|seminar|retreat|event/i },
  ];
  function newsType(row) {
    var f = (row.forum || "").trim().toLowerCase();
    for (var i = 0; i < TYPES.length; i++) { if (f === TYPES[i].key) return TYPES[i]; }
    var hay = (row.forum || "") + " " + (row.title || "") + " " + (row.title_en || "") + " " + (row.content || "");
    for (var j = 0; j < TYPES.length; j++) { if (TYPES[j].re.test(hay)) return TYPES[j]; }
    return { key: "news", ko: "소식", en: "News", emoji: "📰" };
  }
  function tagHtml(row) {
    var t = newsType(row);
    return '<span class="ni-tag">' + esc(lang() === "en" ? t.en : t.ko) + "</span>";
  }

  // 대표 이미지(1장) + 관련 앨범 연동 링크
  function imageHtml(row) {
    var img = (row.image || "").trim();
    if (!img) return "";
    var alb = (row.album || "").trim();
    var im = '<img class="ni-img" src="' + esc(img) + '" alt="' + esc(pick(row, "title")) + '" loading="lazy">';
    if (alb) {
      var more = lang() === "en" ? "See more photos" : "사진 더 보기";
      return '<div class="ni-media"><a class="ni-imglink album" href="album.html?a=' + encodeURIComponent(alb) + '">' + im +
        '<span class="ni-more">' + more + "</span></a></div>";
    }
    return '<div class="ni-media"><a class="ni-imglink" href="' + esc(img) + '" target="_blank" rel="noopener">' + im + "</a></div>";
  }
  // 카드용 이미지(링크 없이 — 카드 클릭이 모달을 열도록)
  function cardImageHtml(row) {
    var img = (row.image || "").trim();
    if (!img) return "";
    return '<div class="ni-media"><img class="ni-img" src="' + esc(img) + '" alt="' + esc(pick(row, "title")) + '" loading="lazy"></div>';
  }
  function linksHtml(row) {
    var raw = (row.links || "").trim();
    if (!raw) return "";
    var items = raw.split("|").map(function (s) { return s.trim(); }).filter(Boolean);
    return items.map(function (u) {
      var label = u.replace(/^https?:\/\//, "").replace(/\/$/, "");
      if (label.length > 40) label = label.slice(0, 38) + "…";
      return '<a class="ni-link" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + "</a>";
    }).join("");
  }

  /* ---- 방금 올린 글 바로 보이기 ----
     글을 저장하면 사이트가 다시 배포되기까지 2~3분이 걸립니다(사진·글·메일·번역 커밋마다 빌드가 다시 시작됨).
     그동안에도 올린 사람의 브라우저에서는 결과가 바로 보이도록, 방금 한 등록·수정·삭제를 이 브라우저에 적어 두고
     목록을 읽을 때 덧씌웁니다. 서버 내용이 따라오면(또는 15분이 지나면) 적어 둔 것은 지웁니다.
     admin.js 도 같은 키("lit-news-pending")에 같은 모양으로 적습니다. */
  var PEND_KEY = "lit-news-pending", PEND_TTL = 15 * 60 * 1000;
  function readPending() {
    try {
      var now = Date.now();
      return (JSON.parse(localStorage.getItem(PEND_KEY) || "[]") || []).filter(function (p) { return p && p.date && now - p.at < PEND_TTL; });
    } catch (e) { return []; }
  }
  function writePending(a) {
    try { if (a.length) localStorage.setItem(PEND_KEY, JSON.stringify(a)); else localStorage.removeItem(PEND_KEY); } catch (e) {}
  }
  function notePending(op, row) {   // op: "add" | "edit" | "del"
    var a = readPending().filter(function (p) { return p.date !== row.date; });
    a.push({ op: op, date: row.date, row: row, at: Date.now() });
    writePending(a);
  }
  function applyPending(rows) {
    var pend = readPending(); if (!pend.length) return rows;
    var keep = [];
    pend.forEach(function (p) {
      var i = -1;
      rows.some(function (r, k) { if ((r.date || "").trim() === p.date) { i = k; return true; } return false; });
      if (p.op === "del") { if (i >= 0) { rows.splice(i, 1); keep.push(p); } }
      else if (i < 0) { rows.push(p.row); keep.push(p); }                      // 서버에 아직 없음 → 임시로 보여 줌
      else if (p.op === "edit") {
        var same = ["title", "content", "status", "forum", "links"].every(function (c) {
          return p.row[c] == null || String(rows[i][c] || "").trim() === String(p.row[c] || "").trim();
        });
        if (!same) { var m = {}, k2; for (k2 in rows[i]) m[k2] = rows[i][k2]; for (k2 in p.row) m[k2] = p.row[k2]; rows[i] = m; keep.push(p); }
      }
      // add 인데 서버에 이미 있음 → 반영 끝, 적어 둔 것 버림
    });
    writePending(keep);
    return rows;
  }

  function loadNews(csv) {
    return fetch(csv, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(csv + " (HTTP " + r.status + ")"); return r.text(); })
      .then(function (t) {
        return applyPending(P._rowsToObjects(P._parseCSV(t)))
          .filter(function (x) { return (x.status || "").trim() === "publish" && (x.title || "").trim(); })
          .sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
      });
  }

  /* ====================== 뉴스 목록 페이지 ====================== */
  function initPage(cfg) {
    var mount = document.getElementById(cfg.mount);
    var news = [];
    var adminMode = false;   // 관리 모드(수정/삭제 버튼 표시) 토글
    var editTarget = null;   // 수정 중인 항목의 date (null = 새 등록)
    // CSV 를 받기 전 자리표시(빛이 흐르는 줄). motion.js 가 없으면 글자로
    if (global.LitMotion) global.LitMotion.skeleton(mount, 6, "grid");
    else mount.innerHTML = '<p class="muted" style="padding:24px 0">불러오는 중…</p>';

    loadNews(cfg.csv)
      .then(function (rows) {
        news = rows;
        render();
        // 관리 버튼(새 뉴스 · 댓글 관리 · 관리 모드)은 방문자에게 보이지 않는다.
        // 보이는 경우: 주소에 ?admin 이 붙었을 때, 또는 이 브라우저에 관리용 GitHub 토큰이 저장돼 있을 때(admin 페이지를 써 본 브라우저).
        if (cfg.admin && adminVisible()) buildAdmin();
        focusHash();
      })
      .catch(function (err) {
        mount.innerHTML = '<div class="error">뉴스를 불러오지 못했습니다. 로컬에서는 ' +
          "<code>python3 -m http.server</code> 로 열어주세요.<br>" + esc(err.message) + "</div>";
      });

    function itemHtml(row) {
      return (
        '<article class="news-item reveal" data-type="' + newsType(row).key + '" id="' + slug(row.date) + '">' +
          cardImageHtml(row) +
          '<div class="ni-head">' +
            tagHtml(row) +
            '<span class="ni-date">' + esc(dateLabel(row)) + "</span>" +
          "</div>" +
          '<h3 class="ni-title"><span>' + esc(pick(row, "title")) + "</span></h3>" +
          '<div class="ni-content">' + nl2br(pick(row, "content")) + "</div>" +
          '<div class="ni-foot">' +
            '<span class="ni-like" data-key="news:' + esc(slug(row.date)) + '"></span>' +
            '<span class="ni-cmt" data-news="' + esc(slug(row.date)) + '"></span>' +
          "</div>" +
          (adminMode
            ? '<div class="ni-admin">' +
                '<button type="button" class="ni-edit" data-date="' + esc(row.date) + '">수정</button>' +
                '<button type="button" class="ni-del" data-date="' + esc(row.date) + '">삭제</button>' +
              "</div>"
            : "") +
        "</article>"
      );
    }

    /* ---------- 필터: Album 과 같은 연도 탭 줄 + 그 아래 분류 탭 줄 ---------- */
    var fYear = "all", fType = "all";
    var filterEl = document.createElement("div");
    filterEl.className = "news-filter";
    mount.parentNode.insertBefore(filterEl, mount);
    function L(ko, en) { return lang() === "en" ? en : ko; }
    function typeKey(r) { return r._type || (r._type = newsType(r).key); }
    function yearOf(r) { return (r.year || "").trim(); }
    function typeLabel(k) {
      if (k === "news") return L("소식", "News");
      for (var i = 0; i < TYPES.length; i++) { if (TYPES[i].key === k) return L(TYPES[i].ko, TYPES[i].en); }
      return k;
    }
    function matches(r, y, t) { return (y === "all" || yearOf(r) === y) && (t === "all" || typeKey(r) === t); }
    function countOf(y, t) { return news.filter(function (r) { return matches(r, y, t); }).length; }

    function tabRow(name, cur, options, cls) {
      return '<div class="tabs' + (cls ? " " + cls : "") + '" role="group" data-row="' + name + '">' +
        options.map(function (o) {
          return '<button type="button" class="tab' + (o.val === cur ? " active" : "") + '" data-val="' + esc(o.val) +
            '" aria-pressed="' + (o.val === cur) + '">' + esc(o.label) +
            (o.n != null ? ' <span class="tab-count">' + o.n + "</span>" : "") + "</button>";
        }).join("") + "</div>";
    }
    function buildFilter() {
      var years = [];
      news.forEach(function (r) { var y = yearOf(r); if (y && years.indexOf(y) < 0) years.push(y); });
      years.sort(function (a, b) { return b - a; });
      var yearOpts = [{ val: "all", label: "All" }].concat(years.map(function (y) { return { val: y, label: y }; }));
      // 분류 탭: 좋은 소식 먼저, 부고는 맨 뒤 (TYPES 배열 순서는 자동 분류의 우선순위라 그대로 둠).
      // 고른 연도에 해당 글이 없는 분류는 탭에 넣지 않는다.
      var keys = ["award", "paper", "people", "event", "news", "obituary"]
        .filter(function (k) { return countOf(fYear, k) > 0; });
      if (fType !== "all" && keys.indexOf(fType) < 0) fType = "all";
      var typeOpts = [{ val: "all", label: L("전체", "All"), n: countOf(fYear, "all") }]
        .concat(keys.map(function (k) { return { val: k, label: typeLabel(k), n: countOf(fYear, k) }; }));
      filterEl.innerHTML = tabRow("year", fYear, yearOpts, "") + tabRow("type", fType, typeOpts, "tabs-sub");
      // 탭 줄을 매번 새로 그리므로, 밑줄 막대는 직전 자리(key 로 기억)에서 출발해 새 자리로 미끄러짐
      if (global.LitMotion) Array.prototype.forEach.call(filterEl.querySelectorAll(".tabs"), function (row) {
        global.LitMotion.tabInk(row, { key: "news-" + row.getAttribute("data-row") });
      });
    }
    filterEl.addEventListener("click", function (e) {
      var tab = e.target.closest(".tab"); if (!tab) return;
      var row = tab.closest(".tabs").getAttribute("data-row");
      if (row === "year") fYear = tab.getAttribute("data-val"); else fType = tab.getAttribute("data-val");
      render();
    });

    function render() {
      buildFilter();   // 먼저 그려야, 고른 연도에 없는 분류가 선택돼 있을 때 '전체'로 풀린 값으로 목록을 거른다
      var shownList = news.filter(function (r) { return matches(r, fYear, fType); });
      var years = [];
      shownList.forEach(function (r) { var y = yearOf(r); if (y && years.indexOf(y) < 0) years.push(y); });
      years.sort(function (a, b) { return b - a; });
      var html = years.map(function (y) {
        var list = shownList.filter(function (r) { return yearOf(r) === y; });
        return '<section class="news-year"><h2 class="year">' + esc(y) +
          ' <span class="year-count">' + list.length + "</span></h2>" +
          '<div class="news-grid">' + list.map(itemHtml).join("") + "</div></section>";
      }).join("");
      mount.innerHTML = html || '<p class="muted" style="padding:24px 0">' +
        (news.length ? L("조건에 맞는 뉴스가 없습니다.", "No news matches these filters.") : L("뉴스가 없습니다.", "No news yet.")) + "</p>";
      if (global.LitMotion) {
        var LM = global.LitMotion;
        LM.watchImgs(mount, ".ni-img");          // 늦게 받아진 사진은 흐림에서 선명하게
        LM.enter(mount, ".news-item");           // 처음 그릴 때만: 보이는 칸이 차례로 올라옴
        LM.countUp(filterEl);                    // 처음 그릴 때만: 분류 옆 개수가 0 에서 올라감
      }
      if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
      if (global.LitLikes && global.LitLikes.count) {
        Array.prototype.forEach.call(mount.querySelectorAll(".ni-like[data-key]"), function (el) {
          global.LitLikes.count(el, el.getAttribute("data-key"));
        });
      }
      if (global.LitComments && global.LitComments.newsCount) {
        Array.prototype.forEach.call(mount.querySelectorAll(".ni-cmt[data-news]"), function (el) {
          global.LitComments.newsCount(el, el.getAttribute("data-news"));
        });
      }
    }

    function focusHash() {
      var id = location.hash.replace(/^#/, "");
      if (!id) return;
      var row = news.filter(function (r) { return slug(r.date) === id; })[0];
      if (row) { openNews(row); return; }
      var el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      if (global.LitMotion) global.LitMotion.flash(el, "ni-flash");
    }

    // 카드 클릭 → 확대 모달 (좋아요·수정·삭제·링크 클릭은 제외)
    mount.addEventListener("click", function (e) {
      if (e.target.closest(".ni-edit") || e.target.closest(".ni-del") || e.target.closest(".ni-admin") || e.target.closest("a")) return;
      var art = e.target.closest(".news-item"); if (!art) return;
      var row = news.filter(function (r) { return slug(r.date) === art.id; })[0];
      if (row) openNews(row);
    });

    // 언어 토글 시 재렌더 (제목·본문이 언어별로 다름)
    document.addEventListener("lit:lang", function () { render(); });

    /* ---------------- 관리자(깃허브 토큰) 등록/수정/삭제 ---------------- */
    var amModal = null;

    function adminVisible() {
      if (/[?&]admin(=|&|$)/.test(location.search)) return true;
      try { return !!(localStorage.getItem("lit-gh-token") || "").trim(); } catch (e) { return false; }
    }
    function buildAdmin() {
      var bar = document.createElement("div");
      bar.className = "admin-launch";
      bar.innerHTML =
        '<button type="button" class="admin-btn" id="adminNew">새 뉴스</button>' +
        '<button type="button" class="admin-btn" id="adminComments">댓글 관리</button>' +
        '<button type="button" class="admin-btn" id="adminMode">관리 모드</button>';
      mount.parentNode.insertBefore(bar, mount);

      amModal = document.createElement("div");
      amModal.className = "admin-modal";
      amModal.setAttribute("aria-hidden", "true");
      amModal.innerHTML =
        '<div class="am-panel">' +
          '<button type="button" class="am-close" aria-label="닫기">&times;</button>' +
          '<h2 id="amHeading">뉴스 등록 (관리자)</h2>' +
          '<p class="am-note">GitHub 개인 토큰(권한: 이 저장소 Contents 읽기/쓰기)이 필요합니다. ' +
          "토큰은 이 브라우저에만 저장되며 사이트에 올라가지 않습니다.</p>" +
          '<label class="am-field"><span>GitHub 토큰</span>' +
            '<input type="password" id="amToken" placeholder="ghp_… 또는 github_pat_…" autocomplete="off"></label>' +
          '<div class="am-row">' +
            '<label class="am-field"><span>분류(forum)</span><input id="amForum" value="Board"></label>' +
            '<label class="am-field"><span>상태</span><select id="amStatus"><option value="publish">publish</option><option value="draft">draft</option></select></label>' +
          "</div>" +
          '<label class="am-field"><span>제목 (한국어)</span><input id="amTitle"></label>' +
          '<label class="am-field"><span>Title (English)</span><input id="amTitleEn"></label>' +
          '<label class="am-field"><span>본문 (한국어)</span><textarea id="amContent" rows="4"></textarea></label>' +
          '<label class="am-field"><span>Content (English)</span><textarea id="amContentEn" rows="4"></textarea></label>' +
          '<label class="am-field"><span>링크 (선택, 여러 개는 | 로 구분)</span><input id="amLinks" placeholder="https://…"></label>' +
          '<div class="am-actions">' +
            '<label class="am-remember"><input type="checkbox" id="amRemember" checked> 토큰 기억</label>' +
            '<button type="button" class="am-submit" id="amSubmit">등록</button>' +
          "</div>" +
          '<div class="am-msg" id="amMsg"></div>' +
        "</div>";
      document.body.appendChild(amModal);

      var saved = localStorage.getItem("lit-gh-token");
      if (saved) amModal.querySelector("#amToken").value = saved;

      amModal.querySelector(".am-close").addEventListener("click", closeModal);
      amModal.addEventListener("click", function (e) { if (e.target === amModal) closeModal(); });
      amModal.querySelector("#amSubmit").addEventListener("click", submitNews);

      document.getElementById("adminNew").addEventListener("click", function () { openAdd(); });
      document.getElementById("adminComments").addEventListener("click", function () { openAdminComments(); });
      document.getElementById("adminMode").addEventListener("click", function () {
        adminMode = !adminMode;
        this.classList.toggle("on", adminMode);
        render();
      });

      // 항목의 수정/삭제 버튼 (위임)
      mount.addEventListener("click", function (e) {
        var ed = e.target.closest && e.target.closest(".ni-edit");
        var dl = e.target.closest && e.target.closest(".ni-del");
        if (ed) { openEdit(ed.getAttribute("data-date")); }
        else if (dl) { doDelete(dl.getAttribute("data-date"), dl); }
      });
    }

    function openModal() {
      amModal.setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden";
      submitState("");   // 지난번 저장의 원·체크·붉은 표시를 지우고 시작
    }
    // 등록 버튼 변형(원 → 체크 / 실패 시 흔들림) — motion.js
    function submitState(st) { if (global.LitMotion && global.LitMotion.submitState) global.LitMotion.submitState(field("amSubmit"), st); }
    // 알림 띠(alert 대신). motion.js 가 없으면 기본 창으로
    function say(text, isErr) {
      if (global.LitMotion && global.LitMotion.toast) global.LitMotion.toast(text, { error: !!isErr }); else global.alert(text);
    }
    function closeModal() { amModal.setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; }
    function field(id) { return amModal.querySelector("#" + id); }
    function setMsg(text, kind) {
      var m = field("amMsg"); m.textContent = text; m.className = "am-msg" + (kind ? " am-" + kind : "");
    }

    function openAdd() {
      editTarget = null;
      field("amHeading").textContent = "뉴스 등록 (관리자)";
      field("amSubmit").textContent = "등록";
      ["amTitle", "amTitleEn", "amContent", "amContentEn", "amLinks"].forEach(function (id) { field(id).value = ""; });
      field("amForum").value = "Board"; field("amStatus").value = "publish";
      setMsg("");
      openModal();
    }
    function openEdit(date) {
      var row = news.filter(function (r) { return r.date === date; })[0];
      if (!row) return;
      editTarget = date;
      field("amHeading").textContent = "뉴스 수정";
      field("amSubmit").textContent = "수정 저장";
      field("amTitle").value = row.title || ""; field("amTitleEn").value = row.title_en || "";
      field("amContent").value = row.content || ""; field("amContentEn").value = row.content_en || "";
      field("amLinks").value = row.links || "";
      field("amForum").value = row.forum || "Board"; field("amStatus").value = row.status || "publish";
      setMsg("");
      openModal();
    }

    function nowStamp() {
      var d = new Date();
      function p(n) { return (n < 10 ? "0" : "") + n; }
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
        " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }
    function csvField(v) {
      v = String(v == null ? "" : v);
      return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }
    function b64encode(str) { return btoa(unescape(encodeURIComponent(str))); }
    function b64decode(b64) { return decodeURIComponent(escape(atob(String(b64).replace(/\s/g, "")))); }
    function colIndex(rows) {
      var ix = {};
      (rows[0] || []).forEach(function (name, i) { ix[String(name).replace(/^﻿/, "").trim()] = i; });
      return ix;
    }

    // GET → transform(rows) → PUT (rows = 헤더 포함 2차원 배열)
    function commitCsv(token, message, transform) {
      var api = "https://api.github.com/repos/" + resolveRepo() + "/contents/" + FILE;
      var headers = { Authorization: "token " + token, Accept: "application/vnd.github+json" };
      return fetch(api + "?ref=" + BRANCH, { headers: headers, cache: "no-store" })
        .then(function (r) {
          if (r.status === 401) throw new Error("토큰이 유효하지 않습니다 (401).");
          if (!r.ok) throw new Error("파일 조회 실패 (" + r.status + ").");
          return r.json();
        })
        .then(function (data) {
          var rows = global.Pubs._parseCSV(b64decode(data.content));
          transform(rows);
          var out = "﻿" + rows.map(function (r) {
            return r.map(csvField).join(",");
          }).join("\n") + "\n";
          return fetch(api, {
            method: "PUT", headers: headers,
            body: JSON.stringify({ message: message, branch: BRANCH, content: b64encode(out), sha: data.sha }),
          });
        })
        .then(function (r) {
          if (!r.ok) return r.json().then(function (e) {
            throw new Error("커밋 실패 (" + r.status + "): " + (e.message || ""));
          });
          return r.json();
        });
    }

    function submitNews() {
      var token = field("amToken").value.trim();
      var title = field("amTitle").value.trim();
      var content = field("amContent").value.trim();
      if (!token) { setMsg("GitHub 토큰을 입력하세요.", "err"); return; }
      if (!title || !content) { setMsg("제목과 본문(한국어)은 필수입니다.", "err"); return; }
      if (field("amRemember").checked) localStorage.setItem("lit-gh-token", token);
      else localStorage.removeItem("lit-gh-token");

      var isEdit = !!editTarget;
      var stamp = isEdit ? editTarget : nowStamp();
      var row = {
        date: stamp, year: stamp.slice(0, 4),
        forum: field("amForum").value.trim() || "Board",
        title: title, title_en: field("amTitleEn").value.trim(),
        content: content, content_en: field("amContentEn").value.trim(),
        links: field("amLinks").value.trim(),
        status: field("amStatus").value,
      };

      setMsg(isEdit ? "수정 중…" : "등록 중…", "");
      submitState("busy");
      commitCsv(token, (isEdit ? "Update news: " : "Add news: ") + title, function (rows) {
        var ix = colIndex(rows);
        if (isEdit) {
          var di = ix["date"], hit = false;
          for (var i = 1; i < rows.length; i++) {
            if ((rows[i][di] || "").trim() === editTarget) {
              COLS.forEach(function (c) { if (ix[c] != null) rows[i][ix[c]] = row[c] || ""; });
              hit = true; break;
            }
          }
          if (!hit) throw new Error("수정할 항목을 찾지 못했습니다.");
        } else {
          var cells = new Array((rows[0] || COLS).length).fill("");
          COLS.forEach(function (c) { if (ix[c] != null) cells[ix[c]] = row[c] || ""; });
          rows.splice(1, 0, cells);
        }
      })
        .then(function () {
          notePending(isEdit ? "edit" : "add", row);
          setMsg((isEdit ? "수정" : "등록") + " 완료! 이 브라우저에서는 바로 보이고, 다른 방문자에게는 2~3분 뒤 보입니다.", "ok");
          submitState("done");
          // 즉시 화면 반영 (낙관적 업데이트)
          if (isEdit) {
            var t = news.filter(function (r) { return r.date === editTarget; })[0];
            if (t) Object.keys(row).forEach(function (k) { t[k] = row[k]; });
          } else if (row.status === "publish") {
            news.unshift(row);
          }
          editTarget = null;
          render();
          setTimeout(closeModal, 900);
        })
        .catch(function (err) { setMsg(err.message, "err"); submitState("fail"); });
    }

    // 삭제: 누른 "삭제" 자리에서 되묻고(제자리 되묻기), 지워지면 그 칸이 접힌 뒤 알림 띠로 알림
    function doDelete(date, btn) {
      var row = news.filter(function (r) { return r.date === date; })[0];
      var title = row ? (row.title || "") : "";
      var token = (localStorage.getItem("lit-gh-token") || "").trim();
      if (!token) {
        say(L("삭제하려면 먼저 '새 뉴스'를 열어 GitHub 토큰을 입력(기억)해 주세요.", "To delete, open 'New post' first and enter (remember) your GitHub token."), true);
        return;
      }
      var M = global.LitMotion;
      function run(ctl) {
        commitCsv(token, "Delete news: " + title, function (rows) {
          var di = colIndex(rows)["date"], hit = false;
          for (var i = 1; i < rows.length; i++) {
            if ((rows[i][di] || "").trim() === date) { rows.splice(i, 1); hit = true; break; }
          }
          if (!hit) throw new Error(L("삭제할 항목을 찾지 못했습니다.", "The post to delete was not found."));
        })
          .then(function () {
            function finish() {
              news = news.filter(function (r) { return r.date !== date; });
              notePending("del", { date: date });
              render();
              say(L("삭제했습니다. 이 브라우저에는 바로 반영되고, 다른 방문자에게는 2~3분 뒤 반영됩니다.",
                    "Deleted. It is gone in this browser now; other visitors will see the change in 2–3 minutes."));
            }
            var card = document.getElementById(slug(date));
            if (M && M.collapse && card) M.collapse(card, finish); else finish();
          })
          .catch(function (err) {
            if (ctl) ctl.restore();
            say(L("삭제하지 못했습니다: ", "Could not delete: ") + err.message, true);
          });
      }
      if (M && M.ask && btn) {
        M.ask(btn, {
          text: L("이 뉴스를 삭제할까요?", "Delete this post?"), yes: L("삭제", "Delete"), no: L("취소", "Cancel"),
          onYes: function (v, ctl) { ctl.busy(true); run(ctl); }
        });
      } else if (global.confirm("이 뉴스를 삭제할까요?\n\n" + title)) run(null);
    }

    /* ---------------- 관리자: 댓글·사진 대시보드 ---------------- */
    var acmModal = null, albumMap = null;
    function newsTitleOf(id) { var x = news.filter(function (n) { return slug(n.date) === id; })[0]; return x ? (x.title || id) : id; }
    function acmDate(ts) {
      var d = new Date(ts); if (isNaN(d)) return "";
      function p(n) { return (n < 10 ? "0" : "") + n; }
      return d.getFullYear() + "." + p(d.getMonth() + 1) + "." + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
    }
    function ensureAlbumMap() {
      if (albumMap) return Promise.resolve(albumMap);
      return fetch("data/album.csv", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) {
        albumMap = {};
        P._rowsToObjects(P._parseCSV(t)).forEach(function (r) {
          albumMap["album#" + String(r.date || "").replace(/[^0-9]/g, "")] = r.title || "";
        });
        return albumMap;
      }).catch(function () { albumMap = {}; return albumMap; });
    }
    function openAdminComments() {
      var c = global.LitComments && global.LitComments.client ? global.LitComments.client() : null;
      if (!c) { say(L("댓글 저장소(Supabase)가 설정되지 않아 댓글을 불러올 수 없습니다.", "Comments cannot be loaded: the comment backend (Supabase) is not set up."), true); return; }
      if (!acmModal) buildAcm();
      acmModal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      loadAcm();
    }
    function buildAcm() {
      acmModal = document.createElement("div");
      acmModal.className = "acm-modal";
      acmModal.setAttribute("aria-hidden", "true");
      acmModal.innerHTML =
        '<div class="acm-backdrop"></div>' +
        '<div class="acm-panel">' +
          '<button class="acm-close" type="button" aria-label="닫기">&times;</button>' +
          "<h2>댓글 · 사진 관리</h2>" +
          '<div class="acm-tools">' +
            '<input class="acm-pass" type="password" placeholder="삭제용 연구실 암호" autocomplete="off">' +
            '<button class="acm-refresh" type="button">새로고침</button>' +
          "</div>" +
          '<div class="acm-list"></div>' +
        "</div>";
      document.body.appendChild(acmModal);
      function close() { acmModal.setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; }
      acmModal.querySelector(".acm-close").addEventListener("click", close);
      acmModal.querySelector(".acm-backdrop").addEventListener("click", close);
      acmModal.querySelector(".acm-refresh").addEventListener("click", loadAcm);
      global.addEventListener("keydown", function (e) { if (acmModal.getAttribute("aria-hidden") === "false" && e.key === "Escape") close(); });
      acmModal.querySelector(".acm-list").addEventListener("click", function (e) {
        var del = e.target.closest && e.target.closest(".acm-del"); if (!del) return;
        var c = global.LitComments.client(); if (!c) return;
        var passEl = acmModal.querySelector(".acm-pass"), M = global.LitMotion;
        var pass = (passEl.value || "").trim();
        // 암호가 비었거나 틀리면 위의 암호 칸이 붉어지며 흔들림
        function badPass(text) {
          passEl.classList.add("bad"); if (M) M.shake(passEl); passEl.focus();
          say(text, true);
        }
        if (!pass) { badPass(L("삭제하려면 위 칸에 연구실 암호를 입력하세요.", "Enter the lab passcode in the field above to delete.")); return; }
        var rpc = del.getAttribute("data-kind") === "news" ? "delete_comment" : "delete_photo_comment";
        var rowEl = del.closest(".acm-row");
        function run(ctl) {
          c.rpc(rpc, { p_id: Number(del.getAttribute("data-id")), p_passcode: pass }).then(function (res) {
            if (res.error) {
              if (ctl) ctl.restore();
              if (/invalid_passcode/i.test(res.error.message || "")) badPass(L("암호가 올바르지 않습니다.", "That passcode is not correct."));
              else say(L("댓글을 삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", "Could not delete the comment. Please try again in a moment."), true);
              return;
            }
            if (M && M.collapse && rowEl) M.collapse(rowEl, loadAcm); else loadAcm();
          });
        }
        if (M && M.ask) {
          M.ask(del, {
            text: L("이 댓글을 삭제할까요?", "Delete this comment?"), yes: L("삭제", "Delete"), no: L("취소", "Cancel"),
            onYes: function (v, ctl) { ctl.busy(true); run(ctl); }
          });
        } else if (global.confirm("이 댓글을 삭제할까요?")) run(null);
      });
      acmModal.querySelector(".acm-pass").addEventListener("input", function () { this.classList.remove("bad"); });
    }
    function loadAcm() {
      var c = global.LitComments.client();
      var listEl = acmModal.querySelector(".acm-list");
      listEl.innerHTML = '<p class="muted">불러오는 중…</p>';
      Promise.all([
        Promise.resolve(c.from("comments").select("*").order("created_at", { ascending: false })),
        Promise.resolve(c.from("photo_comments").select("*").order("created_at", { ascending: false })),
        ensureAlbumMap()
      ]).then(function (r) {
        renderAcm(listEl, (r[0] && r[0].data) || [], (r[1] && r[1].data) || []);
      }).catch(function () { listEl.innerHTML = '<p class="error">불러오기 실패</p>'; });
    }
    function renderAcm(listEl, newsC, photoC) {
      var byId = {}; newsC.forEach(function (r) { byId[r.id] = r; });
      var groups = {};
      function add(label, order, e) { if (!groups[label]) groups[label] = { order: order, items: [] }; groups[label].items.push(e); }
      newsC.forEach(function (r) {
        var imgs = (Array.isArray(r.images) ? r.images : []).concat(r.image ? [r.image] : []);
        add("📰 " + newsTitleOf(r.news_id), r.created_at, { name: r.name, body: r.body, when: r.created_at, imgs: imgs, kind: "news", id: r.id });
      });
      photoC.forEach(function (r) {
        var label;
        if (/^album#/.test(r.photo_key)) label = "🖼 앨범: " + ((albumMap && albumMap[r.photo_key]) || r.photo_key);
        else {
          var m = r.photo_key.match(/^(\d+)#(\d+)$/);
          if (m) { var pc = byId[m[1]]; label = "💬 사진댓글: " + (pc ? newsTitleOf(pc.news_id) : "?") + " (사진 " + (Number(m[2]) + 1) + ")"; }
          else label = r.photo_key;
        }
        add(label, r.created_at, { name: r.name, body: r.body, when: r.created_at, imgs: [], kind: "photo", id: r.id });
      });
      var labels = Object.keys(groups).sort(function (a, b) { return String(groups[b].order).localeCompare(String(groups[a].order)); });
      if (!labels.length) { listEl.innerHTML = '<p class="muted">아직 댓글이 없습니다.</p>'; return; }
      listEl.innerHTML = labels.map(function (lb) {
        var g = groups[lb];
        return '<section class="acm-group"><h3>' + esc(lb) + ' <span class="muted">(' + g.items.length + ")</span></h3>" +
          g.items.map(function (e) {
            return '<div class="acm-row">' +
              '<div class="acm-meta"><b>' + esc(e.name) + "</b> <span class=\"muted\">" + esc(acmDate(e.when)) + "</span>" +
              '<button class="acm-del" type="button" data-kind="' + e.kind + '" data-id="' + e.id + '">삭제</button></div>' +
              (e.body ? '<div class="acm-text">' + esc(e.body) + "</div>" : "") +
              (e.imgs.length ? '<div class="acm-imgs">' + e.imgs.map(function (u) { return '<img src="' + esc(u) + '">'; }).join("") + "</div>" : "") +
              "</div>";
          }).join("") +
          "</section>";
      }).join("");
    }
  }

  /* ====================== 홈페이지 최근 뉴스 블록 ====================== */
  function renderRecent(cfg) {
    var mount = document.getElementById(cfg.mount);
    if (!mount) return;
    var count = cfg.count || 6;
    loadNews(cfg.csv).then(function (rows) {
      var recent = rows.slice(0, count);
      function paint() {
        mount.innerHTML = recent.map(function (r) {
          return '<li class="rn-item"><a class="rn-link" href="news.html#' + slug(r.date) + '">' +
            '<span class="rn-date">' + esc(dateLabel(r)) + "</span>" +
            '<span class="rn-title">' + esc(pick(r, "title")) + "</span></a></li>";
        }).join("");
        if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
      }
      paint();
      document.addEventListener("lit:lang", paint);
    }).catch(function () {
      mount.innerHTML = '<li class="muted">뉴스를 불러오지 못했습니다.</li>';
    });
  }

  /* ====================== 홈 첫 화면: 최신 소식 패널 ====================== */
  // cfg: { mount, csv, count(4), exclude: ["obituary", ...](유형키), newDays(21), onPaint }
  // 각 항목은 news.html#n-… 로 연결 → 뉴스 페이지에서 해당 글 팝업이 바로 열림
  function renderLatest(cfg) {
    var mount = document.getElementById(cfg.mount);
    if (!mount) return;
    var count = cfg.count || 4, newDays = cfg.newDays || 21, exclude = cfg.exclude || [];
    var recent = null;
    function T(ko, en) { return lang() === "en" ? en : ko; }
    var ICO_ARR = '<svg class="arr-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
    var ICO_GO = '<svg class="nd-go" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
    function isNew(r) {
      var d = new Date((r.date || "").slice(0, 10) + "T00:00:00");
      return !isNaN(d) && (Date.now() - d) / 864e5 <= newDays;
    }
    // 날짜: 연도/월·일을 나눠 두어 디자인에 따라 연도를 숨기거나 크기를 달리할 수 있게
    function dateHtml(r) {
      var d = dateLabel(r), m = /^(\d{4}\.)(.+)$/.exec(d);
      return m ? '<span class="nd-y">' + esc(m[1]) + '</span><span class="nd-md">' + esc(m[2]) + "</span>" : esc(d);
    }
    function paint() {
      if (!recent) return;
      mount.innerHTML =
        '<div class="nd-head"><span class="nd-label">' + T("최신 소식", "Latest News") + "</span>" +
          '<a class="nd-all arr" href="news.html">' + T("모든 소식 보기", "See all news") + ICO_ARR + "</a></div>" +
        (recent.length ? '<ul class="nd-list">' + recent.map(function (r) {
          return '<li><a href="news.html#' + slug(r.date) + '">' +
            '<span class="nd-meta"><span class="nd-date">' + dateHtml(r) + "</span>" +
            (isNew(r) ? '<span class="nd-new">New</span>' : "") + "</span>" +
            '<span class="nd-t">' + esc(pick(r, "title")) + "</span>" + ICO_GO + "</a></li>";
        }).join("") + "</ul>" : "");
      if (cfg.onPaint) cfg.onPaint();
    }
    document.addEventListener("lit:lang", paint);
    loadNews(cfg.csv).then(function (rows) {
      recent = rows.filter(function (r) { return exclude.indexOf(newsType(r).key) < 0; }).slice(0, count);
      paint();
    }).catch(function () { recent = []; paint(); });   // 실패해도 '모든 소식 보기' 링크는 표시
  }

  /* ====================== 뉴스 확대 모달 ====================== */
  var TYPE_COLORS = { paper: "#2563eb", award: "#b45309", event: "#047857", people: "#7c3aed", obituary: "#64748b", news: "#475569" };
  var newsModal = null, newsPanel = null, newsLikeN = 0;
  var ICO_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICO_CMT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20l1.2-4.1A8.5 8.5 0 1 1 20.5 11.5z"/></svg>';
  function paintNewsLikes() {
    if (!newsModal) return;
    newsModal.querySelector(".lb-liken").textContent = newsLikeN > 0
      ? (lang() === "en" ? newsLikeN + (newsLikeN === 1 ? " like" : " likes") : "좋아요 " + newsLikeN + "개")
      : "";
  }
  // 글 모달 (앨범 포스트 모달의 글 버전): 분류·날짜 → 제목·본문 → 댓글 → 좋아요 → 한 줄 입력
  function buildNewsModal() {
    if (newsModal) return newsModal;
    newsModal = document.createElement("div");
    newsModal.className = "news-modal";
    newsModal.setAttribute("aria-hidden", "true");
    newsModal.innerHTML =
      '<div class="nm-backdrop"></div>' +
      '<div class="nm-panel" role="dialog" aria-modal="true">' +
        '<div class="nm-head"><div class="ni-head"></div>' +
          '<button class="lb-close nm-close" type="button" aria-label="닫기">' + ICO_X + "</button></div>" +
        '<div class="nm-body"><div class="nm-article"></div><div class="lb-cmts nm-cmts"></div></div>' +
        '<div class="lb-acts">' +
          '<div class="lb-actrow"><span class="ni-like"></span>' +
          '<button class="lb-cmtbtn" type="button" aria-label="댓글 쓰기">' + ICO_CMT + "</button></div>" +
          '<div class="lb-liken"></div>' +
        "</div>" +
        '<div class="lb-comp"></div>' +
      "</div>";
    document.body.appendChild(newsModal);
    if (global.LitComments && global.LitComments.mountPanel) {
      newsPanel = global.LitComments.mountPanel(newsModal.querySelector(".nm-cmts"), null, newsModal.querySelector(".lb-comp"), { news: true });
    }
    function close() {
      newsModal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      // 글은 사라지는 전환이 끝난 뒤에 비움 (그 사이 다른 글을 열면 취소)
      function clear() { newsModal.querySelector(".nm-article").innerHTML = ""; }
      if (global.LitMotion) global.LitMotion.closeThen(newsModal, clear); else clear();
    }
    newsModal.querySelector(".nm-close").addEventListener("click", close);
    newsModal.querySelector(".nm-backdrop").addEventListener("click", close);
    newsModal.querySelector(".lb-cmtbtn").addEventListener("click", function () {
      var t = newsModal.querySelector(".cf-body"); if (t) t.focus();
    });
    global.addEventListener("keydown", function (e) {
      if (newsModal.getAttribute("aria-hidden") === "false" && e.key === "Escape") close();
    });
    return newsModal;
  }
  function openNews(row) {
    var m = buildNewsModal();
    var t = newsType(row);
    var panel = m.querySelector(".nm-panel");
    panel.setAttribute("data-type", t.key);
    panel.style.setProperty("--nt", TYPE_COLORS[t.key] || "#475569");
    var img = (row.image || "").trim();
    var alb = (row.album || "").trim();
    var newsId = slug(row.date);
    m.querySelector(".nm-head .ni-head").innerHTML = tagHtml(row) + '<span class="ni-date">' + esc(dateLabel(row)) + "</span>";
    m.querySelector(".nm-article").innerHTML =
      (img ? '<img class="nm-banner" src="' + esc(img) + '" alt="' + esc(pick(row, "title")) + '">' : "") +
      '<h2 class="nm-title">' + esc(pick(row, "title")) + "</h2>" +
      '<div class="nm-content">' + nl2br(pick(row, "content")) + "</div>" +
      (linksHtml(row) ? '<div class="ni-links">' + linksHtml(row) + "</div>" : "") +
      (alb ? '<p class="nm-albumlink"><a href="album.html?a=' + encodeURIComponent(alb) + '">' + (lang() === "en" ? "See related album" : "관련 앨범 보기") + "</a></p>" : "");
    newsLikeN = 0; paintNewsLikes();
    if (global.LitLikes) {
      global.LitLikes.mount(m.querySelector(".ni-like"), "news:" + newsId, {
        icon: true,
        onCount: function (n) { newsLikeN = n; paintNewsLikes(); }
      });
    }
    if (newsPanel) newsPanel.setKey(newsId);
    clearTimeout(m._closeT);
    m.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    m.querySelector(".nm-body").scrollTop = 0;
  }

  global.News = { initPage: initPage, renderRecent: renderRecent, renderLatest: renderLatest };
})(window);
