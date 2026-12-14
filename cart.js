/**
 * Universal Shopping Cart, Checkout & License Delivery Engine
 * YT Extension Suite & Software Marketplace
 *
 * Backend'den tam kopuş: bu dosya artık hiçbir lisans/checkout işini
 * kendi Cloud Run backend'ine sormaz. Ödeme ve lisans teslimatı %100
 * Polar.sh üzerinden yürür (checkout linkleri + Polar'ın gönderdiği e-posta +
 * Polar'ın public customer-portal license-key validate ucu).
 *
 * Faz 2.1/2.2: ürün verisi artık burada elle yazılmıyor. Tek gerçek kaynak
 * catalog/registry.json'dır; PRODUCTS_DB ve CATALOG_ORGANIZATION_ID
 * catalog.js'ten gelir (bkz. scripts/gen/gen-catalog.js). Bu dosyanın
 * catalog.js'ten SONRA yüklendiğinden emin olun (bkz. store.html/index.html
 * script sırası).
 */

const POLAR_ORGANIZATION_ID = typeof CATALOG_ORGANIZATION_ID !== 'undefined'
  ? CATALOG_ORGANIZATION_ID
  : '450fc977-6d1a-4af9-b6b7-a3313b344595'; // catalog.js yüklenmediyse son çare
const POLAR_VALIDATE_ENDPOINT = 'https://api.polar.sh/v1/customer-portal/license-keys/validate';

// catalog.js bu dosyadan ONCE yuklenmelidir (script sirasi). Yine de bir sayfa
// etiketi unutursa ya da catalog.js 404 verirse asagidaki fonksiyonlar
// ReferenceError firlatip BUTUN dugmeleri olduruyordu. Bu nedenle veri tabanina
// her zaman guvenli bir takma adla erisilir. NOT: `const PRODUCTS_DB = typeof
// PRODUCTS_DB ...` yazilamaz — ayni isimdeki const kendi initializer'inda
// TDZ'ye dustugu icin ReferenceError verir.
const DB = (typeof PRODUCTS_DB !== 'undefined' && PRODUCTS_DB) ? PRODUCTS_DB : {};

function hasCatalog() {
  return Object.keys(DB).length > 0;
}

// Ekrana yazılan metin: seçili dilde i18n.js'ten (s2*, kaynak araclar/site-metin.mjs).
// i18n.js yoksa ya da anahtar eksikse Türkçe yedek.
function ceviri(anahtar, yedek) {
  return typeof t === 'function' && t(anahtar) !== anahtar ? t(anahtar) : yedek;
}

function getProductName(productId) {
  const prod = DB[productId];
  if (!prod) return productId;
  if (typeof t === 'function' && prod.nameKey) {
    return t(prod.nameKey);
  }
  return prod.name || productId;
}

// Saklanan satırın katalog anahtarı. Önce slug: Polar ürünü yeniden açılırsa kimlik değişir, slug kalır.
function katalogAnahtari(kayit) {
  return [kayit.slug, kayit.productId, kayit.id].find((a) => DB[a]);
}

// Saklanan sepetten yalnız ürün kimliği ve adet alınır; fiyat, simge ve ödeme bağlantısı katalogdan gelir
// (saklanan kopya eskir). Katalogda artık olmayan ürün sepetten düşer. Katalog yüklenemediyse kayıt olduğu
// gibi durur ki sepet silinmesin; o durumda fiyat gösterilmez ve sepetten ödeme açılmaz.
// Okunamayan kayıt (bozuk JSON, dizi değil) betiği durdurmaz: uyarı yazılır, boş sepetle açılır.
function sepetiYukle() {
  let kayitlar = null;
  try {
    kayitlar = JSON.parse(localStorage.getItem('suite_cart') || '[]');
  } catch (e) {
    console.warn('[sepet] saklanan sepet çözülemedi:', e);
  }
  if (!Array.isArray(kayitlar)) {
    console.warn('[sepet] saklanan sepet okunamadı, boş sepetle açılıyor');
    return [];
  }
  kayitlar = kayitlar.filter(Boolean);
  if (!hasCatalog()) return kayitlar;
  return kayitlar.flatMap((kayit) => {
    const anahtar = katalogAnahtari(kayit);
    return anahtar ? [{ ...buildCheckoutLineItem(anahtar), qty: kayit.qty }] : [];
  });
}

