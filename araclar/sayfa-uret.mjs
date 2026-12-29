// Kullanım: node araclar/site-metin.mjs (metinler) → node araclar/sayfa-uret.mjs → node araclar/urun-senkron.mjs
// forfor.site/store — sayfaları ortak parçalardan üretir (üst çubuk, alt bilgi, sepet/ödeme pencereleri tek kaynak).
// Statik metinler i18n.js'in Türkçesidir; dil değişince i18n.js data-i18n öğelerinin içini değiştirir.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { nitelikKacis, esitle } from './metin-esitle.mjs';

// Kök: bu betiğin bir üst klasörü (dizüstünde C:\Users\anil\yt-extension-suite); başka makinede de aynı çıktıyı verir.
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (y) => fs.readFileSync(path.join(KOK, y), 'utf8');
// Yayınlanan blob'un özeti (git satır sonu süzgeci uygulanır), çalışma kopyasının baytları değil.
const hash = (y) => execFileSync('git', ['hash-object', y], { cwd: KOK, encoding: 'utf8', windowsHide: true }).slice(0, 8);

// Türkçe sözlük: statik metin = tr
const ctx = { localStorage: { getItem: () => 'tr', setItem() {} }, document: { addEventListener() {}, querySelectorAll: () => [] } };
vm.createContext(ctx); vm.runInContext(oku('i18n.js') + '\nthis.T = TRANSLATIONS;', ctx);
const TR = ctx.T.tr;
const t = (k) => { if (TR[k] == null) throw new Error('i18n anahtarı yok: ' + k); return TR[k]; };
const i = (k, etiket = 'span', ek = '') => `<${etiket} data-i18n="${k}"${ek ? ' ' + ek : ''}>${t(k)}</${etiket}>`;
// Çevrilen nitelik: statik değer tr; dil değişince i18n.js data-i18n-<nitelik> anahtarından yeniden yazar.
const nit = (nitelik, k) => `${nitelik}="${nitelikKacis(t(k))}" data-i18n-${nitelik}="${k}"`;
const urun = JSON.parse(oku('urunler.json')).urunler;
// Yalnız USD (Polar USD tahsil eder; urun-senkron alanIcerigi ile aynı biçim olmalı).
const fiyat = (slug) => `$${urun[slug].fiyat.usd.toFixed(2)}`;
const surum = (slug) => `v${urun[slug].surum}`;
// Sürüm notları bağlantısı: urunler.json son_notlar (kaynak: catalog/surumler.json → ana site /surumler).
const notlar = (slug) => (urun[slug].son_notlar ? ` · <span data-urun="${slug}" data-urun-alan="notlar"><a href="${urun[slug].son_notlar.tum_notlar}" data-i18n="s2SurumNotlari">${t('s2SurumNotlari')}</a></span>` : '');
const tarih = (slug) => `<time datetime="${urun[slug].son_guncelleme}">${urun[slug].son_guncelleme}</time>`;

const IKON = {
  sepet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/></svg>',
  kalkan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5.5c0 4.3-3 8-7 9.5-4-1.5-7-5.2-7-9.5V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
  anahtar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14 9l2 2"/></svg>',
  cihaz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  kilit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  sinema: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
  not: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  kare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  altyazi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 13h4M13 13h4M7 16h7"/></svg>',
  defter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
  yorum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',
  tamsayfa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M9 7h6M9 10h6M9 13h6M9 16h3"/></svg>',
  ekran: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M9 21h6"/></svg>',
  bolge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><rect x="8" y="8" width="8" height="8" rx="1" stroke-dasharray="2 2"/></svg>',
  hedef: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3l5 15 2.5-6.5L19 9z"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 14h7M8.5 17h5"/></svg>',
  kalem: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
  indir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="18" height="18"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>'
};
const ok = '<span class="ok" aria-hidden="true">→</span>';

// Kurulum tek yoldan: Chrome Web Store (urunler.json cws, kaynağı registry). Yayında değilse #kurulum açıklamasına iner; zip verilmez.
const cws = (slug) => { const c = urun[slug].cws; if (!c) throw new Error('cws bilgisi yok: ' + slug); return c; };
function kur(slug, sinif = 'birincil', simge = true, ekStil = '') {
  const c = cws(slug);
  const st = ekStil ? ` style="${ekStil}"` : '';
  return c.yayinda
    ? `<a href="${c.url}" target="_blank" rel="noopener" class="dugme ${sinif}"${st}>${simge ? IKON.indir : ''}<span data-i18n="s2cKur">${t('s2cKur')}</span></a>`
    : `<a href="#kurulum" class="dugme ${sinif} inceleme"${st}><span data-i18n="s2CwsInceleme">${t('s2CwsInceleme')}</span></a>`;
}

// Ücretsiz kurulum bağlantısı yalnız CWS'te yayındaysa (mağaza kartı, ana sayfa satırı); yayında değilse hiç çıkmaz.
const kurVarsa = (slug, sinif, simge = true) => (urun[slug].cws && urun[slug].cws.yayinda ? kur(slug, sinif, simge) : '');
// Peekdrop'un "Page Monitor yerine" tanıtım sayfası (yalnız İngilizce, sabit dilli).
const PMA_YOL = '/store/peekdrop/page-monitor-alternative/';

const MARKA_SVG = `<svg class="marka-isaret" viewBox="0 0 34 34" aria-hidden="true"><defs><linearGradient id="mz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#352E26"/><stop offset="1" stop-color="#16130F"/></linearGradient><radialGradient id="mi" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#F2C987" stop-opacity=".9"/><stop offset="1" stop-color="#D9A864" stop-opacity="0"/></radialGradient></defs><rect x=".5" y=".5" width="33" height="33" rx="10" fill="url(#mz)" stroke="rgba(255,240,220,.16)"/><path d="M8.5 22.5a8.5 8.5 0 0 1 17 0" fill="none" stroke="#EEE8DC" stroke-width="2.2" stroke-linecap="round"/><circle cx="17" cy="22" r="7" fill="url(#mi)"/><circle cx="17" cy="22" r="3.2" fill="#D9A864"/></svg>`;
const FAVICON = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="#1F1B16"/><path d="M8.5 22.5a8.5 8.5 0 0 1 17 0" fill="none" stroke="#EEE8DC" stroke-width="2.4" stroke-linecap="round"/><circle cx="17" cy="22" r="3.6" fill="#D9A864"/></svg>`);

// baslik, aciklama: i18n anahtarı (sekme başlığı ve meta açıklama da dile uyar).
// dil + sabit: sabit dilli sayfa (statik metin o dilde, i18n.js o dili uygular, ziyaretçinin dil seçimi değişmez).
// sabit = { baslik, aciklama } düz metin; dil seçici gösterilmez.
function bas({ baslik, aciklama, k, aktif, ek = '', dil = 'tr', sabit = null }) {
  const v = (y) => `${k}${y}?v=${hash(y)}`;
  const menu = [['urunler', '/store/index.html#eklentiler', 's2NavUrunler'], ['zen', '/store/zen-cinema-pro/', null, 'Zen Cinema'], ['cc', '/store/screen-pdf-capture/', null, 'Clean Capture'], ['magaza', '/store/', 's2NavMagaza'], ['lisans', '/store/#lisans', 's2NavLisans']];
  return `<!DOCTYPE html>
<html lang="${dil}"${sabit ? ` data-sabit-dil="${dil}"` : ''}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${sabit ? `<title>${sabit.baslik}</title>\n  <meta name="description" content="${nitelikKacis(sabit.aciklama)}">` : `${i(baslik, 'title')}\n  <meta name="description" ${nit('content', aciklama)}>`}
  <meta name="theme-color" content="#12100D">
  <link rel="icon" href="${FAVICON}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${v('site.css')}">${ek}
  <script src="${v('i18n.js')}" defer></script>
  <script src="${v('catalog.js')}" defer></script>
  <script src="${v('cart.js')}" defer></script>
  <script src="${v('site.js')}" defer></script>
  <script src="${v('huni.js')}" defer></script>
</head>
<body>
  <div class="alan-serit">
    <div class="kap">
      <a href="https://forfor.site/" class="ana-don"><span aria-hidden="true">←</span> forfor.site</a>
      <span class="alan-ad"><i aria-hidden="true"></i><span data-i18n="s2MagazaAlan">${t('s2MagazaAlan')}</span></span>
    </div>
  </div>
  <header class="ust">
    <div class="kap">
      <a href="/store/index.html" class="marka" aria-label="Anıl Aksu Studio">${MARKA_SVG}<span>Anıl Aksu <small>Studio</small></span></a>
      <nav class="menu" aria-label="Site">
