/* ==========================================================================
   LIT @ KAIST — 방문 기록 (GoatCounter)
   쿠키를 쓰지 않고, 개인을 식별하지 않는 방문 수만 셉니다.
   아래 GOATCOUNTER_CODE 가 비어 있으면 아무 일도 하지 않습니다.
   연결 순서: README 의 '방문자 분석' 참고.
   ========================================================================== */
(function () {
  var GOATCOUNTER_CODE = "";   // 예: "lit-kaist"  (https://lit-kaist.goatcounter.com 의 앞부분)

  if (!GOATCOUNTER_CODE) return;
  if (/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname) || location.protocol === "file:") return;   // 내 컴퓨터에서 미리 볼 때는 세지 않음
  if (/\/admin(2|-old)?\.html$/.test(location.pathname)) return;                                                        // 관리자 화면은 세지 않음

  var endpoint = "https://" + GOATCOUNTER_CODE + ".goatcounter.com/count";
  window.goatcounter = window.goatcounter || {};
  window.goatcounter.endpoint = endpoint;
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://gc.zgo.at/count.js";
  s.setAttribute("data-goatcounter", endpoint);
  document.head.appendChild(s);

  // 밖으로 나가는 링크(논문 DOI · 특허 공보 · 연구실 홈페이지 등) 클릭을 '이벤트'로 기록 → 관리자 화면의 '많이 눌린 링크'
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || !/^https?:$/.test(a.protocol) || a.host === location.host) return;
    if (!window.goatcounter || !window.goatcounter.count) return;
    var label = (a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120) || a.href;
    window.goatcounter.count({ path: "click: " + (a.host + a.pathname).slice(0, 150), title: label, event: true });
  }, true);
})();
