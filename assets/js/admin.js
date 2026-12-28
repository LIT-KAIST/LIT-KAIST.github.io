/* ==========================================================================
   LIT @ KAIST — 통합 관리자 (admin.html · admin-old.html 공용)
   GitHub 개인 토큰으로 CSV/이미지를 직접 커밋해 사이트를 업데이트합니다.
   - Members / Alumni : 추가·수정·삭제, Member→Alumni 이동
   - Album : 글 추가·삭제 + 여러 장 사진 업로드(자동 리사이즈)
   - Publications : Journal/Conference/Patent × International/Domestic CRUD
   데이터(CSV)가 곧 DB이며, 모든 변경은 Git 이력으로 남습니다.
   ========================================================================== */
(function (global) {
  var P = global.Pubs;
  var FILE_BRANCH = "main";
  var MAXW = 1600;       // 사진 리사이즈 최대 폭(px)
  var JPEG_Q = 0.85;
  var PATENT_T = /^patent_/;   // Publications 대상 중 특허(patent_international / patent_domestic)

  // 새 관리 화면(admin2.js)이 듣는 알림 — 이전 화면(admin-old.html)에서는 아무도 듣지 않아 동작이 같음
  function emit(name, detail) {
    try { document.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); } catch (e) {}
  }

  /* ---------------- 공통 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function slug(s) {
    return String(s == null ? "" : s).trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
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
  function serialize(rows) {
    return "﻿" + rows.map(function (r) { return r.map(csvField).join(","); }).join("\n") + "\n";
  }
  function repo() {
    var h = (global.location.hostname || "").toLowerCase();
    if (/\.github\.io$/.test(h)) return h.replace(/\.github\.io$/, "") + "/" + h;
    return "LIT-KAIST/LIT-KAIST.github.io";
  }
  // 브라우저가 사이트 데이터를 차단한 경우 localStorage 접근만으로 예외가 나므로 항상 감쌉니다.
  // (그때는 이 탭이 열려 있는 동안만 토큰을 기억합니다)
  var memTok = "";
  function token() {
    try { return (localStorage.getItem("lit-gh-token") || "").trim(); } catch (e) { return memTok; }
  }
  function setToken(v) {
    memTok = v || "";
    try {
      if (v) localStorage.setItem("lit-gh-token", v);
      else localStorage.removeItem("lit-gh-token");
    } catch (e) {}
  }

  /* 방금 올린 뉴스를 이 브라우저에서 바로 보이게 (news.js 의 applyPending 이 읽음 — 같은 키·같은 모양)
     사진은 사이트가 다시 배포돼야 열리므로 임시 표시에서는 뺌(배포 후 서버 내용으로 바뀌며 사진도 나옴) */
  function noteNewsPending(op, row) {
    try {
      var KEY = "lit-news-pending", now = Date.now();
      var keep = {};
      ["date", "year", "forum", "title", "title_en", "content", "content_en", "links", "status", "album"].forEach(function (c) {
        if (row[c] != null) keep[c] = row[c];
      });
      if (!keep.date) return;
      if (op === "add") { keep.image = ""; if (!keep.year) keep.year = keep.date.slice(0, 4); }
      var a = (JSON.parse(localStorage.getItem(KEY) || "[]") || []).filter(function (p) { return p && p.date !== keep.date && now - p.at < 15 * 60 * 1000; });
      a.push({ op: op, date: keep.date, row: keep, at: now });
      localStorage.setItem(KEY, JSON.stringify(a));
    } catch (e) {}
  }

  /* ---------------- 이미지 리사이즈 → base64(jpeg) ---------------- */
  function fileToB64(file, resize) {
    return new Promise(function (resolve, reject) {
      if (!resize) {
        var fr = new FileReader();
        fr.onload = function () { resolve(String(fr.result).split(",")[1]); };
        fr.onerror = reject; fr.readAsDataURL(file);
        return;
      }
      // HEIC(아이폰 사진)는 브라우저가 읽을 수 있는 형식으로 먼저 바꿈 (heic.js)
      var ready = window.LitImage ? window.LitImage.prepare(file) : Promise.resolve(file);
      ready.then(function (blob) {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, MAXW / img.width);
          var w = Math.round(img.width * scale), h = Math.round(img.height * scale);
          var c = document.createElement("canvas"); c.width = w; c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL("image/jpeg", JPEG_Q).split(",")[1]);
        };
        // 예전엔 오류 내용 없이 실패해서 저장 버튼을 눌러도 아무 일도 없는 것처럼 보였음 → 이유를 알려 줌
        img.onerror = function () { reject(new Error("사진을 읽을 수 없습니다" + (file.name ? " (" + file.name + ")" : "") + ". JPG·PNG·HEIC 파일인지 확인해 주세요.")); };
        img.src = URL.createObjectURL(blob);
      }).catch(reject);
    });
  }

  /* ---------------- GitHub API ---------------- */
  function ghHeaders() {
    return { Authorization: "token " + token(), Accept: "application/vnd.github+json" };
  }
  function apiUrl(path) {
    return "https://api.github.com/repos/" + repo() + "/contents/" + path;
  }
  function getFile(path) {
    return fetch(apiUrl(path) + "?ref=" + FILE_BRANCH, { headers: ghHeaders(), cache: "no-store" })
      .then(function (r) {
        if (r.status === 404) return null;
        if (r.status === 401) throw new Error("토큰이 유효하지 않습니다 (401).");
        if (!r.ok) throw new Error("파일 조회 실패 (" + r.status + ").");
        return r.json();
      });
  }
  function putFile(path, b64, message, sha) {
    var body = { message: message, branch: FILE_BRANCH, content: b64 };
    if (sha) body.sha = sha;
    return fetch(apiUrl(path), { method: "PUT", headers: ghHeaders(), body: JSON.stringify(body) })
      .then(function (r) {
        if (!r.ok) return r.json().then(function (e) {
          throw new Error("커밋 실패 (" + r.status + "): " + (e.message || ""));
        });
        return r.json();
      })
      .then(function (d) {
        emit("adm:commit", { path: path, message: message, content: b64, sha: d && d.commit && d.commit.sha });
        return d;
      });
  }
  // 이미지 업로드 (있으면 덮어쓰기)
  function uploadImage(path, b64, message) {
    return getFile(path).then(function (cur) {
      return putFile(path, b64, message, cur && cur.sha);
    });
  }
  // CSV GET → transform(rows) → PUT
  // headerCols: 파일이 없을 때 새로 만들 헤더(예: 새 세미나의 주차 파일)
  function commitCsv(csvPath, message, transform, headerCols) {
    return getFile(csvPath).then(function (data) {
      var rows, sha;
      if (!data) {
        if (!headerCols) throw new Error("CSV를 찾을 수 없습니다: " + csvPath);
        rows = [headerCols.slice()]; sha = undefined; // 신규 파일
      } else {
        rows = P._parseCSV(b64decode(data.content)); sha = data.sha;
      }
      transform(rows);
      return putFile(csvPath, b64encode(serialize(rows)), message, sha);
    });
  }
  // 임의의 텍스트 파일 커밋 (있으면 덮어쓰기) — 프로젝트 상세 md 등
  function commitText(path, text, message) {
    return getFile(path).then(function (cur) {
      return putFile(path, b64encode(text), message, cur && cur.sha);
    });
  }

  /* ---------------- 컬렉션 정의 ---------------- */
  var DEGREE_M = ["박사", "석사", "연구원", "방문연구원"];
  var DEGREE_A = ["박사", "석사", "교환학생"];
  var STATUS_PUB = ["publish", "draft"];

  var COLLECTIONS = {
    faculty: {
      label: "Faculty (지도교수)", csv: "data/faculty_meta.csv", idCol: "key", singleton: true,
      title: function () { return "지도교수 프로필"; },
      fields: [
        { name: "key", type: "hidden" },
        { name: "slug", type: "hidden" },
        { name: "photo", label: "사진", type: "image",
          dir: function () { return "assets/img/people/faculty"; },
          filename: function () { return "hyuncheol-park.jpg"; } },
        { name: "본문_en", label: "프로필 전체 (English, Markdown) — 이름/직함/사진/연락처/약력 모두 포함 · data/faculty.md", type: "md", mdLang: "en" },
        { name: "본문_ko", label: "프로필 전체 (한국어, Markdown) — 이름/직함/사진/연락처/약력 모두 포함 · data/faculty_ko.md", type: "md", mdLang: "ko" },
      ],
    },
    members: {
      label: "Members", csv: "data/people_members.csv", idCol: "name_english",
      sub: function (r) { return r["직함"] || ""; },
      imgDir: "assets/img/people/members/",
      fields: [
        { name: "name_english", label: "Name (English)", required: true },
        { name: "name_korean", label: "이름 (한국어)" },
        { name: "직함", label: "직함 (예: Ph.D. course · M.S. (2026 Spring))" },
        { name: "학위", label: "학위", type: "select", options: DEGREE_M },
        { name: "랩장", label: "연구실 대표 학생 (랩장) — 과정 아래에 표시", type: "check" },
        { name: "관심분야", label: "관심 분야" },
        { name: "email", label: "이메일" },
        { name: "homepage", label: "Homepage URL" },
        { name: "scholar", label: "Google Scholar URL" },
        { name: "github", label: "GitHub URL" },
        { name: "cv", label: "CV URL" },
        { name: "photo_path", label: "사진", type: "image" },
        { name: "photo_face", label: "사진의 얼굴 상자 — 가로,세로,폭,높이 (0~1, 왼쪽 위 기준) · 있으면 이 값이 우선" },
        { name: "photo_focus", label: "사진에서 얼굴 중심 — 가로,세로 (0~1 · 예: 0.5,0.4) · 얼굴 상자가 없을 때만 사용, 비우면 가운데" },
      ],
      moveToAlumni: true,
    },
    alumni: {
      label: "Alumni", csv: "data/people_alumni.csv", idCol: "name_english",
      sub: function (r) { return (r["직함"] || "") + (r.current_position ? " · " + r.current_position : ""); },
      imgDir: "assets/img/people/alumni/",
      fields: [
        { name: "name_english", label: "Name (English)", required: true },
        { name: "name_korean", label: "이름 (한국어)" },
        { name: "직함", label: "직함 (예: Ph.D. (2026 August) · M.S. (2026 August))" },
        { name: "학위", label: "학위", type: "select", options: DEGREE_A },
        { name: "current_position", label: "현 소속" },
        { name: "졸업논문", label: "졸업논문 제목" },
        { name: "email", label: "이메일" },
        { name: "homepage", label: "Homepage URL" },
        { name: "scholar", label: "Google Scholar URL" },
        { name: "photo_path", label: "사진", type: "image" },
        { name: "photo_face", label: "사진의 얼굴 상자 — 가로,세로,폭,높이 (0~1, 왼쪽 위 기준) · 비우면 사진 가운데 기준" },
      ],
    },
    album: {
      label: "Album", csv: "data/album.csv", idCol: "date",
      title: function (r) { return r.title || ""; },
      sub: function (r) { return (r.date || "").slice(0, 10); },
      auto: true, // date/year/이미지 자동 처리
      fields: [
        { name: "title", label: "제목", required: true },
        { name: "content", label: "설명", type: "textarea" },
        { name: "title_en", label: "Title (English) — 비워 두면 저장 후 1~3분 안에 자동 번역 (한국어를 고친 뒤 다시 번역하려면 이 칸을 비우세요)" },
        { name: "content_en", label: "Description (English) — 비워 두면 저장 후 1~3분 안에 자동 번역 (한국어를 고친 뒤 다시 번역하려면 이 칸을 비우세요)", type: "textarea" },
        { name: "status", label: "상태", type: "select", options: STATUS_PUB },
        { name: "date", label: "날짜 (예: 2024-03-15 · 비우면 오늘 · 옛 사진은 실제 날짜를 넣으면 그 시점에 정렬됨)" },
        { name: "images", label: "사진·영상 (여러 개 가능 · 영상은 20초 이내·100MB 미만 권장 · 첫 장이 썸네일)", type: "images" },
        { name: "__thumbpick", label: "사진 순서 변경 · 대표(썸네일) 선택 — 끌거나 ◀▶로 순서 이동, '대표'로 지정(영상 지정 시 첫 프레임 캡처)", type: "thumbpick" },
      ],
    },
    publications: {
      label: "Publications", isPub: true, idCol: "title",
      title: function (r) { return r.title || ""; },   // 특허는 idCol 이 pub_id 라도 제목으로 표시
      targets: [
        { key: "journal_international", label: "Journal · International" },
        { key: "journal_domestic", label: "Journal · Domestic" },
        { key: "conference_international", label: "Conference · International" },
        { key: "conference_domestic", label: "Conference · Domestic" },
        { key: "patent_international", label: "Patent · International" },
        { key: "patent_domestic", label: "Patent · Domestic" },
      ],
      sub: function (r) {
        var au = (r.author || r.editor || "").slice(0, 60);
        if (!isPatentTarget()) return au;
        // 특허: 등록이면 등록번호(등록일), 아니면 출원번호(출원일)
        var st = (r.reg_no || "").trim()
          ? "등록 " + r.reg_no.trim() + (r.reg_date ? " (" + r.reg_date + ")" : "")
          : "출원 " + (r.app_no || "").trim() + (r.app_date ? " (" + r.app_date + ")" : "");
        return [(r.country || "").trim(), st, (r.family || "").trim() ? "기준 " + r.family.trim() : "", au].filter(Boolean).join(" · ");
      },
      // only/except: 이 Publications 대상(curPubTarget)에서만 / 이 대상을 빼고 보이는 칸
      fields: [
        { name: "title", label: "제목", required: true },
        { name: "author", label: "저자 — 구성원 클릭 추가 · 직접 추가 · ◀▶ 순서 (자동으로 A, B, and C 형식 저장)", type: "authors", except: PATENT_T },
        { name: "author", label: "발명자 — 구성원 클릭 추가 · 직접 추가 · ◀▶ 순서", type: "authors", only: PATENT_T },
        { name: "date", label: "날짜 (YYYY-MM-DD)", except: PATENT_T },
        // 특허: 한 특허 = 한 행. 등록되면 등록번호·등록일만 채우면 사이트에서 '출원' → '등록'으로 옮겨감 (출원 정보는 그대로 함께 표시)
        { name: "country", label: "국가 / 기구", type: "select", options: ["US", "EP", "PCT", "JP", "CN"], only: /^patent_international$/ },
        { name: "app_no", label: "출원번호 (예: 10-2024-0182018 · 16/209,439 · PCT/KR2022/002415)", only: PATENT_T },
        { name: "app_date", label: "출원일 (YYYY-MM-DD)", only: PATENT_T },
        { name: "reg_no", label: "등록번호 — 등록되면 입력 (예: 10-2593833 · 10,491,286). 비워 두면 사이트에 '출원'으로 표시", only: PATENT_T },
        { name: "reg_date", label: "등록일 (YYYY-MM-DD)", only: PATENT_T },
        { name: "family", label: "관련 기준 출원번호 — 공보·출원서의 우선권 정보로 확인된 경우에만: 국내 우선권 주장 출원이나 해외·PCT 출원이면 바탕이 된 최초 국내 출원번호를 고르세요 (그 기준 특허 자신은 비움). 사이트에서 서로 '관련 출원'으로 연결됩니다", type: "famref", only: PATENT_T },
        { name: "산단외", label: "산학협력단 특허 목록에 없는 특허 — 다음에 산단 목록으로 다시 맞출 때 지우지 않고 남겨 둠", type: "check", only: PATENT_T },
        { name: "journal", label: "저널 (Journal) — 버튼 클릭 또는 직접 입력", type: "venue", venueType: "journal", except: PATENT_T },
        { name: "booktitle", label: "학술대회 (Conference) — 버튼 클릭 시 연도 자동 삽입", type: "venue", venueType: "conference", except: PATENT_T },
        { name: "volume", label: "Volume", except: PATENT_T },
        { name: "number", label: "Number", except: PATENT_T },
        { name: "pages", label: "Pages", except: PATENT_T },
        { name: "note", label: "비고", except: PATENT_T },
        { name: "note", label: "비고 (관리용 메모 — 사이트에는 표시되지 않음)", only: PATENT_T },
        { name: "doi", label: "DOI", except: PATENT_T },
        { name: "url", label: "링크 — 비워 두면 등록번호로 Google Patents 주소를 자동으로 넣음 (다른 주소를 쓰려면 직접 입력)", only: PATENT_T },
        { name: "abstract", label: "초록", type: "textarea" },
        { name: "status", label: "상태 (forthcoming·early access 는 매일 Crossref 에서 확인해 자동으로 올라감)", type: "select", options: ["publish", "early access", "forthcoming"], except: PATENT_T },
        { name: "__makenews", label: "📰 이 논문으로 뉴스 자동 작성 (새 논문 저장 시)", type: "check", checkedDefault: true, except: PATENT_T },
      ],
    },
    news: {
      label: "News", csv: "data/news.csv", idCol: "date", auto: true,
      title: function (r) { return r.title || ""; },
      sub: function (r) { return (r.date || "").slice(0, 10); },
      fields: [
        { name: "title", label: "제목 (한국어)", required: true },
        { name: "title_en", label: "Title (English) — 비워 두면 저장 후 1~3분 안에 자동 번역 (한국어를 고친 뒤 다시 번역하려면 이 칸을 비우세요)" },
        { name: "content", label: "본문 (한국어)", type: "textarea" },
        { name: "content_en", label: "Content (English) — 비워 두면 저장 후 1~3분 안에 자동 번역 (한국어를 고친 뒤 다시 번역하려면 이 칸을 비우세요)", type: "textarea" },
        { name: "image", label: "대표 이미지 (1장, 자동 리사이즈) — 앨범 연동 시 안 올리면 앨범 대표사진 사용", type: "image",
          dir: function () { return "assets/img/news/" + (editingId || nowStamp()).slice(0, 4); },
          filename: function (f) { return "news-" + Math.round(performance.now()) + ".jpg"; } },
        { name: "album", label: "관련 앨범 연동 (선택) — 클릭 시 이 앨범이 열립니다", type: "albumref" },
        { name: "links", label: "링크 (| 로 구분)" },
        { name: "forum", label: "분류 (forum)" },
        { name: "status", label: "상태", type: "select", options: STATUS_PUB },
      ],
    },
    projects_current: {
      label: "Projects (진행중)", csv: "data/projects_current.csv", idCol: "과제명",
      sub: function (r) { return [r["지원기관"], (r["시작"] || "") + (r["종료"] ? "~" + r["종료"] : "")].filter(function (x) { return (x || "").trim(); }).join(" · "); },
      fields: [
        { name: "과제명", label: "과제명 (한국어)", required: true },
        { name: "과제명_en", label: "과제명 (English)" },
        { name: "지원기관", label: "지원기관" },
        { name: "역할", label: "우리 연구실 역할 (예: 총괄) — 비우면 표시 안 함" },
        { name: "역할_en", label: "우리 연구실 역할 (English, 예: Lead institution)" },
        { name: "유형", label: "유형" },
        { name: "시작", label: "시작 (예: 2026.04)" },
        { name: "종료", label: "종료 (예: 2030.12)" },
        { name: "종료연도", label: "종료연도 (예: 2030)" },
        { name: "slug", label: "상세 md 파일명 (예: I2SAC)" },
        { name: "소개", label: "한 줄 소개 (한국어)", type: "textarea" },
        { name: "소개_en", label: "한 줄 소개 (English)", type: "textarea" },
        { name: "본문_ko", label: "상세 본문 (한국어, 마크다운) — data/<slug>_ko.md", type: "md", mdLang: "ko" },
        { name: "본문_en", label: "상세 본문 (English, Markdown) — data/<slug>.md", type: "md", mdLang: "en" },
      ],
      // 기간 종료 시 완료(Past)로 이동: 공통 컬럼만 옮기고 현재 목록에서 제거
      moveTo: { csv: "data/projects_past.csv", label: "→ Past",
        cols: ["과제명", "과제명_en", "지원기관", "유형", "시작", "종료", "종료연도", "원본상태"] },
    },
    projects_past: {
      label: "Projects (완료)", csv: "data/projects_past.csv", idCol: "과제명",
      sub: function (r) { return [r["종료연도"], r["지원기관"]].filter(function (x) { return (x || "").trim(); }).join(" · "); },
      fields: [
        { name: "과제명", label: "과제명 (한국어)", required: true },
        { name: "과제명_en", label: "과제명 (English)" },
        { name: "지원기관", label: "지원기관" },
        { name: "유형", label: "유형" },
        { name: "시작", label: "시작" },
        { name: "종료", label: "종료" },
        { name: "종료연도", label: "종료연도" },
      ],
    },
    i2sac: {
      label: "I²SAC 참여연구원", csv: "data/i2sac_members.csv", idCol: "name_english",
      title: function (r) { return (r.name_korean || "") + (r.name_english ? " · " + r.name_english : ""); },
      sub: function (r) { return ["제" + (r["세부"] || "?") + "세부", r["구분"], r["소속"]].filter(function (x) { return (x || "").trim(); }).join(" · "); },
      imgDir: "assets/img/i2sac/people/",
      fields: [
        { name: "세부", label: "세부과제", type: "select", options: ["1", "2", "3", "4"] },
        { name: "구분", label: "구분", type: "select", options: ["교수", "기업"] },
        { name: "name_korean", label: "이름 (한국어) — 기업은 예: (주)시그웍스" },
        { name: "name_english", label: "Name (English)", required: true },
        { name: "소속", label: "소속 (한국어, 예: KAIST 전기및전자공학부) — 기업은 비움" },
        { name: "소속_en", label: "Affiliation (English)" },
        { name: "역할", label: "센터 내 역할 (한국어)" },
        { name: "역할_en", label: "Role (English)" },
        { name: "배지", label: "배지 (예: 센터장 — 없으면 비움)" },
        { name: "배지_en", label: "Badge (English, 예: Center Director)" },
        { name: "연구실", label: "버튼 이름 (연구실명, 예: SIC-X Lab) — 비우면 '홈페이지'" },
        { name: "링크", label: "링크 URL (연구실·개인 홈페이지) — 비우면 버튼 숨김" },
        { name: "photo_path", label: "사진 (기업은 로고)", type: "image" },
      ],
    },
    seminars: {
      label: "Seminar 목록", csv: "data/seminars.csv", idCol: "slug",
      title: function (r) { return r.title || r.slug || ""; },
      sub: function (r) { return [r.term, r.slug].filter(function (x) { return (x || "").trim(); }).join(" · "); },
      fields: [
        { name: "slug", label: "slug (영문·숫자, 예: isac-2026)", required: true },
        { name: "title", label: "제목 (한국어)" },
        { name: "title_en", label: "Title (English)" },
        { name: "term", label: "학기 (예: 2026 여름)" },
        { name: "term_en", label: "Term (English)" },
        { name: "intro", label: "소개 (한국어)", type: "textarea" },
        { name: "intro_en", label: "소개 (English)", type: "textarea" },
        { name: "refs", label: "참고자료 (라벨::URL, 여러 개는 | 로 구분)" },
        { name: "status", label: "상태", type: "select", options: STATUS_PUB },
        { name: "syllabus", label: "Syllabus PDF", type: "file", accept: ".pdf",
          dir: function () { return "assets/files/seminar/" + (slug(formVal("slug")) || "seminar"); },
          filename: function () { return "syllabus.pdf"; } },
      ],
    },
    seminar_weeks: {
      label: "Seminar 주차", targetsFrom: "data/seminars.csv", idCol: "week",
      title: function (r) { return "Week " + (r.week || "") + (r.topic ? " — " + r.topic : ""); },
      sub: function (r) { return [r.date, r.presenter].filter(function (x) { return (x || "").trim(); }).join(" · "); },
      fields: [
        { name: "week", label: "주차 (숫자)", required: true },
        { name: "date", label: "날짜 (YYYY-MM-DD)" },
        { name: "topic", label: "주제" },
        { name: "topic_en", label: "Topic (English)" },
        { name: "presenter", label: "발표자" },
        { name: "note", label: "비고" },
      ],
    },
    site_text: {
      label: "Site Text", csv: "data/site_text.csv", idCol: "key",
      title: function (r) { return r.key || ""; },
      sub: function (r) { return (r.ko || "").slice(0, 50); },
      fields: [
        { name: "key", label: "키 (코드와 연결 — 가급적 수정하지 마세요)", required: true },
        { name: "ko", label: "한국어", type: "textarea" },
        { name: "en", label: "English", type: "textarea" },
      ],
    },
    hero: {
      label: "Hero (홈 슬라이드)", csv: "data/hero.csv", idCol: "image",
      title: function (r) { return r.title || r.image || ""; },
      sub: function (r) { return r.image || ""; },
      fields: [
        { name: "image", label: "이미지 (넓은 가로형 권장)", type: "image", accept: "image/*,.heic,.heif",
          dir: function () { return "assets/img/hero"; },
          filename: function (file) { return safeName(file.name).replace(/\.\w+$/, "") + ".jpg"; } },
        { name: "title", label: "제목 (한국어)" },
        { name: "title_en", label: "Title (English)" },
        { name: "sub", label: "부제 (한국어)" },
        { name: "sub_en", label: "Subtitle (English)" },
      ],
    },
    contact: {
      label: "Contact (연락처·모집)", csv: "data/contact.csv", idCol: "key", singleton: true,
      title: function () { return "연구실 연락처 · 모집 정보"; },
      fields: [
        { name: "key", type: "hidden" },
        { name: "manager_ko", label: "학생 모집 담당자 (한국어)" },
        { name: "manager_en", label: "Recruitment manager (English)" },
        { name: "email", label: "담당자/연구실 이메일" },
        { name: "r_intern",  label: "현재 모집: 기간제연구원", type: "check" },
        { name: "r_urp",     label: "현재 모집: 학부연구생", type: "check" },
        { name: "r_msc",     label: "현재 모집: 석사 과정", type: "check" },
        { name: "r_phd",     label: "현재 모집: 박사 과정", type: "check" },
        { name: "r_msphd",   label: "현재 모집: 석박사통합과정", type: "check" },
        { name: "r_postdoc", label: "현재 모집: 박사후연구원", type: "check" },
        { name: "affil_ko", label: "소속 (한국어)" },
        { name: "affil_en", label: "Affiliation (English)" },
        { name: "address_ko", label: "주소 (한국어)" },
        { name: "address_en", label: "Address (English)" },
        { name: "office_ko", label: "연구실 위치 (한국어) — 예: LG이노베이션홀(N24) 3111호" },
        { name: "office_en", label: "Office (English)" },
        { name: "tel", label: "전화" },
        { name: "map_query", label: "지도 위치(Google Maps) — 정확히 찍으려면 좌표 입력 '위도,경도' (예: 36.3754069,127.3635082). 장소명도 가능하나 부정확할 수 있음" },
      ],
    },
    mail: {
      label: "Mail 알림", csv: "data/mail_config.csv", idCol: "key", singleton: true,
      title: function () { return "새 글 알림 메일 설정"; },
      fields: [
        { name: "key", type: "hidden" },
        { name: "enabled", label: "알림 메일 전체 사용 (끄면 모든 발송 중지)", type: "check" },
        { name: "send_journal", label: "· 저널 논문 게재 알림 보내기", type: "check" },
        { name: "send_conference", label: "· 학회 논문 게재 알림 보내기", type: "check" },
        { name: "send_news", label: "· 새 소식(뉴스) 알림 보내기", type: "check" },
        { name: "send_album", label: "· 새 이미지(앨범) 알림 보내기", type: "check" },
        { name: "exclude", label: "받을 사람 선택 (체크=받음 · 새 멤버 자동 포함 · 교수님도 여기서 on/off)", type: "recipients" },
        { name: "extra_to", label: "교수님/추가 이메일 — 위 '박현철' 체크로 on/off (쉼표로 여러 명 가능)" },
      ],
    },
    highlights: {
      label: "Highlights (대표성과·자동)", readonly: true,
    },
  };

  function safeName(n) {
    n = String(n || "file");
    var dot = n.lastIndexOf("."), ext = dot >= 0 ? n.slice(dot).toLowerCase() : "";
    return slug(dot >= 0 ? n.slice(0, dot) : n) + ext;
  }

  /* ---------------- UI ---------------- */
  var root, msgEl, listEl, curKey, curPubTarget;

  function setMsg(t, kind) {
    msgEl.textContent = t || "";
    msgEl.className = "adm-msg" + (kind ? " adm-" + kind : "");
  }
  function csvPathOf(col) {
    return (col.isPub || col.targetsFrom) ? "data/" + curPubTarget + ".csv" : col.csv;
  }
  function isPatentTarget() { return PATENT_T.test(curPubTarget || ""); }
  // 지금 대상(curPubTarget)에서 쓰는 칸만 — only/except 가 없으면 항상 포함
  function fieldsOf(col) {
    var t = curPubTarget || "";
    return col.fields.filter(function (fd) {
      return !(fd.only && !fd.only.test(t)) && !(fd.except && fd.except.test(t));
    });
  }
  // 특허는 같은 제목이 여러 건(우선권 재출원 등) 있어 제목 대신 pub_id 로 행을 찾음
  function syncPubIdCol(col) {
    if (col.isPub) col.idCol = isPatentTarget() ? "pub_id" : "title";
  }

  function init(mountId) {
    root = document.getElementById(mountId);
    root.innerHTML =
      '<div class="adm-tokenbar">' +
        '<label>GitHub 토큰 <input type="password" id="admToken" placeholder="github_pat_… (이 브라우저에만 저장)" autocomplete="off"></label>' +
        '<button type="button" id="admSaveTok" class="adm-btn">저장</button>' +
        '<span id="admTokState" class="adm-tokstate"></span>' +
      "</div>" +
      '<div class="adm-tabs" id="admTabs"></div>' +
      '<div class="adm-msg" id="admMsg"></div>' +
      '<div class="adm-bar"><div id="admPubSel"></div>' +
        '<input type="search" id="admFilter" class="adm-filter" placeholder="검색…">' +
        '<button type="button" id="admAdd" class="adm-btn adm-add">+ 새 항목</button></div>' +
      '<div id="admList" class="adm-list"></div>' +
      '<div class="admin-modal" id="admModal" aria-hidden="true"><div class="am-panel">' +
        '<button type="button" class="am-close" id="admClose">&times;</button>' +
        '<h2 id="admFormTitle"></h2><div id="admForm"></div>' +
        '<div class="am-actions"><span></span><button type="button" class="am-submit" id="admSubmit">저장</button></div>' +
        '<div class="am-msg" id="admFormMsg"></div>' +
      "</div></div>";

    msgEl = document.getElementById("admMsg");
    listEl = document.getElementById("admList");

    var tok = token();
    if (tok) { document.getElementById("admToken").value = tok; verifyAccess(); }
    document.getElementById("admSaveTok").addEventListener("click", function () {
      var v = document.getElementById("admToken").value.trim();
      if (v) { setToken(v); verifyAccess(); }
      else { setToken(""); setTokState(false); }
    });

    // 탭
    var tabs = document.getElementById("admTabs");
    Object.keys(COLLECTIONS).forEach(function (k) {
      var b = document.createElement("button");
      b.className = "adm-tab"; b.type = "button"; b.textContent = COLLECTIONS[k].label;
      b.setAttribute("data-key", k);
      b.addEventListener("click", function () { selectTab(k); });
      tabs.appendChild(b);
    });

    document.getElementById("admFilter").addEventListener("input", renderList);
    document.getElementById("admAdd").addEventListener("click", function () { openForm(null); });
    document.getElementById("admClose").addEventListener("click", closeModal);
    // 바깥(배경) 클릭으로 실수로 닫혀 작성 내용이 사라지지 않게 — 확인 후에만 닫음
    document.getElementById("admModal").addEventListener("click", function (e) {
      if (e.target.id === "admModal") {
        if (global.confirm("작성 중인 내용이 저장되지 않고 사라집니다. 창을 닫을까요?")) closeModal();
      }
    });
    document.getElementById("admSubmit").onclick = onSubmit;

    selectTab("members");
  }

  function setTokState(ok) {
    var el = document.getElementById("admTokState");
    el.textContent = ok ? "✓ 저장됨" : "토큰 필요";
    el.className = "adm-tokstate" + (ok ? " ok" : "");
    document.getElementById("admToken").classList.remove("bad");
  }

  // 토큰 저장 시 저장소 쓰기 권한을 즉시 확인
  function verifyAccess() {
    // 확인 중 = 작은 원이 돎 → 맞으면 체크가 그려짐 / 틀리면 입력칸이 붉어지며 흔들림 (style.css .tk-sp · .tk-ck)
    var el = document.getElementById("admTokState"), inp = document.getElementById("admToken"), my = ++tokReq;
    function fail(text) {
      el.textContent = text; el.className = "adm-tokstate err";
      inp.classList.add("bad");
      if (global.LitMotion) global.LitMotion.shake(inp);
    }
    inp.classList.remove("bad");
    el.innerHTML = '<span class="tk-sp" aria-hidden="true"></span>확인 중…'; el.className = "adm-tokstate";
    fetch("https://api.github.com/repos/" + repo(), { headers: ghHeaders(), cache: "no-store" })
      .then(function (r) {
        if (r.status === 401) throw new Error("토큰이 유효하지 않습니다");
        if (r.status === 404) throw new Error("저장소를 찾지 못했습니다(권한 없음)");
        if (!r.ok) throw new Error("저장소 접근 불가 (" + r.status + ")");
        return r.json();
      })
      .then(function (d) {
        if (my !== tokReq) return;   // 그 사이 다시 누른 확인이 있으면 그쪽 결과만 씀
        if (d.permissions && d.permissions.push) {
          el.innerHTML = '<svg class="tk-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
          el.appendChild(document.createTextNode("쓰기 권한 확인됨 (" + repo() + ")"));
          el.className = "adm-tokstate ok";
        } else fail("이 저장소에 쓰기 권한이 없습니다");
      })
      .catch(function (e) { if (my === tokReq) fail(e.message); });
  }
  var tokReq = 0;

  function selectTab(key) {
    curKey = key;
    listReq++;   // 이전 탭에서 아직 오는 중인 목록 응답은 무시
    Array.prototype.forEach.call(document.querySelectorAll(".adm-tab"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-key") === key);
    });
    if (global.LitMotion) global.LitMotion.tabInk(document.getElementById("admTabs"), { sel: ".adm-tab", key: "adm" });
    var col = COLLECTIONS[key];
    var pubSel = document.getElementById("admPubSel");
    document.getElementById("admFilter").value = "";

    // 읽기 전용(자동) 탭: 추가 버튼/필터 숨기고 정보만 표시
    var addBtn = document.getElementById("admAdd"), filt = document.getElementById("admFilter");
    if (col.readonly) {
      pubSel.innerHTML = "";
      if (addBtn) addBtn.style.display = "none";
      if (filt) filt.style.display = "none";
      if (key === "highlights") renderHighlightsInfo();
      return;
    }
    // 단일 레코드(연락처 등): 추가/검색 숨기고 한 행만 편집
    if (col.singleton) {
      pubSel.innerHTML = "";
      if (addBtn) addBtn.style.display = "none";
      if (filt) filt.style.display = "none";
      loadList();
      return;
    }
    if (addBtn) addBtn.style.display = "";
    if (filt) filt.style.display = "";

    function buildSel(targets) {
      curPubTarget = targets[0].key;
      syncPubIdCol(col);
      pubSel.innerHTML = '<select id="admPubTarget">' + targets.map(function (t) {
        return '<option value="' + esc(t.key) + '">' + esc(t.label) + "</option>";
      }).join("") + "</select>";
      document.getElementById("admPubTarget").addEventListener("change", function () {
        curPubTarget = this.value; syncPubIdCol(col); loadList();
      });
    }

    if (col.isPub) { buildSel(col.targets); loadList(); return; }
    if (col.targetsFrom) {
      pubSel.innerHTML = '<span class="muted" style="font-size:.9rem">세미나 불러오는 중…</span>';
      fetch(col.targetsFrom + "?z=" + Math.round(performance.now()), { cache: "no-store" })
        .then(function (r) { return r.text(); })
        .then(function (txt) {
          var recs = P._rowsToObjects(P._parseCSV(txt)).filter(function (s) { return (s.slug || "").trim(); });
          if (!recs.length) { pubSel.innerHTML = ""; curPubTarget = ""; listEl.innerHTML = '<p class="muted">먼저 Seminar 목록에서 세미나를 추가하세요.</p>'; return; }
          buildSel(recs.map(function (s) { return { key: "seminar_" + s.slug.trim(), label: (s.title || s.slug) + " (" + s.slug.trim() + ")" }; }));
          loadList();
        })
        .catch(function () { pubSel.innerHTML = ""; });
      return;
    }
    pubSel.innerHTML = "";
    loadList();
  }

  // 대표성과(자동·읽기전용): 현재 표시 5편 + 전체 후보 보기
  function renderHighlightsInfo() {
    listEl.innerHTML = '<p class="muted">불러오는 중…</p>';
    var VENUES = [/vehicular technology/i, /selected areas in communications/i, /wireless communications/i, /transactions on communications/i];
    var now = new Date(), Y = now.getFullYear(), minY = Y - 5, maxY = Y - 1;
    function yr(r) { var d = (r.date || r.added || "").match(/(\d{4})/); return d ? d[1] : ""; }
    function cite(r) {
      var doi = (r.doi || "").trim(), href = doi ? "https://doi.org/" + doi : (r.url || "").trim();
      var t = esc(r.title || ""), tl = href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + t + "</a>" : t;
      return (r.author ? esc(r.author) + ", " : "") + '"' + tl + '," ' + (r.journal ? "<em>" + esc(r.journal) + "</em>" : "") + (yr(r) ? ", " + esc(yr(r)) : "") + ".";
    }
    function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    fetch("data/journal_international.csv?z=" + Math.round(performance.now()), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        var rows = t ? P._rowsToObjects(P._parseCSV(t)) : [], seen = {}, pool = [];
        rows.forEach(function (r) {
          var title = (r.title || "").trim();
          if (!title || (r.status || "").toLowerCase() === "draft") return;
          if (!VENUES.some(function (re) { return re.test(r.journal || ""); })) return;
          var y = parseInt(yr(r), 10); if (!(y >= minY && y <= maxY)) return;
          var k = title.toLowerCase(); if (seen[k]) return; seen[k] = 1; pool.push(r);
        });
        if (!pool.length) { listEl.innerHTML = '<p class="muted">조건에 맞는 후보 논문이 없습니다 (최근 5년 · TVT/TCOM/JSAC/TWC).</p>'; return; }
        var shuffled = pool.slice(), rand = rng(Y * 100 + (now.getMonth() + 1));
        for (var i = shuffled.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp; }
        var picks = shuffled.slice(0, 5), mm = ("0" + (now.getMonth() + 1)).slice(-2);
        listEl.innerHTML =
          '<p class="muted" style="margin:.2em 0 1em">최근 5년(' + minY + '~' + maxY + ') · TVT/TCOM/JSAC/TWC 중 <b>매월 무작위 5편</b>이 자동 선택됩니다(수정 불가). 아래는 현재 상태입니다.</p>' +
          '<h4 class="adm-hl-h">현재 표시 중 — ' + Y + '.' + mm + ' · ' + picks.length + '편</h4>' +
          '<ol class="adm-hl">' + picks.map(function (r) { return "<li>" + cite(r) + "</li>"; }).join("") + "</ol>" +
          '<h4 class="adm-hl-h">전체 후보 — ' + pool.length + '편</h4>' +
          '<ol class="adm-hl">' + pool.map(function (r) { return "<li>" + cite(r) + "</li>"; }).join("") + "</ol>";
      })
      .catch(function (e) { listEl.innerHTML = '<div class="error">로드 실패: ' + esc(e.message) + "</div>"; });
  }

  var rowsCache = [], listReq = 0, extFilter = null;   // extFilter: 새 관리 화면의 빠른 걸러 보기
  function loadList() {
    var col = COLLECTIONS[curKey], my = ++listReq;
    rowsCache = [];
    listEl.innerHTML = '<p class="muted">목록 불러오는 중…</p>';
    fetch(csvPathOf(col) + "?z=" + Math.round(performance.now()), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        if (my !== listReq) return;   // 그사이 다른 탭/대상을 골랐으면 늦게 온 응답은 버림
        rowsCache = t ? P._rowsToObjects(P._parseCSV(t)) : [];
        renderList();
      })
      .catch(function (e) { if (my === listReq) listEl.innerHTML = '<div class="error">목록 로드 실패: ' + esc(e.message) + "</div>"; });
  }

  function renderList() {
    var col = COLLECTIONS[curKey];
    var q = (document.getElementById("admFilter").value || "").trim().toLowerCase();
    var list = rowsCache.filter(function (r) { return (r[col.idCol] || "").trim() || (r.title || "").trim(); });
    if (q) list = list.filter(function (r) {
      return JSON.stringify(r).toLowerCase().indexOf(q) !== -1;
    });
    if (extFilter) list = list.filter(extFilter);
    // 앨범: 작성 순이 아니라 적힌 날짜 기준 최신→과거 정렬
    if (col.auto) list = list.slice().sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); });
    listEl.innerHTML = '<div class="adm-count">' + list.length + "개</div>" +
      list.map(function (r) {
        var id = r[col.idCol] || r.title || "";
        var disp = col.title ? (col.title(r) || id) : id;
        return '<div class="adm-row">' +
          '<div class="adm-row-main"><span class="adm-row-title">' + esc(disp) + "</span>" +
          '<span class="adm-row-sub">' + esc(col.sub ? col.sub(r) : "") + "</span></div>" +
          '<div class="adm-row-act">' +
            (col.isPub && !isPatentTarget() ? statusSelHtml(r, id) : "") +
            (col.isPub && isPatentTarget() && !(r.reg_no || "").trim()
              ? '<button type="button" class="adm-mini adm-grant" data-act="grant" data-id="' + esc(id) + '" title="등록번호·등록일만 넣으면 사이트에서 출원 → 등록으로 옮겨짐">✓ 등록 처리</button>' : "") +
            (col.auto ? '<button type="button" class="adm-mini" data-act="dl" data-id="' + esc(id) + '">📥 사진</button>' : "") +
            (col.moveToAlumni ? '<button type="button" class="adm-mini" data-act="move" data-id="' + esc(id) + '">→ Alumni</button>' : "") +
            (col.moveTo ? '<button type="button" class="adm-mini" data-act="move2" data-id="' + esc(id) + '">' + esc(col.moveTo.label || "→ 이동") + "</button>" : "") +
            '<button type="button" class="adm-mini" data-act="edit" data-id="' + esc(id) + '">수정</button>' +
            (col.singleton ? "" : '<button type="button" class="adm-mini adm-danger" data-act="del" data-id="' + esc(id) + '">삭제</button>') +
          "</div></div>";
      }).join("");
    Array.prototype.forEach.call(listEl.querySelectorAll(".adm-mini"), function (b) {
      var id = b.getAttribute("data-id"), act = b.getAttribute("data-act");
      b.addEventListener("click", function () {
        if (act === "edit") openForm(findRow(id));
        else if (act === "del") doDelete(id, b);
        else if (act === "move") openMove(findRow(id));
        else if (act === "move2") doMoveTo(findRow(id));
        else if (act === "grant") openGrant(findRow(id));
        else if (act === "dl") downloadAlbumMedia(id);
      });
    });
    Array.prototype.forEach.call(listEl.querySelectorAll(".adm-stsel"), function (s) {
      s.addEventListener("change", function () { quickStatus(s); });
    });
    emit("adm:list", { key: curKey, target: curPubTarget, shown: list.length, total: rowsCache.length });
  }

  // Publications 목록에서 상태(publish · early access · forthcoming)를 바로 변경 — 수정 창 없이 즉시 커밋
  var PUB_STATUS = ["publish", "early access", "forthcoming"];
  function pubStatusOf(v) {
    var s = String(v || "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
    return (s === "" || s === "published") ? "publish" : s;   // published(옛 표기·자동 업데이트) = publish
  }
  function statusSelHtml(r, id) {
    var cur = pubStatusOf(r.status), opts = PUB_STATUS.indexOf(cur) < 0 ? PUB_STATUS.concat([cur]) : PUB_STATUS;
    return '<select class="adm-stsel st-' + esc(cur.replace(/\s+/g, "-")) + '" data-id="' + esc(id) + '" data-cur="' + esc(cur) + '" title="상태 바로 변경">' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === cur ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") +
      "</select>";
  }
  var statusQueue = Promise.resolve();   // 연달아 바꿔도 커밋이 겹치지 않게 한 건씩
  function quickStatus(sel) {
    var col = COLLECTIONS[curKey], id = sel.getAttribute("data-id"), prev = sel.getAttribute("data-cur"), next = sel.value;
    if (!token()) { sel.value = prev; setMsg("먼저 GitHub 토큰을 저장하세요.", "err"); return; }
    sel.disabled = true;
    setMsg("상태 변경 중… " + id.slice(0, 50) + " → " + next, "");
    statusQueue = statusQueue.then(function () {
      return commitCsv(csvPathOf(col), "Update Publications status: " + id.slice(0, 60) + " → " + next, function (rows) {
        var ix = colIndex(rows), idi = ix[col.idCol];
        if (ix.status == null) throw new Error("status 열이 없습니다.");
        for (var i = 1; i < rows.length; i++) {
          if ((rows[i][idi] || "").trim() === id) { rows[i][ix.status] = next; return; }
        }
        throw new Error("목록에서 항목을 찾지 못했습니다.");
      });
    }).then(function () {
      var row = findRow(id); if (row) row.status = next;
      sel.setAttribute("data-cur", next);
      sel.className = "adm-stsel st-" + next.replace(/\s+/g, "-");
      setMsg("상태를 '" + next + "'(으)로 바꿨습니다 — " + id.slice(0, 50) + " · 1~2분 후 반영", "ok");
    }, function (e) {
      sel.value = prev;
      setMsg("상태 변경 실패: " + e.message, "err");
    }).then(function () { sel.disabled = false; });
  }

  // 앨범 사진/영상을 ZIP으로 다운로드(원본, 사이트에 올라간 파일 기준)
  function downloadAlbumMedia(id) {
    var row = findRow(id);
    if (!row) return;
    var paths = (row.image_files || "").split("|").map(function (s) { return s.trim(); }).filter(Boolean);
    if (!paths.length) { setMsg("이 앨범에는 사진이 없습니다.", "err"); return; }
    var base = "assets/img/album/";
    var zipName = ((row.date || "").slice(0, 10) + " " + (row.title || "album")).replace(/[\/:*?"<>|]+/g, "_").trim() + ".zip";
    if (typeof JSZip === "undefined") { // 라이브러리 미로드 → 개별 다운로드로 폴백
      setMsg("개별 다운로드로 진행합니다(팝업/다중 다운로드 허용 필요).", "");
      paths.forEach(function (p) {
        var a = document.createElement("a"); a.href = base + p; a.download = p.split("/").pop();
        document.body.appendChild(a); a.click(); a.remove();
      });
      return;
    }
    setMsg("사진 " + paths.length + "개 압축 중… 잠시만요.", "");
    var zip = new JSZip(), seen = {}, okc = 0;
    Promise.all(paths.map(function (p) {
      return fetch(base + p + "?z=" + Date.now(), { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then(function (blob) {
          var orig = p.split("/").pop();
          seen[orig] = (seen[orig] || 0) + 1;
          var name = orig;
          if (seen[orig] > 1) { var d = orig.lastIndexOf("."); name = (d < 0 ? orig : orig.slice(0, d)) + "-" + seen[orig] + (d < 0 ? "" : orig.slice(d)); }
          zip.file(name, blob); okc++;
        })
        .catch(function () { /* 없는 파일은 건너뜀 */ });
    })).then(function () {
      if (!okc) throw new Error("파일을 가져오지 못했습니다(아직 배포 전일 수 있어요).");
      return zip.generateAsync({ type: "blob" });
    }).then(function (blob) {
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = zipName;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      setMsg("다운로드 시작: " + zipName + " (" + okc + "개)", "ok");
    }).catch(function (e) { setMsg("다운로드 실패: " + e.message, "err"); });
  }

  function findRow(id) {
    var col = COLLECTIONS[curKey];
    return rowsCache.filter(function (r) { return (r[col.idCol] || r.title) === id; })[0];
  }

  /* ---------------- 폼(추가/수정) ---------------- */
  var editingId = null, pendingFiles = {};

  function openForm(row) {
    if (!token()) { setMsg("먼저 GitHub 토큰을 저장하세요.", "err"); return; }
    var col = COLLECTIONS[curKey];
    editingId = row ? (row[col.idCol] || row.title) : null;
    pendingFiles = {};
    document.getElementById("admSubmit").onclick = onSubmit; // 이동 폼에서 바뀐 핸들러 복구
    document.getElementById("admFormTitle").textContent =
      (row ? "수정" : "추가") + " — " + col.label + ((col.isPub || col.targetsFrom) ? " (" + curPubTarget + ")" : "");
    var f = document.getElementById("admForm");
    f.innerHTML = fieldsOf(col).map(function (fd) { return fieldHtml(fd, row); }).join("");
    // 이미지 입력 미리보기 핸들러
    Array.prototype.forEach.call(f.querySelectorAll("input[type=file]"), function (inp) {
      inp.addEventListener("change", function () {
        pendingFiles[inp.getAttribute("data-name")] = inp.files;
        if (inp.multiple) newPick(inp);
      });
    });
    // 저자 위젯(Publications)
    var auBox = f.querySelector(".au-box");
    if (auBox) setupAuthors(auBox);
    // 저널/학회 위젯(Publications)
    Array.prototype.forEach.call(f.querySelectorAll(".ve-box"), setupVenues);
    var famList = f.querySelector("#famList");
    if (famList) loadPatentRows().then(function (all) {
      famList.innerHTML = all.filter(function (r) { return (r.app_no || "").trim() && r.pub_id !== (row && row.pub_id); })
        .map(function (r) {
          return '<option value="' + esc(r.app_no.trim()) + '">' + esc(((r.country || "KR").trim() || "KR") + " · " + (r.title || "").slice(0, 60)) + "</option>";
        }).join("");
    });
    var kvBox = f.querySelector(".kv-box");   // 국내 학술대회 양식
    if (kvBox) setupKVenue(kvBox);
    // 알림 수신 구성원 체크박스(Mail)
    Array.prototype.forEach.call(f.querySelectorAll(".rc-box"), setupRecipients);
    // 관련 앨범 드롭다운(News)
    Array.prototype.forEach.call(f.querySelectorAll(".albref"), function (sel) {
      var cur = sel.getAttribute("data-cur") || "";
      fetch("data/album.csv?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
        if (!t || !P) return;
        P._rowsToObjects(P._parseCSV(t))
          .filter(function (a) { return (a.title || "").trim() && (a.status || "") !== "draft"; })
          .sort(function (a, b) { return (b.date || "").localeCompare(a.date || ""); })
          .forEach(function (a) {
            var opt = document.createElement("option");
            opt.value = (a.date || "").trim();
            opt.textContent = (a.title || "") + " · " + (a.date || "").slice(0, 10);
            if (opt.value === cur) opt.selected = true;
            sel.appendChild(opt);
          });
      }).catch(function () {});
    });
    // 미디어 매니저: 라디오(대표) 표시 토글 + 끌기 · ◀▶ 순서 이동
    var tp = f.querySelector(".am-thumbpick");
    if (tp) {
      sortable(tp);
      tp.addEventListener("change", function () {
        Array.prototype.forEach.call(tp.querySelectorAll(".tp-item"), function (it) {
          it.classList.toggle("on", !!it.querySelector('input[name="__thumb"]:checked'));
        });
      });
      tp.addEventListener("click", function (e) {
        if (!e.target.closest) return;
        var del = e.target.closest(".tp-del");
        if (del) {
          var it = del.closest(".tp-item");
          if (it && global.confirm("이 사진을 이 앨범에서 제거할까요? (저장 시 반영)")) it.parentNode.removeChild(it);
          return;
        }
        var btn = e.target.closest(".tp-mv");
        if (!btn) return;
        var item = btn.closest(".tp-item");
        if (btn.classList.contains("tp-l") && item.previousElementSibling) tp.insertBefore(item, item.previousElementSibling);
        else if (btn.classList.contains("tp-r") && item.nextElementSibling) tp.insertBefore(item.nextElementSibling, item);
      });
    }
    // 상세 본문(md): 편집 시 기존 파일 내용을 textarea 에 채움 (slug 기준)
    var mds = col.fields.filter(function (fd) { return fd.type === "md"; });
    if (mds.length && row && (row.slug || "").trim()) {
      var sv = row.slug.trim();
      mds.forEach(function (fd) {
        var path = "data/" + sv + (fd.mdLang === "en" ? "" : "_ko") + ".md";
        getFile(path).then(function (d) {
          var ta = f.querySelector('textarea[data-name="' + fd.name + '"]');
          if (ta && d) ta.value = b64decode(d.content);
        }).catch(function () {});
      });
    }
    document.getElementById("admFormMsg").textContent = "";
    openModal();
  }

  function fieldHtml(fd, row) {
    var v = row ? (row[fd.name] || "") : "";
    var lab = '<span>' + esc(fd.label) + (fd.required ? " *" : "") + "</span>";
    if (fd.type === "hidden") {
      return '<input type="hidden" data-name="' + fd.name + '" value="' + esc(v) + '">';
    }
    if (fd.type === "select") {
      // 목록에 없는 기존 값도 그대로 보여 주고 유지 (저장 시 첫 옵션으로 덮어쓰지 않게)
      var opts = v && fd.options.indexOf(v) < 0 ? [v].concat(fd.options) : fd.options;
      return '<label class="am-field">' + lab + '<select data-name="' + fd.name + '">' +
        opts.map(function (o) {
          return '<option value="' + esc(o) + '"' + (o === v ? " selected" : "") + ">" + esc(o) + "</option>";
        }).join("") + "</select></label>";
    }
    if (fd.type === "textarea") {
      return '<label class="am-field">' + lab + '<textarea data-name="' + fd.name + '" rows="4">' + esc(v) + "</textarea></label>";
    }
    if (fd.type === "check") {
      var on = row ? /^(y|yes|1|true|o|예|✓)$/i.test(String(v).trim()) : !!fd.checkedDefault;
      return '<label class="am-field am-check"><input type="checkbox" data-name="' + fd.name + '"' +
        (on ? " checked" : "") + "><span>" + esc(fd.label) + "</span></label>";
    }
    if (fd.type === "md") {
      // 값은 CSV가 아니라 md 파일에서 openForm 이 비동기로 채움
      return '<label class="am-field">' + lab +
        '<textarea class="am-md" data-name="' + fd.name + '" rows="14" ' +
        'placeholder="마크다운으로 작성:  # 큰제목   ## 소제목   **굵게**   - 목록   ![설명](assets/img/projects/그림.png)   [링크텍스트](URL)"></textarea></label>';
    }
    if (fd.type === "image") {
      return '<label class="am-field">' + lab +
        (v ? '<span class="am-cur">현재: ' + esc(v) + "</span>" : "") +
        '<input type="file" accept="image/*,.heic,.heif" data-name="' + fd.name + '">' +
        '<input type="hidden" data-name="' + fd.name + '" value="' + esc(v) + '"></label>';
    }
    if (fd.type === "images") {
      return '<label class="am-field">' + lab +
        '<input type="file" accept="image/*,.heic,.heif,video/*" multiple data-name="' + fd.name + '"></label>';
    }
    if (fd.type === "file") {
      return '<label class="am-field">' + lab +
        (v ? '<span class="am-cur">현재: ' + esc(v) + "</span>" : "") +
        '<input type="file"' + (fd.accept ? ' accept="' + fd.accept + '"' : "") + ' data-name="' + fd.name + '">' +
        '<input type="hidden" data-name="' + fd.name + '" value="' + esc(v) + '"></label>';
    }
    if (fd.type === "thumbpick") {
      var imgs = (((row && row.image_files) || "")).split("|").map(function (s) { return s.trim(); }).filter(Boolean);
      if (!imgs.length) {
        return '<label class="am-field">' + lab +
          '<span class="am-cur">사진·영상을 올리고 저장한 뒤, 다시 이 항목을 수정하면 순서 변경·대표(썸네일) 선택을 할 수 있어요. (기본: 첫 사진)</span></label>';
      }
      var cur = row ? (row.thumbnail_file || "").trim() : "";
      var base = "assets/img/album/";
      var items = imgs.map(function (p) {
        var on = (p === cur) || (!!cur && cur === p.replace(/\.[^.]+$/, "") + "-thumb.jpg");
        var media = isVid(p)
          ? '<video src="' + esc(base + p) + '#t=0.1" muted preload="metadata"></video><span class="tp-vid">▶</span>'
          : '<img src="' + esc(base + p) + '" loading="lazy" draggable="false">';
        return '<div class="tp-item' + (on ? " on" : "") + '" draggable="true" data-path="' + esc(p) + '">' +
          media +
          '<button type="button" class="tp-del" title="이 사진 삭제">✕</button>' +
          '<div class="tp-ctl">' +
            '<button type="button" class="tp-mv tp-l" title="앞으로 이동">◀</button>' +
            '<label class="tp-pick"><input type="radio" name="__thumb" value="' + esc(p) + '"' + (on ? " checked" : "") + ">대표</label>" +
            '<button type="button" class="tp-mv tp-r" title="뒤로 이동">▶</button>' +
          "</div>" +
        "</div>";
      }).join("");
      return '<label class="am-field">' + lab +
        '<div class="am-thumbpick" data-curthumb="' + esc(cur) + '">' + items + "</div></label>";
    }
    if (fd.type === "recipients") {
      var curEx = row ? (row[fd.name] || "") : "";
      return '<label class="am-field">' + lab +
        '<input type="hidden" data-name="' + fd.name + '" value="' + esc(curEx) + '">' +
        '<div class="rc-box" data-cur="' + esc(curEx) + '"><span class="muted" style="font-size:.82rem">구성원 불러오는 중…</span></div></label>';
    }
    if (fd.type === "albumref") {
      return '<label class="am-field">' + lab +
        '<select class="albref" data-name="' + fd.name + '" data-cur="' + esc(v) + '"><option value="">— 연동 안 함 —</option></select></label>';
    }
    if (fd.type === "venue" && fd.venueType === "conference" && curPubTarget === "conference_domestic") return kvenueHtml(fd, row);
    if (fd.type === "venue") {
      return '<label class="am-field">' + lab +
        '<input type="text" class="ve-input" data-name="' + fd.name + '" value="' + esc(v) + '">' +
        '<div class="ve-box" data-vtype="' + esc(fd.venueType || "journal") + '">' +
          '<div class="ve-list"><span class="muted" style="font-size:.82rem">불러오는 중…</span></div>' +
          '<button type="button" class="adm-btn ve-save" title="현재 입력값을 목록에 저장(공유)">⭐ 저장</button>' +
        '</div></label>';
    }
    if (fd.type === "authors") {
      var initA = row ? (row[fd.name] || "") : "";
      var chips = parseAuthors(initA);
      return '<label class="am-field">' + lab +
        '<input type="hidden" data-name="' + fd.name + '" value="' + esc(initA) + '">' +
        '<div class="au-box">' +
          '<div class="au-chips">' + chips.map(function (c) { return auChip(c); }).join("") + '</div>' +
          '<div class="au-group"><span class="au-glabel">구성원</span><span class="au-roster"><span class="muted" style="font-size:.82rem">불러오는 중…</span></span></div>' +
          '<div class="au-group"><span class="au-glabel">⭐ 즐겨찾기</span><span class="au-favs"></span></div>' +
          '<div class="au-group"><span class="au-glabel">외부 저자</span><div class="au-ext">' +
            '<input type="text" class="au-en" list="auDirList" autocomplete="off" placeholder="영문 풀네임 (예: Kawon Han)">' +
            '<input type="text" class="au-kn" placeholder="한글 이름 (선택, 예: 한가원)">' +
            '<input type="text" class="au-ab" readonly tabindex="-1" placeholder="약어 (자동)" title="영문 풀네임에서 자동 생성 (K. Han 형식)">' +
            '<button type="button" class="adm-btn au-addbtn">+ 추가</button>' +
            '<button type="button" class="adm-btn au-favbtn" title="풀네임과 함께 즐겨찾기에 저장(공유)하고 저자에 추가">⭐ 저장</button>' +
            '<datalist id="auDirList"></datalist>' +
          '</div></div>' +
          '<div class="au-hint muted">영문 풀네임을 넣으면 약어가 항상 K. Han 형식(이름 첫 글자. 성)으로 만들어집니다. 졸업생·저장된 공저자는 자동완성됩니다. ' +
            '국제 논문엔 약어, 국내 논문엔 한글 이름, 자동 뉴스엔 풀네임으로 들어갑니다.</div>' +
          '<div class="au-preview muted"></div>' +
        '</div></label>';
    }
    if (fd.type === "famref") {   // 특허 family: 국내·국제 특허 출원번호 자동완성
      return '<label class="am-field">' + lab + '<input type="text" data-name="' + fd.name + '" value="' + esc(v) + '" list="famList" autocomplete="off" placeholder="예: 10-2016-0082505 (비우면 관련 출원 없음)">' +
        '<datalist id="famList"></datalist></label>';
    }
    return '<label class="am-field">' + lab + '<input type="text" data-name="' + fd.name + '" value="' + esc(v) + '"></label>';
  }

  function formVal(name) {
    var el = document.querySelector('#admForm [data-name="' + name + '"]:not([type=file])');
    return el ? el.value.trim() : "";
  }

  // 앨범 날짜 결정: 입력값이 있으면 사용(날짜만이면 현재 시각을 붙여 고유성 확보), 없으면 편집중 값/지금
  function albumStamp() {
    var d = formVal("date");
    if (!d) return editingId || nowStamp();
    d = d.replace("T", " ").trim();
    return /^\d{4}-\d{2}-\d{2}[ ]\d{2}:\d{2}/.test(d) ? d : (d.slice(0, 10) + " " + nowStamp().slice(11));
  }

  function isVid(p) { return /\.(mp4|webm|mov|m4v)$/i.test(p || ""); }

  /* ---------- 저자 위젯(Publications) ---------- */
  // 저자 약어 — 구성원·외부 저자 공통으로 항상 "이름 첫 글자. 성" (K. Han 형식)
  // "Seunghun Lee" → "S. Lee", "Kyung-Ho Lee" → "K. Lee", "Robert W. Heath Jr." → "R. Heath", "Han, Kawon" → "K. Han", "K.Han" → "K. Han"
  function abbrevName(full) {
    var s = (full || "").replace(/\./g, ". ").replace(/\s+/g, " ").trim().replace(/,?\s+(Jr|Sr)\.?$|\s+(II|III|IV)$/i, "");
    var m = s.match(/^([^,]+),\s*(.+)$/); if (m) s = m[2] + " " + m[1]; // "성, 이름"
    var t = s.split(" ");
    if (t.length < 2) return s;
    return t[0].charAt(0).toUpperCase() + ". " + t[t.length - 1];
  }
  function looksAbbrev(s) { return /^[A-Za-z]\s*\./.test((s || "").trim()); } // "J. Kim", "K.Han" 처럼 약어로 입력한 경우
  function parseAuthors(str) { // 기존 저자 문자열 → 개별 저자 배열
    if (!str) return [];
    var parts = String(str).split(/\s*,\s*/).map(function (s) { return s.replace(/^and\s+/i, "").trim(); }).filter(Boolean);
    var out = [];
    parts.forEach(function (s) { if (/\s+and\s+/i.test(s)) out.push.apply(out, s.split(/\s+and\s+/i)); else out.push(s); });
    return out.map(function (s) { return s.trim(); }).filter(function (s) { return s && s.toLowerCase() !== "and"; });
  }
  function oxfordJoin(a) { // ["A","B","C"] → "A, B, and C"
    a = a.filter(Boolean);
    if (a.length <= 1) return a[0] || "";
    if (a.length === 2) return a[0] + " and " + a[1];
    return a.slice(0, -1).join(", ") + ", and " + a[a.length - 1];
  }
  function isIntlPub() { return /international/i.test(curPubTarget || ""); }
  // 저자 표기 양식: 국제 = 약어(K. Han), 국내 = 한글 이름(없으면 영문 풀네임)
  function authorLabel(p, intl) { return intl ? (p.abbr || abbrevName(p.en) || p.ko || "") : (p.ko || p.en || p.abbr || ""); }
  // 한글 이름이 섞이면(예: 해외 특허 발명자) 'A and B' 가 아니라 쉼표로만 이음
  function joinAuthors(names, intl) {
    var ko = names.some(function (n) { return /[가-힣]/.test(n || ""); });
    return intl && !ko ? oxfordJoin(names) : names.filter(Boolean).join(", ");
  }
  // 칩은 표기(data-nm)와 함께 그 사람의 풀네임(data-en/data-ko)을 들고 있음 → 자동 뉴스에서 약어가 같은 사람도 구분
  function auChip(name, en, ko) {
    return '<span class="au-chip" data-nm="' + esc(name) + '"' + (en ? ' data-en="' + esc(en) + '"' : "") + (ko ? ' data-ko="' + esc(ko) + '"' : "") +
      ((en || ko) ? ' title="' + esc([en, ko].filter(Boolean).join(" · ")) + '"' : "") + '>' +
      '<button type="button" class="au-mv au-l" title="앞으로">◀</button>' +
      '<span class="au-nm">' + esc(name) + '</span>' +
      '<button type="button" class="au-mv au-r" title="뒤로">▶</button>' +
      '<button type="button" class="au-del" title="삭제">✕</button></span>';
  }
  function auPickBtn(p, intl, fav) { // p = { abbr, en, ko }
    var need = fav && !p.en; // 풀네임 미입력 즐겨찾기 → ✎ 로 보완
    var d = ' data-ab="' + esc(p.abbr || "") + '" data-en="' + esc(p.en || "") + '" data-ko="' + esc(p.ko || "") + '"';
    var sub = intl ? p.ko : "";
    return '<span class="au-pickwrap"><button type="button" class="au-pick' + (need ? " au-need" : "") + '"' + d +
      (need ? ' title="풀네임 미입력 — ✎로 입력하면 뉴스에 풀네임으로 표시됩니다"' : "") + '>' + esc(authorLabel(p, intl)) +
      (sub ? ' <span class="au-ko">' + esc(sub) + '</span>' : '') + '</button>' +
      (need ? '<button type="button" class="au-favedit"' + d + ' title="풀네임 입력">✎</button>' : "") +
      (fav ? '<button type="button" class="au-favdel"' + d + ' title="즐겨찾기 삭제">✕</button>' : '') + '</span>';
  }
  // 즐겨찾기(외부 공저자) 저장·삭제 → data/author_favorites.csv 커밋(공유)
  // 열: name(약어) · name_english · name_korean. 같은 영문 풀네임이면 갱신, 풀네임이 비어 있던 같은 약어(p.from) 항목은 채워 넣음
  var FAV_COLS = ["name", "name_english", "name_korean"];
  function commitFav(action, p) {
    return commitCsv("data/author_favorites.csv", (action === "add" ? "Save" : "Remove") + " co-author: " + (p.en || p.abbr), function (rows) {
      var ix = colIndex(rows);
      FAV_COLS.forEach(function (c) { // 예전 형식(name,label) 파일이면 열 추가
        if (ix[c] != null) return;
        ix[c] = rows[0].length;
        rows.forEach(function (r, i) { while (r.length < ix[c]) r.push(""); r[ix[c]] = i ? "" : c; });
      });
      function cell(r, c) { return (r[ix[c]] || "").trim(); }
      var found = -1;
      for (var i = 1; i < rows.length; i++) {
        var en = cell(rows[i], "name_english"), legacy = !en && cell(rows[i], "name") === (p.from || p.abbr);
        if (p.en ? (en === p.en || legacy) : legacy) { found = i; break; }
      }
      if (action === "add") {
        var cells = found >= 0 ? rows[found] : new Array(rows[0].length).fill("");
        cells[ix.name] = p.abbr; cells[ix.name_english] = p.en || ""; cells[ix.name_korean] = p.ko || "";
        if (found < 0) rows.splice(1, 0, cells);
      } else if (found >= 0) rows.splice(found, 1);
    }, FAV_COLS);
  }
  // 저자 디렉터리: 교수·현재 구성원 / 졸업생 / 외부 공저자(즐겨찾기) — 각 { abbr, en, ko }
  var PI = { abbr: "H. Park", en: "Hyuncheol Park", ko: "박현철" };
  function fetchRows(path) {
    return fetch(path + "?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) { return t && P ? P._rowsToObjects(P._parseCSV(t)) : []; }).catch(function () { return []; });
  }
  function loadAuthorDir() {
    function person(r) { var en = (r.name_english || "").trim(); return { abbr: abbrevName(en), en: en, ko: (r.name_korean || "").trim() }; }
    function hasEn(p) { return p.en; }
    return Promise.all([fetchRows("data/people_members.csv"), fetchRows("data/people_alumni.csv"), fetchRows("data/author_favorites.csv")]).then(function (res) {
      return {
        members: [PI].concat(res[0].map(person).filter(hasEn)),
        alumni: res[1].map(person).filter(hasEn),
        ext: res[2].map(function (r) {
          var en = (r.name_english || "").trim();   // 풀네임이 있으면 약어는 항상 풀네임에서 생성
          return { abbr: en ? abbrevName(en) : (r.name || "").trim(), en: en, ko: (r.name_korean || "").trim() };
        }).filter(function (p) { return p.abbr; })
      };
    });
  }
  // 표기(약어·한글·영문)로 사람 찾기 — 구성원 → 외부 공저자 → 졸업생 순, 그 단계에서 한 명으로 특정될 때만(겹치면 null)
  function resolveAuthor(dir, label) {
    var key = (label || "").replace(/\s+/g, " ").trim(), ab = key.replace(/\.\s*/g, ". ").trim(); // "J.Kwon" → "J. Kwon"
    var groups = [dir.members, dir.ext, dir.alumni];
    for (var g = 0; g < groups.length; g++) {
      var hit = {};
      groups[g].forEach(function (p) { if (p.abbr === ab || (p.ko && p.ko === key) || (p.en && p.en === key)) hit[p.en || p.abbr] = p; });
      var ks = Object.keys(hit);
      if (ks.length) return ks.length === 1 ? hit[ks[0]] : null;
    }
    return null;
  }
  // 저널/학회 즐겨찾기 → data/venues.csv 커밋(공유)
  function commitVenue(action, type, name) {
    return commitCsv("data/venues.csv", (action === "add" ? "Add" : "Remove") + " venue: " + name, function (rows) {
      var ix = colIndex(rows);
      if (ix.type == null || ix.name == null) { rows[0] = ["type", "name"]; ix = { type: 0, name: 1 }; }
      var found = -1;
      for (var i = 1; i < rows.length; i++) { if ((rows[i][ix.type] || "").trim() === type && (rows[i][ix.name] || "").trim() === name) { found = i; break; } }
      if (action === "add") { if (found < 0) { var cells = new Array(rows[0].length).fill(""); cells[ix.type] = type; cells[ix.name] = name; rows.splice(1, 0, cells); } }
      else if (found >= 0) rows.splice(found, 1);
    }, ["type", "name"]);
  }
  function setupVenues(box) {
    var input = box.parentNode.querySelector(".ve-input");
    var vtype = box.getAttribute("data-vtype");
    var listEl = box.querySelector(".ve-list");
    var vens = [];
    function yearNow() { var d = document.querySelector('#admForm [data-name="date"]'); return (d && /^\d{4}/.test(d.value)) ? d.value.slice(0, 4) : String(new Date().getFullYear()); }
    function inject(name) { return (vtype === "conference" && /\)\s*$/.test(name)) ? name.replace(/\)\s*$/, " " + yearNow() + ")") : name; }
    function stripYear(name) { return vtype === "conference" ? name.replace(/(\([^)]*?)\s*\b(19|20)\d{2}\b/, "$1").replace(/\s+\)/, ")") : name; }
    function render() {
      listEl.innerHTML = vens.length ? vens.map(function (n) {
        return '<span class="ve-wrap"><button type="button" class="ve-pick" data-nm="' + esc(n) + '">' + esc(n) + '</button>' +
          '<button type="button" class="ve-del" data-nm="' + esc(n) + '" title="삭제">✕</button></span>';
      }).join("") : '<span class="muted" style="font-size:.8rem">입력 후 “⭐ 저장”으로 자주 쓰는 ' + (vtype === "conference" ? "학회" : "저널") + '를 등록하세요</span>';
    }
    fetch("data/venues.csv?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      if (t && P) vens = P._rowsToObjects(P._parseCSV(t)).filter(function (r) { return (r.type || "").trim() === vtype; }).map(function (r) { return (r.name || "").trim(); }).filter(Boolean);
      render();
    }).catch(render);
    box.addEventListener("click", function (e) {
      if (!e.target.closest) return;
      var del = e.target.closest(".ve-del"); if (del) { removeVen(del.getAttribute("data-nm")); return; }
      var pick = e.target.closest(".ve-pick"); if (pick) { input.value = inject(pick.getAttribute("data-nm")); input.focus(); return; }
      if (e.target.closest(".ve-save")) { saveVen(); return; }
    });
    function saveVen() {
      var base = stripYear((input.value || "").trim()); if (!base) return;
      if (vens.indexOf(base) >= 0) return;
      if (!token()) { setFormMsg("저장은 GitHub 토큰이 필요합니다.", "err"); return; }
      vens.unshift(base); render();
      commitVenue("add", vtype, base).catch(function (e) { setFormMsg("저장 실패: " + e.message, "err"); });
    }
    function removeVen(n) {
      if (!token()) { setFormMsg("삭제는 GitHub 토큰이 필요합니다.", "err"); return; }
      vens = vens.filter(function (x) { return x !== n; }); render();
      commitVenue("remove", vtype, n).catch(function (e) { setFormMsg("삭제 실패: " + e.message, "err"); });
    }
  }
  /* ---------------- 국내 학술대회 양식 (Conference · Domestic) ----------------
     저장 양식: "학회, 행사명, 개최지, 대한민국, 연도"   예) KICS, 추계종합학술발표회, 경주, 대한민국, 2025
     행사를 고르고 개최지만 넣으면 이 양식으로 자동 작성 (연도 = 날짜 칸). 목록에 없는 학회는 '직접 입력'. */
  var KV_EVENTS = [
    { id: "kics-summer", soc: "KICS", ko: "하계종합학술발표회", en: "KICS Summer Conference" },
    { id: "kics-fall", soc: "KICS", ko: "추계종합학술발표회", en: "KICS Fall Conference" },
    { id: "kics-winter", soc: "KICS", ko: "동계종합학술발표회", en: "KICS Winter Conference" },
    { id: "jcci", soc: "JCCI", ko: "통신정보합동학술대회", en: "JCCI" },
  ];
  var KV_CITIES = ["제주", "경주", "홍천", "여수", "부산", "용평", "평창", "정선", "강릉", "속초", "서울", "대전", "인천", "수원", "대구", "광주"];
  function kvEvent(id) { return KV_EVENTS.filter(function (e) { return e.id === id; })[0] || null; }
  // 문자열 → 행사. '…발표회'(한국통신학회 명칭)이거나 KICS/한국통신학회가 적힌 경우만 KICS 로 판별
  // ('하계종합학술대회'만 있으면 대한전자공학회 행사와 이름이 같아 판별하지 않음 → 직접 입력으로 그대로 유지)
  function kvMatch(s) {
    var h = String(s || "").replace(/\s+/g, "");
    if (/통신정보합동학술대회|JCCI/i.test(h)) return kvEvent("jcci");
    var m = h.match(/(하계|추계|동계)종합학술(발표회|대회)/);
    if (!m || !(m[2] === "발표회" || /KICS|한국통신학회/i.test(h))) return null;
    return kvEvent({ "하계": "kics-summer", "추계": "kics-fall", "동계": "kics-winter" }[m[1]]);
  }
  // 기존 값(booktitle/organization, 옛 데이터는 address 칸에 개최지) → { ev, free, city }
  function kvParse(s, addr) {
    var t = String(s || "").split(/\s*,\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (t.length && /^(19|20)\d{2}\.?$/.test(t[t.length - 1])) t.pop();   // 끝의 연도
    var city = "", ki = t.indexOf("대한민국");
    if (ki >= 0) { if (ki > 0) city = t[ki - 1]; t.splice(Math.max(ki - 1, 0), ki > 0 ? 2 : 1); }
    var ev = kvMatch(t.join(", "));
    if (ev && !city && t.length > 1) {   // "KICS, 추계종합학술발표회, 경주" 처럼 대한민국 없이 끝난 경우
      var last = t[t.length - 1];
      if (!kvMatch(last) && !/^(KICS|JCCI|한국통신학회)$/i.test(last)) city = last;
    }
    if (!city && addr) { var a = String(addr).split(/\s*,\s*/)[0].trim(); if (a && a !== "대한민국") city = a; }
    return { ev: ev ? ev.id : "", free: ev ? "" : t.join(", "), city: city };
  }
  function kvCompose(st, year) {
    var ev = kvEvent(st.ev);
    var head = ev ? ev.soc + ", " + ev.ko : String(st.free || "").trim().replace(/,?\s*(19|20)\d{2}\.?$/, "");
    if (!head) return "";
    var parts = [head];
    if (st.city) parts.push(st.city);                    // 개최지를 모르면 그 자리만 비움
    parts.push("대한민국");
    if (year && head.indexOf(year) < 0) parts.push(year); // "JC-SAT 2008"처럼 이미 연도가 있으면 생략
    return parts.join(", ");
  }
  function kvYear() {
    var d = document.querySelector('#admForm [data-name="date"]');
    return (d && /^\d{4}/.test(d.value)) ? d.value.slice(0, 4) : String(new Date().getFullYear());
  }
  // 자동 뉴스용 이름 — { short: "KICS Fall Conference 2025", ko: "2025년도 한국통신학회 추계종합학술발표회(KICS Fall Conference 2025)" }
  function kvNewsNames(booktitle, date) {
    var ev = kvMatch(booktitle);
    if (!ev) return null;
    var y = (String(booktitle).match(/\b((?:19|20)\d{2})\.?\s*$/) || [])[1] || String(date || "").slice(0, 4);
    var short = ev.en + (y ? " " + y : "");
    return { short: short, ko: (y ? y + "년도 " : "") + (ev.soc === "KICS" ? "한국통신학회 " : "") + ev.ko + "(" + short + ")" };
  }
  // 새 항목은 고른 대로 바로 양식 적용. 기존 항목은 수정 창을 열어도 학회명을 그대로 두고,
  // 행사·개최지를 바꾸거나 '양식으로 바꾸기'를 눌렀을 때만 양식으로 저장 (이미 양식대로인 값은 날짜를 바꾸면 연도만 따라감)
  function kvenueHtml(fd, row) {
    var shown = row ? (row.booktitle || row.organization || row.note || "") : "";   // 사이트에 지금 보이는 학회명
    var st = kvParse(shown, row && row.address);
    var opts = KV_EVENTS.map(function (e) {
      return '<option value="' + e.id + '"' + (st.ev === e.id ? " selected" : "") + ">" + esc(e.soc + " " + e.ko) + "</option>";
    }).join("") + '<option value=""' + (st.ev ? "" : " selected") + ">직접 입력 (목록에 없는 학회)</option>";
    return '<label class="am-field"><span>학술대회 (국내) — 행사를 고르고 개최지만 넣으면 "학회, 행사명, 개최지, 대한민국, 연도" 양식으로 저장 (연도 = 날짜 칸)</span>' +
      '<input type="hidden" data-name="' + fd.name + '" value="' + esc(row ? (row[fd.name] || "") : "") + '">' +
      '<div class="kv-box" data-edit="' + (row ? "1" : "") + '" data-shown="' + esc(shown) + '">' +
        '<select class="kv-ev">' + opts + "</select>" +
        '<input type="text" class="kv-free" placeholder="학회, 행사명 (예: KICS, 부호 및 정보이론 연구회 워크샵)" value="' + esc(st.free) + '">' +
        '<input type="text" class="kv-city" list="kvCityList" placeholder="개최지 (예: 제주)" value="' + esc(st.city) + '">' +
        '<datalist id="kvCityList">' + KV_CITIES.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist>" +
      '</div><div class="kv-preview muted"></div>' +
      '<button type="button" class="adm-btn kv-apply" style="display:none">양식으로 바꾸기</button></label>';
  }
  function setupKVenue(box) {
    var field = box.parentNode, hidden = field.querySelector("input[type=hidden][data-name]");
    var sel = box.querySelector(".kv-ev"), free = box.querySelector(".kv-free"), city = box.querySelector(".kv-city");
    var preview = field.querySelector(".kv-preview"), apply = field.querySelector(".kv-apply");
    var date = document.querySelector('#admForm [data-name="date"]');
    var orig = hidden.value, shown = box.getAttribute("data-shown") || "";
    function composed() { return kvCompose({ ev: sel.value, free: free.value, city: city.value.trim() }, kvYear()); }
    var live = !box.getAttribute("data-edit") || composed() === orig;
    function render() {
      free.style.display = sel.value ? "none" : "";
      var s = composed();
      if (live) {
        hidden.value = s;
        preview.textContent = s ? "저장·표시: " + s : "행사를 고르거나 학회명을 입력하세요";
      } else {
        hidden.value = orig;
        preview.textContent = "지금 값 그대로 저장: " + (shown || "(비어 있음)") +
          (s ? '  ·  행사·개최지를 바꾸거나 아래 버튼을 누르면 → "' + s + '"' : "");
      }
      apply.style.display = live || !s ? "none" : "";
    }
    function touch() { live = true; render(); }
    [sel, free, city].forEach(function (el) { el.addEventListener("input", touch); el.addEventListener("change", touch); });
    apply.addEventListener("click", function (e) { e.preventDefault(); touch(); });
    if (date) date.addEventListener("input", render);
    render();
  }

  // 알림 수신 구성원 체크박스 (체크=받음, 미체크 이름을 exclude 에 저장)
  function setupRecipients(box) {
    var hidden = box.parentNode.querySelector('input[type=hidden][data-name]');
    var excl = (box.getAttribute("data-cur") || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    function sync() {
      var out = [];
      Array.prototype.forEach.call(box.querySelectorAll(".rc-item input:not(:checked)"), function (cb) { out.push(cb.getAttribute("data-nm")); });
      if (hidden) hidden.value = out.join(", ");
    }
    fetch("data/people_members.csv?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      if (!t || !P) { box.innerHTML = '<span class="muted">구성원을 불러오지 못했습니다.</span>'; return; }
      var ms = P._rowsToObjects(P._parseCSV(t)).filter(function (m) { return (m.email || "").trim(); });
      // 맨 위: 교수님(항상 받는 사람 extra_to 이메일로 발송) — 여기서도 on/off
      var profOn = !(excl.indexOf("박현철") >= 0 || excl.indexOf("Hyuncheol Park") >= 0);
      var profHtml = '<label class="rc-item rc-prof"><input type="checkbox" data-nm="박현철"' + (profOn ? " checked" : "") + ">박현철 · 교수</label>";
      box.innerHTML = profHtml + ms.map(function (m) {
        var ko = (m.name_korean || "").trim(), en = (m.name_english || "").trim(), nm = ko || en;
        var on = !(excl.indexOf(ko) >= 0 || excl.indexOf(en) >= 0);
        var lbl = ko ? (en ? ko + " (" + en + ")" : ko) : en;
        return '<label class="rc-item"><input type="checkbox" data-nm="' + esc(nm) + '"' + (on ? " checked" : "") + ">" + esc(lbl) + "</label>";
      }).join("");
      sync();
    }).catch(function () { box.innerHTML = '<span class="muted">불러오기 실패</span>'; });
    box.addEventListener("change", sync);
  }
  function setupAuthors(box) {
    var chipsEl = box.querySelector(".au-chips");
    var hidden = box.parentNode.querySelector('input[type=hidden][data-name]');
    var preview = box.querySelector(".au-preview");
    var inEn = box.querySelector(".au-en"), inKo = box.querySelector(".au-kn"), inAb = box.querySelector(".au-ab");
    var roster = box.querySelector(".au-roster");
    var favsEl = box.querySelector(".au-favs");
    var dlist = box.querySelector("datalist");
    var intl = isIntlPub(), dir = null, favs = [];
    var editFrom = ""; // ✎(즐겨찾기 풀네임 보완) 중인 항목의 기존 약어
    function names() { return Array.prototype.map.call(chipsEl.querySelectorAll(".au-chip"), function (c) { return c.getAttribute("data-nm"); }); }
    function sync() { var s = joinAuthors(names(), intl); if (hidden) hidden.value = s; preview.textContent = s ? ("표시: " + s) : "저자를 추가하세요"; }
    function add(p) { var nm = authorLabel(p, intl).trim(); if (!nm) return; chipsEl.insertAdjacentHTML("beforeend", auChip(nm, p.en, p.ko)); sync(); }
    function pOf(el) { return { abbr: el.getAttribute("data-ab") || "", en: el.getAttribute("data-en") || "", ko: el.getAttribute("data-ko") || "" }; }
    function samePerson(a, b) { var old = b.from || b.abbr; return b.en ? (a.en === b.en || (!a.en && a.abbr === old)) : (!a.en && a.abbr === old); }
    function renderFavs() {
      favsEl.innerHTML = favs.length ? favs.map(function (f) { return auPickBtn(f, intl, true); }).join("")
        : '<span class="muted" style="font-size:.8rem">외부 저자 칸에 입력 후 “⭐ 저장”으로 자주 쓰는 공저자를 등록하세요</span>';
    }
    loadAuthorDir().then(function (d) {
      dir = d;
      var seen = {};
      roster.innerHTML = d.members.filter(function (p) { if (seen[p.en]) return false; seen[p.en] = 1; return true; })
        .map(function (p) { return auPickBtn(p, intl, false); }).join("");
      favs = d.ext.slice(); renderFavs();
      // 영문 풀네임 자동완성: 졸업생 + 저장된 외부 공저자 (현재 구성원은 위 버튼)
      var opts = {};
      d.ext.concat(d.alumni).forEach(function (p) { if (p.en && !opts[p.en]) opts[p.en] = p; });
      dlist.innerHTML = Object.keys(opts).map(function (en) { return '<option value="' + esc(en) + '">' + esc(opts[en].ko) + '</option>'; }).join("");
      // 수정 화면의 기존 칩: 한 명으로 특정되면 풀네임 보강
      Array.prototype.forEach.call(chipsEl.querySelectorAll(".au-chip:not([data-en])"), function (c) {
        var p = resolveAuthor(d, c.getAttribute("data-nm"));
        if (p && p.en) c.setAttribute("data-en", p.en);
        if (p && p.ko) c.setAttribute("data-ko", p.ko);
      });
    }).catch(function () { roster.innerHTML = ""; renderFavs(); });

    // 외부 저자 입력: 영문 풀네임 → 약어 자동(항상 K. Han 형식), 자동완성(졸업생·공저자)을 고르면 한글 이름도 채움
    // 영문 칸에 약어(J. Kim)를 넣으면 풀네임 없이 약어로만 추가
    function extVal() {
      var raw = inEn.value.replace(/\s+/g, " ").trim();
      return { en: looksAbbrev(raw) ? "" : raw, ko: inKo.value.trim(), abbr: raw ? abbrevName(raw) : "", from: editFrom };
    }
    function clearExt() { inEn.value = inKo.value = inAb.value = ""; editFrom = ""; }
    inEn.addEventListener("input", function () {
      var en = inEn.value.replace(/\s+/g, " ").trim();
      var hit = dir ? dir.ext.concat(dir.alumni).filter(function (p) { return p.en === en; })[0] : null;
      if (hit && hit.ko && !inKo.value.trim()) inKo.value = hit.ko;
      inAb.value = en ? abbrevName(en) : "";
    });
    function addExt() {
      var p = extVal();
      if (!p.en && !p.ko && !p.abbr) { inEn.focus(); return; }
      add(p); clearExt(); inEn.focus();
    }
    function saveFav() {
      var p = extVal();
      if (!p.abbr) { setFormMsg("즐겨찾기 저장엔 영문 풀네임(또는 약어)이 필요합니다.", "err"); inEn.focus(); return; }
      if (!token()) { setFormMsg("즐겨찾기 저장은 GitHub 토큰이 필요합니다.", "err"); return; }
      favs = favs.filter(function (f) { return !samePerson(f, p); }); favs.unshift(p); renderFavs();
      if (dir) { dir.ext = dir.ext.filter(function (f) { return !samePerson(f, p); }); dir.ext.unshift(p); }
      if (!editFrom) add(p);
      clearExt();
      commitFav("add", p).catch(function (e) { setFormMsg("즐겨찾기 저장 실패: " + e.message, "err"); });
    }
    function removeFav(p) {
      if (!token()) { setFormMsg("즐겨찾기 삭제는 GitHub 토큰이 필요합니다.", "err"); return; }
      favs = favs.filter(function (f) { return !(f.abbr === p.abbr && f.en === p.en); }); renderFavs();
      commitFav("remove", p).catch(function (e) { setFormMsg("즐겨찾기 삭제 실패: " + e.message, "err"); });
    }

    box.addEventListener("click", function (e) {
      if (!e.target.closest) return;
      var t;
      if ((t = e.target.closest(".au-favdel"))) { removeFav(pOf(t)); return; }
      if ((t = e.target.closest(".au-favedit"))) {
        var q = pOf(t); inEn.value = q.en; inKo.value = q.ko; inAb.value = q.abbr; editFrom = q.abbr; inEn.focus();
        setFormMsg("“" + q.abbr + "”의 영문 풀네임(과 한글 이름)을 입력하고 ⭐ 저장을 누르면 즐겨찾기가 갱신됩니다.", "");
        return;
      }
      if ((t = e.target.closest(".au-pick"))) { add(pOf(t)); return; }
      if (e.target.closest(".au-favbtn")) { saveFav(); return; }
      if (e.target.closest(".au-addbtn")) { addExt(); return; }
      var chip = e.target.closest(".au-chip"); if (!chip) return;
      if (e.target.closest(".au-del")) { chip.parentNode.removeChild(chip); sync(); }
      else if (e.target.closest(".au-l") && chip.previousElementSibling) { chipsEl.insertBefore(chip, chip.previousElementSibling); sync(); }
      else if (e.target.closest(".au-r") && chip.nextElementSibling) { chipsEl.insertBefore(chip.nextElementSibling, chip); sync(); }
    });
    [inEn, inKo, inAb].forEach(function (el) {
      el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (editFrom) saveFav(); else addExt(); } });
    });
    sync();
  }

  // 동영상 첫 프레임 캡처 → jpeg base64 (실패 시 null). url 은 로컬 objectURL 또는 서버 경로.
  function captureFrame(url) {
    return new Promise(function (resolve) {
      var v = document.createElement("video");
      v.muted = true; v.preload = "auto";
      try { v.crossOrigin = "anonymous"; } catch (e) {}
      var done = false, to = setTimeout(function () { finish(null); }, 10000);
      function finish(b64) { if (done) return; done = true; clearTimeout(to); resolve(b64); }
      function grab() {
        try {
          var w = v.videoWidth, h = v.videoHeight;
          if (!w || !h) { finish(null); return; }
          var scale = Math.min(1, MAXW / w);
          var c = document.createElement("canvas");
          c.width = Math.round(w * scale); c.height = Math.round(h * scale);
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          finish(c.toDataURL("image/jpeg", JPEG_Q).split(",")[1]);
        } catch (e) { finish(null); }
      }
      v.addEventListener("loadeddata", function () {
        try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch (e) { grab(); }
      });
      v.addEventListener("seeked", grab);
      v.addEventListener("error", function () { finish(null); });
      v.src = url;
    });
  }

  // 캡처 still 을 <영상경로>-thumb.jpg 로 업로드 → (앨범 베이스 기준) 상대경로 반환
  function uploadVideoStill(b64, videoRel) {
    var still = videoRel.replace(/\.[^.]+$/, "") + "-thumb.jpg";
    return uploadImage("assets/img/album/" + still, b64, "Album video first-frame thumbnail").then(function () { return still; });
  }

  // 사진 칸(.tp-item)을 끌어서 순서를 바꿈. 놓은 뒤 onDone 호출.
  function sortable(box, onDone) {
    var drag = null;
    box.addEventListener("dragstart", function (e) {
      var it = e.target.closest && e.target.closest(".tp-item"); if (!it) return;
      drag = it; e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", ""); } catch (x) {}
      setTimeout(function () { if (drag) drag.classList.add("tp-drag"); }, 0);   // 끌려가는 그림은 원래 모양으로
    });
    box.addEventListener("dragover", function (e) {
      if (!drag) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move";
      var over = e.target.closest && e.target.closest(".tp-item");
      if (!over || over === drag || over.parentNode !== box) return;
      var r = over.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
      var ref = after ? over.nextSibling : over;
      if (ref !== drag && ref !== drag.nextSibling) box.insertBefore(drag, ref);
    });
    box.addEventListener("drop", function (e) { if (drag) e.preventDefault(); });
    box.addEventListener("dragend", function () {
      if (drag) drag.classList.remove("tp-drag");
      drag = null;
      if (onDone) onDone();
    });
  }

  // 새로 고른 사진·영상: 올리기 전에 작은 그림으로 보여 주고, 끌어서 올릴 순서를 정함
  function newPick(inp) {
    var name = inp.getAttribute("data-name"), field = inp.closest(".am-field") || inp.parentNode;
    var old = field.querySelector(".am-newpick"); if (old) old.parentNode.removeChild(old);
    var files = Array.prototype.slice.call(inp.files || []);
    pendingFiles[name] = files;
    if (!files.length) return;
    var box = document.createElement("div");
    box.className = "am-newpick";
    box.innerHTML = '<span class="am-cur">새로 올릴 ' + files.length + "개 — 끌어서 순서를 바꿀 수 있습니다 (앞에서부터 차례로 올라감)</span>" + '<div class="am-thumbpick tp-new"></div>';
    var strip = box.lastChild;
    files.forEach(function (file) {
      var it = document.createElement("div"), isV = /^video\//.test(file.type || "") || isVid(file.name);
      var canShow = isV || (/^image\//.test(file.type || "") && !/\.(heic|heif)$/i.test(file.name) && !/hei[cf]/i.test(file.type || ""));
      it.className = "tp-item"; it.draggable = true; it._file = file; it.title = file.name;
      var url = canShow ? URL.createObjectURL(file) : "";
      it.innerHTML = (isV ? '<video src="' + esc(url) + '#t=0.1" muted preload="metadata"></video><span class="tp-vid">▶</span>'
        : canShow ? '<img src="' + esc(url) + '" draggable="false" alt="">' : '<span class="tp-name">' + esc(file.name) + "</span>") +
        '<button type="button" class="tp-del" title="올리지 않기">✕</button>';
      strip.appendChild(it);
    });
    function sync() {
      var list = Array.prototype.map.call(strip.querySelectorAll(".tp-item"), function (it) { return it._file; });
      pendingFiles[name] = list;
      if (!list.length) { inp.value = ""; box.parentNode.removeChild(box); }
      else box.firstChild.textContent = "새로 올릴 " + list.length + "개 — 끌어서 순서를 바꿀 수 있습니다 (앞에서부터 차례로 올라감)";
    }
    sortable(strip, sync);
    // 이 칸은 <label> 안이라, 눌러도 파일 선택 창이 다시 뜨지 않게 막음
    box.addEventListener("click", function (e) {
      e.preventDefault();
      var del = e.target.closest && e.target.closest(".tp-del");
      if (del) { var it = del.closest(".tp-item"); it.parentNode.removeChild(it); sync(); }
    });
    field.appendChild(box);
  }

  // 미디어 매니저의 현재 순서(경로 배열) 반환. 위젯 없으면 null.
  function readMediaOrder() {
    var tp = document.querySelector("#admForm .am-thumbpick:not(.tp-new)");
    if (!tp) return null;
    var items = tp.querySelectorAll(".tp-item[data-path]");
    if (!items.length) return null;
    return Array.prototype.map.call(items, function (it) { return it.getAttribute("data-path"); });
  }

  // 앨범 썸네일 해석. 변경 없으면 undefined. (영상 대상이면 첫 프레임 캡처 still)
  // 우선순위: 사용자가 '대표'로 고른 것 > (기존 썸네일이 아직 유효하면 유지) > 첫 이미지
  function resolvePickedThumb(col, imgVals) {
    if (!col.auto || imgVals.__thumbset) return Promise.resolve(undefined); // 새 앨범은 업로드가 지정
    var widget = document.querySelector('#admForm .am-thumbpick:not(.tp-new)');
    if (!widget) return Promise.resolve(undefined);
    var all = (imgVals.image_files || "").split("|").map(function (s) { return s.trim(); }).filter(Boolean);
    var cur = widget.getAttribute("data-curthumb") || "";
    var picked = document.querySelector('#admForm input[name="__thumb"]:checked');
    function stillOf(v) { return v.replace(/\.[^.]+$/, "") + "-thumb.jpg"; }
    function valid(t) { // 현재 썸네일이 최종 목록에서 유효한가
      if (!t) return false;
      if (all.indexOf(t) >= 0) return true;
      // 영상 캡처 still(<video>-thumb.jpg)이고 원본 영상이 목록에 있으면 유효
      return all.some(function (p) { return isVid(p) && stillOf(p) === t; });
    }
    var target = picked ? picked.value : null;
    if (!target) {
      if (valid(cur)) return Promise.resolve(undefined);        // 기존 썸네일 유지
      target = all.filter(function (p) { return !isVid(p); })[0] || all[0]; // 폴백: 첫 이미지/첫 항목
    }
    if (!target) return Promise.resolve(undefined);
    if (!isVid(target)) return Promise.resolve(target === cur ? undefined : target);
    if (cur === stillOf(target)) return Promise.resolve(undefined); // 이미 캡처됨
    return captureFrame("assets/img/album/" + target).then(function (b64) {
      return b64 ? uploadVideoStill(b64, target) : target;
    });
  }

  function openModal() {
    document.getElementById("admModal").setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden";
    submitState("");   // 지난번 저장의 원·체크·붉은 표시를 지우고 시작
    emit("adm:form", { key: curKey, target: curPubTarget, editingId: editingId });
  }
  function closeModal() { document.getElementById("admModal").setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; emit("adm:close"); }
  // 저장 버튼 변형(motion.js): 저장 중 = 원으로 줄어 돎 → 성공 = 체크 / 실패 = 원래 폭으로 돌아와 붉어지며 흔들림.
  // 저장이 시작되는 곳에서 submitState("busy") 를 부르고, 결과는 setFormMsg 의 ok / err 가 이어받음
  var saving = false;
  function submitState(st) {
    saving = st === "busy";
    if (global.LitMotion && global.LitMotion.submitState) global.LitMotion.submitState(document.getElementById("admSubmit"), st);
  }
  function setFormMsg(t, kind) {
    var m = document.getElementById("admFormMsg"); m.textContent = t || "";
    m.className = "am-msg" + (kind ? " am-" + kind : "");
    if (saving && kind === "ok") submitState("done");
    else if (saving && kind === "err") submitState("fail");   // 입력 확인 단계의 오류(저장 전)는 흔들지 않음
  }

  /* ---------------- 저장 (추가/수정) ---------------- */
  function onSubmit() {
    var col = COLLECTIONS[curKey];
    var fields = fieldsOf(col);
    var reqf = fields.filter(function (f) { return f.required; })[0];
    if (reqf && !formVal(reqf.name)) { setFormMsg(reqf.label + "은(는) 필수입니다.", "err"); return; }
    var pat = col.isPub && isPatentTarget();
    var perr = pat ? patentFormError() : "";
    if (perr) { setFormMsg(perr, "err"); return; }

    setFormMsg("저장 중… (사진이 있으면 업로드 후 커밋)", "");
    submitState("busy");
    // 1) 이미지 업로드 → 경로 결정 (특허: 새 pub_id 계산용 최대값도 함께)
    Promise.all([uploadFormImages(col), pat ? loadPatentRows() : []]).then(function (res) {
      var imgVals = res[0], patRows = res[1];
      var siteMaxId = patRows.reduce(function (m, r) { return Math.max(m, parseInt(r.pub_id, 10) || 0); }, 0);
      // 2) row 객체 구성
      var row = {};
      fields.forEach(function (fd) {
        if (fd.type === "image" || fd.type === "images" || fd.type === "file" || fd.type === "md" || fd.type === "thumbpick") return;
        if (fd.type === "check") {
          var cb = document.querySelector('#admForm input[type=checkbox][data-name="' + fd.name + '"]');
          row[fd.name] = cb && cb.checked ? "Y" : "";
          return;
        }
        row[fd.name] = formVal(fd.name);
      });
      Object.keys(imgVals).forEach(function (k) { row[k] = imgVals[k]; });
      // 출판물 제목은 Title Case 규칙 자동 적용
      if (col.isPub && row.title && global.TitleCase) row.title = global.TitleCase(row.title);

      var msgName = row[col.idCol] || row.title || "item";
      if (col.auto) { // album — 입력 날짜(있으면) 기준
        var stamp = albumStamp();
        row.date = stamp; row.year = stamp.slice(0, 4);
      }
      // 특허: date = 등록일(등록) / 출원일(출원) — 사이트 정렬·연도 묶음 기준. 새 행엔 pub_id 부여
      if (pat) {
        row.__extra = { date: row.reg_no ? row.reg_date : row.app_date };
        // 중복 방지: 같은 출원번호(국내·국제 통틀어) 또는 같은 나라의 같은 등록번호가 이미 있으면 저장하지 않음
        var myCc = curPubTarget === "patent_domestic" ? "KR" : (row.country || "");
        var others = patRows.filter(function (r) { return r.pub_id !== editingId; });
        var dup = (row.app_no && others.filter(function (r) { return famKey(r.app_no) === famKey(row.app_no); })[0]) ||
          (row.reg_no && others.filter(function (r) {
            return famKey(r.reg_no) === famKey(row.reg_no) && ((r.country || "KR").trim() || "KR") === myCc;
          })[0]);
        if (dup) throw new Error("이미 같은 " + (row.app_no && famKey(dup.app_no) === famKey(row.app_no) ? "출원번호" : "등록번호") +
          "의 특허가 있습니다: 「" + (dup.title || "") + "」 (" + ((dup.country || "").trim() ? "International" : "Domestic") +
          ", pub_id " + dup.pub_id + "). 중복으로 넣지 않도록 확인해 주세요.");
        // 관련 기준 출원번호는 실제로 있는 출원번호여야 연결됨 (오타 방지)
        if (row.family) {
          var fk = famKey(row.family);
          if (fk === famKey(row.app_no)) row.family = "";   // 자기 자신 = 기준 특허 → 비움
          else if (!patRows.some(function (r) { return famKey(r.app_no) === fk; }))
            throw new Error("관련 기준 출원번호 '" + row.family + "'를 국내·국제 특허 목록에서 찾지 못했습니다. 목록에서 고르거나 비워 두세요.");
        }
        if (!row.url && row.reg_no) row.url = googlePatentsUrl(curPubTarget === "patent_domestic" ? "KR" : row.country, row.reg_no);
      }

      var headerCols = fields
        .filter(function (fd) { return fd.type !== "images" && fd.type !== "md" && fd.type !== "thumbpick"; })
        .map(function (fd) { return fd.name; })
        .filter(function (n, i, a) { return a.indexOf(n) === i; });
      // 앨범 썸네일 선택(영상이면 첫 프레임 캡처) 반영 후 커밋
      return resolvePickedThumb(col, imgVals).then(function (picked) {
        if (picked !== undefined) row.thumbnail_file = picked;
        return prepNewsImage(col, row);
      }).then(function () {
        return commitCsv(csvPathOf(col), (editingId ? "Update " : "Add ") + col.label + ": " + msgName, function (rows) {
          var ix = colIndex(rows);
          if (editingId) {
            var idi = ix[col.idCol], hit = false;
            for (var i = 1; i < rows.length; i++) {
              if ((rows[i][idi] || "").trim() === editingId) {
                setCells(rows[i], ix, row, col); hit = true; break;
              }
            }
            if (!hit) throw new Error("수정할 항목을 찾지 못했습니다.");
          } else {
            if (pat) {
              var fileMax = 0;
              for (var j = 1; j < rows.length; j++) fileMax = Math.max(fileMax, parseInt(rows[j][ix.pub_id], 10) || 0);
              row.__extra.pub_id = String(Math.max(fileMax, siteMaxId) + 1);
              row.__extra.type = "patent";
            }
            var cells = new Array((rows[0] || []).length).fill("");
            setCells(cells, ix, row, col);
            rows.splice(1, 0, cells); // 맨 위(최신)
          }
        }, headerCols).then(function () {
          if (col.csv === "data/news.csv") noteNewsPending(editingId ? "edit" : "add", editingId ? Object.assign({}, row, { date: editingId }) : row);
          return commitDetailMd(col);
        })
          .then(function () { return maybeCreateNews(col, row); })
          .then(function (madeNews) { return enqueueMailFor(col, row).then(function () { return madeNews; }); });
      });
    }).then(function (madeNews) {
      setFormMsg(madeNews ? "저장 완료! 📰 뉴스도 자동 작성했습니다. 1~2분 후 반영됩니다." : "저장 완료! 1~2분 후 사이트에 반영됩니다.", "ok");
      emit("adm:saved", { key: curKey, target: curPubTarget, editingId: editingId, madeNews: !!madeNews });
      setTimeout(function () { closeModal(); loadList(); }, 900);
    }).catch(function (e) { setFormMsg(e.message, "err"); });
  }

  // row 객체의 값을 cells(배열)에 헤더 위치대로 기록 (정의된 필드만; 나머지 보존)
  function setCells(cells, ix, row, col) {
    fieldsOf(col).forEach(function (fd) {
      var name = fd.type === "images" ? null : fd.name;
      if (name && ix[name] != null) cells[ix[name]] = row[name] || "";
    });
    // 폼에 없는 자동 칸 (특허: date · 새 행의 pub_id · type)
    if (row.__extra) Object.keys(row.__extra).forEach(function (k) {
      if (ix[k] != null) cells[ix[k]] = row.__extra[k] || "";
    });
    // album: image_files / thumbnail_file
    if (row.image_files != null && ix.image_files != null) cells[ix.image_files] = row.image_files;
    if (row.thumbnail_file != null && ix.thumbnail_file != null) cells[ix.thumbnail_file] = row.thumbnail_file;
    if (col.auto) {
      if (ix.date != null) cells[ix.date] = row.date;
      if (ix.year != null) cells[ix.year] = row.year;
    }
  }

  // 본문(md) 커밋: 본문_ko → data/<slug>_ko.md, 본문_en → data/<slug>.md (프로젝트 상세, Faculty 프로필 등)
  function commitDetailMd(col) {
    var mds = col.fields.filter(function (fd) { return fd.type === "md"; });
    var slugVal = formVal("slug");
    if (!mds.length || !slugVal) return Promise.resolve();
    return mds.reduce(function (chain, fd) {
      return chain.then(function () {
        var ta = document.querySelector('#admForm textarea[data-name="' + fd.name + '"]');
        if (!ta || !ta.value.trim()) return; // 비어 있으면 건너뜀(기존 파일 보존)
        var text = ta.value.replace(/\s+$/, "") + "\n";
        var path = "data/" + slugVal + (fd.mdLang === "en" ? "" : "_ko") + ".md";
        return commitText(path, text, "Update " + col.label + ": " + slugVal + " (" + fd.mdLang + ")");
      });
    }, Promise.resolve());
  }

  // 새 글(논문/뉴스/앨범) 첫 생성 시 발송할 알림 메일 초안 생성 (수정/기타는 null)
  function buildMail(col, row) {
    var site = "https://lit.kaist.ac.kr/";
    if (col.isPub) {
      // 저널/학회만 메일 대상 (특허는 발송 안 함)
      var t = /journal/i.test(curPubTarget) ? "journal" : (/conference/i.test(curPubTarget) ? "conference" : null);
      if (!t) return null;
      var venue = (row.journal || row.booktitle || "").trim();
      var link = (row.doi || "").trim() ? ("https://doi.org/" + row.doi.trim()) : (site + (t === "conference" ? "conferences.html" : "journal.html"));
      var b = "새 논문이 게재되었습니다.\n\n· 제목: " + (row.title || "") + "\n· 저자: " + (row.author || "") +
        "\n· 게재처: " + venue + "\n\n링크: " + link + "\n\n— LIT @ KAIST";
      return { type: t, subject: "[LIT] 새 논문이 게재되었습니다.", body: b };
    }
    if (col.csv === "data/news.csv") {
      var anchor = "n-" + (row.date || "").replace(/[^0-9]/g, "");
      var b2 = "새 소식이 게재되었습니다.\n\n· 제목: " + (row.title || "") +
        ((row.content || "").trim() ? "\n" + row.content.trim() : "") +
        "\n\n링크: " + site + "news.html#" + anchor + "\n\n— LIT @ KAIST";
      return { type: "news", subject: "[LIT] 새 소식이 게재되었습니다.", body: b2 };
    }
    if (col.auto && col.csv === "data/album.csv") {
      var b3 = "새 이미지가 업로드되었습니다.\n\n· 앨범: " + (row.title || "") +
        "\n\n링크: " + site + "album.html?a=" + encodeURIComponent((row.date || "").trim()) + "\n\n— LIT @ KAIST";
      return { type: "album", subject: "[LIT] 새 이미지가 업로드되었습니다.", body: b3 };
    }
    return null;
  }
  function enqueueMail(type, subject, body) {
    var stamp = nowStamp();
    return commitCsv("data/mail_queue.csv", "Queue mail: " + subject, function (rows) {
      var ix = colIndex(rows);
      if (ix.stamp == null) { rows[0] = ["stamp", "type", "subject", "body"]; ix = { stamp: 0, type: 1, subject: 2, body: 3 }; }
      var cells = new Array(rows[0].length).fill("");
      cells[ix.stamp] = stamp;
      if (ix.type != null) cells[ix.type] = type;
      if (ix.subject != null) cells[ix.subject] = subject;
      if (ix.body != null) cells[ix.body] = body;
      rows.splice(1, 0, cells);
    }, ["stamp", "type", "subject", "body"]);
  }
  // 첫 생성일 때만 큐에 1건 적재 (수정 X; 논문+자동뉴스도 1건만; 설정에서 그 유형이 켜진 경우만)
  function enqueueMailFor(col, row) {
    if (editingId) return Promise.resolve();
    var m = buildMail(col, row);
    if (!m) return Promise.resolve();
    var yes = function (v) { return /^(y|yes|1|true|on|예|✓)$/i.test((v || "").trim()); };
    return fetch("data/mail_config.csv?z=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        if (t && P) {
          var c = (P._rowsToObjects(P._parseCSV(t))[0]) || {};
          if (!(yes(c.enabled) && yes(c["send_" + m.type]))) return null; // 이 유형 발송 꺼짐
        }
        return "go";
      })
      .catch(function () { return "go"; })       // 설정 못 읽으면 일단 진행(워크플로가 재확인)
      .then(function (go) { if (go) return enqueueMail(m.type, m.subject, m.body); })
      .catch(function () {});                     // 큐 적재 실패는 저장을 막지 않음
  }

  // News: 관련 앨범 연동 + 이미지 미업로드 → 앨범 대표사진을 뉴스 이미지로 사용
  function prepNewsImage(col, row) {
    if (col.csv !== "data/news.csv") return Promise.resolve();
    var album = (row.album || "").trim();
    if (!album || (row.image || "").trim()) return Promise.resolve();
    return fetch("data/album.csv?z=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      if (!t || !P) return;
      var a = P._rowsToObjects(P._parseCSV(t)).filter(function (x) { return (x.date || "").trim() === album; })[0];
      if (a) { var th = (a.thumbnail_file || "").trim() || ((a.image_files || "").split("|")[0] || "").trim(); if (th) row.image = "assets/img/album/" + th; }
    }).catch(function () {});
  }

  // 새 논문 저장 시 → data/news.csv 에 "게재" 뉴스 자동 작성
  // 한국어 칸 = 한국어 문장. 영어 논문은 "제목 by 저자(영문 풀네임)"를 영어 칸과 똑같이 두고 나머지만 한국어,
  //             한글 논문은 "제목" 논문(저자 한글 이름) 형식 / 영어 칸 = 영어 제목·본문(저자 영문 풀네임)
  // 저자는 위젯에서 고른 사람(칩)의 풀네임을 우선 사용 → 약어가 같은 사람(H. Kim 등)도 정확히 구분
  function maybeCreateNews(col, row) {
    if (editingId || !col.isPub) return Promise.resolve();  // 새 논문만
    var cb = document.querySelector('#admForm input[type=checkbox][data-name="__makenews"]');
    if (!(cb && cb.checked)) return Promise.resolve();
    var venue = (row.journal || row.booktitle || "").trim();
    var title = (row.title || "").trim();
    if (!title || !venue) return Promise.resolve();
    var picked = Array.prototype.map.call(document.querySelectorAll("#admForm .au-chip"), function (c) {
      return { label: c.getAttribute("data-nm") || "", en: c.getAttribute("data-en") || "", ko: c.getAttribute("data-ko") || "" };
    });
    if (!picked.length) picked = parseAuthors(row.author).map(function (a) { return { label: a, en: "", ko: "" }; });
    return loadAuthorDir().then(function (dir) {
      // 직접 입력한 약어/이름은 한 명으로 특정될 때만 풀네임으로 (겹치면 입력한 그대로)
      picked.forEach(function (a) { if (a.en || a.ko) return; var p = resolveAuthor(dir, a.label); if (p) { a.en = p.en; a.ko = p.ko; } });
      var authorsEn = oxfordJoin(picked.map(function (a) { return a.en || a.label; }));
      var authorsKo = picked.map(function (a) { return a.ko || a.en || a.label; }).filter(Boolean).join(", ");
      var stamp = (row.date && /^\d{4}-\d{2}-\d{2}/.test(row.date)) ? row.date : nowStamp();
      var nd = /\d{2}:\d{2}/.test(stamp) ? stamp : (stamp.slice(0, 10) + " " + nowStamp().slice(11));
      // 제목엔 짧은 이름 사용: 학회 "…(ICC 2026)" → "ICC 2026", 저널은 전체명
      // 국내 학회(KICS·JCCI)는 정해진 이름: 제목 "KICS Fall Conference 2025", 본문 "2025년도 한국통신학회 추계종합학술발표회(KICS Fall Conference 2025)"
      var dom = curPubTarget === "conference_domestic" ? kvNewsNames(row.booktitle, row.date) : null;
      var vm = venue.match(/\(([^)]+)\)\s*$/), short = dom ? dom.short : (vm ? vm[1].trim() : venue);
      var byEn = '"' + title + (authorsEn ? " by " + authorsEn : "") + '"';
      var koPaper = /[가-힣]/.test(title)
        ? '"' + title + '" 논문' + (authorsKo ? "(" + authorsKo + ")" : "") + "이"
        : byEn + " 논문이";
      var nr = { date: nd, year: nd.slice(0, 4), forum: "Board",
        title: short + " 논문이 게재되었습니다!",
        title_en: short + " paper is accepted!",
        content: koPaper + " " + (dom ? dom.ko : venue) + "에 게재되었습니다. 축하드립니다!",
        content_en: "One paper " + byEn + " has been accepted to " + (dom ? dom.short : venue) + "! Congratulations!",
        links: "", status: "publish" };
      return commitCsv("data/news.csv", "Auto news for accepted paper: " + title.slice(0, 60), function (rows) {
        var ix = colIndex(rows);
        var cells = new Array((rows[0] || []).length).fill("");
        Object.keys(nr).forEach(function (k) { if (ix[k] != null) cells[ix[k]] = nr[k]; });
        rows.splice(1, 0, cells);
      }).then(function (x) { noteNewsPending("add", nr); return x; });
    });
  }

  // 폼의 이미지 필드들을 업로드하고 경로 값 반환
  function uploadFormImages(col) {
    var jobs = [];
    var result = {};
    col.fields.forEach(function (fd) {
      var files = pendingFiles[fd.name];
      if (fd.type === "image") {
        if (files && files[0]) {
          var base = fd.dir
            ? fd.dir().replace(/\/$/, "") + "/" + (fd.filename ? fd.filename(files[0]) : safeName(files[0].name))
            : col.imgDir + slug(formVal("name_english") || formVal("title") || "photo") + ".jpg";
          jobs.push(fileToB64(files[0], true).then(function (b64) {
            return uploadImage(base, b64, "Upload image: " + base).then(function () { result[fd.name] = base; });
          }));
        } else {
          var keep = document.querySelector('#admForm input[type=hidden][data-name="' + fd.name + '"]');
          result[fd.name] = keep ? keep.value : "";
        }
      } else if (fd.type === "images") {
        // 위젯에 남은 기존 미디어(삭제·순서 반영). 새 앨범엔 위젯이 없어 [].
        var existing = readMediaOrder() || [];
        if (files && files.length) {
          var stamp = albumStamp();   // 입력 날짜 기준 폴더(연/월)
          var ym = stamp.slice(0, 4) + "/" + stamp.slice(5, 7);
          var paths = [];
          var chain = Promise.resolve();
          Array.prototype.forEach.call(files, function (file, i) {
            chain = chain.then(function () {
              var isVidF = /\.(mp4|webm|mov|m4v)$/i.test(file.name) || /^video\//.test(file.type || "");
              var ext = isVidF ? ((file.name.match(/\.[a-z0-9]+$/i) || [".mp4"])[0].toLowerCase()) : ".jpg";
              var p = "assets/img/album/" + ym + "/" + slug(formVal("title")) + "-" +
                Math.round(performance.now()) + "-" + (i + 1) + ext;
              return fileToB64(file, !isVidF).then(function (b64) {  // 영상은 리사이즈 없이 원본
                return uploadImage(p, b64, "Upload album media").then(function () { paths.push(p.replace("assets/img/album/", "")); });
              });
            });
          });
          jobs.push(chain.then(function () {
            result.image_files = existing.concat(paths).join("|");   // 기존 유지 + 추가
            if (existing.length) return;                             // 편집: 썸네일은 picker/유지 로직이 처리
            // 새 앨범: 기본 썸네일(이미지 우선, 전부 영상이면 첫 프레임 캡처)
            var firstImg = paths.filter(function (p) { return !isVid(p); })[0];
            if (firstImg) { result.thumbnail_file = firstImg; result.__thumbset = true; return; }
            if (paths[0] && files[0]) {
              return captureFrame(URL.createObjectURL(files[0])).then(function (b64) {
                result.thumbnail_file = b64 ? null : paths[0]; result.__thumbset = true;
                if (b64) return uploadVideoStill(b64, paths[0]).then(function (s) { result.thumbnail_file = s; });
              });
            }
            result.thumbnail_file = paths[0] || ""; result.__thumbset = true;
          }));
        } else if (existing.length) {
          // 새 업로드 없음 → 위젯의 현재 순서/삭제만 반영
          result.image_files = existing.join("|");
        }
      } else if (fd.type === "file") {
        if (files && files[0]) {
          var f0 = files[0];
          var dir = (fd.dir ? fd.dir() : "assets/files").replace(/\/$/, "");
          var fn = fd.filename ? fd.filename(f0) : safeName(f0.name);
          var fpath = dir + "/" + fn;
          jobs.push(fileToB64(f0, false).then(function (b64) {
            return uploadImage(fpath, b64, "Upload file: " + fpath).then(function () { result[fd.name] = fpath; });
          }));
        } else {
          var keepF = document.querySelector('#admForm input[type=hidden][data-name="' + fd.name + '"]');
          result[fd.name] = keepF ? keepF.value : "";
        }
      }
    });
    return Promise.all(jobs).then(function () { return result; });
  }

  /* ---------------- 특허: 입력 확인 · 새 pub_id · 등록 처리(출원 → 등록) ---------------- */
  function okPatDate(d) { return !d || /^\d{4}(-\d{2}-\d{2})?$/.test(d); }
  function patentFormError() {
    var app = formVal("app_no"), ad = formVal("app_date"), reg = formVal("reg_no"), rd = formVal("reg_date");
    if (!app && !reg) return "출원번호 또는 등록번호 중 하나는 입력하세요.";
    if (!okPatDate(ad) || !okPatDate(rd)) return "날짜는 YYYY-MM-DD 형식으로 입력하세요.";
    if (reg && !rd) return "등록일을 입력하세요. (사이트에서 등록연도별로 묶입니다)";
    if (!reg && rd) return "등록일만 있고 등록번호가 없습니다.";
    if (!reg && !ad) return "출원일을 입력하세요. (사이트에서 출원연도별로 묶입니다)";
    return "";
  }
  // 국내·국제 특허 CSV 전체 (새 pub_id 계산 · family 확인 · 자동완성용). 못 읽은 파일은 빈 목록
  function loadPatentRows() {
    return Promise.all(["patent_domestic", "patent_international"].map(function (k) {
      return fetch("data/" + k + ".csv?z=" + Date.now(), { cache: "no-store" })
        .then(function (r) { return r.ok ? r.text() : ""; })
        .then(function (t) { return t ? P._rowsToObjects(P._parseCSV(t)) : []; })
        .catch(function () { return []; });
    })).then(function (a) { return a[0].concat(a[1]); });
  }
  function famKey(s) { return String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); }
  // 등록번호 → Google Patents 주소 (KR 10-2965358 → KR102965358, US 10,491,286 → US10491286). PCT 는 없음
  function googlePatentsUrl(cc, regNo) {
    cc = String(cc || "KR").trim().toUpperCase();
    var d = String(regNo || "").replace(/-0000$/, "").replace(/\D/g, "");
    if (!d || cc === "PCT") return "";
    return "https://patents.google.com/patent/" + cc + (cc === "KR" ? d : d.replace(/^0+/, ""));
  }
  function openGrant(row) {
    if (!token()) { setMsg("먼저 GitHub 토큰을 저장하세요.", "err"); return; }
    if (!row) return;
    editingId = null; pendingFiles = {};
    document.getElementById("admFormTitle").textContent = "등록 처리 — " + (row.title || "");
    document.getElementById("admForm").innerHTML =
      '<p class="am-note">출원 ' + esc(row.app_no || "-") + (row.app_date ? " (" + esc(row.app_date) + ")" : "") +
        "<br>등록번호·등록일을 넣으면 사이트에서 이 특허가 <b>출원</b> 목록에서 <b>등록</b> 목록(등록연도)으로 옮겨집니다. " +
        "출원번호·출원일은 그대로 함께 표시됩니다.</p>" +
      field("등록번호 (예: 10-2593833 · 10,491,286)", "gr_no", "") +
      field("등록일 (YYYY-MM-DD)", "gr_date", "");
    document.getElementById("admSubmit").onclick = function () { doGrant(row); };
    document.getElementById("admFormMsg").textContent = "";
    openModal();
  }
  function doGrant(row) {
    var no = mv("gr_no"), d = mv("gr_date"), id = (row.pub_id || "").trim();
    if (!no) { setFormMsg("등록번호를 입력하세요.", "err"); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { setFormMsg("등록일을 YYYY-MM-DD 형식으로 입력하세요.", "err"); return; }
    if (!id) { setFormMsg("이 항목에 pub_id 가 없어 찾을 수 없습니다. '수정'에서 등록번호·등록일을 넣어 주세요.", "err"); return; }
    setFormMsg("저장 중…", "");
    submitState("busy");
    commitCsv(csvPathOf(COLLECTIONS[curKey]), "Patent registered: " + (row.title || "").slice(0, 60) + " → " + no, function (rows) {
      var ix = colIndex(rows);
      if (ix.reg_no == null || ix.reg_date == null || ix.pub_id == null) throw new Error("reg_no · reg_date · pub_id 열이 없습니다.");
      for (var i = 1; i < rows.length; i++) {
        if ((rows[i][ix.pub_id] || "").trim() === id) {
          rows[i][ix.reg_no] = no; rows[i][ix.reg_date] = d;
          if (ix.date != null) rows[i][ix.date] = d;
          if (ix.url != null && !(rows[i][ix.url] || "").trim()) {
            var cc = curPubTarget === "patent_domestic" ? "KR" : (ix.country != null ? rows[i][ix.country] : "");
            rows[i][ix.url] = googlePatentsUrl(cc, no);
          }
          return;
        }
      }
      throw new Error("목록에서 항목을 찾지 못했습니다.");
    }).then(function () {
      setFormMsg("등록 처리 완료! 1~2분 후 사이트의 '등록' 목록에 나타납니다.", "ok");
      document.getElementById("admSubmit").onclick = onSubmit;
      setTimeout(function () { closeModal(); loadList(); }, 1000);
    }).catch(function (e) { setFormMsg(e.message, "err"); });
  }

  /* ---------------- 삭제 ---------------- */
  // btn: 누른 "삭제" 버튼 — 그 자리에서 되묻고(제자리 되묻기), 지워지면 그 줄이 접힘 (motion.js)
  function doDelete(id, btn) {
    if (!token()) { setMsg("먼저 GitHub 토큰을 저장하세요.", "err"); return; }
    var col = COLLECTIONS[curKey], drow = findRow(id), M = global.LitMotion;
    function run(ctl) {
      setMsg("삭제 중…", "");
      commitCsv(csvPathOf(col), "Delete " + col.label + ": " + id, function (rows) {
        var idi = colIndex(rows)[col.idCol], hit = false;
        for (var i = 1; i < rows.length; i++) {
          if ((rows[i][idi] || "").trim() === id) { rows.splice(i, 1); hit = true; break; }
        }
        if (!hit) throw new Error("삭제할 항목을 찾지 못했습니다.");
      }).then(function () {
        if (col.csv === "data/news.csv") noteNewsPending("del", { date: id });
        setMsg("삭제 완료! 1~2분 후 반영됩니다.", "ok");
        var rowEl = ctl && ctl.el.closest ? ctl.el.closest(".adm-row") : null;
        if (M && M.collapse && rowEl) M.collapse(rowEl, loadList); else loadList();
      }).catch(function (e) { if (ctl) ctl.restore(); setMsg(e.message, "err"); });
    }
    if (M && M.ask && btn) {
      M.ask(btn, { text: "삭제할까요?", yes: "삭제", no: "취소", onYes: function (v, ctl) { ctl.busy(true); run(ctl); } });
    } else if (global.confirm("삭제할까요?\n\n" + ((drow && col.title && col.title(drow)) || id))) run(null);
  }

  /* ---------------- 다른 CSV로 이동 (예: 현재 과제 → 완료) ---------------- */
  function doMoveTo(row) {
    if (!token()) { setMsg("먼저 GitHub 토큰을 저장하세요.", "err"); return; }
    if (!row) return;
    var col = COLLECTIONS[curKey];
    var mv = col.moveTo;
    var id = (row[col.idCol] || "").trim();
    if (!global.confirm((mv.label || "이동") + " : " + id + " ?\n완료(Past) 목록으로 옮기고 현재 목록에서 제거합니다.")) return;
    setMsg("이동 중…", "");
    var endYear = (row["종료연도"] || "").trim();
    if (!endYear) { var m = (row["종료"] || "").match(/(\d{4})/); endYear = m ? m[1] : ""; }
    // 1) 대상(완료)에 추가
    commitCsv(mv.csv, "Move project to past: " + id, function (rows) {
      var ix = colIndex(rows);
      var cells = new Array((rows[0] || []).length).fill("");
      mv.cols.forEach(function (c) {
        if (ix[c] == null) return;
        cells[ix[c]] = c === "종료연도" ? endYear : (row[c] || "");
      });
      rows.splice(1, 0, cells);
    })
      // 2) 현재에서 제거
      .then(function () {
        return commitCsv(col.csv, "Remove project from current: " + id, function (rows) {
          var idi = colIndex(rows)[col.idCol], hit = false;
          for (var i = 1; i < rows.length; i++) {
            if ((rows[i][idi] || "").trim() === id) { rows.splice(i, 1); hit = true; break; }
          }
          if (!hit) throw new Error("현재 목록에서 항목을 찾지 못했습니다.");
        });
      })
      .then(function () { setMsg("완료(Past)로 이동했습니다! 1~2분 후 반영됩니다.", "ok"); loadList(); })
      .catch(function (e) { setMsg("이동 실패: " + e.message, "err"); });
  }

  /* ---------------- Member → Alumni 이동 ---------------- */
  // 석사 재학생 직함(입학 학기) → 졸업 예정 연월(입학 2년 뒤): "M.S. (2025 Spring)" → "M.S. (2027 February)", Fall → August
  function msGradTitle(t) {
    var m = String(t || "").match(/^\s*M\.S\.\s*\(\s*(\d{4})\s+(Spring|Fall)\s*\)\s*$/i);
    if (!m) return t;
    return "M.S. (" + (+m[1] + 2) + " " + (/^spring$/i.test(m[2]) ? "February" : "August") + ")";
  }
  function openMove(member) {
    if (!token()) { setMsg("먼저 GitHub 토큰을 저장하세요.", "err"); return; }
    if (!member) return;
    editingId = null; pendingFiles = {};
    var title = member["직함"], gradTitle = msGradTitle(title);
    document.getElementById("admFormTitle").textContent = "Alumni로 이동 — " + (member.name_english || "");
    document.getElementById("admForm").innerHTML =
      '<p class="am-note">아래 졸업 정보를 입력하면 members에서 빼고 alumni로 옮깁니다. (사진도 함께 이동)' +
        (gradTitle !== title ? "<br>직함은 입학 학기(" + esc(title) + ")에서 졸업 예정 연월로 자동 변환했습니다. 실제 졸업 시기와 다르면 고쳐 주세요." : "") + "</p>" +
      field("이름 (한국어)", "mv_ko", member.name_korean) +
      field("Name (English)", "mv_en", member.name_english) +
      '<label class="am-field"><span>학위</span><select data-name="mv_deg">' +
        DEGREE_A.map(function (o) { return '<option' + (o === member["학위"] ? " selected" : "") + ">" + o + "</option>"; }).join("") +
      "</select></label>" +
      field("직함 (예: Ph.D. (2026 August) · M.S. (2026 August))", "mv_title", gradTitle) +
      field("현 소속", "mv_pos", "") +
      field("졸업논문 제목", "mv_thesis", "") +
      field("이메일", "mv_email", member.email);
    document.getElementById("admSubmit").onclick = function () { doMove(member); };
    document.getElementById("admFormMsg").textContent = "";
    openModal();
  }
  function field(label, name, v) {
    return '<label class="am-field"><span>' + esc(label) + '</span><input type="text" data-name="' + name + '" value="' + esc(v || "") + '"></label>';
  }
  function mv(name) { var el = document.querySelector('#admForm [data-name="' + name + '"]'); return el ? el.value.trim() : ""; }

  function doMove(member) {
    var en = mv("mv_en");
    if (!en) { setFormMsg("Name (English)는 필수입니다.", "err"); return; }
    setFormMsg("이동 중… (사진 복사 → alumni 추가 → members 삭제)", "");
    submitState("busy");
    var newPhoto = "assets/img/people/alumni/" + slug(en) + ".jpg";
    var oldPhoto = (member.photo_path || "").trim();

    // 1) 사진 복사 (있으면)
    var step = Promise.resolve();
    if (oldPhoto) {
      step = getFile(oldPhoto).then(function (img) {
        if (img && img.content) return uploadImage(newPhoto, img.content.replace(/\s/g, ""), "Move photo to alumni: " + en);
      });
    }
    var aRow = {
      name_korean: mv("mv_ko"), name_english: en, "직함": mv("mv_title"), "학위": mv("mv_deg"),
      "졸업논문": mv("mv_thesis"), email: mv("mv_email"), homepage: member.homepage || "",
      scholar: member.scholar || "", current_position: mv("mv_pos"),
      photo_path: oldPhoto ? newPhoto : "",
    };
    // 2) alumni 추가
    step = step.then(function () {
      return commitCsv("data/people_alumni.csv", "Add alumni (moved): " + en, function (rows) {
        var ix = colIndex(rows);
        var cells = new Array((rows[0] || []).length).fill("");
        Object.keys(aRow).forEach(function (k) { if (ix[k] != null) cells[ix[k]] = aRow[k]; });
        rows.splice(1, 0, cells);
      });
    });
    // 3) members 삭제
    step = step.then(function () {
      return commitCsv("data/people_members.csv", "Remove member (moved to alumni): " + en, function (rows) {
        var idi = colIndex(rows).name_english;
        for (var i = 1; i < rows.length; i++) {
          if ((rows[i][idi] || "").trim() === (member.name_english || "")) { rows.splice(i, 1); break; }
        }
      });
    });
    step.then(function () {
      setFormMsg("이동 완료! 1~2분 후 반영됩니다.", "ok");
      document.getElementById("admSubmit").onclick = onSubmit;
      setTimeout(function () { closeModal(); loadList(); }, 1000);
    }).catch(function (e) { setFormMsg(e.message, "err"); });
  }

  global.Admin = {
    init: init,
    // ↓ 새 관리 화면(admin2.js)용
    collections: COLLECTIONS,
    select: function (key, target) {
      extFilter = null;
      selectTab(key);
      var sel = document.getElementById("admPubTarget");
      if (target && sel && sel.value !== target) { sel.value = target; if (sel.value === target) { curPubTarget = target; syncPubIdCol(COLLECTIONS[key]); loadList(); } }
    },
    openNew: function () { openForm(null); },
    close: closeModal,
    setRowFilter: function (fn) { extFilter = fn || null; renderList(); },
    state: function () { return { key: curKey, target: curPubTarget, editingId: editingId, rows: rowsCache }; },
    token: token, repo: repo, headers: ghHeaders, commitCsv: commitCsv, colIndex: colIndex, verify: verifyAccess
  };
})(window);