${menu.map(([ad, href, key, ad2]) => `        <a href="${href}"${ad === aktif ? ' class="aktif" aria-current="page"' : ''}${key ? ` data-i18n="${key}">${t(key)}` : `>${ad2}`}</a>`).join('\n')}
      </nav>
      <div class="ust-arac">
        <button class="cart-nav-btn" onclick="openCart()" ${nit('aria-label', 's2Sepet')}>${IKON.sepet}<span class="yazi" data-i18n="s2Sepet">${t('s2Sepet')}</span><span class="cart-badge" id="nav-cart-badge" style="display: none;">0</span></button>
${sabit ? '' : `        <select id="lang-switch" class="lang-select-dropdown" onchange="applyLanguage(this.value)" aria-label="Dil / Language">
          <option value="tr">TR</option><option value="en">EN</option><option value="es">ES</option><option value="de">DE</option>
        </select>
`}        <button class="menu-ac" ${nit('aria-label', 's2Menu')} aria-expanded="false"><span></span></button>
      </div>
    </div>
  </header>
`;
}

function son() {
  return `
  <footer class="footer">
    <div class="kap">
      <div class="footer-grid">
        <div>
          <a href="/store/index.html" class="marka">${MARKA_SVG}<span>Anıl Aksu <small>Studio</small></span></a>
          ${i('s2FootDesc', 'p')}
        </div>
        <div>
          ${i('s2NavUrunler', 'h4')}
          <a href="/store/zen-cinema-pro/">Zen Cinema</a>
          <a href="/store/screen-pdf-capture/">Clean Capture</a>
          <a href="/store/" data-i18n="s2NavMagaza">${t('s2NavMagaza')}</a>
        </div>
        <div>
          ${i('s2FootYasal', 'h4')}
          <a href="/store/privacy/" data-i18n="navPrivacy">${t('navPrivacy')}</a>
          <a href="/store/terms/" data-i18n="navTerms">${t('navTerms')}</a>
          <a href="/store/#lisans" data-i18n="s2NavLisans">${t('s2NavLisans')}</a>
        </div>
        <div>
          <h4>Studio</h4>
          <a href="https://forfor.site/yazilar" data-i18n="s2FootYazilar">${t('s2FootYazilar')}</a>
          <a href="https://github.com/anillaksu" target="_blank" rel="noopener">GitHub</a>
        </div>
        <div>
          ${i('s2FootIletisim', 'h4')}
          <a href="mailto:support@forfor.site" class="eposta">support@forfor.site</a>
          <a href="https://forfor.site/iletisim">forfor.site/iletisim</a>
        </div>
      </div>
      <div class="footer-alt">${i('s2FootHaklar')}${i('s2FootOdeme')}</div>
    </div>
  </footer>

  <div class="cart-drawer-overlay" id="cart-overlay" onclick="closeCart()"></div>
  <aside class="cart-drawer" id="cart-drawer" ${nit('aria-label', 's2Sepet')}>
    <div class="cart-drawer-header">
      <div class="cart-drawer-title">${i('navCart')}</div>
      <button class="cart-close-btn" onclick="closeCart()" ${nit('aria-label', 's2Kapat')}>✕</button>
    </div>
    <div class="cart-drawer-body" id="cart-drawer-items"></div>
    <div class="cart-drawer-footer">
      <div class="cart-subtotal-row"><span class="cart-subtotal-label" data-i18n="s2Toplam">${t('s2Toplam')}</span><span class="cart-subtotal-val" id="cart-drawer-subtotal">$0.00</span></div>
      <button onclick="openCheckoutModal()" class="btn-primary"><span data-i18n="s2CheckoutBaslik">${t('s2CheckoutBaslik')}</span>${ok}</button>
    </div>
  </aside>

  <div class="modal-overlay" id="checkout-modal" role="dialog" aria-modal="true">
    <div class="modal-content">
      <button class="modal-close" onclick="closeCheckoutModal()" ${nit('aria-label', 's2Kapat')}>✕</button>
      ${i('s2CheckoutBaslik', 'h3')}
      ${i('s2CheckoutAlt', 'p')}
      <div class="modal-ozet" id="checkout-order-summary"></div>
      <div class="modal-toplam"><span data-i18n="s2Toplam">${t('s2Toplam')}</span><strong id="checkout-total-amount">$0.00</strong></div>
      ${i('s2UsdNot', 'p', 'class="fiyat-not"')}
      <form onsubmit="submitCheckout(event)">
        <div class="form-group">
          <label class="form-label" for="checkout-email" data-i18n="s2EpostaEtiket">${t('s2EpostaEtiket')}</label>
          <input type="email" id="checkout-email" required ${nit('placeholder', 'modalCheckoutEmailPlaceholder')} class="form-input" autocomplete="email">
          <p class="fiyat-not" data-i18n="s2EpostaIpucu">${t('s2EpostaIpucu')}</p>
        </div>
        <div class="form-group">
          <label class="form-label" for="checkout-name" data-i18n="s2AdEtiket">${t('s2AdEtiket')}</label>
          <input type="text" id="checkout-name" class="form-input" autocomplete="name">
        </div>
        <div class="guven">${IKON.kalkan}<div><b data-i18n="s2GuvenB">${t('s2GuvenB')}</b><span data-i18n="s2GuvenM">${t('s2GuvenM')}</span></div></div>
        <label class="checkbox-label"><input type="checkbox" id="checkout-terms" required><span><a href="/store/terms/" target="_blank" data-i18n="modalCheckoutTermsPart1">${t('modalCheckoutTermsPart1')}</a> · <a href="/store/privacy/" target="_blank" data-i18n="modalCheckoutTermsPart2">${t('modalCheckoutTermsPart2')}</a> <span data-i18n="modalCheckoutTermsPart3">${t('modalCheckoutTermsPart3')}</span></span></label>
        <button type="submit" id="btn-submit-order" class="btn-primary"><span data-i18n="s2OdemeyeGec">${t('s2OdemeyeGec')}</span>${ok}</button>
      </form>
    </div>
  </div>

  <div class="modal-overlay" id="order-success-modal" role="dialog" aria-modal="true">
    <div class="modal-content">
      <button class="modal-close" onclick="closeSuccessModal()" ${nit('aria-label', 's2Kapat')}>✕</button>
      <div id="order-success-details"></div>
      <button onclick="closeSuccessModal()" class="btn-secondary" style="margin-top: 20px;" data-i18n="successCloseBtn">${t('successCloseBtn')}</button>
    </div>
  </div>