let cart = sepetiYukle();

function saveCart() {
  localStorage.setItem('suite_cart', JSON.stringify(cart));
  updateCartBadge();
  renderCartDrawer();
}

function updateCartBadge() {
  const count = cart.reduce((acc, item) => acc + item.qty, 0);
  const badges = document.querySelectorAll('.cart-badge');
  badges.forEach(b => {
    b.textContent = count;
    b.style.display = count > 0 ? 'inline-block' : 'none';
  });
}

function addToCart(productId, autoOpen = true) {
  const prod = DB[productId];
  if (!prod) {
    showToast('⚠️ ' + (hasCatalog()
      ? ceviri('s2SpEklenemiyor', 'Bu ürün şu anda sepete eklenemiyor.')
      : ceviri('s2SpKatalogYok', 'Ürün kataloğu yüklenemedi (catalog.js). Sayfayı yenilemeyi deneyin.')));
    return;
  }

  const existing = cart.find(item => item.id === prod.id || item.slug === productId || item.id === productId);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      id: prod.id,
      slug: prod.slug || productId,
      icon: prod.icon,
      priceTry: prod.priceTry,
      priceUsd: prod.priceUsd,
      polarPriceId: prod.polarPriceId,
      productId: prod.productId || prod.id,
      checkoutUrl: prod.checkoutUrl,
      qty: 1
    });
  }

  saveCart();
  const name = getProductName(productId);
  showToast(`🛒 ${name}`);
  if (typeof window.trackEvent === 'function') {
    window.trackEvent('Ecommerce', 'add_to_cart', name, prod.priceTry);
  }
  if (autoOpen) openCart();
}

function removeFromCart(productId) {
  const prod = DB[productId];
  const targetId = prod ? prod.id : productId;
  cart = cart.filter(item => item.id !== targetId && item.id !== productId && item.slug !== productId);
  saveCart();
  if (typeof window.trackEvent === 'function') {
    window.trackEvent('Ecommerce', 'remove_from_cart', productId);
  }
}

function updateQty(productId, delta) {
  const prod = DB[productId];
  const targetId = prod ? prod.id : productId;
  const item = cart.find(i => i.id === targetId || i.id === productId || i.slug === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    removeFromCart(productId);
  } else {
    saveCart();
  }
}

// Fiyatlar yalnız USD: Polar USD tahsil eder, kartın bankası kendi kuruyla çevirir (yerel para tutarları kurdan koptuğu için kaldırıldı).
function usd(n) { return '$' + Number(n).toFixed(2); }

function getCartTotal() {
  const totalTry = cart.reduce((acc, item) => acc + (item.priceTry * item.qty), 0);
  const totalUsd = cart.reduce((acc, item) => acc + (item.priceUsd * item.qty), 0);
  return { totalTry, totalUsd };
}

function renderCartDrawer() {
  const drawerBody = document.getElementById('cart-drawer-items');
  const subtotalEl = document.getElementById('cart-drawer-subtotal');
  if (!drawerBody || !subtotalEl) return;

  const emptyText = typeof t === 'function' ? t('cartEmpty') : 'Sepetinizde henüz ürün bulunmuyor.';
  const exploreText = typeof t === 'function' ? t('cartExploreStore') : 'Mağazayı İncele →';
  const removeText = typeof t === 'function' ? t('s2Kaldir') : 'Kaldır';

  if (cart.length === 0) {
    drawerBody.innerHTML = `
      <div class="cart-empty-state">
        <div style="font-size: 3rem; margin-bottom: 12px;">🛒</div>
        <p>${emptyText}</p>
        <a href="/store/" style="display: inline-block; margin-top: 14px; color: var(--accent-cyan); font-weight: 700;">${exploreText}</a>
      </div>
    `;
    subtotalEl.textContent = '$0.00';
    return;
  }

  if (!hasCatalog()) {
    drawerBody.innerHTML = `<div class="cart-empty-state"><p>${ceviri('s2SpKatalogYok', 'Ürün kataloğu yüklenemedi (catalog.js). Sayfayı yenilemeyi deneyin.')}</p></div>`;
    subtotalEl.textContent = '—';
    return;
  }

  let html = '';
  cart.forEach(item => {
    const itemName = getProductName(item.id);
    html += `
      <div class="cart-item">
        <div class="cart-item-icon">${item.icon}</div>
        <div class="cart-item-details">
          <div class="cart-item-title">${itemName}</div>
          <div class="cart-item-price">${usd(item.priceUsd)} × ${item.qty}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <button onclick="updateQty('${item.id}', -1)" style="background: #302A23; border: none; color: #fff; width: 24px; height: 24px; border-radius: 6px; cursor: pointer;">-</button>
          <span style="font-weight: 700;">${item.qty}</span>
          <button onclick="updateQty('${item.id}', 1)" style="background: #302A23; border: none; color: #fff; width: 24px; height: 24px; border-radius: 6px; cursor: pointer;">+</button>
        </div>
        <button class="cart-item-remove" onclick="removeFromCart('${item.id}')" title="${removeText}" aria-label="${removeText}">✕</button>
      </div>
    `;
  });

  const totals = getCartTotal();
  drawerBody.innerHTML = html;
  subtotalEl.textContent = usd(totals.totalUsd);
}

