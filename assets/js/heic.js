/* ==========================================================================
   LIT @ KAIST — HEIC/HEIF 사진 지원
   아이폰 기본 사진 형식(HEIC)은 Chrome·Edge·Firefox 가 읽지 못해 업로드가 조용히 실패했습니다.
   LitImage.prepare(file) 은 브라우저가 읽을 수 있는 사진으로 바꿔 돌려줍니다(Promise<Blob>).
   - HEIC 가 아니면 그대로
   - HEIC 인데 브라우저가 읽을 수 있으면(Safari) 그대로
   - 그 밖에는 변환 라이브러리(heic-to)를 그때 불러와 JPEG 로 변환 → 평소엔 추가 로딩 없음
   ========================================================================== */
(function (global) {
  var LIB = "https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js";
  var libP = null;

  function isHeic(file) {
    return !!file && (/\.(heic|heif)$/i.test(file.name || "") || /^image\/hei[cf]/i.test(file.type || ""));
  }

  function loadLib() {
    if (global.HeicTo) return Promise.resolve(global.HeicTo);
    if (!libP) {
      libP = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = LIB;
        s.onload = function () { global.HeicTo ? resolve(global.HeicTo) : reject(new Error("HEIC 변환기를 불러오지 못했습니다.")); };
        s.onerror = function () { libP = null; reject(new Error("HEIC 변환기를 불러오지 못했습니다(네트워크 확인).")); };
        document.head.appendChild(s);
      });
    }
    return libP;
  }

  // 브라우저가 이 파일을 그대로 그릴 수 있는지
  function canDecode(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img.width > 0); };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(false); };
      img.src = url;
    });
  }

  function prepare(file) {
    if (!isHeic(file)) return Promise.resolve(file);
    return canDecode(file).then(function (ok) {
      if (ok) return file;
      return loadLib()
        .then(function (heicTo) { return heicTo({ blob: file, type: "image/jpeg", quality: 0.92 }); })
        .catch(function (e) {
          throw new Error("HEIC 사진을 변환하지 못했습니다" + (file.name ? " (" + file.name + ")" : "") + ". JPG 로 저장해 다시 올려 주세요.");
        });
    });
  }

  global.LitImage = { prepare: prepare, isHeic: isHeic };
})(window);