</body>
</html>
`;
}

const sahne = (k1, k2, rozet, buz = false, dil = false) => {
  const img = (src, alt, yukle) => dil ? `<img data-dil-src="${src}" src="${src.replace('{dil}', 'tr')}" alt="${alt}" width="1280" height="800"${yukle}>` : `<img src="${src}" alt="${alt}" width="1280" height="800"${yukle}>`;
  return `<div class="sahne${buz ? ' buz' : ''}" aria-hidden="false">
        <div class="isik"></div>
        <div class="katman k1">${img(k1[0], k1[1], ' loading="lazy" decoding="async"')}</div>
        <div class="katman k2">${img(k2[0], k2[1], ' fetchpriority="high" decoding="async"')}</div>
        ${rozet ? `<div class="rozet">${rozet}</div>` : ''}
      </div>`;
};
const tikli = (anahtarlar, buz = false) => `<ul class="tikli${buz ? ' buz' : ''}">${anahtarlar.map((k) => `<li data-i18n="${k}">${t(k)}</li>`).join('')}</ul>`;
const kartIkon = (ikon, bk, mk, ek = '', buz = false) => `<article class="kart" data-belir><div class="simge-kutu${buz ? ' buz' : ''}">${ikon}</div>${i(bk, 'h3')}${i(mk, 'p')}${ek}</article>`;
const kisayol = (...t) => `<div class="kisayol">${t.map((x) => `<kbd>${x}</kbd>`).join('')}</div>`;
const sepetDugme = (slug) => `<button onclick="addToCart('${slug}')" class="btn-cart-action price-cart" ${nit('aria-label', 's2SepeteEkle')} ${nit('title', 's2SepeteEkle')}>${IKON.sepet}</button>`;

const LISANS = `
  <section class="bolum cizgili" id="lisans">
    <div class="dar">
      <div class="lisans-kutu" data-belir>
        <div class="simge-kutu" style="margin: 0 auto 16px;">${IKON.anahtar}</div>
        ${i('s2LisansBaslik', 'h3')}
        ${i('s2LisansAlt', 'p')}
        <form onsubmit="searchLicenses(event); return false;" id="license-recovery-form" class="lisans-form">
          <input type="text" id="recovery-query" placeholder="${t('s2LisansYer')}" data-i18n-placeholder="s2LisansYer" class="form-input" autocomplete="off" spellcheck="false">
          <button type="submit" id="recovery-submit-btn" class="dugme birincil" data-i18n="recoveryBtn">${t('recoveryBtn')}</button>
        </form>
        <div id="recovery-results" style="margin-top: 18px;"></div>
        <p class="lisans-portal"><a href="https://polar.sh/anil-aksu/portal" target="_blank" rel="noopener" style="color: var(--vurgu-acik);"><span data-i18n="s2LisansPortal">${t('s2LisansPortal')}</span> ↗</a></p>
      </div>
    </div>
  </section>`;

// ---------------- Ana sayfa ----------------
function anaSayfa() {
  const k = '/store/';
  return bas({ baslik: 's2tAnaBaslik', aciklama: 's2tAnaAciklama', k, aktif: '' }) + `
  <main>
    <section class="kahraman">
      <div class="kap">
        <div>
          ${i('s2HubEtiket', 'span', 'class="etiket"').replace('<span data-i18n="s2HubEtiket" class="etiket">', '<span class="etiket" data-i18n="s2HubEtiket">')}
          ${i('s2HubBaslik', 'h1')}
          ${i('s2HubGiris', 'p', 'class="giris"')}
          <div class="eylemler">
            <a href="#eklentiler" class="dugme birincil"><span data-i18n="s2HubCta1">${t('s2HubCta1')}</span>${ok}</a>
            <a href="/store/" class="dugme ikincil" data-i18n="s2HubCta2">${t('s2HubCta2')}</a>
          </div>
          <div class="not">${i('s2HubNot1')}${i('s2HubNot2')}${i('s2HubNot3')}</div>
        </div>
        ${sahne([`${k}assets/clean-capture/1-full-page.jpg`, 'Clean Capture'], [`${k}assets/zen-cinema/v110-{dil}-1-sinema.jpg`, 'Zen Cinema'], `<img src="${k}assets/logos/yt_accelerator.png" width="40" height="40" alt=""><img src="${k}assets/logos/clean_capture.png" width="40" height="40" alt="">`, false, true)}
      </div>
    </section>

    <section class="bolum" id="eklentiler">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2UrunlerEtiket">${t('s2UrunlerEtiket')}</span>
          ${i('s2UrunlerBaslik', 'h2')}
          ${i('s2UrunlerAlt', 'p')}
        </div>

        <div class="urun-satir" data-belir>
          <div class="urun-metin">
            <div class="urun-kimlik"><img src="${k}assets/logos/yt_accelerator.png" alt="" width="56" height="56"><div><div class="ad">Zen Cinema Pro</div><div class="alt"><span data-i18n="s2ZenTag">${t('s2ZenTag')}</span></div></div></div>
            ${i('s2ZenOzet', 'p')}
            ${tikli(['s2ZenL1', 's2ZenL2', 's2ZenL3', 's2ZenL4'])}
            <div class="fiyat-satir">
              <div><div class="fiyat" data-urun="yt_accelerator" data-urun-alan="fiyat">${fiyat('yt_accelerator')}</div><div class="fiyat-not" data-i18n="s2OmurBoyu">${t('s2OmurBoyu')}</div></div>
              ${kurVarsa('yt_accelerator', 'ikincil kucuk', false)}
              <a href="/store/zen-cinema-pro/" class="dugme ikincil kucuk"><span data-i18n="s2Incele">${t('s2Incele')}</span>${ok}</a>
              <button onclick="openCheckoutModal('yt_accelerator')" class="dugme birincil kucuk" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>
            </div>
          </div>
          <a href="/store/zen-cinema-pro/" class="cerceve"><img data-dil-src="${k}assets/zen-cinema/v110-{dil}-2-not.jpg" src="${k}assets/zen-cinema/v110-tr-2-not.jpg" alt="Zen Cinema" width="1280" height="800" loading="lazy" decoding="async"></a>
        </div>

        <div class="urun-satir ters" data-belir>
          <div class="urun-metin">
            <div class="urun-kimlik"><img src="${k}assets/logos/clean_capture.png" alt="" width="56" height="56"><div><div class="ad">Clean Capture Pro</div><div class="alt"><span data-i18n="s2CcTag">${t('s2CcTag')}</span></div></div></div>
            ${i('s2CcOzet', 'p')}
            ${tikli(['s2CcL1', 's2CcL2', 's2CcL3', 's2CcL4'], true)}
            <div class="fiyat-satir">
              <div><div class="fiyat" data-urun="clean_capture" data-urun-alan="fiyat">${fiyat('clean_capture')}</div><div class="fiyat-not" data-i18n="s2OmurBoyu">${t('s2OmurBoyu')}</div></div>
              ${kurVarsa('clean_capture', 'ikincil kucuk', false)}
              <a href="/store/screen-pdf-capture/" class="dugme ikincil kucuk"><span data-i18n="s2Incele">${t('s2Incele')}</span>${ok}</a>
              <button onclick="openCheckoutModal('clean_capture')" class="dugme birincil kucuk" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>
            </div>
          </div>
          <a href="/store/screen-pdf-capture/" class="cerceve"><img src="${k}assets/clean-capture/3-editor.jpg" alt="Clean Capture" width="1280" height="800" loading="lazy" decoding="async"></a>
        </div>

        <div class="paket" data-belir>
          <div class="ikili"><img src="${k}assets/logos/yt_accelerator.png" alt="" width="52" height="52"><img src="${k}assets/logos/clean_capture.png" alt="" width="52" height="52"></div>
          <div>${i('s2PaketBaslik', 'h3')}${i('s2PaketAlt', 'p')}</div>
          <div class="sag"><div class="fiyat" data-urun="bundle_suite" data-urun-alan="fiyat">${fiyat('bundle_suite')}</div><button onclick="openCheckoutModal('bundle_suite')" class="dugme birincil"><span data-i18n="s2PaketCta">${t('s2PaketCta')}</span>${ok}</button></div>
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2IlkeEtiket">${t('s2IlkeEtiket')}</span>
          ${i('s2IlkeBaslik', 'h2')}
        </div>
        <div class="izgara uc">
          ${kartIkon(IKON.cihaz, 's2Ilke1B', 's2Ilke1M')}
          ${kartIkon(IKON.kalkan, 's2Ilke2B', 's2Ilke2M')}
          ${kartIkon(IKON.kilit, 's2Ilke3B', 's2Ilke3M')}
        </div>
      </div>
    </section>
${LISANS}
  </main>