function openCart() {
  const overlay = document.getElementById('cart-overlay');
  const drawer = document.getElementById('cart-drawer');
  if (overlay && drawer) {
    renderCartDrawer();
    overlay.classList.add('active');
    drawer.classList.add('active');
  }
}

function closeCart() {
  const overlay = document.getElementById('cart-overlay');
  const drawer = document.getElementById('cart-drawer');
  if (overlay && drawer) {
    overlay.classList.remove('active');
    drawer.classList.remove('active');
  }
}

// Checkout Modal Handlers
let selectedPaymentMethod = 'polar';

function selectPaymentMethod(method) {
  selectedPaymentMethod = method;
  document.querySelectorAll('.payment-method-card').forEach(c => {
    c.classList.toggle('selected', c.dataset.method === method);
  });
}

// checkoutItems: modal'ın GERÇEKTEN neyi checkout edeceğini tutar.
// Faz 4 bug düzeltmesi: eskiden singleProductId verildiğinde addToCart()
// çağrılıyordu — bu, kalıcı sepete (localStorage) ekliyordu ve modal
// SEPETİN TAMAMINI gösteriyordu, ama submitCheckout() her zaman sadece
// cart[0]'ı (ilk ürünü) Polar'a gönderiyordu. Sonuç: müşteri "Satın Al"a
// bastığında, sepette daha önce kalan başka bir ürün varsa, modal ikisinin
// TOPLAMINI gösterip sadece BİRİNİN checkout linkine yönlendiriyordu —
// gerçek bir tıklama testiyle (g6-click-test.js) yakalandı. Artık tek
// ürünlü "Satın Al" kalıcı sepete hiç dokunmuyor; kendi geçici listesini
// kullanıyor.
let checkoutItems = [];

function buildCheckoutLineItem(productId) {
  const prod = DB[productId];
  if (!prod) return null;
  return {
    id: prod.id,
    slug: prod.slug || productId,
    icon: prod.icon,
    priceTry: prod.priceTry,
    priceUsd: prod.priceUsd,
    polarPriceId: prod.polarPriceId,
    productId: prod.productId || prod.id,
    checkoutUrl: prod.checkoutUrl,
    qty: 1
  };
}

// Yönlendirme sırasında ödeme düğmesi kilitlenir ve metni değişir; ilk hâli burada tutulur.
let odemeDugmesiIlk = null;

function odemeDugmesiSifirla() {
  const dugme = document.getElementById('btn-submit-order');
  if (!dugme || odemeDugmesiIlk === null) return;
  dugme.innerHTML = odemeDugmesiIlk;
  dugme.disabled = false;
  odemeDugmesiIlk = null;
}

// Polar'dan geri tuşuyla dönen sayfa bellekten aynen gelir (kilitli düğme, açık pencere). Pencere kapatılır;
// müşteri ödemeyi yeniden kendisi başlatır.
window.addEventListener('pageshow', (e) => {
  if (!e.persisted || odemeDugmesiIlk === null) return;
  odemeDugmesiSifirla();
  closeCheckoutModal();
});

