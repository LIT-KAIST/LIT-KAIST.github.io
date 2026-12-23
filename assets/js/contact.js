/* ==========================================================================
   LIT @ KAIST — Contact 페이지 동적 렌더
   data/contact.csv (단일 설정 행) → 모집 담당자 · 현재 모집 중 · 오시는 길
   admin.html 의 Contact 탭에서 편집합니다.
   ========================================================================== */
(function (global) {
  var P = global.Pubs;
  // 모집 카테고리: CSV 컬럼 → [한국어, English]
  var CATS = [
    ["r_intern",  "기간제연구원",   "Research staff (fixed-term)"],
    ["r_urp",     "학부연구생",     "Undergraduate researchers"],
    ["r_msc",     "석사 과정",      "M.S. students"],
    ["r_phd",     "박사 과정",      "Ph.D. students"],
    ["r_msphd",   "석박사통합과정", "Integrated M.S.–Ph.D. students"],
    ["r_postdoc", "박사후연구원",   "Postdoctoral researchers"],
  ];
  var YES = /^(y|yes|1|true|o|예|✓)$/i;

  function setBi(el, ko, en) {
    if (!el) return;
    el.setAttribute("data-ko", ko || "");
    el.setAttribute("data-en", en || ko || "");
    el.textContent = ko || "";
  }
  function $(id) { return document.getElementById(id); }

  function render(r) {
    // 1) 현재 모집 중
    var ul = $("recruitList");
    if (ul) {
      var on = CATS.filter(function (c) { return YES.test(String(r[c[0]] || "").trim()); });
      if (!on.length) on = [["", "현재 공고 없음", "No open positions at the moment"]];
      ul.innerHTML = on.map(function (c) {
        return '<li data-ko="' + esc(c[1]) + '" data-en="' + esc(c[2]) + '">' + esc(c[1]) + "</li>";
      }).join("");
    }
    // 2) 모집 담당자
    //    영문 이름(대문자 표기) 옆에 한글 이름을 가운뎃점으로 붙임. 한쪽만 있으면 있는 것만.
    var en = (r.manager_en || "").trim(), ko = (r.manager_ko || "").trim();
    var ne = $("ccNameEn"), nk = $("ccNameKo");
    if (ne) ne.textContent = en || ko;
    if (nk) { nk.textContent = en ? ko : ""; nk.hidden = !(en && ko); }
    var mail = (r.email || "").trim();
    if (mail) {
      var a = $("ccMail"); if (a) { a.href = "mailto:" + mail; a.textContent = mail; }
      var ml = $("mailLoc"); if (ml) { ml.href = "mailto:" + mail; ml.textContent = mail; }
    }
    // 3) 오시는 길
    setBi($("affilSpan"), r.affil_ko, r.affil_en);
    setBi($("addressSpan"), r.address_ko, r.address_en);
    setBi($("officeSpan"), r.office_ko, r.office_en);
    var tel = (r.tel || "").trim();
    var ts = $("telSpan"); if (ts && tel) ts.textContent = tel;
    // 4) 지도 — '위도,경도' 면 ll 로 정확히 고정, 아니면 장소명 검색
    var q = (r.map_query || "").trim();
    if (q) {
      var fr = $("mapFrame"), lk = $("mapLink");
      var isCoord = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(q);
      if (isCoord) {
        var c = q.replace(/\s/g, "");
        if (fr) { fr.src = "https://maps.google.com/maps?ll=" + c + "&q=" + c + "&z=18&hl=ko&output=embed"; fr.title = "지도"; }
        if (lk) lk.href = "https://www.google.com/maps/search/?api=1&query=" + c;
      } else {
        var enc = encodeURIComponent(q);
        if (fr) { fr.src = "https://maps.google.com/maps?q=" + enc + "&z=17&hl=ko&output=embed"; fr.title = q + " 지도"; }
        if (lk) lk.href = "https://www.google.com/maps/search/?api=1&query=" + enc;
      }
    }
    // i18n 재적용(추가된 data-ko/data-en 반영)
    if (global.LitI18n) global.LitI18n.apply(global.LitI18n.get());
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function load() {
    fetch("data/contact.csv?z=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (t) {
        if (!t || !P) return;
        var rows = P._rowsToObjects(P._parseCSV(t));
        if (rows && rows[0]) render(rows[0]);
      })
      .catch(function () { /* 정적 폴백 유지 */ });
  }

  // "주소 복사": 메일 앱이 없는 환경에서도 주소를 가져갈 수 있게
  function wireCopy() {
    var b = $("ccCopy"); if (!b) return;
    b.addEventListener("click", function () {
      var a = $("ccMail"), mail = a ? a.textContent.trim() : "";
      var en = global.LitI18n && global.LitI18n.get() === "en";
      // 글자 굴림: "주소 복사" 가 위로 밀려 나가고 결과가 올라옴. 2.5초 뒤 반대 방향으로 되돌아옴. 실패하면 흔들림
      function done(ok) {
        var M = global.LitMotion;
        var txt = ok ? (en ? "Copied" : "복사됨") : (en ? "Could not copy — please select the address" : "복사하지 못했습니다 — 주소를 직접 선택해 주세요");
        function back() { return b.getAttribute((global.LitI18n && global.LitI18n.get() === "en") ? "data-en" : "data-ko"); }
        clearTimeout(b._copyT);
        b.classList.toggle("okc", ok);
        if (M) { M.roll(M.rollBox(b), txt, 1); if (!ok) M.shake(b); } else b.textContent = txt;
        b._copyT = setTimeout(function () {
          b.classList.remove("okc");
          if (M && b.querySelector(".roll")) M.roll(M.rollBox(b), back(), -1); else b.textContent = back();
        }, 2500);
      }
      try { navigator.clipboard.writeText(mail).then(function () { done(true); }, function () { done(false); }); }
      catch (e) { done(false); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireCopy);
  else wireCopy();

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
  else load();
})(window);