` + son();
}

// ---------------- Mağaza ----------------
function magaza() {
  const k = '/store/';
  const kart = ({ slug, logo, ad, tag, ozet, ozellikler, detay, featured, ek = '' }) => `
        <div class="product-card${featured ? ' featured' : ''}" data-belir>
          ${featured ? `<div class="badge-featured" data-i18n="s2EnIyi">${t('s2EnIyi')}</div>` : ''}
          <div class="card-logo${logo.length > 1 ? ' card-logo-paket' : ''}">${logo.map((l) => `<img src="${k}assets/logos/${l}.png" alt="" width="58" height="58" decoding="async">`).join('')}</div>
          <h3 class="card-title">${ad}</h3>
          ${i(tag, 'div', 'class="card-tagline"').replace(`<div data-i18n="${tag}" class="card-tagline">`, `<div class="card-tagline" data-i18n="${tag}">`)}
          ${urun[slug].surum ? `<div class="card-meta"><span class="meta-pill" data-urun="${slug}" data-urun-alan="surum">${surum(slug)}</span><span class="meta-pill" data-urun="${slug}" data-urun-alan="guncelleme">${tarih(slug)}</span></div>` : ''}
          <p class="card-desc" data-i18n="${ozet}">${t(ozet)}</p>
          <ul class="feature-list">${ozellikler.map((o) => `<li data-i18n="${o}">${t(o)}</li>`).join('')}</ul>${ek}
          <div class="price-box">
            <div><div class="price-amount" data-urun="${slug}" data-urun-alan="fiyat">${fiyat(slug)}</div><div class="price-period" data-i18n="${featured ? 's2PaketFiyatNot' : 's2OmurBoyu'}">${t(featured ? 's2PaketFiyatNot' : 's2OmurBoyu')}</div></div>
            ${sepetDugme(slug)}
          </div>
          <div class="card-actions">
            ${kurVarsa(slug, 'ikincil cws-ucretsiz')}
            <button onclick="openCheckoutModal('${slug}')" class="btn-primary" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>
            ${detay ? `<a href="${detay}" class="btn-secondary" data-i18n="s2Incele">${t('s2Incele')}</a>` : ''}
          </div>
        </div>`;
  const satir = (key, u, p) => `<tr><td data-i18n="${key}">${t(key)}</td>${[u, p].map((x) => x === true ? '<td class="var">✓</td>' : x === false ? '<td class="yok">—</td>' : `<td${x.pro ? ' class="pro"' : ''} data-i18n="${x.k}">${t(x.k)}</td>`).join('')}</tr>`;
  return bas({ baslik: 's2tMagBaslik', aciklama: 's2tMagAciklama', k, aktif: 'magaza' }) + `
  <main>
    <section class="kahraman orta">
      <div class="kap">
        <div>
          <span class="etiket" data-i18n="s2MagEtiket">${t('s2MagEtiket')}</span>
          ${i('s2MagBaslik', 'h1')}
          ${i('s2MagAlt', 'p', 'class="giris"')}
          <div class="not">${i('s2HubNot1')}${i('s2HubNot2')}${i('s2HubNot3')}</div>
        </div>
      </div>
    </section>

    <section class="bolum" style="padding-top: 0;">
      <div class="kap">
        <div class="grid-3">
        <!-- GEN:PRODUCTS:START -->${kart({ slug: 'yt_accelerator', logo: ['yt_accelerator'], ad: 'Zen Cinema Pro', tag: 's2ZenTag', ozet: 's2ZenOzet', ozellikler: ['s2ZenK1', 's2ZenK2', 's2ZenK3', 's2ZenK4', 's2ZenK5'], detay: '/store/zen-cinema-pro/' })}${kart({ slug: 'clean_capture', logo: ['clean_capture'], ad: 'Clean Capture Pro', tag: 's2CcTag', ozet: 's2CcOzet', ozellikler: ['s2CcK1', 's2CcK2', 's2CcK3', 's2CcK4', 's2CcK5'], detay: '/store/screen-pdf-capture/' })}${kart({ slug: 'bundle_suite', logo: ['yt_accelerator', 'clean_capture'], ad: 'Zen Cinema + Clean Capture', tag: 's2PaketTag', ozet: 's2PaketAlt', ozellikler: ['s2PaketK1', 's2PaketK2', 's2PaketK3', 's2PaketK4'], featured: true })}${kart({ slug: 'peekdrop', logo: ['peekdrop'], ad: 'Peekdrop Pro', tag: 's2PdTag', ozet: 's2PdOzet', ozellikler: ['s2PdK1', 's2PdK2', 's2PdK3', 's2PdK4', 's2PdK5'], detay: '/store/peekdrop/', ek: `\n          <a href="${PMA_YOL}" class="card-ek-bag" data-i18n="s2PdPmaBag">${t('s2PdPmaBag')}</a>` })}
        <!-- GEN:PRODUCTS:END -->
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket" data-i18n="s2KarsEtiket">${t('s2KarsEtiket')}</span>
          ${i('s2KarsBaslik', 'h2')}
        </div>
        <div class="tablo-kap" role="region" tabindex="0" aria-label="${t('s2KarsBaslik')}" data-i18n-aria-label="s2KarsBaslik" data-belir>
          <table class="tablo">
            <thead><tr><th data-i18n="s2KarsOzellik">${t('s2KarsOzellik')}</th><th data-i18n="s2Ucretsiz">${t('s2Ucretsiz')}</th><th data-i18n="s2Pro">${t('s2Pro')}</th></tr></thead>
            <tbody>
              <tr class="grup"><td colspan="3">Zen Cinema</td></tr>
              ${satir('s2KZ1', true, true)}
              ${satir('s2KZ2', { k: 's2UcVideo' }, { k: 's2Sinirsiz', pro: true })}
              ${satir('s2KZ3', false, true)}
              <tr class="grup"><td colspan="3">Clean Capture</td></tr>
              ${satir('s2KC1', true, true)}
              ${satir('s2KC2', true, true)}
              ${satir('s2KC3', true, true)}
              ${satir('s2KC4', false, true)}
              ${satir('s2KC5', false, true)}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket" data-i18n="s2SssEtiket">${t('s2SssEtiket')}</span>
          ${i('s2SssBaslik', 'h2')}
        </div>
        <div class="sss" data-belir>
          <details open><summary data-i18n="s2S1">${t('s2S1')}</summary><p data-i18n="s2C1">${t('s2C1')}</p></details>
          <details><summary data-i18n="faqQ2">${t('faqQ2')}</summary><p data-i18n="s2C2">${t('s2C2')}</p></details>
          <details><summary data-i18n="s2S6">${t('s2S6')}</summary><p data-i18n="s2C6">${t('s2C6')}</p></details>
          <details><summary data-i18n="s2S3">${t('s2S3')}</summary><p data-i18n="s2C3">${t('s2C3')}</p></details>
          <details><summary data-i18n="s2S4">${t('s2S4')}</summary><p data-i18n="s2C4">${t('s2C4')}</p></details>
          <details><summary data-i18n="faqQ5">${t('faqQ5')}</summary><p data-i18n="faqA5">${t('faqA5')}</p></details>
        </div>
      </div>
    </section>

${LISANS}
  </main>