function openCheckoutModal(singleProductId = null) {
  closeCart();
  odemeDugmesiSifirla();

  if (singleProductId) {
    // Tekli "Satın Al" — kalıcı sepete DOKUNMAZ, sadece bu ürünü checkout eder.
    const item = buildCheckoutLineItem(singleProductId);
    if (!item) {
      // Ürün kataloğu yoksa ya da ürün bilinmiyorsa kullanıcıya SEBEBİNİ söyle.
      // Önceden burada sessizce dönüyordu; ekranda hiçbir iz kalmıyordu.
      showToast('⚠️ ' + (hasCatalog()
        ? ceviri('s2SpAlinamiyor', 'Bu ürün şu anda satın alınamıyor. Lütfen daha sonra tekrar deneyin.')
        : ceviri('s2SpKatalogYok', 'Ürün kataloğu yüklenemedi (catalog.js). Sayfayı yenilemeyi deneyin.')));
      return;
    }
    checkoutItems = [item];
  } else {
    // Sepet çekmecesinden "Siparişi Tamamla" — mevcut sepeti kullanır.
    if (cart.length === 0) {
      showToast('⚠️ ' + ceviri('cartEmpty', 'Sepetiniz boş.'));
      return;
    }
    if (!hasCatalog()) {
      showToast('⚠️ ' + ceviri('s2SpKatalogYok', 'Ürün kataloğu yüklenemedi (catalog.js). Sayfayı yenilemeyi deneyin.'));
      return;
    }
    // Polar checkout linkleri TEK ürün/fiyata bağlıdır — birden fazla
    // FARKLI ürün varsa submitCheckout sessizce sadece ilkini gönderirdi
    // (aynı bug). Bunun yerine burada uyarıp durduruyoruz.
    if (cart.length > 1) {
      showToast('⚠️ ' + ceviri('s2SpCokUrun', 'Sepetinizde birden fazla farklı ürün var. Lütfen tek tek satın alın veya Zen Cinema + Clean Capture Paketi\'ni tercih edin.'));
      openCart();
      return;
    }
    checkoutItems = cart;
  }

  const modal = document.getElementById('checkout-modal');
  const summaryEl = document.getElementById('checkout-order-summary');
  const totalEl = document.getElementById('checkout-total-amount');

  if (summaryEl && totalEl) {
    const totalUsd = checkoutItems.reduce((acc, item) => acc + (item.priceUsd * item.qty), 0);
    summaryEl.innerHTML = checkoutItems.map(i => {
      const itemName = getProductName(i.id);
      return `<div style="display:flex; justify-content:space-between; margin-bottom:6px;"><span>${i.icon} ${itemName} (${i.qty}x)</span><strong>${usd(i.priceUsd * i.qty)}</strong></div>`;
    }).join('');
    totalEl.textContent = usd(totalUsd);
  }

  if (modal) {
    // Re-apply language to ensure modal fields are 100% translated
    if (typeof applyLanguage === 'function') {
      applyLanguage(currentLang);
    }
    modal.classList.add('active');
    if (typeof window.trackEvent === 'function') {
      window.trackEvent('Ecommerce', 'checkout_modal_opened', checkoutItems[0].id);
    }
  }
}

function closeCheckoutModal() {
  const modal = document.getElementById('checkout-modal');
  if (modal) modal.classList.remove('active');
}

// Klavye: Esc açık ödeme penceresini, değilse sepet çekmecesini kapatır; çekmece kapanınca odak sepet düğmesine döner (ARY-06).
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  const modal = document.getElementById('checkout-modal');
  if (modal && modal.classList.contains('active')) {
    closeCheckoutModal();
    return;
  }
  const drawer = document.getElementById('cart-drawer');
  if (drawer && drawer.classList.contains('active')) {
    closeCart();
    const dugme = document.querySelector('.cart-nav-btn');
    if (dugme) dugme.focus();
  }
});

// Sepetten başlatılan ödemenin ürün kimlikleri (localStorage).
const BEKLEYEN_ODEME = 'suite_checkout_pending';

