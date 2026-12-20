/* Pickle Projects Dashboard — dashboard-ui-init.js
 * index.html의 인라인 초기화 스크립트 3곳을 모은 파일
 *  1) PWA 스플래시 타이머(window.__pwaSplashAt + 2800ms 폴백)
 *  2) PickleFontSize(.more-font-slot) · PrjBtnStyle 초기화
 *  3) FontSelect 초기화(#menuFontSelect)
 * 로드 순서: assets/font-size-toggle.js · assets/prj-btn-style.js · assets/font-select.js → 이 파일.
 */

// ── 1) PWA 스플래시 타이머 ──────────────────────────────────────────────
    window.__pwaSplashAt = Date.now();
    setTimeout(function() {
      var el = document.getElementById('pwaSplash');
      if (el && !el.classList.contains('is-hidden')) {
        el.classList.add('is-hidden');
        setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 380);
      }
    }, 2800);

// ── 2) 글자 크기 토글(PickleFontSize) · 유리 버튼(PrjBtnStyle) ───────────
    if (window.PickleFontSize) {
      window.pklFontSizeCtrl = window.PickleFontSize.mount('.more-font-slot', {
        compact: true,
        storageKey: 'pickle-dash:font-size-step',
        exclude: ['.top-bar', '.tab-bar', '.btn-key-mini', '.btn-like-mini'],
        getLang: function () { return typeof lang !== 'undefined' ? lang : 'ko'; }
      });
    }
    if (window.PrjBtnStyle) {
      window.PrjBtnStyle.init({
        selector: 'button, .btn-primary, .detail-git-link',
        primarySelector: '.btn-primary',
        iconSelector: '.btn-like-mini, .btn-key-mini, .btn-close, .search-clear, .btn-more, .btn-share',
        soundEnabled: function () { return true; }
      });
    }

// ── 3) 글씨체 선택(FontSelect) ────────────────────────────────────────
    if (window.FontSelect) {
      var fontCurEl = document.getElementById('menuFontCurrent');
      FontSelect.init({
        button: document.getElementById('menuFontSelect'),
        storageKey: 'pickle-dash:font-v1',
        defaultFontId: 'gaegu',
        cssVar: '--app-font',
        onChange: function (font) {
          if (fontCurEl && font && font.name) fontCurEl.textContent = font.name;
          var mo = document.getElementById('moreOverlay');
          if (mo) mo.classList.remove('open');
        }
      });
      var moreBtnDash = document.getElementById('menuFontSelect');
      if (moreBtnDash) {
        moreBtnDash.addEventListener('click', function () {
          var mo = document.getElementById('moreOverlay');
          if (mo) mo.classList.remove('open');
        });
      }
    }
