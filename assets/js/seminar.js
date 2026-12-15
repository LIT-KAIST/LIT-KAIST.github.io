/* ==========================================================================
   LIT @ KAIST — Internal Seminar (기록식)
   - data/seminars.csv : 세미나 목록 (slug,title,title_en,term,term_en,intro,
                          intro_en,syllabus,refs,status)
   - data/seminar_<slug>.csv : 주차별 (week,date,topic,topic_en,presenter,note)
   목록 → 상세(소개 + 참고자료 + Syllabus PDF + 주차별 표)
   항목 → 상세 양식은 Research Projects 와 공통 (.entry / .ent-*)
   ========================================================================== */
(function (global) {
  var P = global.Pubs;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function lang() { return global.LitI18n ? global.LitI18n.get() : "ko"; }
  function pick(r, f) { return lang() === "en" ? ((r[f + "_en"] || "").trim() || (r[f] || "")) : (r[f] || ""); }
  function t(ko, en) { return lang() === "en" ? en : ko; }

  var ICO_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  var ICO_FILE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>';

  function init(cfg) {
    var mount = document.getElementById(cfg.mount);
    var seminars = [], weeksCache = {}, detailSlug = null;
    var anim = "ent-rise"; // 다음 렌더에 쓸 전환 (ent-rise / ent-in / ent-back)

    mount.innerHTML = '<p class="muted" style="padding:24px 0">불러오는 중…</p>';
    fetch(cfg.csv, { cache: "no-store" }).then(function (r) { return r.text(); })
      .then(function (txt) {
        seminars = P._rowsToObjects(P._parseCSV(txt))
          .filter(function (s) { return (s.status || "").trim() === "publish" && (s.title || "").trim(); });
        var hash = location.hash.replace(/^#/, "");
        detailSlug = seminars.some(function (s) { return s.slug === hash; }) ? hash : null;
        render();
        document.addEventListener("lit:lang", function () { anim = ""; render(); });
      })
      .catch(function (e) {
        mount.innerHTML = '<div class="error">세미나를 불러오지 못했습니다. 로컬에서는 ' +
          "<code>python3 -m http.server</code> 로 열어주세요.<br>" + esc(e.message) + "</div>";
      });

    function put(html) {
      mount.innerHTML = '<div class="' + (anim || "") + '">' + html + "</div>";
      anim = "";
    }
    function setHash(h) { if (history.replaceState) history.replaceState(null, "", "#" + h); }
    function openDetail(slug) {
      detailSlug = slug; anim = "ent-in"; render(); setHash(slug);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function render() {
      if (detailSlug) { renderDetail(detailSlug); return; }
      if (!seminars.length) {
        put('<p class="muted" style="padding:28px 0">' + t("등록된 세미나가 없습니다.", "No seminars yet.") + "</p>");
        return;
      }
      put('<div class="ent-list">' + seminars.map(function (s) {
        return '<button type="button" class="entry reveal" data-slug="' + esc(s.slug) + '">' +
          '<span class="ent-eyebrow">' + esc(pick(s, "term")) + "</span>" +
          '<span class="ent-txt">' +
            '<span class="ent-title">' + esc(pick(s, "title")) + "</span>" +
            (pick(s, "intro") ? '<span class="ent-intro">' + esc(pick(s, "intro")) + "</span>" : "") +
            '<span class="ent-more">' + t("자세히 보기", "View") + ICO_NEXT + "</span>" +
          "</span>" +
        "</button>";
      }).join("") + "</div>");
      Array.prototype.forEach.call(mount.querySelectorAll("button.entry"), function (b) {
        b.addEventListener("click", function () { openDetail(b.getAttribute("data-slug")); });
      });
      if (global.LitReveal) global.LitReveal.observe(mount.querySelectorAll(".reveal"));
    }

    function refsHtml(s) {
      var raw = (s.refs || "").trim();
      if (!raw) return "";
      var items = raw.split("|").map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) {
        var p = x.split("::"); var label = (p[0] || "").trim(), url = (p[1] || "").trim();
        return url ? '<li><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label || url) + "</a></li>"
                   : "<li>" + esc(label) + "</li>";
      }).join("");
      return '<section class="ent-sec"><h3>' + t("참고자료", "References") + "</h3><ul class=\"sem-refs\">" + items + "</ul></section>";
    }

    function weeksHtml(rows) {
      if (!rows.length) return '<p class="muted">' + t("주차 정보가 아직 없습니다.", "No sessions yet.") + "</p>";
      return '<div class="sem-weeks"><table><thead><tr>' +
        "<th>" + t("주차", "Week") + "</th><th>" + t("날짜", "Date") + "</th>" +
        "<th>" + t("주제", "Topic") + "</th><th>" + t("발표자", "Presenter") + "</th></tr></thead><tbody>" +
        rows.map(function (w) {
          return "<tr><td>" + esc(w.week || "") + "</td><td>" + esc((w.date || "").slice(0, 10).replace(/-/g, ".")) + "</td>" +
            "<td>" + esc(pick(w, "topic")) + (w.note ? ' <span class="sem-note">· ' + esc(w.note) + "</span>" : "") + "</td>" +
            "<td>" + esc(w.presenter || "") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }

    // 상세: 경로(Seminar › 세미나명) → 학기·제목 → 소개 · 참고자료 · Syllabus · 주차별 일정 → 이전/다음 세미나
    function renderDetail(slug) {
      var idx = -1;
      seminars.forEach(function (x, i) { if (x.slug === slug) idx = i; });
      var s = seminars[idx];
      if (!s) { detailSlug = null; render(); return; }
      var prev = seminars[idx - 1], next = seminars[idx + 1];
      var syll = (s.syllabus || "").trim();
      var pn = (prev || next)
        ? '<nav class="ent-pn">' +
            (prev ? '<button type="button" data-slug="' + esc(prev.slug) + '"><small>' + t("이전 세미나", "Previous") + "</small><strong>" + esc(pick(prev, "title")) + "</strong></button>" : "<span></span>") +
            (next ? '<button type="button" class="ent-pn-next" data-slug="' + esc(next.slug) + '"><small>' + t("다음 세미나", "Next") + "</small><strong>" + esc(pick(next, "title")) + "</strong></button>" : "<span></span>") +
          "</nav>"
        : "";
      put(
        '<nav class="ent-crumb"><button type="button" class="ent-crumb-back">Seminar</button>' +
        '<span aria-hidden="true">›</span><span class="ent-crumb-cur">' + esc(pick(s, "title")) + "</span></nav>" +
        '<div class="ent-detail">' +
          '<header class="ent-head">' +
            '<span class="ent-eyebrow">' + esc(pick(s, "term")) + "</span>" +
            '<h2 class="ent-dtitle">' + esc(pick(s, "title")) + "</h2>" +
          "</header>" +
          (pick(s, "intro") ? '<section class="ent-sec"><h3>' + t("소개", "Overview") + "</h3><p>" + esc(pick(s, "intro")) + "</p></section>" : "") +
          refsHtml(s) +
          (syll ? '<p class="ent-file"><a href="' + esc(syll) + '" target="_blank" rel="noopener">' + ICO_FILE + "Syllabus (PDF)</a></p>" : "") +
          '<section class="ent-sec"><h3>' + t("주차별 일정", "Weekly schedule") + "</h3>" +
          '<div id="semWeeks"><p class="muted">' + t("불러오는 중…", "Loading…") + "</p></div></section>" +
          pn +
        "</div>");
      mount.querySelector(".ent-crumb-back").addEventListener("click", function () {
        detailSlug = null; anim = "ent-back"; render(); setHash("");
      });
      Array.prototype.forEach.call(mount.querySelectorAll(".ent-pn button"), function (b) {
        b.addEventListener("click", function () { openDetail(b.getAttribute("data-slug")); });
      });

      var wpath = "data/seminar_" + slug + ".csv";
      var putWeeks = function (rows) { var el = document.getElementById("semWeeks"); if (el && detailSlug === slug) el.innerHTML = weeksHtml(rows); };
      if (weeksCache[slug]) { putWeeks(weeksCache[slug]); return; }
      fetch(wpath, { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; })
        .then(function (txt) { weeksCache[slug] = txt ? P._rowsToObjects(P._parseCSV(txt)).filter(function (w) { return (w.week || w.topic || "").trim(); }) : []; putWeeks(weeksCache[slug]); })
        .catch(function () { putWeeks([]); });
    }
  }

  global.Seminar = { init: init };
})(window);