// Checkout Submission — doğrudan Polar'ın gerçek checkout linkine gider.
// Hiçbir ara backend çağrısı yok; buy.polar.sh dışında hiçbir adrese POST atılmaz.
async function submitCheckout(event) {
  if (event) event.preventDefault();

  const email = document.getElementById('checkout-email')?.value?.trim();
  const termsAccepted = document.getElementById('checkout-terms')?.checked;
  const btnSubmit = document.getElementById('btn-submit-order');

  if (!email || !email.includes('@')) {
    alert(ceviri('s2SpEposta', 'Lütfen geçerli bir e-posta adresi girin.'));
    return;
  }

  if (!termsAccepted) {
    alert(ceviri('s2SpKosul', 'Lütfen kullanım koşullarını ve gizlilik politikasını kabul edin.'));
    return;
  }

  // checkoutItems modal acilirken doldurulur (openCheckoutModal) — tekli
  // "Satin Al" icin kalici sepetten BAGIMSIZDIR (Faz 4 bug duzeltmesi).
  // Yedek ürün YOK: müşteri seçmediği bir ürünün (sepetteki başka ürün, paket) ödemesine gönderilmez.
  const item = checkoutItems[0];
  if (!item) {
    if (btnSubmit) { btnSubmit.disabled = false; }
    showToast('⚠️ ' + ceviri('s2SpBaglantiYok', 'Ödeme bağlantısı bulunamadı. Lütfen mağazadan tekrar deneyin.'));
    return;
  }
  // Bağlantı yalnız katalogdan okunur; satırdaki kopyaya güvenilmez.
  const directCheckoutUrl = DB[katalogAnahtari(item)]?.checkoutUrl;
  // ASLA tanımsız bir adrese yönlendirme. Eskiden burası "undefined"e
  // gidebiliyordu; kullanıcı ödeme ekranı yerine 404 alıyordu.
  if (!directCheckoutUrl) {
    if (btnSubmit) { btnSubmit.disabled = false; }
    showToast('⚠️ ' + ceviri('s2SpBaglantiUretilemedi', 'Ödeme bağlantısı üretilemedi. Lütfen mağazadan tekrar deneyin.'));
    return;
  }

  if (typeof window.trackEvent === 'function') {
    window.trackEvent('Ecommerce', 'polar_checkout_redirect', item.id, item.priceTry);
  }

  if (btnSubmit) {
    if (odemeDugmesiIlk === null) odemeDugmesiIlk = btnSubmit.innerHTML;
    btnSubmit.disabled = true;
    btnSubmit.textContent = '🔒 ' + ceviri('s2SpYonlendiriliyor', 'Polar Güvenli Ödemeye Yönlendiriliyor...');
  }

  const checkoutUrlWithEmail = email ? `${directCheckoutUrl}?customer_email=${encodeURIComponent(email)}` : directCheckoutUrl;

  // Sepet burada TEMİZLENMEZ: müşteri ödemeden vazgeçip dönebilir. Yalnız sepet akışında
  // ödemeye gidenler not edilir; tekli "Satın Al" eski notu siler (kalıcı sepete dokunmaz).
  if (checkoutItems === cart) {
    localStorage.setItem(BEKLEYEN_ODEME, JSON.stringify(checkoutItems.map(i => i.id)));
  } else {
    localStorage.removeItem(BEKLEYEN_ODEME);
  }
  window.location.href = checkoutUrlWithEmail;
}

// Başarılı dönüşte (?success=true) yalnız sepetten ödenen ürünler çıkar.
function odenenleriSepettenCikar() {
  const kayit = localStorage.getItem(BEKLEYEN_ODEME);
  if (!kayit) return;
  localStorage.removeItem(BEKLEYEN_ODEME);
  const odenen = JSON.parse(kayit);
  cart = cart.filter(i => !odenen.includes(i.id));
  saveCart();
}

// order-success-modal artık otomatik açılmıyor (bkz. DOMContentLoaded), ama
// index.html/store.html'deki kapatma butonu bu fonksiyona onclick ile bağlı —
// kaldırılırsa ReferenceError verir, o yüzden stub olarak kalıyor.
function closeSuccessModal() {
  const modal = document.getElementById('order-success-modal');
  if (modal) modal.classList.remove('active');
}

// Global Toast Notification Helper
function showToast(message) {
  let toast = document.getElementById('portal-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'portal-toast';
    toast.style.cssText = 'position:fixed;bottom:24px;right:24px;background:#10b981;color:#fff;padding:12px 20px;border-radius:10px;font-weight:700;font-size:0.9rem;box-shadow:0 10px 25px rgba(0,0,0,0.5);z-index:999999;transition:opacity 0.3s, transform 0.3s;opacity:0;transform:translateY(10px);pointer-events:none;';
    document.body.appendChild(toast);
  }
  toast.innerText = message;
  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
  }, 3000);
}