` + son();
}

// ---------------- Zen Cinema ----------------
function zen() {
  const k = '/store/';
  const g = (n, ad, key, genis) => `<figure${genis ? ' class="genis"' : ''} data-belir><img data-dil-src="${k}assets/zen-cinema/v110-{dil}-${n}-${ad}.jpg" src="${k}assets/zen-cinema/v110-tr-${n}-${ad}.jpg" ${nit('alt', key)} width="1280" height="800" loading="lazy" decoding="async"><figcaption data-i18n="${key}">${t(key)}</figcaption></figure>`;
  const Z = cws('yt_accelerator');
  return bas({ baslik: 's2tZenBaslik', aciklama: 's2tZenAciklama', k, aktif: 'zen' }) + `
  <main>
    <section class="kahraman">
      <div class="kap">
        <div>
          <img class="urun-kahraman-simge" src="${k}assets/logos/yt_accelerator.png" alt="Zen Cinema" width="84" height="84">
          <span class="etiket" data-i18n="s2zEtiket">${t('s2zEtiket')}</span>
          ${i('s2zBaslik', 'h1')}
          ${i('s2zGiris', 'p', 'class="giris"')}
          <div class="eylemler">
            ${kur('yt_accelerator', 'birincil')}
            <button onclick="openCheckoutModal('yt_accelerator')" class="dugme ikincil"><span data-i18n="s2SatinAl">${t('s2SatinAl')}</span> · <b class="dugme-fiyat" data-urun="yt_accelerator" data-urun-alan="fiyat">${fiyat('yt_accelerator')}</b></button>
          </div>
          <div class="not">${i('s2HubNot3')}${i('s2HubNot2')}${i('s2zNot3')}</div>
        </div>
        ${sahne([`${k}assets/zen-cinema/v110-{dil}-3-defter-paneli.jpg`, 'Zen Cinema'], [`${k}assets/zen-cinema/v110-{dil}-1-sinema.jpg`, 'Zen Cinema'], '<kbd>Alt</kbd><kbd>C</kbd>', false, true)}
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2zHareketEtiket">${t('s2zHareketEtiket')}</span>
          ${i('s2zHareketBaslik', 'h2')}
          ${i('s2zHareketAlt', 'p')}
        </div>
        <div class="izgara uc">
          ${kartIkon(IKON.sinema, 's2zH1B', 's2zH1M', kisayol('Alt', 'C'))}
          ${kartIkon(IKON.not, 's2zH2B', 's2zH2M', kisayol('Alt', 'N'))}
          ${kartIkon(IKON.kare, 's2zH3B', 's2zH3M', kisayol('Alt', 'S'))}
          ${kartIkon(IKON.altyazi, 's2zH4B', 's2zH4M', kisayol('Alt', 'T'))}
          ${kartIkon(IKON.defter, 's2zH5B', 's2zH5M', `<div class="kisayol"><span class="hap" data-i18n="s2zDugme">${t('s2zDugme')}</span></div>`)}
          ${kartIkon(IKON.yorum, 's2zH6B', 's2zH6M', `<div class="kisayol"><span class="hap" data-i18n="s2zSekme">${t('s2zSekme')}</span></div>`)}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2zGaleriEtiket">${t('s2zGaleriEtiket')}</span>
          ${i('s2zGaleriBaslik', 'h2')}
        </div>
        <div class="galeri">
          ${g(1, 'sinema', 's2zG1', true)}
          ${g(2, 'not', 's2zG2')}
          ${g(3, 'defter-paneli', 's2zG3')}
          ${g(4, 'anlar', 's2zG4')}
          ${g(5, 'defter-sayfasi', 's2zG5')}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket" data-i18n="s2zPlanEtiket">${t('s2zPlanEtiket')}</span>
          ${i('s2zPlanBaslik', 'h2')}
        </div>
        <div class="izgara iki" style="max-width: 900px; margin-inline: auto;">
          <article class="kart" data-belir>
            ${i('s2Ucretsiz', 'h3')}
            <div class="fiyat" style="margin: 6px 0 4px;">$0</div>
            ${tikli(['s2zU1', 's2zU2', 's2zU3'])}
            ${kur('yt_accelerator', 'ikincil', false, 'width: 100%;')}
          </article>
          <article class="kart" data-belir style="border-color: rgba(217,168,100,.4);">
            ${i('s2Pro', 'h3')}
            <div class="fiyat" style="margin: 6px 0 4px;" data-urun="yt_accelerator" data-urun-alan="fiyat">${fiyat('yt_accelerator')}</div>
            ${tikli(['s2zP1', 's2zP2', 's2zP3', 's2zP4'])}
            <div style="display: flex; gap: 8px;"><button onclick="openCheckoutModal('yt_accelerator')" class="dugme birincil" style="flex: 1;" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>${sepetDugme('yt_accelerator')}</div>
          </article>
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2zSpecEtiket">${t('s2zSpecEtiket')}</span>
          ${i('s2zSpecBaslik', 'h2')}
        </div>
        <dl class="ozellik-listesi" data-belir>
          ${[1, 2, 3, 4, 5, 6].map((n) => `<div><dt data-i18n="s2zS${n}">${t('s2zS' + n)}</dt><dd data-i18n="s2zS${n}V">${t('s2zS' + n + 'V')}</dd></div>`).join('\n          ')}
          <div><dt data-i18n="s2zS7">${t('s2zS7')}</dt><dd>${urun.yt_accelerator.surum
            ? `<span data-urun="yt_accelerator" data-urun-alan="surum">${surum('yt_accelerator')}</span> · <span data-urun="yt_accelerator" data-urun-alan="guncelleme">${tarih('yt_accelerator')}</span>${notlar('yt_accelerator')}`
            : `<span data-i18n="s2CwsInceleme">${t('s2CwsInceleme')}</span>`}</dd></div>
        </dl>
      </div>
    </section>

    <section class="bolum cizgili" id="kurulum">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket" data-i18n="s2zKurEtiket">${t('s2zKurEtiket')}</span>
          ${i('s2KurBaslik', 'h2')}
          ${i('s2zKurAlt', 'p')}
        </div>
        <div class="kart" data-belir style="padding: clamp(24px, 4vw, 40px);">
          <div style="text-align: center; margin-bottom: 22px;">${Z.yayinda
            ? `<a href="${Z.url}" target="_blank" rel="noopener" class="dugme birincil">${IKON.indir}<span data-i18n="s2cKur">${t('s2cKur')}</span></a>`
            : `<span class="dugme birincil inceleme" aria-disabled="true"><span data-i18n="s2CwsInceleme">${t('s2CwsInceleme')}</span></span>${i('s2zKurBekle', 'p', 'class="inceleme-not"')}`}</div>
          <ol class="tikli" style="list-style: none;">${[1, 2, 3].map((n) => `<li data-i18n="s2KurA${n}">${t('s2KurA' + n)}</li>`).join('')}</ol>
        </div>
      </div>
    </section>

    <section class="bolum">
      <div class="kap">
        <div class="son-cagri" data-belir>
          ${i('s2zSonBaslik', 'h2')}
          ${i('s2zSonAlt', 'p')}
          <div class="eylemler">
            ${kur('yt_accelerator', 'birincil', false)}
            <button onclick="openCheckoutModal('yt_accelerator')" class="dugme ikincil"><span data-i18n="s2SatinAl">${t('s2SatinAl')}</span>${ok}</button>
          </div>
        </div>
      </div>
    </section>
  </main>
` + son();
}

// ---------------- Clean Capture ----------------
function cc() {
  const k = '/store/';
  const CWS = cws('clean_capture').url;
  const g = (dosya, key, genis) => `<figure${genis ? ' class="genis"' : ''} data-belir><img src="${k}assets/clean-capture/${dosya}.jpg" ${nit('alt', key)} width="1280" height="800" loading="lazy" decoding="async"><figcaption data-i18n="${key}">${t(key)}</figcaption></figure>`;
  const izin = [['activeTab', 's2cIz1'], ['scripting', 's2cIz2'], ['debugger', 's2cIz3'], ['downloads', 's2cIz4'], ['offscreen', 's2cIz5'], ['storage', 's2cIz6']];
  return bas({ baslik: 's2tCcBaslik', aciklama: 's2tCcAciklama', k, aktif: 'cc' }) + `
  <main>
    <section class="kahraman">
      <div class="kap">
        <div>
          <img class="urun-kahraman-simge" src="${k}assets/logos/clean_capture.png" alt="Clean Capture" width="84" height="84">
          <span class="etiket buz" data-i18n="s2cEtiket">${t('s2cEtiket')}</span>
          ${i('s2cBaslik', 'h1')}
          ${i('s2cGiris', 'p', 'class="giris"')}
          <div class="eylemler">
            <a href="${CWS}" target="_blank" rel="noopener" class="dugme birincil">${IKON.indir}<span data-i18n="s2cKur">${t('s2cKur')}</span></a>
            <button onclick="openCheckoutModal('clean_capture')" class="dugme ikincil"><span>Pro</span> · <b class="dugme-fiyat" data-urun="clean_capture" data-urun-alan="fiyat">${fiyat('clean_capture')}</b></button>
          </div>
          <div class="not">${i('s2cNot1')}${i('s2HubNot3')}${i('s2zNot3')}</div>
        </div>
        ${sahne([`${k}assets/clean-capture/3-editor.jpg`, 'Clean Capture'], [`${k}assets/clean-capture/1-full-page.jpg`, 'Clean Capture'], '', true)}
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket buz" data-i18n="s2cOzEtiket">${t('s2cOzEtiket')}</span>
          ${i('s2cOzBaslik', 'h2')}
          ${i('s2cOzAlt', 'p')}
        </div>
        <div class="izgara uc">
          ${kartIkon(IKON.tamsayfa, 's2cO1B', 's2cO1M', '', true)}
          ${kartIkon(IKON.ekran, 's2cO2B', 's2cO2M', '', true)}
          ${kartIkon(IKON.bolge, 's2cO3B', 's2cO3M', '', true)}
          ${kartIkon(IKON.hedef, 's2cO4B', 's2cO4M', '<div class="kisayol"><span class="hap">Pro</span></div>', true)}
          ${kartIkon(IKON.pdf, 's2cO5B', 's2cO5M', '<div class="kisayol"><span class="hap">Pro</span></div>', true)}
          ${kartIkon(IKON.kalem, 's2cO6B', 's2cO6M', '', true)}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="galeri">
          ${g('1-full-page', 's2cG1', true)}
          ${g('2-pro', 's2cG2')}
          ${g('3-editor', 's2cG3')}
          ${g('4-blur', 's2cG4', true)}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket buz" data-i18n="s2zPlanEtiket">${t('s2zPlanEtiket')}</span>
          ${i('s2zPlanBaslik', 'h2')}
        </div>
        <div class="izgara iki" style="max-width: 900px; margin-inline: auto;">
          <article class="kart" data-belir>
            ${i('s2Ucretsiz', 'h3')}
            <div class="fiyat" style="margin: 6px 0 4px;">$0</div>
            ${tikli(['s2cU1', 's2cU2', 's2cU3', 's2zU3'], true)}
            <a href="${CWS}" target="_blank" rel="noopener" class="dugme ikincil" style="width: 100%;" data-i18n="s2cKur">${t('s2cKur')}</a>
          </article>
          <article class="kart" data-belir style="border-color: rgba(142,197,232,.4);">
            ${i('s2Pro', 'h3')}
            <div class="fiyat" style="margin: 6px 0 4px;" data-urun="clean_capture" data-urun-alan="fiyat">${fiyat('clean_capture')}</div>
            ${tikli(['s2cP1', 's2cP2', 's2zP4'], true)}
            <div style="display: flex; gap: 8px;"><button onclick="openCheckoutModal('clean_capture')" class="dugme birincil" style="flex: 1;" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>${sepetDugme('clean_capture')}</div>
          </article>
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket buz" data-i18n="s2zSpecEtiket">${t('s2zSpecEtiket')}</span>
          ${i('s2cIzinBaslik', 'h2')}
          ${i('s2Ilke1M', 'p')}
        </div>
        <dl class="ozellik-listesi" data-belir>
          ${izin.map(([ad, key]) => `<div><dt><code>${ad}</code></dt><dd data-i18n="${key}">${t(key)}</dd></div>`).join('\n          ')}
          <div><dt data-i18n="s2zS7">${t('s2zS7')}</dt><dd><span data-urun="clean_capture" data-urun-alan="surum">${surum('clean_capture')}</span> · <span data-urun="clean_capture" data-urun-alan="guncelleme">${tarih('clean_capture')}</span>${notlar('clean_capture')}</dd></div>
        </dl>
      </div>
    </section>

    <section class="bolum">
      <div class="kap">
        <div class="son-cagri" data-belir style="border-color: rgba(142,197,232,.3);">
          ${i('s2cSonBaslik', 'h2')}
          ${i('s2cSonAlt', 'p')}
          <div class="eylemler">
            <a href="${CWS}" target="_blank" rel="noopener" class="dugme birincil"><span data-i18n="s2cKur">${t('s2cKur')}</span>${ok}</a>
            <button onclick="openCheckoutModal('clean_capture')" class="dugme ikincil" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>
          </div>
        </div>
      </div>
    </section>
  </main>
