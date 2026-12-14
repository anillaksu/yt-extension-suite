/**
 * forfor.site/store — anonim satış hunisi sayımı (huni-sayac, 14.12.2026).
 * cart.js zaten window.trackEvent(...) çağırıyor; bu dosya yalnız 'polar_checkout_redirect' (ödeme düğmesi → Polar)
 * olayını {"u": ürün, "o": "odeme_tikla"} olarak /api/huni'ye bildirir. Çerez, kimlik, e-posta, adres GÖNDERİLMEZ.
 * Tarayıcı Global Privacy Control ya da Do Not Track sinyali veriyorsa hiçbir şey gönderilmez. Hata dışarı sızmaz.
 */
(function () {
  'use strict';
  var UC = '/api/huni';
  // Katalog kimliği (catalog.js anahtarı ya da Polar ürün kimliği) → sayaç ürünü.
  var URUN = {
    yt_accelerator: 'zen_cinema', 'ff0461f9-ae7e-4a31-9ac3-a3bd77d5027e': 'zen_cinema',
    clean_capture: 'clean_capture', 'eff8d686-e897-4b69-9842-c5736d3d3360': 'clean_capture',
    peekdrop: 'peekdrop', 'c54c89da-d9a9-41b2-ba9a-78ac4c0c3dd6': 'peekdrop',
    bundle_suite: 'bundle', '5ddcf5ac-9f93-4770-818e-5acb025ead6d': 'bundle'
  };

  function izinVar() {
    try {
      if (navigator.globalPrivacyControl === true) return false;
      var dnt = navigator.doNotTrack || window.doNotTrack;
      return !(dnt === '1' || dnt === 'yes');
    } catch (e) { return false; }
  }

  function bildir(urunKimligi) {
    try {
      var k = String(urunKimligi || '');
      var u = Object.prototype.hasOwnProperty.call(URUN, k) ? URUN[k] : null;
      if (typeof u !== 'string' || !izinVar() || typeof fetch !== 'function') return;
      var p = fetch(UC, {
        method: 'POST',
        body: JSON.stringify({ u: u, o: 'odeme_tikla' }),
        headers: { 'Content-Type': 'text/plain' },
        keepalive: true,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer'
      });
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) { /* sessiz */ }
  }

  var onceki = typeof window.trackEvent === 'function' ? window.trackEvent : null;
  window.trackEvent = function (kategori, eylem, etiket) {
    try { if (kategori === 'Ecommerce' && eylem === 'polar_checkout_redirect') bildir(etiket); } catch (e) { /* sessiz */ }
    if (onceki) { try { return onceki.apply(this, arguments); } catch (e) { /* sessiz */ } }
  };
  window.huniBildir = bildir;
})();