// Global Copy Helper
function copyLicenseKey(key) {
  const elleKopyala = () => prompt(ceviri('s2SpAnahtarin', 'Lisans Anahtarınız:'), key);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(key).then(() => {
      showToast('✅ ' + ceviri('s2SpKopyalandi', 'Lisans anahtarı kopyalandı!'));
    }).catch(() => {
      // Pano izni yoksa anahtar elle kopyalansın diye kutuda gösterilir; hata yutulmuyor, yol değişiyor.
      elleKopyala();
    });
  } else {
    elleKopyala();
  }
}

// Kullanıcı girdisini HTML'e basmadan önce kaçışla (XSS önlemi)
function htmlKacis(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Self-Service License Recovery
// Kimliksiz e-posta sorgusu YOK (başkasının anahtarını döndürmez). Yalnızca
// kullanıcının elindeki anahtarı doğrudan Polar'ın public validate ucuna karşı
// doğrular — hiçbir ara backend'e uğramaz.
async function searchLicenses(event) {
  if (event) {
    try { event.preventDefault(); } catch (e) {}
    try { event.stopPropagation(); } catch (e) {}
  }
  const inputEl = document.getElementById('recovery-query');
  const resultsEl = document.getElementById('recovery-results');
  if (!resultsEl) return false;
  // Metinler i18n.js (s2Lk*, 4 dil; kaynak araclar/site-metin.mjs). Renkler site.css değişkenleri.
  const m = ceviri;
  const kutu = (renk, icerik) => `<div style="border:1px solid ${renk};border-radius:12px;padding:14px;margin-top:12px;text-align:left;font-size:.92rem;line-height:1.55;color:var(--yazi)">${icerik}</div>`;

  const rawQuery = inputEl?.value?.trim();
  if (!rawQuery) {
    resultsEl.innerHTML = kutu('var(--cizgi2)', m('s2LkBos', 'Polar müşteri portalındaki lisans anahtarını yapıştır.'));
    inputEl?.focus();
    return false;
  }
  if (rawQuery.includes('@')) {
    resultsEl.innerHTML = kutu('var(--vurgu-koyu)', m('s2LkEposta', 'Güvenlik için e-postayla sorgu yapılmaz. Anahtarın Polar müşteri portalında.'));
    return false;
  }

  resultsEl.innerHTML = `<div style="color:var(--sonuk);padding:12px">${m('s2LkBekle', "Polar'da doğrulanıyor…")}</div>`;
  try {
    const resp = await fetch(POLAR_VALIDATE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: rawQuery, organization_id: POLAR_ORGANIZATION_ID })
    });
    const data = await resp.json();
    if (resp.ok && (data.status === 'granted' || data.status === 'active' || data.id)) {
      resultsEl.innerHTML = kutu('var(--yesil)', `
        <div style="color:var(--yesil);font-weight:700;margin-bottom:6px">✓ ${m('s2LkGecerli', 'Anahtar geçerli')}</div>
        <div style="font-family:ui-monospace,monospace;font-weight:700;margin:8px 0;word-break:break-all;color:var(--vurgu-acik)">${htmlKacis(rawQuery)}</div>
        <button type="button" class="dugme" data-anahtar="${htmlKacis(rawQuery)}" onclick="copyLicenseKey(this.dataset.anahtar)">${m('s2LkKopyala', 'Anahtarı kopyala')}</button>`);
    } else if (resp.status >= 500 || resp.status === 429) {
      resultsEl.innerHTML = kutu('var(--cizgi2)', m('s2LkHata', "Polar'a şu an ulaşılamadı. Biraz sonra tekrar dene."));
    } else {
      resultsEl.innerHTML = kutu('var(--kirmizi)', m('s2LkGecersiz', "Bu anahtar Polar'da geçerli bir lisans olarak bulunamadı."));
    }
  } catch (e) {
    console.warn('[lisans-sorgu] Polar isteği başarısız:', e);
    resultsEl.innerHTML = kutu('var(--cizgi2)', m('s2LkHata', "Polar'a şu an ulaşılamadı. Biraz sonra tekrar dene."));
  }
  return false;
}