` + son();
}

// ---------------- Peekdrop ----------------
// Ödeme: yalnız sitedeki #checkout-modal (openCheckoutModal); doğrudan buy.polar.sh bağlantısı yok.
// Kurulum: CWS'te yayında değilse kur() "incelemede" düğmesi verir; yayına geçince urun-senkron registry'den açar.
function peekdrop() {
  const k = '/store/';
  const S = 'peekdrop';
  const g = (dosya, key, genis) => `<figure${genis ? ' class="genis"' : ''} data-belir><img data-dil-src="${k}assets/peekdrop/{dil}-${dosya}.png" src="${k}assets/peekdrop/tr-${dosya}.png" ${nit('alt', key)} width="1280" height="800" loading="lazy" decoding="async"><figcaption data-i18n="${key}">${t(key)}</figcaption></figure>`;
  const P = cws(S);
  const izin = [['alarms', 's2PdIz1'], ['notifications', 's2PdIz2'], ['offscreen', 's2PdIz3'], ['storage', 's2PdIz4'], ['scripting', 's2PdIz5'], ['activeTab', 's2PdIz6'], ['optional_host_permissions', 's2PdIz7']];
  return bas({ baslik: 's2tPdBaslik', aciklama: 's2tPdAciklama', k, aktif: '' }) + `
  <main>
    <section class="kahraman">
      <div class="kap">
        <div>
          <img class="urun-kahraman-simge tam" src="${k}assets/logos/${S}.png" alt="Peekdrop" width="84" height="84">
          <span class="etiket" data-i18n="s2PdEtiket">${t('s2PdEtiket')}</span>
          ${i('s2PdBaslik', 'h1')}
          ${i('s2PdGiris', 'p', 'class="giris"')}
          <div class="eylemler">
            ${kur(S, 'birincil')}
            <button onclick="openCheckoutModal('${S}')" class="dugme ikincil"><span data-i18n="s2SatinAl">${t('s2SatinAl')}</span> · <b class="dugme-fiyat" data-urun="${S}" data-urun-alan="fiyat">${fiyat(S)}</b></button>
          </div>
          <div class="not">${i('s2HubNot2')}${i('s2PdNot1')}${i('s2zNot3')}</div>
          <p class="ek-bag"><a href="${PMA_YOL}" data-i18n="s2PdPmaBag">${t('s2PdPmaBag')}</a></p>
        </div>
        ${sahne([`${k}assets/peekdrop/{dil}-2-price.png`, 'Peekdrop'], [`${k}assets/peekdrop/{dil}-1-watch.png`, 'Peekdrop'], '', false, true)}
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2PdHEtiket">${t('s2PdHEtiket')}</span>
          ${i('s2PdHBaslik', 'h2')}
          ${i('s2PdHAlt', 'p')}
        </div>
        <div class="izgara iki">
          ${kartIkon(IKON.hedef, 's2PdH1B', 's2PdH1M')}
          ${kartIkon(IKON.not, 's2PdH2B', 's2PdH2M')}
          ${kartIkon(IKON.yorum, 's2PdH3B', 's2PdH3M')}
          ${kartIkon(IKON.kalkan, 's2PdH4B', 's2PdH4M')}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2PdGEtiket">${t('s2PdGEtiket')}</span>
        </div>
        <div class="galeri">
          ${g('1-watch', 's2PdG1', true)}
          ${g('2-price', 's2PdG2')}
          ${g('3-diff', 's2PdG3')}
          ${g('4-unread', 's2PdG4', true)}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket" data-i18n="s2zPlanEtiket">${t('s2zPlanEtiket')}</span>
          ${i('s2zPlanBaslik', 'h2')}
        </div>
        <div class="izgara iki" style="max-width: 900px; margin-inline: auto;">
          <article class="kart" data-belir>
            ${i('s2Ucretsiz', 'h3')}
            <div class="fiyat" style="margin: 6px 0 4px;">$0</div>
            ${tikli(['s2PdU1', 's2PdU2', 's2PdU3'])}
            ${kur(S, 'ikincil', false, 'width: 100%;')}
          </article>
          <article class="kart" data-belir style="border-color: rgba(217,168,100,.4);">
            ${i('s2Pro', 'h3')}
            <div class="fiyat" style="margin: 6px 0 4px;" data-urun="${S}" data-urun-alan="fiyat">${fiyat(S)}</div>
            ${tikli(['s2PdP1', 's2PdP2', 's2PdP3'])}
            <div style="display: flex; gap: 8px;"><button onclick="openCheckoutModal('${S}')" class="dugme birincil" style="flex: 1;" data-i18n="s2SatinAl">${t('s2SatinAl')}</button>${sepetDugme(S)}</div>
          </article>
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket" data-i18n="s2zSpecEtiket">${t('s2zSpecEtiket')}</span>
          ${i('s2PdIzBaslik', 'h2')}
          ${i('s2PdIzAlt', 'p')}
        </div>
        <dl class="ozellik-listesi" data-belir>
          ${izin.map(([ad, key]) => `<div><dt><code>${ad}</code></dt><dd data-i18n="${key}">${t(key)}</dd></div>`).join('\n          ')}
          <div><dt data-i18n="s2PdSinirB">${t('s2PdSinirB')}</dt><dd data-i18n="s2PdSinirM">${t('s2PdSinirM')}</dd></div>
          <div><dt data-i18n="s2zS7">${t('s2zS7')}</dt><dd>${urun[S].surum
            ? `<span data-urun="${S}" data-urun-alan="surum">${surum(S)}</span> · <span data-urun="${S}" data-urun-alan="guncelleme">${tarih(S)}</span>${notlar(S)}`
            : `<span data-i18n="s2CwsInceleme">${t('s2CwsInceleme')}</span>`}</dd></div>
        </dl>
      </div>
    </section>

    <section class="bolum cizgili" id="kurulum">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket" data-i18n="s2zKurEtiket">${t('s2zKurEtiket')}</span>
          ${i('s2KurBaslik', 'h2')}
          ${i('s2zKurAlt', 'p')}
        </div>
        <div class="kart" data-belir style="padding: clamp(24px, 4vw, 40px);">
          <div style="text-align: center; margin-bottom: 22px;">${P.yayinda
            ? `<a href="${P.url}" target="_blank" rel="noopener" class="dugme birincil">${IKON.indir}<span data-i18n="s2cKur">${t('s2cKur')}</span></a>`
            : `<span class="dugme birincil inceleme" aria-disabled="true"><span data-i18n="s2CwsInceleme">${t('s2CwsInceleme')}</span></span>${i('s2PdKurBekle', 'p', 'class="inceleme-not"')}`}</div>
          <ol class="tikli" style="list-style: none;">${[1, 2, 3].map((n) => `<li data-i18n="s2KurA${n}">${t('s2KurA' + n)}</li>`).join('')}</ol>
        </div>
      </div>
    </section>

    <section class="bolum">
      <div class="kap">
        <div class="son-cagri" data-belir>
          ${i('s2PdSonBaslik', 'h2')}
          ${i('s2PdSonAlt', 'p')}
          <div class="eylemler">
            ${kur(S, 'birincil', false)}
            <button onclick="openCheckoutModal('${S}')" class="dugme ikincil"><span data-i18n="s2SatinAl">${t('s2SatinAl')}</span>${ok}</button>
          </div>
        </div>
      </div>
    </section>
  </main>
