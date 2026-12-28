/* ==========================================================================
   LIT 관리자 — 새 관리 화면 (admin.html 전용)
   저장·업로드·저자/학회 위젯 등 실제 편집 기능은 기존 admin.js 를 그대로 씁니다.
   이 파일은 그 위에 얹는 틀입니다:
     · 왼쪽 메뉴 + 대시보드(요약 숫자 · 요약 표 · 손볼 것 · 최근 변경 · 자동 작업)
     · 목록 | 입력 | 미리보기·저장 3단 화면, 입력 칸 구획 나누기
     · DOI 로 채우기, 작성 중 자동 보관, 바뀐 칸 보기, 저장 → 사이트 반영 진행 표시
     · 방문자 분석 (data/visitors.json · data/search_console.json — GitHub Actions 가 채움)
   ========================================================================== */
(function (W) {
  "use strict";
  var A = W.Admin, P = W.Pubs, D = document;
  function $(id) { return D.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function g(r, k) { return String((r && r[k]) || "").trim(); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hm(t) { var d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function md(t) { var d = new Date(t); return pad(d.getMonth() + 1) + "." + pad(d.getDate()); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }

  /* ---------------- 메뉴 ---------------- */
  var PUB = { journal: "저널 논문", conference: "학회 논문", patent: "특허" };
  var NAV = [
    { g: "개요", items: [{ id: "dash", label: "대시보드", ic: "dash" }, { id: "visit", label: "방문자 분석", ic: "chart" }] },
    { g: "사람", items: [{ key: "faculty", label: "지도교수", ic: "cap" }, { key: "members", label: "재학생", cnt: ["people_members"], ic: "user" }, { key: "alumni", label: "졸업생", cnt: ["people_alumni"], ic: "users" }] },
    { g: "성과", items: [
      { key: "publications", kind: "journal", label: PUB.journal, cnt: ["journal_international", "journal_domestic"], ic: "book" },
      { key: "publications", kind: "conference", label: PUB.conference, cnt: ["conference_international", "conference_domestic"], ic: "mic" },
      { key: "publications", kind: "patent", label: PUB.patent, cnt: ["patent_domestic", "patent_international"], ic: "badge" }] },
    { g: "소식", items: [{ key: "news", label: "News", cnt: ["news"], ic: "news" }, { key: "album", label: "Album", cnt: ["album"], ic: "image" }] },
    { g: "연구", items: [{ key: "projects_current", label: "진행 중 과제", cnt: ["projects_current"], ic: "flask" }, { key: "projects_past", label: "완료 과제", cnt: ["projects_past"], ic: "box" },
      { key: "seminars", label: "세미나", cnt: ["seminars"], ic: "cal" }, { key: "seminar_weeks", label: "세미나 주차", ic: "list" }, { key: "i2sac", label: "I²SAC 연구원", cnt: ["i2sac_members"], ic: "hub" }] },
    { g: "사이트 설정", items: [{ key: "site_text", label: "소개 문구", ic: "text" }, { key: "highlights", label: "대표 성과 (자동)", ic: "star" },
      { key: "contact", label: "연락처 · 모집", ic: "mail" }, { key: "mail", label: "메일 알림", ic: "bell" }] }
  ];
  // 메뉴 아이콘 (24px 선 그림)
  var IC = {
    dash: '<rect x="4" y="4" width="7" height="9" rx="1.5"/><rect x="13" y="4" width="7" height="5" rx="1.5"/><rect x="13" y="11" width="7" height="9" rx="1.5"/><rect x="4" y="15" width="7" height="5" rx="1.5"/>',
    chart: '<path d="M4 20h16"/><rect x="5.5" y="11" width="3" height="6" rx="1"/><rect x="10.5" y="6" width="3" height="11" rx="1"/><rect x="15.5" y="9" width="3" height="8" rx="1"/>',
    cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.8V16c1.5 1.6 3.4 2.3 5.5 2.3s4-.7 5.5-2.3v-4.2M21.5 9.5V15"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.6-3.7 3.5-5.8 7.2-5.8s6.6 2.1 7.2 5.8"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M2.8 19.5c.5-3.3 3-5.1 6.2-5.1s5.7 1.8 6.2 5.1"/><path d="M15.5 5.6a3.2 3.2 0 010 5.8M17.8 14.7c1.9.6 3.1 2.2 3.4 4.8"/>',
    book: '<path d="M5 4.5h10.5a3 3 0 013 3V20H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h10.5M9 8.5h6"/>',
    mic: '<rect x="3.5" y="4.5" width="17" height="11" rx="2"/><path d="M12 15.5V20M8 20h8M8 9.5h8M8 12h5"/>',
    badge: '<circle cx="12" cy="9.5" r="5.5"/><path d="M8.7 14l-1.5 6.5L12 18l4.8 2.5-1.5-6.5"/>',
    news: '<path d="M4 5.5h13V18a1.5 1.5 0 003 0V9h-3"/><path d="M4 5.5V18a1.5 1.5 0 001.5 1.5h13M7.5 9.5h6M7.5 13h6M7.5 16h4"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="M4 17l4.800-4.300 3.400 3 2.800-2.400 5 4.200"/>',
    flask: '<path d="M9.5 4h5M10.5 4v5.500L5.300 18a1.500 1.500 0 001.300 2.300h10.800a1.500 1.500 0 001.300-2.300L13.500 9.500V4M8 14.500h8"/>',
    box: '<rect x="3.5" y="5" width="17" height="4.5" rx="1.2"/><path d="M5 9.500V18a1.500 1.500 0 001.500 1.500h11A1.500 1.500 0 0019 18V9.500M10 13h4"/>',
    cal: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="5" cy="7" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="17" r="1"/>',
    hub: '<circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="6" r="1.8"/><circle cx="19" cy="6" r="1.8"/><circle cx="5" cy="18" r="1.8"/><circle cx="19" cy="18" r="1.8"/><path d="M6.400 7.200l3.600 3M17.600 7.200l-3.600 3M6.400 16.800l3.600-3M17.600 16.800l-3.600-3"/>',
    slides: '<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16.500V20"/>',
    text: '<path d="M5 6.500h14M12 6.500V19M9 19h6"/>',
    star: '<path d="M12 4l2.400 5 5.400.700-4 3.800 1 5.500L12 16.300 7.200 19l1-5.500-4-3.800 5.400-.700z"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4.500 7.500l7.500 5.500 7.500-5.500"/>',
    bell: '<path d="M6.500 16.500V11a5.500 5.500 0 0111 0v5.500l1.500 1.500h-14zM10 20.500h4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>'
  };
  function icon(n) { return '<svg class="a2-ic" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || "") + "</svg>"; }
  function routeOf(it) { return it.id || ("c/" + it.key + (it.kind ? "/" + it.kind + (it.kind === "patent" ? "_domestic" : "_international") : "")); }
  function itemOf(route) {
    var p = route.split("/"), hit = null;
    NAV.forEach(function (grp) { grp.items.forEach(function (it) {
      if (it.id && it.id === route) hit = it;
      else if (!it.id && p[0] === "c" && it.key === p[1] && (!it.kind || (p[2] || "").indexOf(it.kind + "_") === 0)) hit = it;
    }); });
    return hit;
  }
  function buildNav() {
    $("a2Nav").innerHTML = NAV.map(function (grp) {
      return '<div class="a2-grp"><span>' + esc(grp.g) + "</span>" + grp.items.map(function (it) {
        return '<button type="button" class="a2-it" data-route="' + esc(routeOf(it)) + '" title="' + esc(it.label) + '">' + icon(it.ic) + "<span>" + esc(it.label) + "</span><i></i></button>";
      }).join("") + "</div>";
    }).join("");
    on($("a2Nav"), "click", function (e) {
      var b = e.target.closest && e.target.closest(".a2-it");
      if (b) { go(b.getAttribute("data-route")); b.blur(); }
    });
  }
  function navCounts() {
    Array.prototype.forEach.call(D.querySelectorAll(".a2-it"), function (b) {
      var it = itemOf(b.getAttribute("data-route"));
      if (!it || !it.cnt) return;
      var n = 0, ok = true;
      it.cnt.forEach(function (f) { if (DATA[f]) n += DATA[f].length; else ok = false; });
      b.querySelector("i").textContent = ok ? n : "";
    });
  }

  /* ---------------- 화면 전환 ---------------- */
  var route = "", pendingChip = null, pendingQuery = "", pendingNew = false;
  function go(r, opt) {
    opt = opt || {};
    pendingChip = opt.chip || null; pendingQuery = opt.q || ""; pendingNew = !!opt.open;
    if (("#" + r) === W.location.hash) show(r); else W.location.hash = r;
  }
  function show(r) {
    if (!itemOf(r)) r = "dash";
    route = r;
    var it = itemOf(r), p = r.split("/");
    Array.prototype.forEach.call(D.querySelectorAll(".a2-it"), function (b) { b.classList.toggle("on", itemOf(b.getAttribute("data-route")) === it); });
    $("a2Dash").hidden = r !== "dash"; $("a2Visit").hidden = r !== "visit"; $("a2Coll").hidden = p[0] !== "c";
    $("a2").setAttribute("data-key", p[0] === "c" ? p[1] : r);
    $("a2").setAttribute("data-grp", grpIndex(it));
    var h = $("a2Hero"), vw = r === "dash" ? $("a2Dash") : r === "visit" ? $("a2Visit") : $("a2Coll");
    [h, vw].forEach(function (x) { x.classList.remove("go"); void x.offsetWidth; x.classList.add("go"); });   // 등장 움직임 다시 시작
    if (r === "dash") renderDash();
    else if (r === "visit") renderVisit();
    else showColl(it, p[1], p[2]);
    W.scrollTo(0, 0);
  }
  on(W, "hashchange", function () { show(W.location.hash.replace(/^#/, "")); });
  function grpIndex(it) { var n = 0; NAV.forEach(function (grp, i) { if (grp.items.indexOf(it) >= 0) n = i; }); return n; }

  /* ---------------- 배너 · 움직임 ---------------- */
  function setHero(crumb, title, count, sub) {
    $("a2HCrumb").textContent = crumb || ""; $("a2HTitle").textContent = title || "";
    var c = $("a2HCount"); c._shown = "";
    if (typeof count === "number") countTo(c, count); else { cancelAnimationFrame(c._raf || 0); c.textContent = count || ""; }
    $("a2HSub").textContent = sub || ""; $("a2HSub").hidden = !sub;
  }
  // 숫자가 0 에서 올라오는 움직임
  function countTo(el, n, suffix) {
    cancelAnimationFrame(el._raf || 0);
    suffix = suffix || "";
    if (!W.requestAnimationFrame || !n) { el.textContent = num(n) + suffix; return; }
    var t0 = 0, dur = 700;
    el.textContent = "0" + suffix;
    el._raf = W.requestAnimationFrame(function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = num(Math.round(n * e)) + suffix;
      if (k < 1) el._raf = W.requestAnimationFrame(step);
    });
  }
  function countAll(root) { Array.prototype.forEach.call(root.querySelectorAll("[data-n]"), function (el) { countTo(el, parseFloat(el.getAttribute("data-n")) || 0, el.getAttribute("data-suf") || ""); }); }
  // 카드 위를 따라다니는 빛 · 배너 능선의 얕은 시차
  on(D, "mousemove", function (e) {
    var s = e.target.closest && e.target.closest(".a2-spot");
    if (s) { var r = s.getBoundingClientRect(); s.style.setProperty("--mx", (e.clientX - r.left) + "px"); s.style.setProperty("--my", (e.clientY - r.top) + "px"); }
    var h = $("a2Hero"), hr = h.getBoundingClientRect();
    if (e.clientY < hr.bottom + 80) h.style.setProperty("--px", ((e.clientX - hr.left) / hr.width - .5).toFixed(3));
  });

  /* ---------------- 목록 화면 ---------------- */
  var curChip = 0;
  function showColl(it, key, target) {
    var col = A.collections[key] || {};
    setHero(groupOf(it) + (it.kind ? "  /  " + (/_domestic$/.test(target) ? "국내" : "국제") : ""), it.label, "");
    $("a2New").hidden = !!(col.singleton || col.readonly);
    $("a2New").textContent = it.kind === "patent" ? "새 출원 추가" : "새로 추가";
    curChip = 0;
    A.close();
    A.select(key, target);
    if (pendingQuery) { var f = $("admFilter"); f.value = pendingQuery; f.dispatchEvent(new Event("input")); pendingQuery = ""; }
    renderChips();
    if (pendingNew) { pendingNew = false; if (A.token()) A.openNew(); else W.alert("먼저 오른쪽 위에서 GitHub 토큰을 저장하세요."); }
  }
  function groupOf(it) { var n = ""; NAV.forEach(function (grp) { if (grp.items.indexOf(it) >= 0) n = grp.g; }); return n; }
  function isReg(r) { return !!g(r, "reg_no"); }
  function stat(r) { var s = g(r, "status").toLowerCase(); return (s === "" || s === "published") ? "publish" : s; }
  // 화면별 빠른 걸러 보기 — id 는 대시보드의 '손볼 것'에서 바로 넘어올 때 씀
  function chipsFor(key, target) {
    var c = [{ label: "전체", fn: null }];
    if (key === "publications" && /^patent_/.test(target || "")) c.push(
      { id: "pending", label: "출원 중", fn: function (r) { return !isReg(r); } },
      { id: "reg", label: "등록", fn: isReg },
      { id: "nolink", label: "등록 · 링크 없음", fn: function (r) { return isReg(r) && !g(r, "url"); } });
    else if (key === "publications") c.push(
      { id: "early", label: "Early access", fn: function (r) { return stat(r) === "early access"; } },
      { id: "forth", label: "게재 · 발표 예정", fn: function (r) { return stat(r) === "forthcoming"; } },
      { id: "stale", label: "예정인데 날짜 지남", fn: function (r) { return stat(r) === "forthcoming" && g(r, "date") && g(r, "date").slice(0, 10) < today(); } });
    else if (key === "album" || key === "news") c.push({ id: "draft", label: "초안", fn: function (r) { return g(r, "status") !== "publish"; } });
    else if (key === "alumni") c.push({ id: "nopos", label: "현 소속 빈칸", fn: function (r) { return !g(r, "current_position"); } });
    return c;
  }
  function renderChips() {
    var p = route.split("/"), it = itemOf(route), st = A.state(), rows = st.rows || [];
    if (p[0] !== "c") return;
    var chips = chipsFor(p[1], st.target), html = "";
    if (pendingChip) { chips.forEach(function (c, i) { if (c.id === pendingChip) curChip = i; }); }
    if (it && it.kind) {
      var dom = /_domestic$/.test(st.target || "");
      html += '<span class="a2-seg"><button type="button" aria-pressed="' + !dom + '" data-scope="' + it.kind + '_international">국제</button>' +
              '<button type="button" aria-pressed="' + dom + '" data-scope="' + it.kind + '_domestic">국내</button></span>';
    }
    if (chips.length > 1) html += chips.map(function (c, i) {
      var n = c.fn ? rows.filter(c.fn).length : rows.length;
      return '<button type="button" class="a2-chip' + (i === curChip ? " on" : "") + '" data-chip="' + i + '">' + esc(c.label) + " <i>" + n + "</i></button>";
    }).join("");
    $("a2Chips").innerHTML = html;
    $("a2Chips").hidden = !html;
    if (pendingChip && rows.length) { pendingChip = null; A.setRowFilter(chips[curChip].fn); }
  }
  on(D, "click", function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    var sc = t.closest("[data-scope]"), ch = t.closest("[data-chip]"), main = t.closest(".adm-row-main");
    if (sc) { go("c/publications/" + sc.getAttribute("data-scope")); return; }
    if (ch) {
      curChip = parseInt(ch.getAttribute("data-chip"), 10) || 0;
      A.setRowFilter(chipsFor(route.split("/")[1], A.state().target)[curChip].fn);
      return;
    }
    if (main && !t.closest("a")) { var eb = main.parentNode.querySelector('[data-act="edit"]'); if (eb) eb.click(); }
  });
  on(D, "adm:list", function (e) {
    renderChips(); markCurrent();
    var c = $("a2HCount"), t = e.detail && e.detail.total;
    if (route.split("/")[0] === "c" && typeof t === "number") { if (c._shown === route) c.textContent = num(t); else { countTo(c, t); c._shown = route; } }
  });
  function markCurrent() {
    var id = formOpen ? A.state().editingId : null;
    Array.prototype.forEach.call(D.querySelectorAll("#admList .adm-row"), function (row) {
      var eb = row.querySelector('[data-act="edit"]');
      row.classList.toggle("a2-cur", !!(id && eb && eb.getAttribute("data-id") === id));
    });
  }

  /* ---------------- 입력 칸 구획 ---------------- */
  // 칸 이름으로 구획을 나눔. 여기 없는 칸은 '그 밖'으로 모임. row: 한 줄에 나란히 놓을 칸
  var S_PUB = [
    { t: "기본 정보", f: ["title", "journal", "booktitle"], row: ["date", "status"] },
    { t: "저자", f: ["author"] },
    { t: "권 · 호 · 쪽수", hint: "Early access 면 비워 둬도 됩니다", rowFirst: 1, row: ["volume", "number", "pages"], f: ["doi"] },
    { t: "그 밖", f: ["note", "abstract"], rest: true },
    { t: "저장할 때 함께 할 일", f: ["__makenews"] }];
  var S_PAT = [
    { t: "등록", hint: "등록되면 이 두 칸만 채우면 '출원'에서 '등록' 목록으로 옮겨집니다", row: ["reg_no", "reg_date"] },
    { t: "출원 정보", f: ["title", "author"], row: ["country", "app_no", "app_date"] },
    { t: "관련 출원과 링크", hint: "비워 둬도 됩니다", f: ["family", "url", "산단외"] },
    { t: "관리용 메모", f: ["note", "abstract"], rest: true }];
  var SECTIONS = {
    members: [{ t: "기본", rowFirst: 1, row: ["name_korean", "name_english"], f: ["직함", "학위", "랩장", "관심분야"] }, { t: "연락처와 링크", f: ["email"], row: ["homepage", "scholar", "github", "cv"] }, { t: "사진", f: ["photo_path", "photo_face", "photo_focus"], rest: true }],
    alumni: [{ t: "기본", rowFirst: 1, row: ["name_korean", "name_english"], f: ["직함", "학위", "current_position", "졸업논문"] }, { t: "연락처와 링크", f: ["email"], row: ["homepage", "scholar"] }, { t: "사진", f: ["photo_path", "photo_face"], rest: true }],
    news: [{ t: "제목과 분류", f: ["title", "title_en"], row: ["forum", "status"] }, { t: "본문", f: ["content", "content_en"] }, { t: "사진과 앨범", hint: "없어도 됩니다", f: ["image", "album", "links"], rest: true }],
    album: [{ t: "사진 · 영상", f: ["images", "__thumbpick"] }, { t: "제목과 날짜", f: ["title", "title_en"], row: ["date", "status"] }, { t: "설명", f: ["content", "content_en"], rest: true }],
    projects_current: [{ t: "과제", f: ["과제명", "과제명_en", "지원기관"], row: ["유형", "시작", "종료", "종료연도"] }, { t: "역할과 소개", f: ["역할", "역할_en", "소개", "소개_en"] }, { t: "상세 페이지", f: ["slug", "본문_ko", "본문_en"], rest: true }]
  };
  function sectionsFor(key, target) {
    if (key === "publications") {
      if (/^patent_/.test(target || "")) return S_PAT;
      // 저널 화면에서는 학술대회 칸을, 학회 화면에서는 저널 칸을 '그 밖'으로 내림
      var conf = /^conference_/.test(target || ""), s0 = S_PUB.slice();
      s0[0] = { t: "기본 정보", f: ["title", conf ? "booktitle" : "journal"], row: ["date", "status"] };
      s0[3] = { t: "그 밖", f: [conf ? "journal" : "booktitle", "note", "abstract"], rest: true, min: true };
      return s0;
    }
    return SECTIONS[key] || null;
  }
  function fieldEl(form, name) {
    if (name === "__thumbpick") { var tp = form.querySelector(".am-thumbpick"); return tp ? tp.closest(".am-field") : null; }
    var el = form.querySelector('[data-name="' + name + '"]');
    return el ? el.closest(".am-field") : null;
  }
  function tidyLabel(field) {
    var sp = field.querySelector(":scope > span:first-child");
    if (field.classList.contains("am-check")) { var cs = field.querySelector("span"); if (cs) cs.textContent = cs.textContent.replace(/^📰\s*/, ""); return; }
    if (!sp) return;
    var t = sp.textContent, i = t.indexOf(" — ");
    if (i < 0) { var m = t.match(/^(.{2,30}?)\s*\((.+)\)\s*(\*?)$/); if (m && (t.length > 26 || /^(예:|YYYY)/.test(m[2]))) { t = m[1] + (m[3] ? " *" : "") + " — " + m[2]; i = t.indexOf(" — "); } }
    if (i < 0) return;
    sp.textContent = t.slice(0, i);
    var hint = D.createElement("em"); hint.className = "a2-hint"; hint.textContent = t.slice(i + 3);
    sp.insertAdjacentElement("afterend", hint);
  }
  function groupForm(key, target) {
    var form = $("admForm"), secs = sectionsFor(key, target);
    Array.prototype.forEach.call(form.querySelectorAll(".am-field"), tidyLabel);
    var loose = Array.prototype.filter.call(form.children, function (el) { return el.classList.contains("am-field"); });
    if (!loose.length) return;
    var known = secs && secs.some(function (s) { return (s.f || []).concat(s.row || []).some(function (nm) { return !!fieldEl(form, nm); }); });
    if (!known) secs = [{ t: secs ? "입력" : "내용", f: [], rest: true }];   // 구획 정의가 없는 화면 · 등록 처리 같은 짧은 창
    var used = [], frag = D.createDocumentFragment(), restBox = null, n = 0;
    secs.forEach(function (s) {
      var box = D.createElement("section"); box.className = "a2-fsec";
      var body = [];
      (s.f || []).forEach(function (nm) { var el = fieldEl(form, nm); if (el && used.indexOf(el) < 0) { used.push(el); body.push(el); } });
      var rowEls = [];
      (s.row || []).forEach(function (nm) { var el = fieldEl(form, nm); if (el && used.indexOf(el) < 0) { used.push(el); rowEls.push(el); } });
      if (!body.length && !rowEls.length && !s.rest) return;
      n++;
      box.innerHTML = "<h3><i>" + n + "</i>" + esc(s.t) + (s.hint ? "<small>" + esc(s.hint) + "</small>" : "") + "</h3>";
      // 한국어 칸 바로 뒤의 영문 칸(_en)은 접어 둠 — 비워 두면 자동 번역
      var en = [], rowFirst = !!s.rowFirst;
      function addRow() { if (!rowEls.length) return; var r = D.createElement("div"); r.className = "a2-frow"; rowEls.forEach(function (el) { r.appendChild(el); }); box.appendChild(r); }
      if (rowFirst) addRow();
      body.forEach(function (el) {
        var inp = el.querySelector("[data-name]"), nm = inp ? inp.getAttribute("data-name") : "";
        if (/_en$/.test(nm) && key !== "members" && key !== "alumni") en.push(el); else box.appendChild(el);
      });
      if (!rowFirst) addRow();
      if (en.length) {
        var det = D.createElement("details"); det.className = "a2-en";
        var filled = en.some(function (el) { var i2 = el.querySelector("[data-name]"); return i2 && i2.value.trim(); });
        det.innerHTML = "<summary>영문 — 비워 두면 저장 후 1~3분 안에 자동 번역됩니다" + (filled ? " (입력됨)" : "") + "</summary>";
        en.forEach(function (el) { det.appendChild(el); });
        box.appendChild(det);
      }
      if (s.rest) restBox = box;
      if (s.min) box.classList.add("a2-min");
      frag.appendChild(box);
    });
    var left = loose.filter(function (el) { return used.indexOf(el) < 0; });
    if (left.length) {
      if (!restBox) { restBox = D.createElement("section"); restBox.className = "a2-fsec"; restBox.innerHTML = "<h3><i>" + (n + 1) + "</i>그 밖</h3>"; frag.appendChild(restBox); }
      left.forEach(function (el) { restBox.appendChild(el); });
    }
    if (restBox && restBox.children.length === 1) restBox.parentNode.removeChild(restBox);   // 제목만 남은 빈 구획
    form.appendChild(frag);
    // 구획 번호 다시 매김
    Array.prototype.forEach.call(form.querySelectorAll(".a2-fsec > h3 > i"), function (i, k) { i.textContent = k + 1; });
  }

  /* ---------------- 값 읽기 / 쓰기 ---------------- */
  function fields() {
    return Array.prototype.filter.call(D.querySelectorAll("#admForm [data-name]"), function (el) { return el.type !== "file"; });
  }
  function valOf(el) { return el.type === "checkbox" ? (el.checked ? "Y" : "") : String(el.value || ""); }
  function snapshot() { var o = {}; fields().forEach(function (el) { o[el.getAttribute("data-name")] = valOf(el); }); return o; }
  function labelOf(name) {
    var el = D.querySelector('#admForm [data-name="' + name + '"]'), f = el && el.closest(".am-field"), sp = f && f.querySelector(":scope > span");
    return sp ? sp.textContent.replace(/\s*\*$/, "") : name;
  }
  function setVal(name, v) {
    var el = D.querySelector('#admForm [data-name="' + name + '"]:not([type=file]):not([type=hidden])');
    if (!el || v == null || v === "") return false;
    if (el.type === "checkbox") el.checked = v === "Y"; else el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  /* ---------------- 입력 화면: 열림 / 닫힘 ---------------- */
  var formOpen = false, base = {}, formCtx = null, baseTimer = 0;
  on(D, "adm:form", function (e) {
    formOpen = true; formCtx = e.detail;
    $("a2Ed").classList.add("open");
    $("a2SaveBox").hidden = false;
    var ft = $("admFormTitle"), it0 = itemOf(route);
    if (ft && it0 && /^(수정|추가) — /.test(ft.textContent)) ft.textContent = it0.label + (it0.kind ? (/_domestic$/.test(formCtx.target || "") ? " · 국내" : " · 국제") : "") + (formCtx.editingId ? " 고치기" : " 새로 쓰기");
    groupForm(formCtx.key, formCtx.target);
    var isRealForm = !!D.querySelector("#admForm .a2-fsec");   // 등록 처리 · Alumni 이동 같은 짧은 창은 구획 없음
    if (isRealForm && formCtx.key === "publications" && !/^patent_/.test(formCtx.target || "")) addDoiBox();
    newImg = {}; showCurrentImages(); addCompare();
    base = snapshot();
    clearTimeout(baseTimer);
    // 앨범 목록·상세 본문처럼 늦게 채워지는 칸이 '바뀐 칸'으로 잡히지 않게, 손대기 전이면 기준을 한 번 더 잡음
    touched = false;
    baseTimer = setTimeout(function () { if (!touched) { base = snapshot(); refreshSide(); } }, 1500);
    offerDraft();
    refreshSide(); markCurrent();
    var fc = $("a2FormCol"); if (fc.getBoundingClientRect().top < 0) fc.scrollIntoView({ block: "start" });
  });
  on(D, "adm:close", function () {
    formOpen = false; formCtx = null;
    $("a2Ed").classList.remove("open");
    $("a2PrevBox").hidden = true; $("a2DiffBox").hidden = true; $("a2SaveBox").hidden = true;
    markCurrent();
  });
  var touched = false, sideTimer = 0, draftTimer = 0;
  function onEdit() {
    if (!formOpen) return;
    touched = true;
    clearTimeout(sideTimer); sideTimer = setTimeout(refreshSide, 150);
    clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 700);
  }

  /* ---------------- 오른쪽: 미리보기 · 바뀐 칸 ---------------- */
  function refreshSide() {
    if (!formOpen || !formCtx) return;
    var v = snapshot(), key = formCtx.key, html = "";
    if (key === "publications" && /^patent_/.test(formCtx.target || "") && v.title != null) {
      html = "<small>" + (v.reg_no ? "등록 목록 · " + esc((v.reg_date || "").slice(0, 4) || "등록연도") : "출원 목록 · " + esc((v.app_date || "").slice(0, 4) || "출원연도")) + "</small>" +
        "<b>" + esc(v.title || "발명의 명칭") + "</b><span>" + esc(v.author || "발명자") + "</span>" +
        "<span>" + (v.reg_no ? "등록 " + esc(v.reg_no) + (v.reg_date ? " (" + esc(v.reg_date) + ") · " : " · ") : "") + "출원 " + esc(v.app_no || "") + (v.app_date ? " (" + esc(v.app_date) + ")" : "") + "</span>";
    } else if (key === "publications" && v.title != null) {
      var ven = v.journal || v.booktitle || "", yr = (v.date || "").slice(0, 4), s2 = stat({ status: v.status });
      html = esc(v.author || "저자") + ", “" + esc(v.title || "제목") + ",” " + (ven ? "<em>" + esc(ven) + "</em>" : "") +
        (v.volume ? ", vol. " + esc(v.volume) : "") + (v.number ? ", no. " + esc(v.number) : "") + (v.pages ? ", pp. " + esc(v.pages) : "") +
        (yr ? ", " + esc(yr) : "") + "." + (s2 !== "publish" ? " <span>(" + esc(s2) + ")</span>" : "");
    } else if ((key === "news" || key === "album") && v.title != null) {
      html = "<small>" + esc((v.date || today()).slice(0, 10).replace(/-/g, ".")) + (v.forum ? " · " + esc(v.forum) : "") + (v.status && v.status !== "publish" ? " · 초안 (사이트에 안 보임)" : "") + "</small>" +
        "<b>" + esc(v.title || "제목") + "</b><span>" + esc((v.content || "").slice(0, 140)) + ((v.content || "").length > 140 ? "…" : "") + "</span>";
    } else if ((key === "members" || key === "alumni") && v.name_english != null) {
      html = "<b>" + esc(v.name_korean || v.name_english || "이름") + "</b><span>" + esc(v.name_english || "") + "</span><span>" + esc(v["직함"] || "") + (v.current_position ? " · " + esc(v.current_position) : "") + "</span>";
    }
    $("a2PrevBox").hidden = !html; $("a2Prev").innerHTML = html;
    drawCompare(v);
    // 바뀐 칸
    var isNew = !formCtx.editingId, rows = [];
    Object.keys(v).forEach(function (k) {
      if (v[k] === (base[k] || "")) return;
      var cut = function (s) { s = String(s).replace(/\s+/g, " "); return s.length > 60 ? s.slice(0, 60) + "…" : s; };
      rows.push("<dt>" + esc(cut(labelOf(k)).slice(0, 24)) + "</dt><dd>" + (isNew ? "" : "<s>" + (base[k] ? esc(cut(base[k])) : "비어 있음") + " → </s>") + (v[k] ? esc(cut(v[k])) : "비움") + "</dd>");
    });
    $("a2DiffH").textContent = isNew ? "입력한 칸" : "바뀐 칸";
    $("a2Diff").innerHTML = rows.join("");
    $("a2DiffBox").hidden = !rows.length;
  }

  /* ---------------- 사진 보여 주기 · 지금 / 저장하면 비교 ---------------- */
  var newImg = {};   // 칸 이름 → 새로 고른 사진의 임시 주소
  function imgOk(p) { return /^assets\/.+\.(jpe?g|png|webp|gif|avif)$/i.test(p || ""); }
  // 사진 한 장짜리 칸: 지금 올라가 있는 사진을 크게 보여 주고, 새로 고르면 그 사진으로 바꿔 보여 줌
  function showCurrentImages() {
    Array.prototype.forEach.call(D.querySelectorAll('#admForm input[type=file]:not([multiple])'), function (inp) {
      var name = inp.getAttribute("data-name"), field = inp.closest(".am-field");
      var hid = field && field.querySelector('input[type=hidden][data-name="' + name + '"]');
      if (!field || !/image|\.heic/i.test(inp.accept || "image")) return;
      var box = D.createElement("span"); box.className = "a2-curimg";
      function draw(src, tag) { box.innerHTML = src ? '<img src="' + esc(src) + '" alt=""><em>' + tag + "</em>" : ""; box.hidden = !src; var im = box.querySelector("img"); if (im) im.onerror = function () { box.hidden = true; }; }
      draw(hid && imgOk(hid.value) ? hid.value : "", "지금 사진");
      inp.insertAdjacentElement("beforebegin", box);
      on(inp, "change", function () {
        var f = inp.files && inp.files[0];
        if (newImg[name]) URL.revokeObjectURL(newImg[name]);
        newImg[name] = f && /^image\//.test(f.type || "") && !/hei[cf]/i.test(f.type + f.name) ? URL.createObjectURL(f) : "";
        if (f) draw(newImg[name], "새로 고른 사진 — 저장하면 바뀝니다"); else draw(hid && imgOk(hid.value) ? hid.value : "", "지금 사진");
        if (f && !newImg[name]) { box.hidden = false; box.innerHTML = "<em>" + esc(f.name) + " — 이 형식은 미리 볼 수 없지만 저장하면 올라갑니다</em>"; }
        onEdit();
      });
    });
  }
  // 지도교수: 지금 사이트 모습과 저장했을 때의 모습을 나란히
  var facMd = null;
  function mdInline(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1"); }
  // 프로필 머리 부분(이름 · 직함 · 사진 · 연락처)만 사이트와 같은 틀로 그림
  function profileHtml(md, photo) {
    var head = String(md || "").replace(/\r/g, "").split(/^\s*---\s*$/m)[0] || "";
    var img = head.match(/!\[[^\]]*\]\(([^)]+)\)/), nameM = head.match(/^#\s+(.+)$/m), out = "", inList = false;
    head.replace(/^#\s+.+$/m, "").replace(/!\[[^\]]*\]\([^)]+\)/, "").split("\n").forEach(function (ln) {
      var li = ln.match(/^\s*[-*]\s+(.*)$/), h = ln.match(/^##\s+(.*)$/);
      if (li) { if (!inList) { out += "<ul>"; inList = true; } out += "<li>" + mdInline(li[1]) + "</li>"; return; }
      if (inList) { out += "</ul>"; inList = false; }
      if (h) out += "<h2>" + mdInline(h[1]) + "</h2>"; else if (ln.trim()) out += "<p>" + mdInline(ln.trim()) + "</p>";
    });
    if (inList) out += "</ul>";
    var src = photo || (img ? img[1].trim() : "");
    return '<div class="faculty-profile"><div class="fp-head"><div class="fp-photo">' + (src ? '<img src="' + esc(src) + '" alt="">' : "") + '</div><div class="fp-meta">' +
      (nameM ? '<h2 class="fp-name">' + esc(nameM[1].trim()) + "</h2>" : "") + out + "</div></div></div>";
  }
  function frameDoc(body) {
    return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><base href="' + esc(W.location.href.replace(/[^/]*$/, "")) + '"><link rel="stylesheet" href="assets/css/style.css"><style>body{margin:0;padding:28px 36px;background:#fff}</style></head><body>' + body + "</body></html>";
  }
  function addCompare() {
    if (!formCtx || formCtx.key !== "faculty" || !D.querySelector("#admForm .a2-fsec")) return;
    var box = D.createElement("div");
    box.className = "a2-cmp";
    box.innerHTML = '<figure><figcaption>지금 사이트 (People)</figcaption><div class="a2-shot"><iframe id="a2CmpNow" title="지금 모습" tabindex="-1"></iframe></div></figure>' +
      '<figure><figcaption>저장하면 이렇게</figcaption><div class="a2-shot"><iframe id="a2CmpNew" title="저장한 뒤 모습" tabindex="-1"></iframe></div></figure>' +
      '<p class="a2-cmpnote">이름 · 직함 · 사진 · 연락처 부분만 보여 줍니다. 한국어 프로필을 고치거나 사진을 새로 고르면 오른쪽이 바로 바뀝니다.</p>';
    $("admForm").insertBefore(box, $("admForm").firstChild);
    // 실제 화면 크기(720px)로 그린 뒤 칸 너비에 맞게 줄여 보여 줌
    function fit() { Array.prototype.forEach.call(box.querySelectorAll(".a2-shot"), function (sh) { var f = sh.querySelector("iframe"); if (f) f.style.transform = "scale(" + (sh.clientWidth / 720) + ")"; }); }
    fit(); if (W.ResizeObserver) new ResizeObserver(fit).observe(box);
    (facMd != null ? Promise.resolve(facMd) : fetch("data/faculty_ko.md?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; }))
      .then(function (t) { facMd = t; var f = $("a2CmpNow"); if (f) f.srcdoc = frameDoc(profileHtml(t)); drawCompare(snapshot()); });
  }
  var cmpTimer = 0;
  function drawCompare() {
    var el = $("a2CmpNew"); if (!el || !formCtx) return;
    clearTimeout(cmpTimer);
    cmpTimer = setTimeout(function () {
      var ta = D.querySelector('#admForm textarea[data-name="본문_ko"]'), md = ta && ta.value.trim() ? ta.value : (facMd || "");
      var doc = frameDoc(profileHtml(md, newImg.photo || ""));
      if (el._doc !== doc) { el._doc = doc; el.srcdoc = doc; }
    }, 250);
  }

  /* ---------------- DOI 로 채우기 (Crossref) ---------------- */
  function addDoiBox() {
    var form = $("admForm"), box = D.createElement("div");
    box.className = "a2-doi";
    box.innerHTML = '<label for="a2Doi">DOI 로 한 번에 채우기</label><div><input id="a2Doi" type="text" placeholder="10.1109/…  또는 https://doi.org/…" autocomplete="off">' +
      '<button type="button" id="a2DoiGo">불러오기</button></div><p id="a2DoiMsg">제목 · 저널(학회) · 날짜 · 권 · 호 · 쪽수를 Crossref 에서 가져옵니다.</p>';
    form.insertBefore(box, form.firstChild);
    var cur = D.querySelector('#admForm [data-name="doi"]');
    if (cur && cur.value) $("a2Doi").value = cur.value;
    on($("a2DoiGo"), "click", fetchDoi);
    on($("a2Doi"), "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); fetchDoi(); } });
  }
  function doiMsg(t, err) { var m = $("a2DoiMsg"); if (m) { m.textContent = t; m.className = err ? "err" : ""; } }
  function fetchDoi() {
    var doi = $("a2Doi").value.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
    if (!/^10\.\d{4,9}\/\S+$/.test(doi)) { doiMsg("DOI 형식이 아닙니다. 예: 10.1109/LCOMM.2026.3757882", true); return; }
    doiMsg("불러오는 중…");
    fetch("https://api.crossref.org/works/" + encodeURIComponent(doi))
      .then(function (r) { if (r.status === 404) throw new Error("Crossref 에 없는 DOI 입니다. 아직 등록 전일 수 있습니다."); if (!r.ok) throw new Error("Crossref 응답 오류 (" + r.status + ")"); return r.json(); })
      .then(function (j) {
        var m = j.message || {}, done = [];
        function first(a) { return (a && a[0]) || ""; }
        function dateOf(o) { var p = o && o["date-parts"] && o["date-parts"][0]; return p && p[0] ? p[0] + "-" + pad(p[1] || 1) + "-" + pad(p[2] || 1) : ""; }
        var title = first(m.title).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        if (setVal("title", title)) done.push("제목");
        var ven = first(m["container-title"]).replace(/&amp;/g, "&"), isConf = /proceedings/.test(m.type || "") || /^conference_/.test(formCtx.target || "");
        if (ven && setVal(isConf ? "booktitle" : "journal", ven)) done.push(isConf ? "학회" : "저널");
        if (setVal("date", dateOf(m["published-print"]) || dateOf(m["published-online"]) || dateOf(m.published) || dateOf(m.issued))) done.push("날짜");
        if (setVal("volume", m.volume)) done.push("권");
        if (setVal("number", m.issue)) done.push("호");
        if (setVal("pages", m.page)) done.push("쪽수");
        if (setVal("doi", m.DOI || doi)) done.push("DOI");
        // 저자: 아직 아무도 없을 때만, 기존 '외부 저자' 입력을 그대로 눌러 넣음(약어 규칙 유지)
        var chips = D.querySelector("#admForm .au-chips"), en = D.querySelector("#admForm .au-en"), add = D.querySelector("#admForm .au-addbtn");
        if (chips && !chips.children.length && en && add && m.author && m.author.length) {
          var sx = W.scrollX, sy = W.scrollY;
          m.author.forEach(function (a) {
            var nm = [a.given, a.family].filter(Boolean).join(" ").trim(); if (!nm) return;
            en.value = nm; en.dispatchEvent(new Event("input", { bubbles: true })); add.click();
          });
          if (D.activeElement && D.activeElement.blur) D.activeElement.blur();
          W.scrollTo(sx, sy);   // 저자 칸으로 화면이 끌려 내려가지 않게
          done.push("저자 " + m.author.length + "명");
        }
        doiMsg(done.length ? done.join(" · ") + " 을(를) 채웠습니다. 저자 순서와 이름을 확인하세요." : "가져올 수 있는 값이 없습니다.", !done.length);
        onEdit();
      })
      .catch(function (e) { doiMsg(e.message || "불러오지 못했습니다.", true); });
  }

  /* ---------------- 작성 중 자동 보관 ---------------- */
  function draftKey() { return formCtx ? "lit-adm-draft:" + formCtx.key + ":" + (formCtx.target || "") + ":" + (formCtx.editingId || "new") : ""; }
  function draftable(el) { return el.type !== "hidden" && el.type !== "file"; }
  function saveDraft() {
    if (!formOpen || !formCtx || !touched) return;
    var o = {}, any = false;
    fields().filter(draftable).forEach(function (el) { var k = el.getAttribute("data-name"), v = valOf(el); if (v !== (base[k] || "")) { o[k] = v; any = true; } });
    ls(draftKey(), any ? JSON.stringify({ at: Date.now(), v: o }) : null);
  }
  function offerDraft() {
    var raw = ls(draftKey()), d = null;
    try { d = raw && JSON.parse(raw); } catch (e) {}
    if (!d || !d.v || !Object.keys(d.v).length) return;
    if (Date.now() - d.at > 14 * 864e5) { ls(draftKey(), null); return; }
    var bar = D.createElement("div"); bar.className = "a2-draft";
    bar.innerHTML = "<span>저장하지 않고 닫은 내용이 보관돼 있습니다 — " + md(d.at) + " " + hm(d.at) + " · " + Object.keys(d.v).length + "칸" +
      (D.querySelector("#admForm .au-box") ? " (저자 · 사진은 보관되지 않음)" : "") + '</span><div><button type="button" class="a2-btn sm" data-d="y">복원</button><button type="button" class="a2-btn sm" data-d="n">버리기</button></div>';
    $("admForm").insertBefore(bar, $("admForm").firstChild);
    on(bar, "click", function (e) {
      var b = e.target.closest && e.target.closest("[data-d]"); if (!b) return;
      if (b.getAttribute("data-d") === "y") { Object.keys(d.v).forEach(function (k) { var el = D.querySelector('#admForm [data-name="' + k + '"]:not([type=file]):not([type=hidden])'); if (el) { if (el.type === "checkbox") el.checked = d.v[k] === "Y"; else el.value = d.v[k]; } }); touched = true; refreshSide(); }
      else ls(draftKey(), null);
      bar.parentNode.removeChild(bar);
    });
  }
  on(D, "adm:saved", function () { ls(draftKey(), null); touched = false; });

  /* ---------------- 저장 → 사이트 반영 진행 ---------------- */
  var save = null, pollTimer = 0;
  try { save = JSON.parse(ls("lit-adm-lastsave") || "null"); } catch (e) {}
  function b64text(b64) { try { return decodeURIComponent(escape(atob(String(b64).replace(/\s/g, "")))); } catch (e) { return null; } }
  function norm(s) { return String(s || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim(); }
  on(D, "adm:commit", function (e) {
    var d = e.detail, now = Date.now(), isText = /\.(csv|md|json)$/i.test(d.path);
    // 한 번의 저장이 여러 파일을 차례로 올리므로(사진 → 목록 → 뉴스 → 메일) 20초 안에 이어지면 같은 저장으로 묶음
    if (!save || now - save.last > 20000) save = { t: now, msg: d.message, n: 0, live: 0, watch: null };
    save.last = now; save.n++;
    if (isText && !/mail_queue|author_favorites|venues/.test(d.path)) { save.msg = d.message; save.watch = { path: d.path, text: norm(b64text(d.content)) }; save.live = 0; }
    persistSave(); renderSteps(); startPoll();
  });
  function persistSave() { if (save) ls("lit-adm-lastsave", JSON.stringify({ t: save.t, last: save.last, msg: save.msg, n: save.n, live: save.live, path: save.watch && save.watch.path })); }
  function startPoll() {
    clearInterval(pollTimer);
    if (!save || !save.watch || save.live) return;
    pollTimer = setInterval(function () {
      if (!save || !save.watch) { clearInterval(pollTimer); return; }
      if (Date.now() - save.last > 8 * 60000) { clearInterval(pollTimer); renderSteps(); return; }
      fetch(save.watch.path + "?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) {
        if (t != null && save && save.watch && norm(t) === save.watch.text) { save.live = Date.now(); clearInterval(pollTimer); persistSave(); }
        renderSteps();
      }).catch(function () { renderSteps(); });
    }, 10000);
  }
  function humanMsg(m) {
    return String(m || "").replace(/^Add /, "추가 — ").replace(/^Update /, "수정 — ").replace(/^Delete /i, "삭제 — ").replace(/^Patent registered: /, "특허 등록 처리 — ")
      .replace(/^Queue mail: /, "알림 메일 예약 — ").replace(/^Auto-translate to English: /, "영문 자동 번역 — ").replace(/^Remove member \(moved to alumni\): /, "졸업생으로 이동 — ");
  }
  function stepsHtml() {
    if (!save) return '<li><i>1</i><div><b>아직 저장한 것이 없습니다</b><span>저장하면 여기에서 사이트 반영까지 확인할 수 있습니다.</span></div></li>';
    var waiting = !save.live && save.watch, late = waiting && Date.now() - save.last > 5 * 60000, old = !save.live && !save.watch;
    var el = Math.max(0, Math.round((Date.now() - save.last) / 1000));
    return '<li class="done"><i>1</i><div><b>저장됨 · ' + md(save.t) + " " + hm(save.t) + "</b><span>" + esc(humanMsg(save.msg)) + (save.n > 1 ? " 외 " + (save.n - 1) + "건" : "") + " · 이력에 남아 되돌릴 수 있습니다</span></div></li>" +
      (save.live ? '<li class="done"><i>2</i><div><b>사이트 반영됨 · ' + hm(save.live) + "</b><span>방문자에게 새 내용이 보입니다</span></div></li>"
        : old ? '<li><i>2</i><div><b>사이트 반영</b><span>보통 1~2분 걸립니다 (이 저장은 확인 기록이 없습니다)</span></div></li>'
        : '<li class="run' + (late ? " late" : "") + '"><i>2</i><div><b>사이트 반영 확인 중 · ' + Math.floor(el / 60) + ":" + pad(el % 60) + "</b><span>" +
          (late ? "평소(1~2분)보다 오래 걸립니다. GitHub Actions 의 배포가 실패했는지 확인해 보세요." : "보통 1~2분 걸립니다. 이 화면을 닫아도 반영됩니다.") + "</span></div></li>") +
      '<li><i>3</i><div><b>그 뒤 자동으로</b><span>비워 둔 영문 칸 번역 (1~3분) · 새 글이면 알림 메일 발송</span></div></li>';
  }
  function renderSteps() {
    $("a2Steps").innerHTML = stepsHtml();
    var d = $("a2DashSteps"); if (d) d.innerHTML = stepsHtml();
  }
  setInterval(function () { if (save && save.watch && !save.live) renderSteps(); }, 1000);

  /* ---------------- 데이터 (대시보드 · 검색) ---------------- */
  var FILES = ["people_members", "people_alumni", "journal_international", "journal_domestic", "conference_international", "conference_domestic",
    "patent_domestic", "patent_international", "news", "album", "projects_current", "projects_past", "seminars", "i2sac_members", "site_text"];
  var DATA = {}, dataAt = 0, dataReq = null;
  function loadData(force) {
    if (dataReq) return dataReq;
    if (!force && dataAt && Date.now() - dataAt < 60000) return Promise.resolve(DATA);
    dataReq = Promise.all(FILES.map(function (f) {
      return fetch("data/" + f + ".csv?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; })
        .then(function (t) { DATA[f] = t ? P._rowsToObjects(P._parseCSV(t)).filter(function (r) { return Object.keys(r).some(function (k) { return g(r, k); }); }) : []; })
        .catch(function () { DATA[f] = DATA[f] || []; });
    })).then(function () { dataAt = Date.now(); dataReq = null; navCounts(); return DATA; });
    return dataReq;
  }
  function gh(path) {
    var h = { Accept: "application/vnd.github+json" }, tok = A.token();
    if (tok) h.Authorization = "token " + tok;
    return fetch("https://api.github.com/repos/" + A.repo() + path, { headers: h, cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function cached(key, ms, fn) {
    try { var c = JSON.parse(sessionStorage.getItem(key) || "null"); if (c && Date.now() - c.at < ms) return Promise.resolve(c.v); } catch (e) {}
    return fn().then(function (v) { try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), v: v })); } catch (e) {} return v; });
  }

  /* ---------------- 손볼 것 ---------------- */
  function staleForth(f) { return (DATA[f] || []).filter(function (r) { return stat(r) === "forthcoming" && g(r, "date") && g(r, "date").slice(0, 10) < today(); }); }
  function endMonth(r) { var m = g(r, "종료").match(/(\d{4})(?:\D+(\d{1,2}))?/); return m ? m[1] + "-" + pad(parseInt(m[2] || "12", 10)) : ""; }
  function todos() {
    var out = [], n;
    var stale = { conference_international: staleForth("conference_international"), conference_domestic: staleForth("conference_domestic"), journal_international: staleForth("journal_international"), journal_domestic: staleForth("journal_domestic") };
    n = Object.keys(stale).reduce(function (a, k) { return a + stale[k].length; }, 0);
    if (n) { var firstF = Object.keys(stale).filter(function (k) { return stale[k].length; })[0];
      out.push({ n: n, warn: 1, t: "날짜가 지났는데 아직 '예정'(forthcoming)인 논문", s: Object.keys(stale).filter(function (k) { return stale[k].length; }).map(function (k) { return k.replace("_international", " 국제").replace("_domestic", " 국내").replace("conference", "학회").replace("journal", "저널") + " " + stale[k].length; }).join(" · "),
        act: "한 번에 게재로 바꾸기", bulk: stale, route: "c/publications/" + firstF, chip: "stale" }); }
    n = (DATA.album || []).filter(function (r) { return g(r, "status") !== "publish"; }).length;
    if (n) out.push({ n: n, warn: 1, t: "공개되지 않은 Album 초안", s: "사이트에 나오지 않는 글입니다", route: "c/album", chip: "draft" });
    n = (DATA.news || []).filter(function (r) { return g(r, "status") !== "publish"; }).length;
    if (n) out.push({ n: n, warn: 1, t: "공개되지 않은 News 초안", s: "사이트에 나오지 않는 글입니다", route: "c/news", chip: "draft" });
    var ea = ["journal_international", "journal_domestic"].map(function (f) { return (DATA[f] || []).filter(function (r) { return stat(r) === "early access"; }).length; });
    if (ea[0] + ea[1]) out.push({ n: ea[0] + ea[1], warn: 1, t: "Early access 상태인 저널 논문", s: "권 · 호 · 쪽수가 나왔는지 확인", route: "c/publications/journal_" + (ea[0] ? "international" : "domestic"), chip: "early" });
    var now = new Date(), lim = new Date(now.getFullYear(), now.getMonth() + 6, 1), limS = lim.getFullYear() + "-" + pad(lim.getMonth() + 1);
    var ending = (DATA.projects_current || []).filter(function (r) { var e = endMonth(r); return e && e <= limS; });
    if (ending.length) out.push({ n: ending.length, warn: ending.some(function (r) { return endMonth(r) < today().slice(0, 7); }) ? 1 : 0, t: "곧 끝나거나 이미 끝난 과제", s: ending.map(function (r) { return g(r, "과제명").slice(0, 24) + " (" + g(r, "종료") + ")"; }).join(" · ") + " — 끝나면 '완료'로 옮기기", route: "c/projects_current" });
    var pd = (DATA.patent_domestic || []).filter(function (r) { return !isReg(r); }).length, pi = (DATA.patent_international || []).filter(function (r) { return !isReg(r); }).length;
    if (pd + pi) out.push({ n: pd + pi, t: "출원 중인 특허", s: "국내 " + pd + " · 국제 " + pi + " — 등록된 것이 있으면 등록 처리", route: "c/publications/patent_" + (pd ? "domestic" : "international"), chip: "pending" });
    var nl = ["patent_domestic", "patent_international"].map(function (f) { return (DATA[f] || []).filter(function (r) { return isReg(r) && !g(r, "url"); }).length; });
    if (nl[0] + nl[1]) out.push({ n: nl[0] + nl[1], t: "공보 링크가 없는 등록 특허", s: "Google Patents 주소가 비어 있습니다", route: "c/publications/patent_" + (nl[0] ? "domestic" : "international"), chip: "nolink" });
    n = (DATA.people_alumni || []).filter(function (r) { return !g(r, "current_position"); }).length;
    if (n) out.push({ n: n, t: "현 소속이 비어 있는 졸업생", s: "People 페이지에서 빈칸으로 보입니다", route: "c/alumni", chip: "nopos" });
    return out;
  }
  function bulkPublish(bulk) {
    var files = Object.keys(bulk).filter(function (k) { return bulk[k].length; });
    var titles = []; files.forEach(function (k) { bulk[k].forEach(function (r) { titles.push("· " + g(r, "title").slice(0, 70)); }); });
    if (!A.token()) { W.alert("먼저 오른쪽 위에서 GitHub 토큰을 저장하세요."); return; }
    if (!W.confirm("아래 " + titles.length + "편의 상태를 'publish'(게재)로 바꿉니다.\n\n" + titles.join("\n") + "\n\n계속할까요?")) return;
    files.reduce(function (chain, f) {
      return chain.then(function () {
        var set = {}; bulk[f].forEach(function (r) { set[g(r, "title")] = 1; });
        return A.commitCsv("data/" + f + ".csv", "Update Publications status: " + bulk[f].length + " item(s) → publish", function (rows) {
          var ix = A.colIndex(rows);
          if (ix.status == null || ix.title == null) throw new Error("status · title 열이 없습니다.");
          for (var i = 1; i < rows.length; i++) if (set[(rows[i][ix.title] || "").trim()] && /forthcoming/i.test(rows[i][ix.status] || "")) rows[i][ix.status] = "publish";
        });
      });
    }, Promise.resolve()).then(function () {
      files.forEach(function (f) { bulk[f].forEach(function (r) { r.status = "publish"; }); });   // 사이트 반영 전이라도 이 화면에서는 바로 빠지게
      renderDash(true);
    }).catch(function (e) { W.alert("바꾸지 못했습니다: " + e.message); });
  }

  /* ---------------- 대시보드 ---------------- */
  var SUMMARY = [
    [{ l: "재학생", f: ["people_members"], r: "c/members" }, { l: "졸업생", f: ["people_alumni"], r: "c/alumni", chip: "nopos" },
     { l: "저널 논문", f: ["journal_international", "journal_domestic"], r: "c/publications/journal_international" }, { l: "학회 논문", f: ["conference_international", "conference_domestic"], r: "c/publications/conference_international" },
     { l: "특허", f: ["patent_domestic", "patent_international"], r: "c/publications/patent_domestic" }, { l: "News", f: ["news"], r: "c/news" }, { l: "Album", f: ["album"], r: "c/album" }],
    [{ l: "진행 중 과제", f: ["projects_current"], r: "c/projects_current" }, { l: "완료 과제", f: ["projects_past"], r: "c/projects_past" }, { l: "세미나", f: ["seminars"], r: "c/seminars" },
     { l: "I²SAC 연구원", f: ["i2sac_members"], r: "c/i2sac" }, { l: "소개 문구", f: ["site_text"], r: "c/site_text" },
     { l: "연락처 · 메일 알림", f: ["contact", "mail_config"], r: "c/contact", nocount: 1 }]
  ];
  function flagFor(label, td) {
    var hit = td.filter(function (t) {
      return (label === "졸업생" && /졸업생/.test(t.t)) || (label === "저널 논문" && /저널|Early/.test(t.t + t.s)) || (label === "학회 논문" && /학회/.test(t.s)) ||
        (label === "특허" && /특허/.test(t.t)) || (label === "News" && /News/.test(t.t)) || (label === "Album" && /Album/.test(t.t)) || (label === "진행 중 과제" && /과제/.test(t.t));
    });
    if (!hit.length) return null;
    var short = { "현 소속이 비어 있는 졸업생": "소속 빈칸", "Early access 상태인 저널 논문": "Early access", "출원 중인 특허": "출원 중", "공보 링크가 없는 등록 특허": "링크 없음", "공개되지 않은 Album 초안": "초안", "공개되지 않은 News 초안": "초안", "곧 끝나거나 이미 끝난 과제": "곧 종료" };
    return { warn: hit.some(function (t) { return t.warn; }), text: hit.map(function (t) {
      if (/예정/.test(t.t)) { var m = t.s.match(new RegExp((label === "학회 논문" ? "학회" : "저널") + " (?:국제|국내) (\d+)", "g")) || []; var c = m.reduce(function (a, x) { return a + parseInt(x.replace(/\D+/g, ""), 10); }, 0); return c ? "상태 확인 " + c : ""; }
      return (short[t.t] || t.t) + " " + t.n;
    }).filter(Boolean).join(" · ") };
  }
  function sumTable(rows, td, dates) {
    return '<div class="a2-tw a2-rise"><table class="a2-t"><thead><tr><th scope="col" style="width:27%">항목</th><th scope="col" class="r" style="width:11%">건수</th><th scope="col" style="width:14%">수정일</th><th scope="col" style="width:30%">확인할 것</th><th scope="col" class="r" style="width:18%">바로 가기</th></tr></thead><tbody>' +
      rows.map(function (x) {
        var n = x.nocount ? "" : x.f.reduce(function (a, f) { return a + ((DATA[f] || []).length); }, 0), fl = flagFor(x.l, td);
        var d = x.f.map(function (f) { return dates[f] || ""; }).sort().pop();
        return "<tr" + (fl && fl.warn ? ' class="warn"' : "") + '><th scope="row">' + esc(x.l) + '</th><td class="r m">' + n + '</td><td class="m" data-date="' + esc(x.f.join(",")) + '">' + (d ? md(d) : "–") + '</td><td class="flag">' + (fl && fl.text ? fl.text.split(" · ").map(function (t) { return '<span class="a2-pill' + (fl.warn ? " warn" : "") + '">' + esc(t) + "</span>"; }).join(" ") : "") +
          '</td><td class="r"><button type="button" class="a2-btn sm soft" data-go="' + esc(x.r) + '">열기</button></td></tr>';
      }).join("") + "</tbody></table></div>";
  }
  var lastTodos = [];
  function renderDash(force) {
    var el = $("a2Dash");
    if (!el.innerHTML) el.innerHTML = '<p class="a2-note">불러오는 중…</p>';
    loadData(force).then(function () {
      var td = lastTodos = todos(), d = new Date(), days = "일월화수목금토";
      function cnt(a) { return a.reduce(function (s, f) { return s + (DATA[f] || []).length; }, 0); }
      if (route === "dash") setHero(d.getFullYear() + "년 " + (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + days[d.getDay()] + "요일", "대시보드", "", td.length ? "손볼 것이 " + td.length + "가지 있습니다" : "손볼 것이 없습니다");
      el.innerHTML =
        '<section class="a2-tiles a2-rise" aria-label="전체 건수">' +
          [["재학생", ["people_members"], "user"], ["졸업생", ["people_alumni"], "users"], ["논문", ["journal_international", "journal_domestic", "conference_international", "conference_domestic"], "book"], ["특허", ["patent_domestic", "patent_international"], "badge"], ["News", ["news"], "news"], ["Album", ["album"], "image"], ["진행 중 과제", ["projects_current"], "flask"]]
            .map(function (x) { return '<div class="a2-tile a2-spot">' + icon(x[2]) + '<b data-n="' + cnt(x[1]) + '">' + cnt(x[1]) + "</b><span>" + x[0] + "</span></div>"; }).join("") + "</section>" +
        '<div class="a2-two" id="a2Sum">' + sumTable(SUMMARY[0], td, {}) + sumTable(SUMMARY[1], td, {}) + "</div>" +
        '<section class="a2-quick a2-rise" aria-label="바로 쓰기">' +
          '<button type="button" class="a2-spot" data-new="c/publications/journal_international">' + icon("book") + '<small>가장 자주 하는 일</small><b>논문 추가</b><span>DOI 만 넣으면 나머지는 자동</span><em>' + icon("arrow") + '</em></button>' +
          '<button type="button" class="a2-spot" data-new="c/news">' + icon("news") + '<small>소식</small><b>News 쓰기</b><span>영문은 저장 후 자동 번역</span><em>' + icon("arrow") + '</em></button>' +
          '<button type="button" class="a2-spot" data-new="c/album">' + icon("image") + '<small>사진</small><b>Album 올리기</b><span>여러 장 한 번에 · HEIC 가능</span><em>' + icon("arrow") + '</em></button>' +
          '<button type="button" class="a2-spot" data-go="c/publications/patent_domestic" data-chip="pending">' + icon("badge") + '<small>특허</small><b>등록 처리</b><span>등록번호 · 등록일만 입력</span><em>' + icon("arrow") + '</em></button></section>' +
        '<div class="a2-cols a2-rise"><section class="a2-sec a2-card wide"><div class="a2-h"><h2>손볼 것</h2><span>데이터에서 자동으로 찾아낸 빈칸과 밀린 일</span></div>' +
          (td.length ? '<ul class="a2-todo">' + td.map(function (t, i) {
            return "<li" + (t.warn ? ' class="warn"' : "") + ' style="--i:' + i + '"><span class="n" data-n="' + t.n + '">' + t.n + '</span><div class="tx"><b>' + esc(t.t) + "</b><span>" + esc(t.s) + "</span></div>" +
              (t.bulk ? '<button type="button" class="a2-btn sm soft" data-bulk="' + i + '">' + esc(t.act) + "</button>" : "") +
              '<button type="button" class="a2-btn sm" data-go="' + esc(t.route) + '"' + (t.chip ? ' data-chip="' + t.chip + '"' : "") + ">열기</button></li>";
          }).join("") + "</ul>" : '<p class="a2-note">초안, 날짜 지난 예정 논문, 빈칸이 없습니다.</p>') + "</section>" +
          '<aside class="side"><section class="a2-sec a2-card"><div class="a2-h"><h2>마지막 저장</h2></div><ol class="a2-steps" id="a2DashSteps"></ol></section>' +
          '<section class="a2-sec a2-card"><div class="a2-h"><h2>최근 변경</h2><a href="https://github.com/' + esc(A.repo()) + '/commits/main/data" target="_blank" rel="noopener">전체 이력</a></div><ol class="a2-log" id="a2Log"><li class="a2-mut">불러오는 중…</li></ol></section>' +
          '<section class="a2-sec a2-card" id="a2VisitMini" hidden></section>' +
          '<section class="a2-sec a2-card"><div class="a2-h"><h2>자동으로 도는 일</h2></div><dl class="a2-dl" id="a2Auto"></dl></section></aside></div>';
      countAll(el);
      renderSteps(); loadLog(); loadAuto(); loadDates(td); visitMini();
    });
  }
  on(D, "click", function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    var nw = t.closest("[data-new]"), goB = t.closest("[data-go]"), bulk = t.closest("[data-bulk]"), res = t.closest("[data-res]");
    if (bulk) { bulkPublish(lastTodos[parseInt(bulk.getAttribute("data-bulk"), 10)].bulk); return; }
    if (nw) { go(nw.getAttribute("data-new"), { open: true }); return; }
    if (res) { var q = res.getAttribute("data-q"); $("a2Res").hidden = true; $("a2Q").value = ""; go(res.getAttribute("data-res"), { q: q }); return; }
    if (goB) go(goB.getAttribute("data-go"), { chip: goB.getAttribute("data-chip") });
  });
  // 전체 검색
  var SEARCH = { people_members: ["c/members", "재학생", ["name_korean", "name_english"]], people_alumni: ["c/alumni", "졸업생", ["name_korean", "name_english", "current_position"]],
    journal_international: ["c/publications/journal_international", "저널 · 국제", ["title", "author"]], journal_domestic: ["c/publications/journal_domestic", "저널 · 국내", ["title", "author"]],
    conference_international: ["c/publications/conference_international", "학회 · 국제", ["title", "author"]], conference_domestic: ["c/publications/conference_domestic", "학회 · 국내", ["title", "author"]],
    patent_domestic: ["c/publications/patent_domestic", "특허 · 국내", ["title", "author", "app_no", "reg_no"]], patent_international: ["c/publications/patent_international", "특허 · 국제", ["title", "author", "app_no", "reg_no"]],
    news: ["c/news", "News", ["title"]], album: ["c/album", "Album", ["title"]], projects_current: ["c/projects_current", "진행 중 과제", ["과제명"]], projects_past: ["c/projects_past", "완료 과제", ["과제명"]], i2sac_members: ["c/i2sac", "I²SAC", ["name_korean", "name_english"]] };
  on($("a2Q"), "input", function (e) {
    var q = e.target.value.trim().toLowerCase(), box = $("a2Res"), out = [];
    if (q.length < 2) { box.hidden = true; return; }
    Object.keys(SEARCH).forEach(function (f) {
      var s = SEARCH[f];
      (DATA[f] || []).forEach(function (r) {
        if (out.length >= 14) return;
        var hitK = s[2].filter(function (k) { return g(r, k).toLowerCase().indexOf(q) >= 0; })[0];
        if (!hitK) return;
        var name = g(r, s[2][0]) || g(r, s[2][1]);
        out.push('<button type="button" data-res="' + s[0] + '" data-q="' + esc(g(r, hitK === "author" ? "title" : hitK).slice(0, 60)) + '"><span>' + esc(name.slice(0, 90)) + "</span><small>" + s[1] + (hitK !== s[2][0] ? " · " + esc(g(r, hitK).slice(0, 60)) : "") + "</small></button>");
      });
    });
    box.innerHTML = out.join("") || '<button type="button" disabled><small>찾는 내용이 없습니다</small></button>';
    box.hidden = false;
  });
  on(D, "click", function (e) { var b = $("a2Res"); if (b && !b.hidden && !(e.target.closest && e.target.closest(".a2-search"))) b.hidden = true; });

  function loadLog() {
    cached("a2-log", 60000, function () { return gh("/commits?path=data&per_page=12"); }).then(function (list) {
      var el = $("a2Log"); if (!el) return;
      el.innerHTML = list.slice(0, 8).map(function (c) {
        var cm = c.commit || {}, who = (cm.author && cm.author.name) || "", when = cm.author && cm.author.date;
        var by = /\[bot\]/.test(who) ? "자동" : /^LIT-KAIST$/i.test(who) ? "관리자 페이지" : who;
        return "<li><time>" + (when ? md(when) : "") + "</time><div>" + esc(humanMsg((cm.message || "").split("\n")[0]).slice(0, 90)) + "<small>" + esc(by) + (when ? " · " + hm(when) : "") + "</small></div></li>";
      }).join("") || '<li class="a2-mut">변경 이력이 없습니다</li>';
    }).catch(function () { var el = $("a2Log"); if (el) el.innerHTML = '<li class="a2-mut">이력을 불러오지 못했습니다 (GitHub 연결 또는 요청 한도)</li>'; });
  }
  var FLOWS = [["update-pubs.yml", "논문 수집", "매일 09:00 · Crossref 에서 새 논문 확인"], ["translate.yml", "영문 번역", "저장 직후 · 못 채운 칸은 매일 09:30 재시도"], ["notify.yml", "메일 알림", "새 글이 올라오면 구성원에게 발송"], ["visitors.yml", "방문자 집계", "매일 09:00 · 21:00 · GoatCounter · Search Console"]];
  function loadAuto() {
    var el = $("a2Auto"); if (!el) return;
    el.innerHTML = FLOWS.map(function (f) { return "<dt>" + f[1] + '</dt><dd data-flow="' + f[0] + '">' + f[2] + "</dd>"; }).join("");
    FLOWS.forEach(function (f) {
      cached("a2-flow-" + f[0], 120000, function () { return gh("/actions/workflows/" + f[0] + "/runs?per_page=1"); }).then(function (j) {
        var run = j.workflow_runs && j.workflow_runs[0], dd = el.querySelector('[data-flow="' + f[0] + '"]'); if (!run || !dd) return;
        var bad = run.conclusion && run.conclusion !== "success" && run.conclusion !== "skipped";
        dd.textContent = f[2] + " · 마지막 실행 " + md(run.created_at) + " " + hm(run.created_at) + " " + (run.status !== "completed" ? "진행 중" : bad ? "실패" : "정상");
        dd.classList.toggle("bad", !!bad);
      }).catch(function () {});
    });
  }
  function loadDates() {
    if (!A.token()) return;   // 파일마다 한 번씩 묻는 요청이라, 토큰이 있을 때만 (요청 한도)
    var all = []; SUMMARY.forEach(function (rows) { rows.forEach(function (x) { x.f.forEach(function (f) { all.push(f); }); }); });
    cached("a2-dates", 5 * 60000, function () {
      var out = {};
      return Promise.all(all.map(function (f) {
        return gh("/commits?path=data/" + f + ".csv&per_page=1").then(function (l) { if (l[0]) out[f] = l[0].commit.author.date; }).catch(function () {});
      })).then(function () { return out; });
    }).then(function (dates) {
      Array.prototype.forEach.call(D.querySelectorAll("#a2Sum [data-date]"), function (tdEl) {
        var d = tdEl.getAttribute("data-date").split(",").map(function (f) { return dates[f] || ""; }).sort().pop();
        if (d) tdEl.textContent = md(d);
      });
    }).catch(function () {});
  }

  /* ---------------- 방문자 분석 ---------------- */
  var VIS = null, SC = null, visPeriod = "30", visOn = { all: true, kr: false, etc: false }, visZoom = null;
  var SER = { all: { k: "count", name: "전체", c: "#48566a" }, kr: { k: "kr", name: "국내", c: "#3d6cb0" }, etc: { k: "etc", name: "국외", c: "#c9772b" } };
  // 국가: 코드(없으면 영어 이름으로 찾음) → 국기 · 한국어 이름
  var ccMap = null;
  function ccOf(x) {
    var c = String(x.code || "").toUpperCase(); if (/^[A-Z]{2}$/.test(c)) return c;
    if (!ccMap) {
      ccMap = { "turkey": "TR", "hong kong": "HK", "macau": "MO", "czech republic": "CZ", "russian federation": "RU", "korea, republic of": "KR", "republic of korea": "KR", "united states of america": "US", "viet nam": "VN" };
      try { var en = new Intl.DisplayNames(["en"], { type: "region" }), L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        for (var i = 0; i < 26; i++) for (var j = 0; j < 26; j++) { var k = L[i] + L[j], n = en.of(k); if (n && n !== k && !ccMap[n.toLowerCase()]) ccMap[n.toLowerCase()] = k; } } catch (e) {}
    }
    return ccMap[String(x.name || "").trim().toLowerCase()] || "";
  }
  function ccName(x) { var c = ccOf(x); try { if (c) return new Intl.DisplayNames(["ko"], { type: "region" }).of(c) || x.name; } catch (e) {} return x.name || "알 수 없음"; }
  function flag(x) { var c = ccOf(x); return c ? '<img class="a2-flag" src="https://flagcdn.com/' + c.toLowerCase() + '.svg" width="28" height="21" alt="">' : '<span class="a2-flag none" aria-hidden="true"></span>'; }
  function niceMax(m) { if (m <= 4) return { top: Math.max(m, 1) <= 2 ? 2 : 4, step: Math.max(m, 1) <= 2 ? 1 : 2 }; var e = Math.pow(10, Math.floor(Math.log10(m / 4))), f = m / 4 / e, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; return { top: Math.ceil(m / st) * st, step: st }; }
  function dlt(d, unit) { return d ? '<u class="' + (d > 0 ? "up" : "dn") + '">' + (d > 0 ? "▲" : "▼") + num(Math.abs(d)) + (unit || "") + "</u>" : '<u class="eq">–</u>'; }
  // 꺾은선 그래프: pts = [{day, count, kr, etc, post[], prev}], keys = 보여 줄 계열, opt = { zoom(lo, hi), reset(), zoomed, unit }
  function drawLine(box, tip, pts, keys, opt) {
    var W = Math.max(box.clientWidth || 0, 320), H = 280, multi = keys.length > 1, m = { l: 44, r: multi ? 54 : 18, t: 16, b: 34 }, n = pts.length;
    var mx = 0; pts.forEach(function (p) { keys.forEach(function (k) { mx = Math.max(mx, p[SER[k].k] || 0); }); });
    var nm = niceMax(mx), pw = W - m.l - m.r, ph = H - m.t - m.b;
    function X(i) { return m.l + (n > 1 ? i / (n - 1) : .5) * pw; }
    function Y(v) { return m.t + ph - (v / nm.top) * ph; }
    function idx(e) { var r = box.getBoundingClientRect(), f = n > 1 ? (e.clientX - r.left - m.l) / pw : 0; return Math.max(0, Math.min(n - 1, Math.round(f * (n - 1)))); }
    var o = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" aria-hidden="true">';
    for (var v = 0; v <= nm.top + 1e-9; v += nm.step) o += '<line class="gr' + (v ? "" : " base") + '" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="yl" x="' + (m.l - 10) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + num(v) + "</text>";
    var nt = n <= 10 && W >= 620 ? n : Math.min(n, W < 620 ? 4 : 7), seen = {};
    for (var t = 0; t < nt; t++) { var i = nt > 1 ? Math.round(t * (n - 1) / (nt - 1)) : 0; if (seen[i]) continue; seen[i] = 1;
      o += '<text class="xl" x="' + X(i) + '" y="' + (H - 10) + '" text-anchor="' + (n > 1 && i === 0 ? "start" : n > 1 && i === n - 1 ? "end" : "middle") + '">' + esc(String(pts[i].day).slice(5, 10).replace("-", ".")) + "</text>"; }
    o += '<rect class="br" y="' + m.t + '" height="' + ph + '" hidden/>';
    pts.forEach(function (p, i) { if (p.post.length) o += '<path class="pm" d="M' + X(i) + " " + (m.t + ph + 4) + "l4 6h-8z" + '"/>'; });
    // 선 끝 이름표: 겹치면 위아래로 벌림
    var ends = keys.map(function (k) { return { k: k, y: n ? Y(pts[n - 1][SER[k].k] || 0) : 0 }; }).sort(function (a, b) { return a.y - b.y; });
    for (var e1 = 1; e1 < ends.length; e1++) if (ends[e1].y - ends[e1 - 1].y < 16) ends[e1].y = ends[e1 - 1].y + 16;
    var over = ends.length ? ends[ends.length - 1].y - (m.t + ph) : 0; if (over > 0) ends.forEach(function (x) { x.y -= over; });
    keys.forEach(function (k) { var S = SER[k];
      o += '<polyline class="ln" stroke="' + S.c + '" points="' + pts.map(function (p, i) { return X(i).toFixed(1) + "," + Y(p[S.k] || 0).toFixed(1); }).join(" ") + '"/>';
      if (n <= 31) pts.forEach(function (p, i) { o += '<circle class="pt" fill="' + S.c + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(p[S.k] || 0).toFixed(1) + '" r="' + (n === 1 ? 4 : 3) + '"/>'; });
    });
    if (multi && n) ends.forEach(function (x) { o += '<text class="el" x="' + (W - m.r + 9) + '" y="' + (x.y + 4) + '">' + SER[x.k].name + "</text>"; });
    o += '<line class="ch" y1="' + m.t + '" y2="' + (m.t + ph) + '" hidden/>' + keys.map(function (k) { return '<circle class="hd" data-k="' + k + '" r="5" fill="' + SER[k].c + '" hidden/>'; }).join("") + "</svg>";
    box.innerHTML = o;
    var ch = box.querySelector(".ch"), hd = box.querySelectorAll(".hd"), br = box.querySelector(".br"), cur = -1, drag = null;
    function at(i) {
      if (i < 0 || i >= n) return; cur = i; var p = pts[i], x = X(i);
      ch.removeAttribute("hidden"); ch.setAttribute("x1", x); ch.setAttribute("x2", x);
      Array.prototype.forEach.call(hd, function (c) { c.removeAttribute("hidden"); c.setAttribute("cx", x); c.setAttribute("cy", Y(p[SER[c.getAttribute("data-k")].k] || 0)); });
      tip.hidden = false;
      tip.innerHTML = "<b>" + esc(p.day) + "</b>" + ["kr", "etc", "all"].map(function (k) { var S = SER[k], val = p[S.k] || 0;
        return '<span><i style="background:' + (keys.indexOf(k) >= 0 ? S.c : "transparent") + '"></i>' + S.name + "<em>" + num(val) + "명</em>" + (p.prev ? dlt(val - (p.prev[S.k] || 0)) : "<u></u>") + "</span>"; }).join("") +
        (p.prev ? '<small class="k">▲▼ 는 ' + opt.unit + " 대비</small>" : "") + (p.post.length ? "<small>" + esc(p.post.join(" / ").slice(0, 110)) + "</small>" : "");
      var tw = tip.offsetWidth, left = x + 14; if (left + tw > W - 4) left = x - 14 - tw; tip.style.left = Math.max(4, left) + "px"; tip.style.top = (m.t + 4) + "px";
    }
    function off() { cur = -1; tip.hidden = true; ch.setAttribute("hidden", ""); Array.prototype.forEach.call(hd, function (c) { c.setAttribute("hidden", ""); }); }
    function band(a, b) { var x1 = X(Math.min(a, b)), x2 = X(Math.max(a, b)); br.removeAttribute("hidden"); br.setAttribute("x", x1); br.setAttribute("width", Math.max(1, x2 - x1)); }
    // 끌어서 구간 확대 (brush) · 두 번 눌러 되돌리기
    box.onmousedown = function (e) { if (e.button || n < 3) return; drag = { a: idx(e), b: idx(e) }; e.preventDefault(); try { box.focus({ preventScroll: true }); } catch (x) {} };
    box.onmousemove = function (e) { var i = idx(e); if (drag) { drag.b = i; if (drag.a !== drag.b) { off(); band(drag.a, drag.b); } return; } at(i); };
    box.onmouseup = function () { var d = drag; drag = null; br.setAttribute("hidden", ""); if (d && Math.abs(d.a - d.b) >= 1 && !(Math.min(d.a, d.b) === 0 && Math.max(d.a, d.b) === n - 1)) opt.zoom(Math.min(d.a, d.b), Math.max(d.a, d.b)); };
    box.onmouseleave = function () { drag = null; br.setAttribute("hidden", ""); off(); };
    box.ondblclick = function () { if (opt.zoomed) opt.reset(); };
    box.onblur = off;
    box.onfocus = function () { if (cur < 0 && !drag) at(n - 1); };
    box.onkeydown = function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); at(Math.max(0, Math.min(n - 1, (cur < 0 ? n - 1 : cur) + (e.key === "ArrowLeft" ? -1 : 1)))); }
      else if (e.key === "Escape" && opt.zoomed) opt.reset();
    };
  }
  function loadVisit() {
    function j(p) { return fetch(p + "?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    return Promise.all([j("data/visitors.json"), j("data/search_console.json"), loadData()]).then(function (a) { VIS = a[0]; SC = a[1]; });
  }
  function visitMini() {
    loadVisit().then(function () {
      var el = $("a2VisitMini"), p = VIS && VIS.periods && VIS.periods["7"]; if (!el || !p) return;
      el.hidden = false;
      el.innerHTML = '<div class="a2-h"><h2>방문자 · 지난 7일</h2><button type="button" class="a2-btn sm soft" data-go="visit">자세히</button></div><dl class="a2-dl">' +
        "<dt>방문자</dt><dd>" + num(p.total) + "</dd>" + (p.pages && p.pages[0] ? "<dt>가장 많이 본 페이지</dt><dd>" + esc(p.pages[0].title || p.pages[0].path) + "</dd>" : "") + "</dl>";
    });
  }
  function num(n) { return n == null ? "–" : Number(n).toLocaleString("ko-KR"); }
  function pct(n, t) { return t ? Math.round(n / t * 100) + "%" : "–"; }
  function statTable(head, rows) {
    return '<div class="a2-tw"><table class="a2-t" style="min-width:300px"><thead><tr>' + head.map(function (h, i) { return '<th scope="col"' + (i ? ' class="r"' : "") + ">" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      (rows.length ? rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return i ? '<td class="r m">' + c + "</td>" : '<th scope="row">' + c + "</th>"; }).join("") + "</tr>"; }).join("")
        : '<tr><td colspan="' + head.length + '" class="flag">아직 기록이 없습니다</td></tr>') + "</tbody></table></div>";
  }
  function renderVisit(soft) {   // soft: 이미 받은 값으로 다시 그리기만 (계열 켜고 끄기 · 확대)
    var el = $("a2Visit");
    if (!soft || !VIS) el.innerHTML = '<p class="a2-note">불러오는 중…</p>';
    (soft && VIS ? Promise.resolve() : loadVisit()).then(function () {
      var head = '<div class="a2-tools"><span></span><div class="a2-seg" role="group" aria-label="기간">' +
        [["7", "7일"], ["30", "30일"], ["365", "1년"]].map(function (x) { return '<button type="button" data-per="' + x[0] + '" aria-pressed="' + (visPeriod === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div></div>";
      if (!VIS || !VIS.periods) {
        if (route === "visit") setHero("개요", "방문자 분석", "", "아직 연결되지 않았습니다");
        el.innerHTML = '<section class="a2-setup a2-card a2-rise"><b>방문 기록을 모으는 도구를 먼저 연결해야 합니다.</b> 연결한 날부터의 기록만 쌓이고, 아래 순서대로 한 번만 하면 됩니다.<ol>' +
          "<li><b>GoatCounter 가입</b> — goatcounter.com 에서 사이트 코드(예: <code>lit-kaist</code>)를 만듭니다.</li>" +
          "<li><b>코드 넣기</b> — <code>assets/js/analytics.js</code> 맨 위 <code>GOATCOUNTER_CODE</code> 에 그 코드를 적고 올립니다. 이때부터 방문이 기록됩니다.</li>" +
          "<li><b>API 토큰</b> — GoatCounter 의 [사용자 이름] → API 에서 토큰을 만들어, GitHub 저장소 Settings → Secrets and variables → Actions 에 <code>GOATCOUNTER_TOKEN</code>(Secret)과 <code>GOATCOUNTER_CODE</code>(Variable)로 넣습니다.</li>" +
          "<li><b>기다리기</b> — 매일 09:00 · 21:00 에 ‘방문자 집계’가 <code>data/visitors.json</code> 을 만들면 이 화면에 숫자가 나옵니다. Actions 탭에서 바로 실행할 수도 있습니다.</li>" +
          "<li><b>(선택) 검색어</b> — Google Search Console 에 서비스 계정을 읽기 권한으로 추가하고 그 키를 <code>GSC_SERVICE_ACCOUNT</code> Secret 으로 넣으면 검색어 표가 채워집니다. 자세한 순서는 README 의 ‘방문자 분석’ 참고.</li></ol></section>";
        return;
      }
      var p = VIS.periods[visPeriod] || {}, daily = p.daily || [], total = p.total || 0;
      // 글을 올린 날 (News · Album)
      var posts = {};
      [["news", "News"], ["album", "Album"]].forEach(function (x) { (DATA[x[0]] || []).forEach(function (r) { if (g(r, "status") === "publish") { var d = g(r, "date").slice(0, 10); (posts[d] = posts[d] || []).push(x[1] + " — " + g(r, "title")); } }); });
      var geo = VIS.geo || {};
      var grouped = daily.length > 120;   // 1년은 주 단위로 묶어 선이 톱니처럼 되지 않게
      var bars = daily.map(function (d) { var x = geo[d.day] || {}; return { day: d.day, count: d.count || 0, kr: x.kr || 0, etc: x.etc || 0, post: posts[d.day] || [] }; });
      if (grouped) { var wks = []; for (var i = bars.length % 7; i < bars.length; i += 7) {   /* 끝에서부터 7일씩: 마지막 주가 반쪽이 되지 않게 */ var wk = bars.slice(i, i + 7); wks.push({ day: wk[0].day + " ~ " + wk[wk.length - 1].day.slice(5), count: 0, kr: 0, etc: 0, post: [] }); wk.forEach(function (d) { var w = wks[wks.length - 1]; w.count += d.count; w.kr += d.kr; w.etc += d.etc; w.post = w.post.concat(d.post); }); } bars = wks; }
      bars.forEach(function (b, i) { b.prev = i ? bars[i - 1] : null; });
      var keys = ["all", "kr", "etc"].filter(function (k) { return visOn[k]; });
      if (visZoom && (visZoom[1] >= bars.length || visZoom[0] >= visZoom[1])) visZoom = null;
      var z0 = visZoom ? visZoom[0] : 0, view = visZoom ? bars.slice(visZoom[0], visZoom[1] + 1) : bars;
      function sum(a, k) { return a.reduce(function (t, d) { return t + (d[k] || 0); }, 0); }
      // 이전 같은 길이 기간과 비교 (7일 ← 30일 기록, 30일 ← 1년 기록에서 앞 구간을 가져옴)
      var delta = "", wide = VIS.periods[visPeriod === "7" ? "30" : visPeriod === "30" ? "365" : ""];
      if (wide && daily.length) {
        var before = (wide.daily || []).filter(function (d) { return d.day < daily[0].day; }).slice(-daily.length), ps = sum(before, "count"), cs = sum(daily, "count");
        if (before.length === daily.length && ps > 0) { var pc = Math.round((cs - ps) / ps * 100); delta = '<small class="a2-delta ' + (pc > 0 ? "up" : pc < 0 ? "dn" : "eq") + '"><em>' + (pc > 0 ? "▲ " : pc < 0 ? "▼ " : "") + Math.abs(pc) + "%</em> 직전 " + visPeriod + "일 대비</small>"; }
        else delta = '<small class="a2-delta eq">이전 기간 기록 없음</small>';
      }
      var contact = (p.pages || []).filter(function (x) { return /contact/i.test(x.path || ""); }).reduce(function (a, x) { return a + (x.count || 0); }, 0);
      var kr = (p.locations || []).filter(function (x) { return ccOf(x) === "KR"; }).reduce(function (a, x) { return a + (x.count || 0); }, 0);
      var locTotal = (p.locations || []).reduce(function (a, x) { return a + (x.count || 0); }, 0);
      var pages = (p.pages || []).filter(function (x) { return !x.event; }), clicks = (p.pages || []).filter(function (x) { return x.event; });
      el.innerHTML = head +
        '<section class="a2-tiles a2-rise" aria-label="요약"><div class="a2-tile a2-spot">' + icon("user") + '<b data-n="' + total + '">' + num(total) + '</b><span>방문자</span>' + delta + '</div><div class="a2-tile a2-spot">' + icon("cal") + "<b" + (daily.length ? ' data-n="' + Math.round(total / daily.length) + '">' + num(Math.round(total / daily.length)) : ">–") + "</b><span>하루 평균</span></div>" +
          '<div class="a2-tile a2-spot">' + icon("hub") + "<b" + (locTotal ? ' data-n="' + Math.round((locTotal - kr) / locTotal * 100) + '" data-suf="%">' + pct(locTotal - kr, locTotal) : ">–") + '</b><span>해외 방문 비율</span></div><div class="a2-tile a2-spot">' + icon("mail") + '<b data-n="' + contact + '">' + num(contact) + "</b><span>Contact 를 본 방문</span></div>" +
          '<div class="a2-tile a2-spot">' + icon("arrow") + '<b data-n="' + clicks.reduce(function (a, x) { return a + (x.count || 0); }, 0) + '">' + num(clicks.reduce(function (a, x) { return a + (x.count || 0); }, 0)) + "</b><span>링크 클릭</span></div></section>" +
        '<section class="a2-sec a2-card a2-rise"><div class="a2-h"><h2>' + (grouped ? "주별" : "날짜별") + ' 방문자</h2><span class="a2-lgs" role="group" aria-label="그래프에 보일 선">' +
          ["all", "kr", "etc"].map(function (k) { return '<button type="button" class="a2-lg" data-ser="' + k + '" aria-pressed="' + !!visOn[k] + '"><i style="background:' + SER[k].c + '"></i>' + SER[k].name + "</button>"; }).join("") + '<span class="a2-lg"><i class="pm"></i>News · Album 을 올린 ' + (grouped ? "주" : "날") + '</span></span></div>' +
          '<p class="a2-zoom">' + (visZoom ? "<b>" + esc(String(view[0].day).slice(0, 10).replace(/-/g, ".")) + " – " + esc(String(view[view.length - 1].day).slice(-5).replace(/-/g, ".")) + "</b> · 전체 " + num(sum(view, "count")) + "명 · 국내 " + num(sum(view, "kr")) + " · 국외 " + num(sum(view, "etc")) + ' <button type="button" class="a2-btn sm soft" data-zreset>전체 기간 보기</button>' : "그래프를 옆으로 끌면 그 구간만 크게 봅니다. 범례를 누르면 선을 켜고 끕니다.") + '</p><div class="a2-chart"><div class="a2-tip" id="a2Tip" hidden></div>' +
          '<div class="a2-line" id="a2Line" tabindex="0" role="img" aria-label="' + (grouped ? "주별" : "날짜별") + ' 방문자 꺾은선 그래프. 좌우 화살표로 날짜를 옮길 수 있고, 끌어서 구간을 확대하며, 아래 표로 같은 값을 볼 수 있습니다."></div>' +
          "<details><summary>표로 보기</summary>" + statTable([grouped ? "주" : "날짜", "전체", "국내", "국외", "올린 글"], view.map(function (b) { return [esc(b.day), num(b.count), num(b.kr), num(b.etc), esc(b.post.join(" / ").slice(0, 80))]; })) + "</details></div></section>" +
        '<div class="a2-two a2-rise">' +
          '<section class="a2-sec"><div class="a2-h"><h2>많이 본 페이지</h2></div>' + statTable(["페이지", "방문자", "비율"], pages.slice(0, 10).map(function (x) { return [esc((x.title || x.path || "").replace(/\s*[—|-]\s*LIT.*$/, "") || x.path) + ' <span class="a2-mut a2-mono">' + esc(x.path || "") + "</span>", num(x.count), pct(x.count, total)]; })) + "</section>" +
          '<section class="a2-sec"><div class="a2-h"><h2>유입 경로</h2></div>' + statTable(["어디서 왔나", "방문자", "비율"], (p.refs || []).slice(0, 8).map(function (x) { return [esc(x.name || "주소 직접 입력 · 알 수 없음"), num(x.count), pct(x.count, total)]; })) + "</section>" +
          '<section class="a2-sec"><div class="a2-h"><h2>국가</h2></div>' + statTable(["국가", "방문자", "비율"], (p.locations || []).slice(0, 8).map(function (x) { return ['<span class="a2-cty">' + flag(x) + esc(ccName(x)) + "</span>", num(x.count), pct(x.count, locTotal)]; })) + "</section>" +
          '<section class="a2-sec"><div class="a2-h"><h2>많이 눌린 논문 · 소식 링크</h2></div>' + statTable(["링크", "클릭"], clicks.slice(0, 8).map(function (x) { return [esc((x.title || x.path || "").slice(0, 80)), num(x.count)]; })) + "</section>" +
          '<section class="a2-sec"><div class="a2-h"><h2>Google 검색어</h2><span>' + (SC && SC.updated ? "Search Console · 최근 28일 · 2~3일 늦게 반영" : "Search Console 미연결") + "</span></div>" +
            (SC && SC.queries ? statTable(["검색어", "노출", "클릭", "평균 순위"], SC.queries.slice(0, 10).map(function (x) { return [esc(x.query), num(x.impressions), num(x.clicks), (x.position || 0).toFixed(1)]; }))
              : '<p class="a2-note">서비스 계정을 연결하면 채워집니다. 그 전에는 <a href="https://search.google.com/search-console" target="_blank" rel="noopener">Search Console</a> 에서 직접 볼 수 있습니다.</p>') + "</section></div>";
      if (!soft) countAll(el);
      if (route === "visit") setHero((daily.length ? daily[0].day.replace(/-/g, ".") + " – " + daily[daily.length - 1].day.slice(5).replace(/-/g, ".") + " · " : "") + "GoatCounter 기록" + (VIS.updated ? " · " + md(VIS.updated) + " " + hm(VIS.updated) + " 집계" : ""), "방문자 분석", total, "");
      var tip = $("a2Tip"), box = $("a2Line");
      var opt = { zoomed: !!visZoom, unit: grouped ? "전주" : "전날", zoom: function (lo, hi) { visZoom = [z0 + lo, z0 + hi]; renderVisit(true); }, reset: function () { visZoom = null; renderVisit(true); } };
      drawLine(box, tip, view, keys, opt);
      if (window.ResizeObserver) { if (visRO) visRO.disconnect(); var lastW = box.clientWidth; visRO = new ResizeObserver(function () { if (box.clientWidth !== lastW) { lastW = box.clientWidth; drawLine(box, tip, view, keys, opt); } }); visRO.observe(box); }
    });
  }
  var visRO = null;
  on($("a2Visit"), "click", function (e) {
    var b = e.target.closest && e.target.closest("[data-per], [data-ser], [data-zreset]"); if (!b) return;
    if (b.hasAttribute("data-per")) { visPeriod = b.getAttribute("data-per"); visZoom = null; renderVisit(); return; }
    if (b.hasAttribute("data-zreset")) visZoom = null;
    else { var k = b.getAttribute("data-ser"), left = ["all", "kr", "etc"].filter(function (x) { return visOn[x] && x !== k; }); if (visOn[k] && !left.length) return; visOn[k] = !visOn[k]; }   // 마지막 한 줄은 끄지 않음
    renderVisit(true);
  });

  /* ---------------- 시작 ---------------- */
  buildNav();
  A.init("admRoot");
  // 기존 화면의 조각을 새 자리로 옮김 (id · 이벤트는 그대로)
  var root = $("admRoot");
  $("a2Tok").appendChild(root.querySelector(".adm-tokenbar"));
  var lab = D.querySelector("#a2Tok label"); if (lab && lab.firstChild && lab.firstChild.nodeType === 3) lab.firstChild.nodeValue = "GitHub 토큰 (이 브라우저에만 저장)";
  on(D, "click", function (e) { var b = $("a2TokBox"); if (b.open && A.token() && !(e.target.closest && e.target.closest("#a2TokBox"))) b.open = false; });
  $("admToken").placeholder = "github_pat_…";
  $("a2FormCol").appendChild($("admModal"));
  $("a2SaveBox").appendChild(D.querySelector("#admModal .am-actions"));
  $("a2SaveBox").appendChild($("admFormMsg"));
  on($("a2New"), "click", function () { A.openNew(); });
  on($("admForm"), "input", onEdit); on($("admForm"), "change", onEdit);
  on($("admForm"), "click", function () { setTimeout(onEdit, 0); });
  renderSteps();
  if (save && !save.live && save.path && Date.now() - save.last < 8 * 60000) startPoll();
  loadData();
  show(W.location.hash.replace(/^#/, "") || "dash");
})(window);