// ── Anahtar teslim yöntemi: GELECEKTE DEĞİŞTİRMEK İÇİN TEK YER ───────────────
// 'portal': Anahtar Polar müşteri portalında durur; başarı paneli portala yönlendirir.
//           (06.10.2026 gerçek durum: Polar ayrı bir "lisans anahtarı e-postası"
//            YOLLAMAZ; yalnız sipariş onayı gider, anahtar portaldadır.)
// 'email' : İleride Polar ya da kendi backend'imiz anahtarı e-postayla yollarsa
//           bu değeri 'email' yap; panel "anahtar e-postana gönderildi" der.
// Yöntemi değiştirmek: yalnız ANAHTAR_TESLIM.yontem'i düzenle, başka yere dokunma.
const ANAHTAR_TESLIM = {
  yontem: 'portal',
  portalUrl: 'https://polar.sh/anil-aksu/portal', // müşteri e-postasıyla girip anahtarını görür
  destek: 'support@forfor.site'
};

// Ödeme sonrası başarı paneli (toast değil; kullanıcı anahtarını NASIL alacağını net görür).
// Hiçbir anahtar UYDURULMAZ; yalnız gerçek teslim yoluna yönlendirir.
function odemeBasariPaneli(urunAd) {
  if (document.getElementById('odeme-basari')) return;
  const portal = ANAHTAR_TESLIM.yontem === 'portal';
  const ov = document.createElement('div');
  ov.id = 'odeme-basari';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(8,7,5,.72);backdrop-filter:blur(6px)';
  // Metinler i18n.js (s2Od*, 4 dil; kaynak araclar/site-metin.mjs). t() yoksa Türkçe yedek.
  const m = ceviri;
  const urunSatiri = urunAd ? `<div style="margin:0 0 6px;font-size:13px;color:#F2C987">${htmlKacis(urunAd)}</div>` : '';
  const anaMetin = portal
    ? m('s2OdPortal', 'Pro lisans anahtarın Polar müşteri portalında hazır.')
    : m('s2OdEposta', 'Pro lisans anahtarın e-postana gönderildi.');
  const cta = portal
    ? `<a href="${ANAHTAR_TESLIM.portalUrl}" target="_blank" rel="noopener" style="display:inline-block;background:linear-gradient(180deg,#F2C987,#D9A864);color:#17120A;font-weight:700;padding:13px 22px;border-radius:12px;text-decoration:none">${m('s2OdGor', 'Anahtarımı gör →')}</a>`
    : '';
  ov.innerHTML =
    `<div style="max-width:440px;width:100%;background:#1D1A16;border:1px solid rgba(255,240,220,.15);border-radius:18px;padding:26px 24px;box-shadow:0 20px 60px #0009;color:#EEE8DC;text-align:center;font-family:inherit">
       <div style="font-size:40px;line-height:1;margin-bottom:10px">🎉</div>
       <h3 style="margin:0 0 6px;font-size:20px">${m('s2OdBaslik', 'Teşekkürler! Ödemen alındı')}</h3>
       ${urunSatiri}
       <p style="margin:0 0 18px;font-size:14.5px;line-height:1.55;color:#A9A092">${anaMetin}</p>
       ${cta}
       <div style="margin-top:16px;font-size:12.5px;color:#A9A092">${m('s2OdSorun', 'Sorun olursa:')} <a href="mailto:${ANAHTAR_TESLIM.destek}" style="color:#F2C987">${ANAHTAR_TESLIM.destek}</a></div>
       <button type="button" id="odeme-basari-kapat" style="margin-top:14px;background:transparent;border:1px solid #ffffff33;color:#A9A092;padding:9px 16px;border-radius:10px;cursor:pointer">${m('s2Kapat', 'Kapat')}</button>
     </div>`;
  document.body.appendChild(ov);
  const kapat = () => ov.remove();
  ov.querySelector('#odeme-basari-kapat').addEventListener('click', kapat);
  ov.addEventListener('click', (e) => { if (e.target === ov) kapat(); });
}

// Initialization & Post-Payment Handler
document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge();
  renderCartDrawer();

  // Polar checkout'tan başarıyla dönen kullanıcı. Anahtar UYDURULMAZ; gerçek
  // teslim yolu ANAHTAR_TESLIM ile yönetilir (şu an: Polar müşteri portalı).
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('success') === 'true') {
    const urun = urlParams.get('product') || '';
    window.history.replaceState({}, document.title, window.location.pathname);
    odenenleriSepettenCikar();
    if (typeof window.trackEvent === 'function') {
      window.trackEvent('Ecommerce', 'purchase_success', urun || 'unknown', 0);
    }
    const ad = (DB[urun] && (DB[urun].nameKey ? '' : DB[urun].name)) || '';
    setTimeout(() => odemeBasariPaneli(ad), 300);
  }
});