` + son();
}

// ---------------- Peekdrop: Page Monitor yerine (İngilizce, sabit dilli tanıtım sayfası) ----------------
// Arayan kitle: CWS'ten kaldırılan "Page Monitor" eklentisinin kullanıcıları. Yalnız doğrulanmış bilgi yazılır:
// Peekdrop'un kendi davranışı (eklenti kodu + CWS metni), Page Monitor'ün CWS'ten kaldırıldığı tarih (31.08.2026),
// Distill ve Visualping için yalnız sitelerindeki aylık fiyat (Aralık 2026). Rakipler hakkında başka iddia yok.
// Gövde metni düz İngilizcedir (data-i18n yok); ortak parçalar (üst çubuk, sepet, ödeme) üretimde EN sözlüğüyle eşitlenir.
const RAKIP_DISTILL = 'paid plans from $12 / month';
const RAKIP_VISUALPING = 'paid plans from $10 / month';
function pdAlternatif() {
  const k = '/store/';
  const S = 'peekdrop';
  const P = cws(S);
  if (!P.yayinda) throw new Error('Page Monitor sayfası CWS yayını ister: peekdrop yayında değil');
  const URL = 'https://forfor.site' + PMA_YOL;
  const pro = fiyat(S);
  const baslik = 'Page Monitor Alternative for Chrome — Peekdrop';
  const aciklama = `Page Monitor was removed from the Chrome Web Store. Peekdrop watches pages and prices locally in Chrome: free for 5 pages, Pro is ${pro} once.`;
  const gorsel = 'https://forfor.site/store/assets/peekdrop/en-1-watch.png';
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Peekdrop',
    alternateName: 'Peekdrop – Page Change & Price Drop Alerts',
    description: 'Chrome extension that watches a web page, or one part of it, and notifies you when the text changes or a price drops. Data stays in your browser; no account.',
    applicationCategory: 'BrowserApplication',
    operatingSystem: 'Google Chrome',
    url: URL,
    downloadUrl: P.url,
    installUrl: P.url,
    image: 'https://forfor.site/store/assets/logos/peekdrop.png',
    screenshot: gorsel,
    softwareVersion: urun[S].surum,
    inLanguage: ['en', 'tr', 'es', 'de'],
    publisher: { '@type': 'Organization', name: 'Anıl Aksu Studio', url: 'https://forfor.site/store/' },
    offers: [
      { '@type': 'Offer', name: 'Peekdrop (free: up to 5 pages)', price: '0', priceCurrency: 'USD', url: P.url },
      { '@type': 'Offer', name: 'Peekdrop Pro (one-time payment, lifetime license)', price: urun[S].fiyat.usd.toFixed(2), priceCurrency: 'USD', url: URL + '#pro' }
    ]
  };
  const ek = `
  <link rel="canonical" href="${URL}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Anıl Aksu Studio">
  <meta property="og:title" content="${nitelikKacis(baslik)}">
  <meta property="og:description" content="${nitelikKacis(aciklama)}">
  <meta property="og:url" content="${URL}">
  <meta property="og:image" content="${gorsel}">
  <meta property="og:image:width" content="1280">
  <meta property="og:image:height" content="800">
  <meta property="og:locale" content="en_US">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  const kartD = (ikon, b, m) => `<article class="kart" data-belir><div class="simge-kutu">${ikon}</div><h3>${b}</h3><p>${m}</p></article>`;
  const proDugme = (metin) => `<button onclick="openCheckoutModal('${S}')" class="dugme ikincil">${metin}</button>`;
  const satir = (ad, ...h) => `<tr><td>${ad}</td>${h.map((x) => x === true ? '<td class="var">✓</td>' : x === false ? '<td class="yok">—</td>' : `<td>${x}</td>`).join('')}</tr>`;
  const sss = [
    ['Is Peekdrop free?', `Yes. The free version watches up to 5 pages, checked every 30 minutes or less often, and it does not expire. Pro (${pro}, one payment) adds unlimited pages and checks as often as every minute.`],
    ['Can I import my Page Monitor list?', 'No. Peekdrop has no importer. Open each page you used to watch and add it again from the Peekdrop icon; it takes a few seconds per page.'],
    ['Is Pro a subscription?', `No. Pro is a single payment of ${pro} for a lifetime license. One key works in up to 3 of your browsers. Payment is handled by Polar, our payment provider; you do not need an account.`],
    ['Does Peekdrop see prices that a page loads with JavaScript?', 'No. Peekdrop reads the page as the server sends it, so prices that appear later through JavaScript are not visible. When it cannot find the part you picked, Peekdrop tells you.'],
    ['Can it watch pages that need a sign-in?', 'No. Pages are fetched without your cookies on purpose, so pages behind a sign-in cannot be watched.'],
    ['Do checks run when Chrome is closed?', 'No. Checks run in the background while Chrome is open.'],
    ['What leaves my device?', 'Your watched pages, prices and history stay in your browser. Peekdrop requests the pages you add; a Pro key, if you enter one, is checked with Polar. An anonymous usage count (install, Pro offer shown, buy click; product and event name only) is sent to forfor.site: in new versions only if you accept, in older versions on by default. <a href="/store/privacy/#anonim-sayim">Privacy Policy</a>.'],
    ['Which languages does it support?', 'English, Turkish, Spanish and German.']
  ];
  return bas({ baslik: 's2tPdBaslik', aciklama: 's2tPdAciklama', k, aktif: '', ek, dil: 'en', sabit: { baslik, aciklama } }) + `
  <main>
    <section class="kahraman">
      <div class="kap">
        <div>
          <img class="urun-kahraman-simge tam" src="${k}assets/logos/${S}.png" alt="Peekdrop" width="84" height="84">
          <span class="etiket">Page Monitor alternative</span>
          <h1>Page Monitor was removed. Keep watching your pages with <em class="vurgu">Peekdrop</em>.</h1>
          <p class="giris">Page Monitor was removed from the Chrome Web Store on 31 August 2026. Peekdrop is a Chrome extension that watches a web page, or just one part of it, and notifies you when the text really changes or a price drops. Free for up to 5 pages; Pro is one payment of ${pro}, for life.</p>
          <div class="eylemler">
            ${kur(S, 'birincil')}
            ${proDugme(`Get Pro · <b class="dugme-fiyat">${pro}</b>`)}
          </div>
          <div class="not"><span>No account</span><span>Data stays in your browser</span><span>No subscription</span></div>
        </div>
        ${sahne([`${k}assets/peekdrop/en-2-price.png`, 'Peekdrop price mode'], [`${k}assets/peekdrop/en-1-watch.png`, 'Peekdrop watch list'], '')}
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="kap">
        <div class="bolum-bas" data-belir>
          <span class="etiket">What it does</span>
          <h2>Know when a page changes, without checking it yourself.</h2>
        </div>
        <div class="izgara iki">
          ${kartD(IKON.hedef, 'Watch a page or one part of it', 'Add the page you are on, or press “Pick on page” and click the exact part you care about: a price, a stock line, an announcement.')}
          ${kartD(IKON.not, 'Price drop alerts', 'Price mode alerts you when a price drops, or when it goes below the value you set. It reads formats like 1,299.90 and 1.299,90.')}
          ${kartD(IKON.yorum, 'See what changed', 'A notification, a counter on the toolbar icon and a history page that shows the old and new text side by side.')}
          ${kartD(IKON.kalkan, 'Private by design', 'Your watch list, prices and history are stored only in your browser. No account needed. An anonymous usage count (install, Pro offer shown, buy click; product and event name only) is sent to forfor.site: in new versions only if you accept, in older versions on by default. <a href="/store/privacy/#anonim-sayim">Privacy Policy</a>.')}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket">Switching from Page Monitor</span>
          <h2>Three steps, a few seconds per page.</h2>
        </div>
        <div class="kart" data-belir style="padding: clamp(24px, 4vw, 40px);">
          <ol class="tikli" style="list-style: none;">
            <li>Add Peekdrop to Chrome from the Chrome Web Store. It is free.</li>
            <li>Open a page you used to watch, click the Peekdrop icon and add it: the whole page, or the part you pick on the page.</li>
            <li>Chrome asks for access to that one site. Allow it, and Peekdrop checks the page in the background while Chrome is open.</li>
          </ol>
          <p class="fiyat-not" style="margin-top: 14px;">Peekdrop does not import Page Monitor's list; add each page again.</p>
        </div>
      </div>
    </section>

    <section class="bolum cizgili" id="pro">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket">Free vs Pro</span>
          <h2>Start free. Pay once if you need more.</h2>
        </div>
        <div class="tablo-kap" role="region" tabindex="0" aria-label="Free vs Pro comparison" data-belir>
          <table class="tablo">
            <thead><tr><th>Feature</th><th>Free</th><th>Pro</th></tr></thead>
            <tbody>
              ${satir('Watched pages', 'Up to 5', 'Unlimited')}
              ${satir('How often pages are checked', 'Every 30 minutes or less often', 'As often as every minute')}
              ${satir('Whole page or one part of it', true, true)}
              ${satir('Price drop and target price alerts', true, true)}
              ${satir('Notification, toolbar counter and history', true, true)}
              ${satir('Browsers per license key', false, 'Up to 3')}
              ${satir('Price', '$0', `${pro} once, lifetime`)}
            </tbody>
          </table>
        </div>
        <div class="eylemler" style="display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; margin-top: 26px;">
          ${kur(S, 'birincil')}
          ${proDugme(`Buy Pro · <b class="dugme-fiyat">${pro}</b>`)}
        </div>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket">Price comparison</span>
          <h2>What it costs, side by side.</h2>
        </div>
        <div class="tablo-kap" role="region" tabindex="0" aria-label="Cost comparison" data-belir>
          <table class="tablo">
            <thead><tr><th></th><th>Peekdrop</th><th>Page Monitor <small>(removed from Chrome Web Store on 31 Aug 2026)</small></th><th>Distill</th><th>Visualping</th></tr></thead>
            <tbody>
              ${satir('Price', `Free for 5 pages; Pro ${pro}`, 'No longer available to install', RAKIP_DISTILL, RAKIP_VISUALPING)}
              ${satir('12 months', `${pro} once`, false, 'about $168–180 (12 × monthly)', 'about $168–180 (12 × monthly)')}
            </tbody>
          </table>
        </div>
        <p class="fiyat-not" style="margin-top: 14px;">Distill and Visualping prices are their lowest paid monthly plans as reported in TechRadar reviews (2025); check their sites for current plans. This table compares price only.</p>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket">Privacy</span>
          <h2>Your pages stay on your device.</h2>
        </div>
        <ul class="tikli" data-belir>
          <li>Watched addresses, page text, prices and history are stored only in your browser.</li>
          <li>Peekdrop asks for access to a site only when you add that site, one site at a time. No site access is granted at install.</li>
          <li>A Pro license key is checked with Polar, and only if you enter one.</li>
          <li>No account, no sign-up. An anonymous usage count (install, Pro offer shown, buy click; product and event name only) is sent to forfor.site: in new versions only if you accept, in older versions on by default. <a href="/store/privacy/#anonim-sayim">Privacy Policy</a>.</li>
        </ul>
      </div>
    </section>

    <section class="bolum cizgili">
      <div class="dar">
        <div class="bolum-bas orta" data-belir>
          <span class="etiket">FAQ</span>
          <h2>Questions from Page Monitor users</h2>
        </div>
        <div class="sss" data-belir>
          ${sss.map(([s, c], n) => `<details${n ? '' : ' open'}><summary>${s}</summary><p>${c}</p></details>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="bolum">
      <div class="kap">
        <div class="son-cagri" data-belir>
          <h2>Start watching in a minute</h2>
          <p>Free for up to 5 pages. Pro is ${pro} once, for life. <a href="${k}peekdrop/">More about Peekdrop</a></p>
          <div class="eylemler">
            ${kur(S, 'birincil', false)}
            ${proDugme(`Get Pro${ok}`)}
          </div>
        </div>
      </div>
    </section>
  </main>
