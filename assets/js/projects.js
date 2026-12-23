/* ==========================================================================
   LIT @ KAIST — Research Projects (Current / Past 토글)
   - Past    : data/projects_past.csv  → 종료연도별 간결한 목록
   - Current : data/projects_current.csv (…,slug,역할) → 항목 행 → slug 의 상세 md 전문
               (data/<slug>_ko.md / data/<slug>.md, 한/영)
   - 항목(기간 · 제목 · 주관 · 소개) → 상세(경로 · 본문 · 이전/다음) 양식은 Seminar 와 공통 (.entry / .ent-*)
   - 역할 칸(예: 총괄)이 있으면 주관 옆에 표시
   ========================================================================== */
(function (global) {
  var P = global.Pubs;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function lang() { return global.LitI18n ? global.LitI18n.get() : "ko"; }

  /* ---- 작은 마크다운 → HTML 변환기 (제목/굵게/이탤릭/목록/이미지/링크/문단) ---- */
  function inlineMd(t) {
    t = esc(t);
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return t;
  }
  function mdToHtml(md) {
    var lines = String(md || "").replace(/\r/g, "").split("\n");
    var out = [], i = 0;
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
          if (/^\s*[-*]\s+/.test(lines[i])) { items.push("<li>" + inlineMd(lines[i].replace(/^\s*[-*]\s+/, "")) + "</li>"); i++; }
          else if (/^\s+\S/.test(lines[i]) && items.length) {
            items[items.length - 1] = items[items.length - 1].replace(/<\/li>$/, " " + inlineMd(lines[i].trim()) + "</li>"); i++;
          } else break;
        }
        out.push("<ul>" + items.join("") + "</ul>");
        continue;
      }
      // 번호 목록 (1. 2. 3.)
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var nums = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { nums.push("<li>" + inlineMd(lines[i].replace(/^\s*\d+[.)]\s+/, "")) + "</li>"); i++; }
        out.push("<ol>" + nums.join("") + "</ol>");
        continue;
      }
      var para = [];
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+[.)]\s+/.test(lines[i]) &&
             !/^#{1,6}\s/.test(lines[i]) && !/^\s*!\[/.test(lines[i])) { para.push(lines[i]); i++; }
      out.push("<p>" + inlineMd(para.join(" ")) + "</p>");
    }
    // 내용 없이 제목만 있는 구획(예: 비어 있는 '연구원')은 제목도 빼기
    out = out.filter(function (h, k) {
      return !(/^<h[2-6]>/.test(h) && (k === out.length - 1 || /^<h[1-6]>/.test(out[k + 1])));
    });
    return out.join("\n");
  }

  var SOURCES = {
    current: {
      csv: "data/projects_current.csv",
      rows: function (recs) {
        return recs.filter(function (r) { return (r["과제명"] || "").trim(); }).map(function (r) {
          var s = (r["시작"] || "").trim(), e = (r["종료"] || "").trim();
          var intro = lang() === "en" ? ((r["소개_en"] || "").trim() || (r["소개"] || "").trim()) : (r["소개"] || "").trim();
          var title = lang() === "en" ? ((r["과제명_en"] || "").trim() || (r["과제명"] || "").trim()) : (r["과제명"] || "").trim();
          var role = lang() === "en" ? ((r["역할_en"] || "").trim() || (r["역할"] || "").trim()) : (r["역할"] || "").trim();
          return { title: title, agency: (r["지원기관"] || "").trim(), role: role,
                   period: s && e ? s + " – " + e : (e || s || ""), slug: (r["slug"] || "").trim(), intro: intro };
        });
      },
    },
    past: {
      csv: "data/projects_past.csv",
      rows: function (recs) {
        return recs.filter(function (r) { return (r["과제명"] || "").trim(); }).map(function (r) {
          var s = (r["시작"] || "").trim(), e = (r["종료"] || "").trim();
          var title = lang() === "en" ? ((r["과제명_en"] || "").trim() || (r["과제명"] || "").trim()) : (r["과제명"] || "").trim();
          return { title: title, agency: (r["지원기관"] || "").trim(),
                   period: s && e ? s + " – " + e : (e || s || ""), year: (r["종료연도"] || "").trim() };
        });
      },
    },
  };

  var ICO_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  function orgHtml(p) {
    if (!p.agency && !p.role) return "";
    return '<span class="ent-org">' + esc(p.agency) + (p.role ? '<span class="ent-role">' + esc(p.role) + "</span>" : "") + "</span>";
  }

  function init(cfg) {
    var mount = document.getElementById(cfg.mount);
    var tabsEl = document.getElementById(cfg.tabsEl);
    var cache = {}, mdCache = {};
    var active = cfg.default || "current";
    var detailSlug = null; // Current 상세 보기 중인 slug
    var anim = "ent-rise"; // 다음 렌더에 쓸 전환 (ent-rise: 살짝 올라옴 / ent-in: 오른쪽에서 / ent-back: 왼쪽에서)
    var TABS = [
      { key: "current", ko: "진행 중", en: "Current" },
      { key: "past", ko: "완료", en: "Past" },
    ];
    function t(ko, en) { return lang() === "en" ? en : ko; }
    function setHash(h) { if (history.replaceState) history.replaceState(null, "", "#" + h); }

    buildTabs();
    // #current / #past = 탭, 그 밖의 해시는 과제 slug 로 보고 상세를 바로 엶 (예: projects.html#I2SAC)
    var hash = location.hash.replace(/^#/, "");
    if (hash && !TABS.some(function (x) { return x.key === hash; })) { detailSlug = hash; hash = "current"; }
    setActive(TABS.some(function (x) { return x.key === hash; }) ? hash : active, true);
    document.addEventListener("lit:lang", function () { buildTabs(); anim = ""; render(); });

    function buildTabs() {
      var en = lang() === "en";
      tabsEl.innerHTML = "";
      TABS.forEach(function (tab) {
        var b = document.createElement("button");
        b.className = "tab" + (tab.key === active ? " active" : "");
        b.type = "button"; b.textContent = en ? tab.en : tab.ko;
        b.addEventListener("click", function () { detailSlug = null; setActive(tab.key); });
        tabsEl.appendChild(b);
      });
      ink();
    }
    function ink() { if (global.LitMotion) global.LitMotion.tabInk(tabsEl, { key: "projects" }); }
    function setActive(key, keepHash) {
      active = key;
      Array.prototype.forEach.call(tabsEl.querySelectorAll(".tab"), function (b, i) {
        b.classList.toggle("active", TABS[i].key === key);
      });
      ink();
      anim = "ent-rise";
      render();
      if (!keepHash) setHash(key);
    }

    function loadCsv(src, cb) {
      if (cache[src.csv]) { cb(src.rows(cache[src.csv])); return; }
      fetch(src.csv, { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; })
        .then(function (txt) { cache[src.csv] = txt ? P._rowsToObjects(P._parseCSV(txt)) : []; cb(src.rows(cache[src.csv])); })
        .catch(function () { cb([]); });
    }
    // 내용을 넣고 전환 애니메이션을 한 번 재생
    function put(html) {
      mount.innerHTML = '<div class="' + (anim || "") + '">' + html + "</div>";
      anim = "";
    }
    function openDetail(slug) {
      detailSlug = slug; anim = "ent-in"; render(); setHash(slug);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    function backToList() { detailSlug = null; anim = "ent-back"; render(); setHash("current"); }

    function render() {
      if (active === "current") {
        loadCsv(SOURCES.current, function (list) {
          if (detailSlug) {
            if (list.some(function (p) { return p.slug === detailSlug; })) { renderDetail(list); return; }
            detailSlug = null;   // 없는 slug 로 들어온 경우 목록으로
          }
          if (!list.length) { put(empty()); return; }
          put('<div class="ent-list">' + list.map(function (p) {
            var inner =
              '<span class="ent-eyebrow">' + esc(p.period) + "</span>" +
              '<span class="ent-txt">' +
                '<span class="ent-title">' + esc(p.title) + "</span>" +
                orgHtml(p) +
                (p.intro ? '<span class="ent-intro">' + esc(p.intro) + "</span>" : "") +
                (p.slug ? '<span class="ent-more">' + t("자세히 보기", "Read more") + ICO_NEXT + "</span>" : "") +
              "</span>";
            return p.slug
              ? '<button type="button" class="entry reveal" data-slug="' + esc(p.slug) + '">' + inner + "</button>"
              : '<div class="entry reveal">' + inner + "</div>";
          }).join("") + "</div>");
          Array.prototype.forEach.call(mount.querySelectorAll("button.entry"), function (b) {
            b.addEventListener("click", function () { openDetail(b.getAttribute("data-slug")); });
          });
          if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
        });
      } else {
        loadCsv(SOURCES.past, function (list) {
          if (!list.length) { put(empty()); return; }
          var years = [];
          list.forEach(function (p) { if (p.year && years.indexOf(p.year) < 0) years.push(p.year); });
          years.sort(function (a, b) { return b - a; });
          put(years.map(function (y) {
            var items = list.filter(function (p) { return p.year === y; });
            return '<section class="proj-year-group"><h2 class="year">' + esc(y) +
              ' <span class="year-count">' + items.length + "</span></h2><ul class=\"proj-list\">" +
              items.map(function (p) {
                return '<li class="proj-item"><span class="ent-eyebrow">' + esc(p.period) + "</span>" +
                  '<span class="pi-title">' + esc(p.title) + "</span>" +
                  (p.agency ? '<span class="pi-meta">' + esc(p.agency) + "</span>" : "") + "</li>";
              }).join("") + "</ul></section>";
          }).join(""));
        });
      }
    }

    // 상세: 경로(Research Projects › 과제명) → 기간·주관·역할 → md 본문 → 이전/다음 과제
    function renderDetail(list) {
      var slug = detailSlug;
      var withSlug = list.filter(function (p) { return p.slug; });
      var idx = -1;
      withSlug.forEach(function (p, i) { if (p.slug === slug) idx = i; });
      var cur = withSlug[idx], prev = withSlug[idx - 1], next = withSlug[idx + 1];
      var path = "data/" + slug + (lang() === "en" ? "" : "_ko") + ".md";
      var crumb =
        '<nav class="ent-crumb"><button type="button" class="ent-crumb-back">Research Projects</button>' +
        '<span aria-hidden="true">›</span><span class="ent-crumb-cur">' + esc(cur.title) + "</span></nav>";
      var meta =
        '<div class="ent-meta"><span class="ent-eyebrow">' + esc(cur.period) + "</span>" + orgHtml(cur) + "</div>";
      var pn = (prev || next)
        ? '<nav class="ent-pn">' +
            (prev ? '<button type="button" data-slug="' + esc(prev.slug) + '"><small>' + t("이전 과제", "Previous") + "</small><strong>" + esc(prev.title) + "</strong></button>" : "<span></span>") +
            (next ? '<button type="button" class="ent-pn-next" data-slug="' + esc(next.slug) + '"><small>' + t("다음 과제", "Next") + "</small><strong>" + esc(next.title) + "</strong></button>" : "<span></span>") +
          "</nav>"
        : "";
      var wire = function () {
        mount.querySelector(".ent-crumb-back").addEventListener("click", backToList);
        Array.prototype.forEach.call(mount.querySelectorAll(".ent-pn button"), function (b) {
          b.addEventListener("click", function () { openDetail(b.getAttribute("data-slug")); });
        });
        if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
      };
      var show = function (md) {
        if (detailSlug !== slug) return;   // 그새 다른 과제로 이동
        put(crumb + '<div class="ent-detail">' + meta + '<article class="md-body">' + mdToHtml(md) + "</article>" + pn + "</div>");
        wire();
      };
      if (mdCache[path]) { show(mdCache[path]); return; }
      fetch(path, { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error(path);
        return r.text();
      }).then(function (txt) { mdCache[path] = txt; show(txt); })
        .catch(function () {
          if (detailSlug !== slug) return;
          put(crumb + '<div class="ent-detail">' + meta + '<div class="error">' +
            t("상세 내용을 불러오지 못했습니다: ", "Could not load the details: ") + esc(path) + "</div>" + pn + "</div>");
          wire();
        });
    }

    function empty() {
      return '<p class="muted" style="padding:28px 0">' +
        (lang() === "en" ? "No projects yet." : "등록된 과제가 없습니다.") + "</p>";
    }
  }

  global.Projects = { init: init };
})(window);
