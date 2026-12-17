/* ==========================================================================
   LIT @ KAIST — People 페이지 (Faculty / Members / Alumni 탭)
   - CSV 는 pubs.js 의 파서(Pubs._parseCSV / _rowsToObjects)를 재사용합니다.
   - Faculty / Members: 좌측 사진 + 우측 정보(이름·이메일·링크 버튼) 가로 카드
   - Alumni: 사진 카드 그리드
   - 링크 버튼(Homepage/Scholar/GitHub/CV)은 CSV 해당 칸에 값이 있을 때만 표시됩니다.
   ========================================================================== */
(function (global) {
  var P = global.Pubs;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadCsv(path) {
    return fetch(path, { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error(path + " (HTTP " + r.status + ")");
        return r.text();
      })
      .then(function (t) {
        return P._rowsToObjects(P._parseCSV(t)).filter(function (x) {
          return ((x.name_english || "") + (x.name_korean || "")).trim();
        });
      });
  }

  function loadMd(path) {
    return fetch(path, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(path + " (HTTP " + r.status + ")");
      return r.text();
    });
  }

  /* ---- 아주 작은 마크다운 → HTML 변환기 (faculty.md 형식에 필요한 만큼만) ---- */
  function inlineMd(t) {
    t = esc(t);
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return t;
  }

  function mdToHtml(md) {
    var lines = String(md || "").replace(/\r/g, "").split("\n");
    var out = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }
      var im = line.match(/^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/);
      if (im) { out.push('<img src="' + esc(im[2]) + '" alt="' + esc(im[1]) + '">'); i++; continue; }
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { out.push("<h" + h[1].length + ">" + inlineMd(h[2]) + "</h" + h[1].length + ">"); i++; continue; }
      if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length) {
          if (/^\s*[-*]\s+/.test(lines[i])) {
            items.push("<li>" + inlineMd(lines[i].replace(/^\s*[-*]\s+/, "")) + "</li>");
            i++;
          } else if (/^\s+\S/.test(lines[i]) && items.length) {
            // 들여쓰기된 줄 = 직전 항목의 이어쓰기
            items[items.length - 1] =
              items[items.length - 1].replace(/<\/li>$/, " " + inlineMd(lines[i].trim()) + "</li>");
            i++;
          } else break;
        }
        out.push("<ul>" + items.join("") + "</ul>");
        continue;
      }
      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) &&
             !/^\s*[-*]\s+/.test(lines[i]) && !/^#{1,6}\s/.test(lines[i]) &&
             !/^\s*!\[/.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      out.push("<p>" + inlineMd(para.join(" ")) + "</p>");
    }
    return out.join("\n");
  }

  // faculty.md → { name, photo, alt, metaHtml, aHtml(요약), bHtml(전문) }
  function parseProfile(md) {
    md = String(md || "").replace(/\r/g, "");
    var parts = md.split(/^\s*---\s*$/m);
    var header = parts[0] || "", a = parts[1] || "", b = parts[2] || "";
    // "# A. 구조화 버전 …" / "# B. 원문 버전 …" 같은 버전 라벨 제목 제거 (토글로 대체)
    a = a.replace(/^\s*#\s*[A-Za-z]\.\s.*$/m, "");
    b = b.replace(/^\s*#\s*[A-Za-z]\.\s.*$/m, "");
    var img = header.match(/!\[([^\]]*)\]\(([^)]+)\)/);
    var nameM = header.match(/^#\s+(.+)$/m);
    var name = nameM ? nameM[1].trim() : "";
    var meta = header.replace(/^#\s+.+$/m, "").replace(/!\[[^\]]*\]\([^)]+\)/, "");
    return {
      name: name,
      photo: img ? img[2].trim() : "",
      alt: img ? (img[1] || name) : name,
      metaHtml: mdToHtml(meta),
      aHtml: mdToHtml(a),
      bHtml: mdToHtml(b),
    };
  }

  // 표시할 링크 버튼 (칸에 값이 있는 것만 렌더)
  var LINKS = [
    { key: "homepage", label: "Homepage" },
    { key: "scholar", label: "Scholar" },
    { key: "github", label: "GitHub" },
    { key: "cv", label: "CV" },
  ];

  function linkBtns(p) {
    var html = LINKS.filter(function (l) { return (p[l.key] || "").trim(); })
      .map(function (l) {
        return '<a class="p-btn p-btn-' + l.key + '" href="' + esc(p[l.key].trim()) +
          '" target="_blank" rel="noopener">' + l.label + "</a>";
      }).join("");
    return html;
  }

  function photoTag(p, cls) {
    var src = (p.photo_path || "").trim();
    var alt = esc(p.name_english || p.name_korean || "");
    if (src) {
      return '<img class="' + cls + '" src="' + esc(src) + '" alt="' + alt +
        '" loading="lazy" onerror="this.classList.add(\'p-imgerr\')">';
    }
    return '<div class="' + cls + ' p-noimg" aria-hidden="true"></div>';
  }

  function isCoord(p) {
    return /^(y|yes|1|true|o|예|✓)$/i.test((p["랩장"] || "").trim());
  }
  var COORD_BADGE =
    '<span class="p-coord"><span data-ko="연구실 대표 학생" data-en="Student Representative">연구실 대표 학생</span></span>';

  function nameBlock(p) {
    var en = esc(p.name_english || "");
    var ko = esc(p.name_korean || "");
    return en + (ko ? ' <span class="p-name-ko">' + ko + "</span>" : "");
  }

  // 좌측 사진 + 우측 정보 (Faculty / Members)
  function rowCard(p) {
    var email = (p.email || "").trim();
    var emailHtml = email
      ? '<a class="p-email" href="mailto:' + esc(email) + '">' + esc(email) + "</a>"
      : "";
    var links = linkBtns(p);
    var coord = isCoord(p) ? COORD_BADGE : "";
    return (
      '<article class="person-row reveal">' +
        '<div class="pr-photo">' + photoTag(p, "pr-img") + "</div>" +
        '<div class="pr-info">' +
          '<h3 class="pr-name">' + nameBlock(p) + "</h3>" +
          ((p["직함"] || "").trim() ? '<div class="pr-title">' + esc(p["직함"]) + "</div>" : "") +
          ((p["관심분야"] || "").trim()
            ? '<div class="pr-interest"><span class="pr-interest-label" data-ko="관심 분야" data-en="Research interests">관심 분야</span>' +
              esc(p["관심분야"].trim()) + "</div>"
            : "") +
          (emailHtml ? '<div class="pr-email">' + emailHtml + "</div>" : "") +
          ((coord || links) ? '<div class="pr-links">' + coord + links + "</div>" : "") +
        "</div>" +
      "</article>"
    );
  }

  /* ---------- Members: 상자 없는 3열 (고정 4:3 사진 + 대문자 이름 + 정보) ---------- */
  // 원본 사진은 비율·얼굴 위치가 제각각이고 가장자리에 흰 테두리 효과가 있어서,
  // 고정 틀(가로형 4:3)을 채운 뒤 PM_Z 배 더 키우고 가장자리(가로 11%, 세로 13%)는 보이는 범위에서 뺀다.
  // 그 안에서 얼굴 중심(photo_focus 칸의 "가로,세로", 0~1)이 틀의 가로 가운데·세로 42% 지점에 오도록 맞춘다.
  var PM_BOX = 4 / 3, PM_Z = 1.4, PM_MX = 0.11, PM_MY = 0.13;
  function focusOf(p) {
    var m = /^\s*(\d*\.?\d+)\s*[,\s]\s*(\d*\.?\d+)\s*$/.exec(p.photo_focus || "");
    return m ? [Math.min(1, +m[1]), Math.min(1, +m[2])] : [0.5, 0.42];
  }
  // photo_face 칸: 얼굴 상자 "가로,세로,폭,높이" (왼쪽 위 기준 0~1, 얼굴 인식으로 구한 값)
  function faceOf(p) {
    var m = /^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\s*$/.exec(p.photo_face || "");
    return m && +m[3] > 0 ? [+m[1], +m[2], +m[3], +m[4]] : null;
  }
  // 틀(data-box = 가로/세로 비)에 원본을 맞춘다.
  //  - data-face 가 있으면: 얼굴 폭이 틀 폭의 약 30%가 되도록 확대(원본의 42%보다 좁게는 자르지 않음),
  //    원본 가장자리 8%는 쓰지 않고, 얼굴 중심을 틀의 가로 가운데·세로 42% 지점에 둔다.
  //  - 없으면: 틀을 채운 뒤 PM_Z 배 키우고 data-fx / data-fy(얼굴 중심)를 같은 지점에 둔다.
  function cropPhoto(el) {
    var src = el.getAttribute("data-src"); if (!src) return;
    var box = +el.getAttribute("data-box") || PM_BOX;
    var face = (el.getAttribute("data-face") || "").split(",").map(Number);
    var fx = +el.getAttribute("data-fx"), fy = +el.getAttribute("data-fy");
    var img = new Image();
    img.onload = function () {
      var ar = img.naturalWidth / img.naturalHeight, vx, vy, sx, sy;   // vx, vy: 틀에 보이는 원본의 비율 / sx, sy: 그 시작점
      if (face.length === 4 && face[2] > 0) {
        var mg = 0.08, lim = 1 - 2 * mg;
        vx = face[2] / 0.30; vy = vx * ar / box;
        var k = Math.max(vx / lim, vy / lim, 1); vx /= k; vy /= k;
        if (vx < 0.42) { vy *= 0.42 / vx; vx = 0.42; if (vy > lim) { vx *= lim / vy; vy = lim; } }
        sx = Math.max(mg, Math.min(1 - mg - vx, face[0] + face[2] / 2 - vx / 2));
        sy = Math.max(mg, Math.min(1 - mg - vy, face[1] + face[3] / 2 - vy * 0.42));
      } else {
        if (box < ar) { vy = 1 / PM_Z; vx = (box / ar) / PM_Z; } else { vx = 1 / PM_Z; vy = (ar / box) / PM_Z; }
        var lox = Math.min(PM_MX, (1 - vx) / 2), loy = Math.min(PM_MY, (1 - vy) / 2);
        sx = Math.max(lox, Math.min(1 - vx - lox, fx - vx * 0.5));
        sy = Math.max(loy, Math.min(1 - vy - loy, fy - vy * 0.42));
      }
      el.style.backgroundImage = 'url("' + src.replace(/"/g, "%22") + '")';
      el.style.backgroundSize = (100 / vx).toFixed(1) + "% " + (100 / vy).toFixed(1) + "%";
      el.style.backgroundPosition = (vx >= 1 ? 50 : sx / (1 - vx) * 100).toFixed(1) + "% " + (vy >= 1 ? 50 : sy / (1 - vy) * 100).toFixed(1) + "%";
    };
    img.onerror = function () { el.classList.add("p-noimg"); };
    img.src = src;
  }
  function photoBox(p, box) {
    var src = (p.photo_path || "").trim();
    if (!src) return '<div class="pm-photo p-noimg" aria-hidden="true"></div>';
    var face = faceOf(p), f = focusOf(p);
    return '<div class="pm-photo" role="img" aria-label="' + esc((p.name_english || p.name_korean || "").trim()) +
      '" data-src="' + esc(src) + '"' + (box ? ' data-box="' + box + '"' : "") +
      (face ? ' data-face="' + face.join(",") + '"' : ' data-fx="' + f[0] + '" data-fy="' + f[1] + '"') + "></div>";
  }

  // Members 카드의 링크(CV / Homepage / Scholar / GitHub): 작은 아이콘 + 밑줄 글자. 메일 아래 줄에 놓는다.
  function pmIcon(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  }
  var PM_ICONS = {
    cv: pmIcon('<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="10" r="2.4"/><path d="M7.4 17.6c.8-2.4 2.6-3.4 4.6-3.4s3.8 1 4.6 3.4"/>'),
    homepage: pmIcon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.8 2.6 15.2 0 18M12 3c-2.6 2.8-2.6 15.2 0 18"/>'),
    scholar: pmIcon('<path d="M4 5.5C6.5 4.5 9.5 4.8 12 6.5c2.5-1.7 5.5-2 8-1v12.5c-2.5-1-5.5-.7-8 1-2.5-1.7-5.5-2-8-1z"/><path d="M12 6.500V19"/>'),
    github: pmIcon('<path d="M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5"/>')
  };
  function pmLinks(p) {
    return LINKS.filter(function (l) { return (p[l.key] || "").trim(); })
      .map(function (l) {
        return '<a class="pm-link" href="' + esc(p[l.key].trim()) + '" target="_blank" rel="noopener">' +
          (PM_ICONS[l.key] || "") + "<span>" + l.label + "</span></a>";
      }).join("");
  }

  // 상자 없이: 사진 → 대문자 이름 → 과정 → 메일·링크 → 관심 분야(강조색)
  function panelCard(p) {
    var en = (p.name_english || "").trim(), ko = (p.name_korean || "").trim();
    var email = (p.email || "").trim();
    var emailHtml = email ? '<a class="p-email" href="mailto:' + esc(email) + '">' + esc(email) + "</a>" : "";
    var links = pmLinks(p);
    var title = (p["직함"] || "").trim();
    var interest = (p["관심분야"] || "").trim();
    return (
      '<article class="pm-card reveal">' +
        photoBox(p) +
        '<h3 class="pm-name">' + esc(en || ko) +
          (ko && en ? '<span class="p-name-ko">' + esc(ko) + "</span>" : "") + "</h3>" +
        (title ? '<div class="pm-title">' + esc(title) + "</div>" : "") +
        (isCoord(p) ? COORD_BADGE : "") +
        ((emailHtml || links)
          ? '<div class="pm-links">' + emailHtml + (links ? '<div class="pm-linkrow">' + links + "</div>" : "") + "</div>"
          : "") +
        (interest ? '<div class="pm-int">' + esc(interest) + "</div>" : "") +
      "</article>"
    );
  }

  // Alumni: Members 와 같은 글자 규칙의 작은 카드 (4열, 사진 틀 5:4)
  //   사진 → 대문자 이름 · 한글 → 학위·졸업 → 현 소속(강조색) → 학위논문(기울인 회색) → 메일·링크
  var PA_BOX = 5 / 4;
  function alumniCard(p) {
    var en = (p.name_english || "").trim(), ko = (p.name_korean || "").trim();
    var email = (p.email || "").trim();
    var emailHtml = email ? '<a class="p-email" href="mailto:' + esc(email) + '">' + esc(email) + "</a>" : "";
    var links = pmLinks(p);
    var title = (p["직함"] || "").trim();
    var pos = (p.current_position || "").trim();
    var thesis = (p["졸업논문"] || "").trim();
    return (
      '<article class="pm-card pa-card reveal">' +
        photoBox(p, PA_BOX) +
        '<h3 class="pm-name">' + esc(en || ko) +
          (ko && en ? '<span class="p-name-ko">' + esc(ko) + "</span>" : "") + "</h3>" +
        (title ? '<div class="pm-title">' + esc(title) + "</div>" : "") +
        (pos ? '<div class="pa-pos">' + esc(pos) + "</div>" : "") +
        (thesis ? '<div class="pa-thesis" title="' + esc(thesis) + '">' + esc(thesis) + "</div>" : "") +
        ((emailHtml || links)
          ? '<div class="pm-links">' + emailHtml + (links ? '<div class="pm-linkrow">' + links + "</div>" : "") + "</div>"
          : "") +
      "</article>"
    );
  }

  // 사진 카드 그리드 (Alumni)
  function gridCard(p) {
    var pos = (p.current_position || "").trim();
    var thesis = (p["졸업논문"] || "").trim();
    var links = linkBtns(p);
    var email = (p.email || "").trim();
    // mailto → OS 기본 메일 앱(Windows: Microsoft Mail / Mac: Mail)으로 연결
    var emailBtn = email
      ? '<a class="p-btn p-btn-email" href="mailto:' + esc(email) + '">Email</a>'
      : "";
    return (
      '<article class="person-card reveal">' +
        '<div class="pc-photo">' + photoTag(p, "pc-img") + "</div>" +
        '<h3 class="pc-name">' + nameBlock(p) + "</h3>" +
        ((p["직함"] || "").trim() ? '<div class="pc-title">' + esc(p["직함"]) + "</div>" : "") +
        (pos
          ? '<div class="pc-pos"><span class="pc-label" data-ko="현 소속" data-en="Now">현 소속</span>' +
            esc(pos) + "</div>"
          : "") +
        (thesis
          ? '<div class="pc-thesis"><span class="pc-label" data-ko="학위논문" data-en="Thesis">학위논문</span>' +
            '<span class="pc-thesis-t">' + esc(thesis) + "</span></div>"
          : "") +
        ((emailBtn || links) ? '<div class="pc-links">' + emailBtn + links + "</div>" : "") +
      "</article>"
    );
  }

  // 학위(또는 임의 칸) 기준으로 섹션을 나눠 렌더 (row / grid 둘 다 지원)
  function sectionHtml(ko, en, items, layout) {
    var body = layout === "grid"
      ? '<div class="people-grid">' + items.map(gridCard).join("") + "</div>"
      : '<div class="people-rows">' + items.map(rowCard).join("") + "</div>";
    return (
      '<section class="ppl-section">' +
        '<h2 class="ppl-section-title">' +
          '<span data-ko="' + esc(ko) + '" data-en="' + esc(en) + '">' + esc(ko) + "</span>" +
          ' <span class="ppl-section-count">' + items.length + "</span>" +
        "</h2>" +
        body +
      "</section>"
    );
  }

  // 랩장(연구실 대표 학생)을 그 그룹(박사/석사 등) 안에서 맨 위로
  function coordFirst(a, b) { return (isCoord(b) ? 1 : 0) - (isCoord(a) ? 1 : 0); }

  function renderGrouped(rows, g) {
    var key = g.groupBy;
    var html = "";
    g.order.forEach(function (sec) {
      var items = rows.filter(function (r) { return (r[key] || "").trim() === sec.value; });
      if (items.length) html += sectionHtml(sec.ko, sec.en, items.slice().sort(coordFirst), g.layout);
    });
    // order 에 없는 값들은 "기타"로 모음
    var rest = rows.filter(function (r) {
      return !g.order.some(function (s) { return s.value === (r[key] || "").trim(); });
    });
    if (rest.length) html += sectionHtml("기타", "Others", rest.slice().sort(coordFirst), g.layout);
    return html;
  }

  function init(cfg) {
    var mount = document.getElementById(cfg.mount);
    var tabsEl = document.getElementById(cfg.tabsEl);
    var groups = cfg.groups;
    var store = {};
    var facultyView = "a"; // 'a' = 요약, 'b' = 전문

    mount.innerHTML = '<p class="muted" style="padding:24px 0">불러오는 중…</p>';

    Promise.all(
      groups.map(function (g) {
        if (g.type === "profile") {
          return Promise.all([loadMd(g.md.ko), loadMd(g.md.en)])
            .then(function (r) {
              store[g.key] = { ko: parseProfile(r[0]), en: parseProfile(r[1]) };
            })
            .catch(function (e) { store[g.key] = null; console.error(e); });
        }
        return loadCsv(g.csv)
          .then(function (rows) { store[g.key] = rows; })
          .catch(function (e) { store[g.key] = null; console.error(e); });
      })
    ).then(function () {
      buildTabs();
      var hash = location.hash.replace(/^#/, "");
      var valid = groups.some(function (g) { return g.key === hash; });
      setActive(valid ? hash : cfg.default || groups[0].key, false);
    }).catch(function (e) {
      // 여기서 막히면 "불러오는 중…" 이 그대로 남아 원인을 알 수 없으니 화면에 알립니다.
      console.error(e);
      mount.innerHTML =
        '<div class="error">화면을 표시하지 못했습니다. 브라우저의 쿠키·사이트 데이터 차단 설정을 해제한 뒤 새로고침해 주세요.</div>';
    });

    // 같은 페이지에서 해시(#faculty/#members/#alumni)가 바뀌면 탭 전환
    global.addEventListener("hashchange", function () {
      var h = location.hash.replace(/^#/, "");
      if (groups.some(function (g) { return g.key === h; })) setActive(h, false);
    });

    // 언어 토글 시: 활성 탭이 마크다운 프로필이면 다시 렌더 (md 내용이 언어별로 다름)
    document.addEventListener("lit:lang", function () {
      var active = tabsEl.querySelector(".tab.active");
      if (!active) return;
      var g = groups.filter(function (x) { return x.key === active.getAttribute("data-key"); })[0];
      if (g && g.type === "profile") render(g);
    });

    function buildTabs() {
      tabsEl.innerHTML = "";
      groups.forEach(function (g) {
        var b = document.createElement("button");
        b.className = "tab";
        b.type = "button";
        b.setAttribute("data-key", g.key);
        if (g.type === "profile") {
          b.innerHTML = esc(g.label);
        } else {
          var rows = store[g.key];
          var n = rows ? rows.length : "?";
          b.innerHTML = esc(g.label) + ' <span class="tab-count">' + n + "</span>";
        }
        b.addEventListener("click", function () { setActive(g.key, true); });
        tabsEl.appendChild(b);
      });
    }

    function setActive(key, push) {
      Array.prototype.forEach.call(tabsEl.querySelectorAll(".tab"), function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-key") === key);
      });
      var g = groups.filter(function (x) { return x.key === key; })[0] || groups[0];
      render(g);
      if (push && history.replaceState) history.replaceState(null, "", "#" + key);
    }

    function render(g) {
      if (g.type === "profile") { renderFaculty(g); return; }
      var rows = store[g.key];
      if (rows === null) {
        mount.innerHTML =
          '<div class="error">' + esc(g.label) +
          " 데이터를 불러오지 못했습니다. 로컬에서는 <code>python3 -m http.server</code> 로 열어주세요.</div>";
        return;
      }
      if (g.layout === "panel" || g.layout === "apanel") { renderPanels(g, rows); return; }
      if (g.groupBy && g.order) {
        mount.innerHTML = renderGrouped(rows, g);
      } else if (g.layout === "grid") {
        mount.innerHTML =
          '<div class="people-grid">' + rows.map(gridCard).join("") + "</div>";
      } else {
        mount.innerHTML =
          '<div class="people-rows">' + rows.map(rowCard).join("") + "</div>";
      }
      if (global.LitI18n) global.LitI18n.apply(global.LitI18n.get());
      if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
    }

    // Members · Alumni: 구획 제목 대신 필터(전체 / 박사 / 석사 …) + 상자 없는 카드 격자
    //   layout "panel"  = Members (3열, panelCard) / "apanel" = Alumni (4열, alumniCard)
    var panelFilters = {};
    function renderPanels(g, rows) {
      var key = g.groupBy, order = g.order || [];
      var isAlumni = g.layout === "apanel";
      var cardFn = isAlumni ? alumniCard : panelCard;
      var label = g.filterLabel || { ko: "과정", en: "Course" };
      var cur = panelFilters[g.key] || "all";
      function val(r) { return (r[key] || "").trim(); }
      function known(v) { return order.some(function (s) { return s.value === v; }); }
      // 구획 순서대로. Members 는 그 안에서 대표 학생이 맨 앞, Alumni 는 CSV 순서(최근 졸업 먼저) 그대로.
      var sorted = [];
      order.forEach(function (sec) {
        var part = rows.filter(function (r) { return val(r) === sec.value; });
        sorted = sorted.concat(isAlumni ? part : part.sort(coordFirst));
      });
      var rest = rows.filter(function (r) { return !known(val(r)); });
      if (!isAlumni) rest.sort(coordFirst);
      sorted = sorted.concat(rest);
      var opts = [{ value: "all", ko: "전체", en: "All" }]
        .concat(order.filter(function (sec) { return rows.some(function (r) { return val(r) === sec.value; }); }))
        .concat(rest.length ? [{ value: "__rest", ko: "기타", en: "Others" }] : []);
      if (!opts.some(function (o) { return o.value === cur; })) cur = "all";
      panelFilters[g.key] = cur;
      var list = sorted.filter(function (r) {
        return cur === "all" || (cur === "__rest" ? !known(val(r)) : val(r) === cur);
      });
      mount.innerHTML =
        (opts.length > 2
          ? '<div class="pm-filter" role="group">' +
              '<span class="pm-flabel" data-ko="' + esc(label.ko) + '" data-en="' + esc(label.en) + '">' + esc(label.ko) + "</span>" +
              opts.map(function (o) {
                return '<button type="button" class="pm-chip' + (o.value === cur ? " active" : "") +
                  '" data-val="' + esc(o.value) + '" aria-pressed="' + (o.value === cur) +
                  '" data-ko="' + esc(o.ko) + '" data-en="' + esc(o.en) + '">' + esc(o.ko) + "</button>";
              }).join("") +
              '<span class="pm-count" data-ko="' + list.length + '명" data-en="' + list.length + '">' + list.length + "명</span>" +
            "</div>"
          : "") +
        '<div class="pm-grid' + (isAlumni ? " pa-grid" : "") + '">' + list.map(cardFn).join("") + "</div>";
      Array.prototype.forEach.call(mount.querySelectorAll(".pm-chip"), function (b) {
        b.addEventListener("click", function () { panelFilters[g.key] = b.getAttribute("data-val"); renderPanels(g, rows); });
      });
      Array.prototype.forEach.call(mount.querySelectorAll(".pm-photo[data-src]"), cropPhoto);
      if (global.LitI18n) global.LitI18n.apply(global.LitI18n.get());
      if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
    }

    // Faculty: 큰 사진 + 프로필, 요약/전문 토글 (md 기반)
    function renderFaculty(g) {
      var data = store[g.key];
      if (!data) {
        mount.innerHTML = '<div class="error">교수 정보를 불러오지 못했습니다.</div>';
        return;
      }
      var lang = global.LitI18n ? global.LitI18n.get() : "ko";
      var prof = data[lang] || data.ko || data.en;
      var bodyHtml = facultyView === "b" ? prof.bHtml : prof.aHtml;
      var photo = prof.photo
        ? '<img src="' + esc(prof.photo) + '" alt="' + esc(prof.alt) + '" loading="lazy">'
        : "";
      mount.innerHTML =
        '<div class="faculty-profile reveal">' +
          '<div class="fp-head">' +
            '<div class="fp-photo">' + photo + "</div>" +
            '<div class="fp-meta">' +
              (prof.name ? '<h2 class="fp-name">' + esc(prof.name) + "</h2>" : "") +
              prof.metaHtml +
            "</div>" +
          "</div>" +
          '<div class="fp-toggle" role="tablist">' +
            '<button type="button" class="fp-tab' + (facultyView === "a" ? " active" : "") +
              '" data-view="a" data-ko="요약" data-en="Summary">요약</button>' +
            '<button type="button" class="fp-tab' + (facultyView === "b" ? " active" : "") +
              '" data-view="b" data-ko="전문" data-en="Full">전문</button>' +
          "</div>" +
          '<div class="fp-body">' + bodyHtml + "</div>" +
        "</div>";
      Array.prototype.forEach.call(mount.querySelectorAll(".fp-tab"), function (btn) {
        btn.addEventListener("click", function () {
          facultyView = btn.getAttribute("data-view");
          renderFaculty(g);
        });
      });
      if (global.LitI18n) global.LitI18n.apply(global.LitI18n.get());
      if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
    }
  }

  global.People = { init: init };
})(window);