` + son();
}

// Sabit dilli sayfa: ortak parçaların statik metni (Türkçe) o dilin sözlüğüyle eşitlenir. İç içe atlanan öğe olursa durur.
function sabitDil(html, dil) {
  const { yeni, atlanan } = esitle(html, ctx.T[dil]);
  if (atlanan.length) throw new Error(`sabit dil (${dil}) eşitlenemedi: ${atlanan.join(', ')}`);
  return yeni;
}

// ---------------- Yasal sayfalar: gövde eski dosyadan alınır, satır içi stiller temizlenir ----------------
// Yasal gövde tek kaynaktan: D:\extension\legal\*.html (YAYIN-SOZLESMESI.md). Burada yalnız sayfa kabuğu eklenir, metin yamalanmaz.
// anahtar: i18n anahtar kökü (<anahtar>Baslik, <anahtar>Aciklama).
function yasal(kaynak, anahtar, k) {
  let govde = kaynak.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!govde.startsWith('<h1') || !govde.includes('yasal-govde')) throw new Error('yasal kaynak biçimi beklenen gibi değil');
  govde = govde.replace('<h1', '<h1 style="font-size: clamp(34px, 4.6vw, 54px); margin-bottom: 10px;"');
  return bas({ baslik: `${anahtar}Baslik`, aciklama: `${anahtar}Aciklama`, k, aktif: '' }) + `
  <main class="bolum" style="padding-top: clamp(40px, 6vw, 72px);">
    <div class="dar">
      <a href="/store/" class="fiyat-not" data-i18n="s2GeriMagaza">${t('s2GeriMagaza')}</a>
      <div style="margin-top: 22px;">
${govde}
      </div>
      </div>
    </div>
  </main>
` + son();
}

const CIKTI = {
  'index.html': anaSayfa(),
  'store.html': magaza(),
  'zen-cinema-pro/index.html': zen(),
  'screen-pdf-capture/index.html': cc(),
  'peekdrop/index.html': peekdrop(),
  // Sabit dilli: metin-esitle SAYFALAR'da yok (o liste Türkçeye eşitler); fiyat değişince bu betik yeniden çalışır.
  'peekdrop/page-monitor-alternative/index.html': sabitDil(pdAlternatif(), 'en')
};
// Yasal sayfalar: tek kaynak D:\extension\legal (gizlilik.html, kosullar.html).
const YASAL = process.env.YASAL_KAYNAK || 'D:\\extension\\legal';
// Kaynak depodaki sayfadan eski olamaz: yayındaki metin geriye gitmesin. Denetim yazma döngüsünden önce biter.
// Sürüm damgası okunamazsa da durur. Sayfa henüz yoksa (ilk üretim) karşılaştırılacak şey yoktur.
function yasalSurum(html, yol) {
  const m = html.replace(/<!--[\s\S]*?-->/g, '').match(/class="fiyat-not"[^>]*>[^<]*Sürüm\s+(\d+(?:\.\d+)*)/);
  if (!m) throw new Error('yasal sürüm damgası okunamadı: ' + yol);
  return m[1];
}
function geridenMi(kaynakSurum, sayfaSurum) {
  const x = kaynakSurum.split('.').map(Number), y = sayfaSurum.split('.').map(Number);
  for (let n = 0; n < Math.max(x.length, y.length); n++) if ((x[n] || 0) !== (y[n] || 0)) return (x[n] || 0) < (y[n] || 0);
  return false;
}
for (const [y, b, dosya] of [['privacy/index.html', 's2tGizlilik', 'gizlilik.html'], ['terms/index.html', 's2tKosul', 'kosullar.html'], ['privacy.html', 's2tGizlilik', 'gizlilik.html'], ['terms.html', 's2tKosul', 'kosullar.html']]) {
  const yol = path.join(YASAL, dosya);
  const kaynak = fs.readFileSync(yol, 'utf8');
  if (fs.existsSync(path.join(KOK, y))) {
    const yeni = yasalSurum(kaynak, yol), eski = yasalSurum(oku(y), y);
    if (geridenMi(yeni, eski)) throw new Error(`yasal kaynak eski: ${yol} Sürüm ${yeni}, depodaki ${y} Sürüm ${eski}. Hiçbir dosya yazılmadı; güncel kaynağı YASAL_KAYNAK ile ver.`);
  }
  CIKTI[y] = yasal(kaynak, b, '/store/');
}
for (const [y, h] of Object.entries(CIKTI)) {
  fs.mkdirSync(path.dirname(path.join(KOK, y)), { recursive: true });
  fs.writeFileSync(path.join(KOK, y), h, 'utf8');
  console.log(`${y.padEnd(32)} ${(h.length / 1024).toFixed(1)} KB`);
}
