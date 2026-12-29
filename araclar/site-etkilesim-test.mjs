// Site etkileşim testi: sepet, ödeme penceresi, dil değişimi, mobil menü, SSS. Yerel sunucu, ağa ödeme isteği gitmez.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Tarayıcı seçimi eklenti testleriyle ortak (kurulu Chrome; başkası için EKLENTI_CHROME).
import { tarayiciAc } from 'file:///D:/extension/scripts/eklenti-tarayici.mjs';
// Sınanan ağaç bu betiğin ağacıdır (başka bir kopya değil).
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CIKTI = path.join(process.env.TEMP, 'site-etkilesim'); fs.mkdirSync(CIKTI, { recursive: true });
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };
const s = http.createServer((q, c) => {
  let u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (!u.startsWith('/store')) { c.writeHead(404); return c.end(); }
  u = u.slice(6) || '/';
  let p = path.join(KOK, u);
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, u === '/' ? 'store.html' : 'index.html');
  if (!fs.existsSync(p)) { c.writeHead(404); return c.end(); }
  c.writeHead(200, { 'content-type': TUR[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(c);
}).listen(0);
const URL0 = `http://127.0.0.1:${s.address().port}`;
const b = await tarayiciAc({ headless: true });
let gecti = 0, kaldi = 0;
const ok = (ad, kosul, ek = '') => { if (kosul) { gecti++; console.log('  ✓ ' + ad); } else { kaldi++; console.log('  ✗ ' + ad + (ek ? ' — ' + ek : '')); } };
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const p = await b.newPage();
  const hatalar = [];
  p.on('pageerror', (e) => hatalar.push(e.message));
  // Ödeme isteğini dışarı çıkarmadan yakala.
  await p.setRequestInterception(true);
  const disari = [];
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith(URL0) && !u.includes('fonts.g')) { disari.push(u); return r.abort(); } r.continue(); });
  await p.setViewport({ width: 1440, height: 900 });
  await p.evaluateOnNewDocument(() => { try { localStorage.clear(); localStorage.setItem('suite_lang', 'tr'); } catch (e) {} });
  await p.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });

  // Sepete ekle → rozet
  await p.click('.product-card .price-cart');
  await bekle(400);
  const rozet = await p.$eval('#nav-cart-badge', (e) => ({ g: getComputedStyle(e).display !== 'none', m: e.textContent.trim() }));
  ok('sepete ekle: rozet 1 gösteriyor', rozet.g && rozet.m === '1', JSON.stringify(rozet));
  await p.click('.cart-nav-btn');
  await bekle(700);
  const cekmece = await p.$eval('#cart-drawer', (e) => ({ acik: e.classList.contains('active'), x: Math.round(e.getBoundingClientRect().left), urun: e.querySelectorAll('.cart-item').length }));
  ok('sepet çekmecesi açıldı, 1 ürün', cekmece.acik && cekmece.urun === 1 && cekmece.x < 1440, JSON.stringify(cekmece));
  await p.screenshot({ path: path.join(CIKTI, 'etk-1-sepet.png') });
  await p.click('.cart-drawer-footer .btn-primary');
  await bekle(600);
  const modal = await p.$eval('#checkout-modal', (e) => ({ acik: e.classList.contains('active'), ozet: e.querySelector('#checkout-order-summary').textContent.trim().slice(0, 60), toplam: e.querySelector('#checkout-total-amount').textContent }));
  ok('ödeme penceresi açıldı, özet ve toplam dolu', modal.acik && modal.ozet.length > 3 && /\d/.test(modal.toplam), JSON.stringify(modal));
  await p.screenshot({ path: path.join(CIKTI, 'etk-2-odeme.png') });
  await p.type('#checkout-email', 'deneme@example.com');
  ok('koşullar kutusu işaretsiz gelir (açık onay)', await p.$eval('#checkout-terms', (e) => !e.checked));
  await p.click('#checkout-terms');
  await p.click('#btn-submit-order');
  await bekle(1500);
  ok('Ödemeye geç: Polar ödeme adresine yönlendirme denendi (engellendi)', disari.some((u) => /polar\.sh/.test(u)), disari.slice(0, 3).join(' | '));
  await p.keyboard.press('Escape');

  // Dil: EN → başlık ve görsel
  await p.goto(URL0 + '/store/zen-cinema-pro/', { waitUntil: 'networkidle2' });
  await p.select('#lang-switch', 'en');
  await bekle(500);
  const en = await p.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), img: document.querySelector('.galeri img').getAttribute('src') }));
  ok('EN: başlık İngilizce', /Learn without/.test(en.h1), en.h1);
  ok('EN: ekran görüntüleri İngilizce', /v110-en-/.test(en.img), en.img);
  await p.select('#lang-switch', 'tr');
  await bekle(300);
  const tr = await p.evaluate(() => document.querySelector('.galeri img').getAttribute('src'));
  ok('TR\'ye dönünce görseller Türkçe', /v110-tr-/.test(tr), tr);
  const bos = await p.evaluate(() => ['en', 'es', 'de'].flatMap((d) => { applyLanguage(d); return [...document.querySelectorAll('[data-i18n]')].filter((e) => !e.textContent.trim()).map((e) => d + ':' + e.dataset.i18n); }));
  ok('ES/DE/EN: boş kalan metin yok', bos.length === 0, bos.slice(0, 5).join(', '));
  // Her sayfa, her dilde: html lang o dil; Türkçe dışında büyük harf Türkçe kuralla yapılmaz, Türkçe bağlantı metni kalmaz.
  const SAYFALAR = ['/store/', '/store/index.html', '/store/zen-cinema-pro/', '/store/screen-pdf-capture/', '/store/peekdrop/', '/store/privacy/', '/store/terms/', '/store/privacy.html', '/store/terms.html'];
  const d = await b.newPage();
  await d.setRequestInterception(true);
  d.on('request', (r) => { const u = r.url(); if (!u.startsWith(URL0) && !u.includes('fonts.g')) return r.abort(); r.continue(); });
  for (const sayfa of SAYFALAR) {
    await d.goto(URL0 + sayfa, { waitUntil: 'networkidle2' });
    const sonuc = await d.evaluate(() => ['en', 'es', 'de', 'tr'].map((dil) => {
      applyLanguage(dil);
      const metin = document.body.innerText;
      const kotu = dil === 'tr' ? null : metin.match(/EXTENSİON|PRİVACY|CİNEMA|STUDİO|Sürüm notları|Yazılar/g);
      const notlar = [...document.querySelectorAll('[data-urun-alan="notlar"] a')].map((a) => a.textContent);
      return { dil, htmlDili: document.documentElement.lang, kotu, notlar, yazilar: document.querySelector('a[href="https://forfor.site/yazilar"]')?.textContent };
    }));
    const yanlis = sonuc.filter((x) => x.htmlDili !== x.dil || x.kotu || !x.yazilar || x.notlar.some((n) => !n.trim())
      || (x.dil === 'en' && (x.yazilar !== 'Articles · Blog' || x.notlar.some((n) => n !== 'Release notes'))));
    ok(`${sayfa}: html lang ve bağlantı metinleri dile uyuyor`, yanlis.length === 0, JSON.stringify(yanlis));
  }
  // Öğe içinde görünmeyen metinler (sekme başlığı, meta açıklama, aria-label, title, alt): seçili dilde açılır,
  // Türkçeye dönünce ilk hâline gelir. Sepet çekmecesi dolu: sonradan üretilen etiketler de ölçülür.
  const gorunmeyen = () => d.evaluate(() => [document.title, document.querySelector('meta[name=description]').content,
    ...[...document.querySelectorAll('[aria-label],[title],img[alt]')].flatMap((e) => ['aria-label', 'title', 'alt'].map((a) => e.getAttribute(a)))].filter(Boolean));
  // Marka adı ve iki dilli seçici etiketi her dilde aynıdır.
  const turkce = (v) => v !== 'Dil / Language' && /[çğışöüÇĞİŞÖÜ]|Sepet|Kapat/.test(v.replaceAll('Anıl', ''));
  let dil0 = 'tr';
  await d.evaluateOnNewDocument(() => { localStorage.setItem('suite_cart', JSON.stringify([{ id: 'clean_capture', slug: 'clean_capture', icon: '', priceTry: 1, priceUsd: 1, qty: 1 }])); });
  for (const sayfa of SAYFALAR) {
    await d.goto(URL0 + sayfa, { waitUntil: 'networkidle2' });
    await d.evaluate((x) => applyLanguage(x), dil0);
    const trOnce = await gorunmeyen();
    await d.evaluate(() => localStorage.setItem('suite_lang', 'en'));
    await d.reload({ waitUntil: 'networkidle2' });
    const acilis = await gorunmeyen();
    const kalan = [...new Set(acilis.filter(turkce))];
    ok(`${sayfa}: EN açılışta başlık, açıklama ve etiketlerde Türkçe yok`, kalan.length === 0 && acilis.includes('Remove'), JSON.stringify(kalan));
    await d.evaluate(() => applyLanguage('tr'));
    const trSonra = await gorunmeyen();
    ok(`${sayfa}: TR'ye dönünce başlık, açıklama ve etiketler ilk hâlinde`, JSON.stringify(trSonra) === JSON.stringify(trOnce) && trSonra.includes('Kaldır'), JSON.stringify(trSonra.filter((v) => !trOnce.includes(v))));
  }
  await d.close();
  // Sepet ve ödeme bildirimleri (toast, uyarı kutusu, anahtar kutusu, ödeme düğmesi, e-posta ipucu): her yol tetiklenir.
  // TR dışındaki dillerde Türkçe metin kalmaz; her bildirim dolu ve diller arasında farklıdır.
  const bildirimler = async (dil, katalog) => {
    const baglam = await b.createBrowserContext();
    try {
      const n = await baglam.newPage();
      n.on('pageerror', (e) => hatalar.push(e.message));
      await n.setRequestInterception(true);
      n.on('request', (r) => { const u = r.url(); if (!u.startsWith(URL0) || (!katalog && u.includes('catalog.js'))) return r.abort(); r.continue(); });
      await n.evaluateOnNewDocument((x) => localStorage.setItem('suite_lang', x), dil);
      await n.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });
      return await n.evaluate(async (katalogVar) => {
        const o = {};
        let kutu = '';
        window.alert = (m) => { kutu = m; };
        window.prompt = (m) => { kutu = m; };
        const toast = () => document.getElementById('portal-toast').innerText;
        addToCart('yok'); o.eklenemiyor = toast();
        openCheckoutModal('yok'); o.alinamiyor = toast();
        if (!katalogVar) return o;
        openCheckoutModal(); o.bosSepet = toast();
        addToCart('clean_capture', false); addToCart('yt_accelerator', false); openCheckoutModal(); o.cokUrun = toast();
        const eposta = document.getElementById('checkout-email');
        o.ipucu = eposta.placeholder;
        openCheckoutModal('clean_capture');
        eposta.value = ''; await submitCheckout(); o.epostaUyari = kutu;
        eposta.value = 'a@example.com'; await submitCheckout(); o.kosulUyari = kutu;
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } });
        copyLicenseKey('x'); await new Promise((r) => setTimeout(r, 50)); o.kopyalandi = toast();
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
        copyLicenseKey('x'); o.anahtarKutusu = kutu;
        document.getElementById('checkout-terms').checked = true;
        const paket = PRODUCTS_DB.bundle_suite;
        cart = []; checkoutItems = [{ id: 'yok' }]; delete paket.checkoutUrl; await submitCheckout(); o.baglantiUretilemedi = toast();
        checkoutItems = []; delete PRODUCTS_DB.bundle_suite; await submitCheckout(); o.baglantiYok = toast();
        openCheckoutModal('clean_capture'); submitCheckout(); o.dugme = document.getElementById('btn-submit-order').textContent;
        return o;
      }, katalog);
    } finally { await baglam.close(); }
  };
  for (const katalog of [true, false]) {
    const ad = katalog ? 'katalog var' : 'katalog yok';
    const sonuc = {};
    for (const dil of ['tr', 'en', 'es', 'de']) sonuc[dil] = await bildirimler(dil, katalog);
    const yollar = Object.keys(sonuc.tr);
    for (const dil of ['en', 'es', 'de']) {
      // İspanyolca ü/ö, Almanca ü/ö kendi harfleridir: o dillerde yalnız Türkçeye özgü harf ve sözcük aranır.
      const iz = dil === 'en' ? /[çğışöüÇĞİŞÖÜ]|Sepet|adiniz|Lisans |Lütfen/ : /[ğışĞİŞ]|Sepet|adiniz|Lisans |Lütfen/;
      const kotu = yollar.filter((y) => !sonuc[dil][y] || iz.test(sonuc[dil][y]) || sonuc[dil][y] === sonuc.tr[y]);
      ok(`${dil.toUpperCase()} (${ad}): ${yollar.length} sepet/ödeme metni seçili dilde`, kotu.length === 0, JSON.stringify(kotu.map((y) => [y, sonuc[dil][y]])));
    }
    ok(`TR (${ad}): bildirimler Türkçe`, /sepete eklenemiyor|kataloğu yüklenemedi/.test(sonuc.tr.eklenemiyor)
      && (!katalog || (sonuc.tr.ipucu === 'adiniz@example.com' && /Yönlendiriliyor/.test(sonuc.tr.dugme) && /Lütfen/.test(sonuc.tr.kosulUyari))), JSON.stringify(sonuc.tr));
  }
  await p.evaluate(() => applyLanguage('tr'));

  // Polar'dan geri tuşuyla dönüş: pencere kapalı gelir; yeniden açınca ödeme düğmesi etkin ve ilk metnindedir.
  const g = await b.newPage();
  await g.setRequestInterception(true);
  g.on('request', (r) => { const u = r.url(); if (u.startsWith(URL0)) return r.continue(); if (u.includes('polar.sh')) return r.respond({ status: 200, contentType: 'text/html', body: 'polar' }); r.abort(); });
  await g.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });
  const dugme = () => g.$eval('#btn-submit-order', (e) => ({ kapali: e.disabled, metin: e.textContent.trim() }));
  await g.evaluate(() => { window.__ayniSayfa = true; applyLanguage('en'); openCheckoutModal('clean_capture'); document.getElementById('checkout-email').value = 'a@example.com'; document.getElementById('checkout-terms').checked = true; });
  const ilk = await dugme();
  await Promise.all([g.waitForNavigation(), g.evaluate(() => { setTimeout(submitCheckout, 50); })]);
  await g.goBack({ waitUntil: 'load' });
  await bekle(800);
  const donus = await g.evaluate(() => ({ bellekten: window.__ayniSayfa === true, pencere: document.getElementById('checkout-modal').classList.contains('active') }));
  await g.evaluate(() => openCheckoutModal('clean_capture'));
  const yeniden = await dugme();
  ok('geri dönüş: pencere kapalı, düğme etkin ve ilk metninde', !donus.pencere && !yeniden.kapali && yeniden.metin === ilk.metin, JSON.stringify({ ...donus, ilk, yeniden }));
  await g.evaluate(() => applyLanguage('tr'));
  await g.close();

  // Sepetin ömrü: ödemeden vazgeçen müşterinin sepeti durur; yalnız başarılı dönüş (?success=true) sepetten
  // ödenen ürünü çıkarır. Her senaryo temiz tarayıcı bağlamında koşar.
  const sepetSenaryosu = async (senaryo) => {
    const baglam = await b.createBrowserContext();
    try {
      const n = await baglam.newPage();
      n.on('pageerror', (e) => hatalar.push(e.message));
      const odeme = [];
      await n.setRequestInterception(true);
      n.on('request', (r) => { const u = r.url(); if (u.startsWith(URL0)) return r.continue(); if (u.includes('buy.polar.sh')) { odeme.push(u); return r.respond({ status: 200, contentType: 'text/html', body: 'polar' }); } r.abort(); });
      const magaza = (ek = '') => n.goto(URL0 + '/store/' + ek, { waitUntil: 'networkidle2' });
      const sepet = () => n.evaluate(() => JSON.parse(localStorage.getItem('suite_cart') || '[]').map((i) => i.slug + ':' + i.qty).join(','));
      // urun verilirse tekli "Satın al", verilmezse sepet akışı.
      const ode = async (urun) => {
        await n.evaluate((u) => { openCheckoutModal(u); document.getElementById('checkout-email').value = 'a@example.com'; document.getElementById('checkout-terms').checked = true; }, urun || null);
        await Promise.all([n.waitForNavigation(), n.evaluate(() => { setTimeout(submitCheckout, 50); })]);
      };
      await magaza();
      await n.evaluate(() => addToCart('clean_capture', false));
      return await senaryo({ n, magaza, sepet, ode, odeme });
    } finally { await baglam.close(); }
  };
  await sepetSenaryosu(async ({ n, magaza, sepet, ode }) => {
    await ode();
    await magaza();
    const vazgecti = await sepet();
    ok('ödemeden vazgeçip dönünce sepetteki ürün duruyor', vazgecti === 'clean_capture:1', vazgecti);
    // Ödeme beklerken sepete eklenen başka ürün başarılı dönüşte kalır.
    await n.evaluate(() => addToCart('yt_accelerator', false));
    await magaza('?success=true');
    const sonra = await sepet();
    const rozet = await n.$eval('#nav-cart-badge', (e) => e.textContent.trim());
    ok('başarılı dönüş: yalnız ödenen ürün sepetten çıkar, rozet güncel', sonra === 'yt_accelerator:1' && rozet === '1', `${sonra} rozet=${rozet}`);
    await n.evaluate(() => addToCart('clean_capture', false));
    await magaza('?success=true');
    const ikinci = await sepet();
    ok('başarılı dönüş adresi yeniden açılınca sepet silinmez', ikinci === 'yt_accelerator:1,clean_capture:1', ikinci);
  });
  await sepetSenaryosu(async ({ magaza, sepet, ode }) => {
    await ode(); await magaza();
    await ode('yt_accelerator'); await magaza('?success=true');
    const sonuc = await sepet();
    ok('vazgeçilen sepet ödemesinden sonra tekli satın alma sepete dokunmaz', sonuc === 'clean_capture:1', sonuc);
  });
  await sepetSenaryosu(async ({ n, sepet, odeme }) => {
    // Ödenecek liste boşsa ya da ürünün bağlantısı yoksa başka ürünün (sepet, paket) ödemesine gidilmez.
    const toastlar = await n.evaluate(async () => {
      document.getElementById('checkout-email').value = 'a@example.com'; document.getElementById('checkout-terms').checked = true;
      const toast = () => document.getElementById('portal-toast').innerText;
      checkoutItems = []; await submitCheckout(); const bos = toast();
      checkoutItems = [{ id: 'yok' }]; await submitCheckout();
      return [bos, toast()];
    });
    await bekle(500);
    ok('ödenecek ürün ya da bağlantı yoksa yönlendirme yok, uyarı var, sepet duruyor', odeme.length === 0 && /bulunamadı/.test(toastlar[0]) && /üretilemedi/.test(toastlar[1]) && await sepet() === 'clean_capture:1', JSON.stringify({ odeme, toastlar }));
  });

  // Saklanan sepetteki eski fiyat, simge ve ödeme bağlantısı kullanılmaz: hepsi katalogdan okunur.
  const ESKI = { id: 'eski-kimlik', slug: 'clean_capture', productId: 'eski-kimlik', icon: 'ESKI', priceTry: 1, priceUsd: 1, qty: 2, checkoutUrl: 'https://buy.polar.sh/eski' };
  const KALKMIS = { id: 'yok', slug: 'yok', productId: 'yok', icon: 'YOK', priceTry: 1, priceUsd: 1, qty: 1, checkoutUrl: 'https://buy.polar.sh/kalkmis' };
  const eskiSepet = async (katalogVar, senaryo) => {
    const baglam = await b.createBrowserContext();
    try {
      const n = await baglam.newPage();
      n.on('pageerror', (e) => hatalar.push(e.message));
      const odeme = [];
      await n.setRequestInterception(true);
      n.on('request', (r) => { const u = r.url(); if (u.includes('buy.polar.sh')) { odeme.push(u); return r.respond({ status: 200, contentType: 'text/html', body: 'polar' }); } if (!u.startsWith(URL0) || (!katalogVar && u.includes('catalog.js'))) return r.abort(); r.continue(); });
      await n.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });
      await n.evaluate((kayit) => { localStorage.setItem('suite_lang', 'tr'); localStorage.setItem('suite_cart', JSON.stringify(kayit)); }, [ESKI, KALKMIS]);
      await n.reload({ waitUntil: 'networkidle2' });
      return await senaryo({ n, odeme });
    } finally { await baglam.close(); }
  };
  await eskiSepet(true, async ({ n, odeme }) => {
    const gorunen = await n.evaluate(() => {
      openCart();
      const cekmece = document.getElementById('cart-drawer-items').textContent;
      const araToplam = document.getElementById('cart-drawer-subtotal').textContent;
      openCheckoutModal();
      const toplam = document.getElementById('checkout-total-amount').textContent;
      const ozet = document.getElementById('checkout-order-summary').textContent;
      const urun = PRODUCTS_DB.clean_capture;
      return { cekmece, araToplam, toplam, ozet, beklenen: usd(urun.priceUsd * 2), baglanti: urun.checkoutUrl };
    });
    ok('eski sepet: fiyat, simge ve toplam katalogdan; katalogda olmayan ürün düşer', gorunen.araToplam === gorunen.beklenen && gorunen.toplam === gorunen.beklenen && !/ESKI|YOK|\$1\.00/.test(gorunen.cekmece + gorunen.ozet), JSON.stringify(gorunen));
    await n.evaluate(() => { document.getElementById('checkout-email').value = 'a@example.com'; document.getElementById('checkout-terms').checked = true; });
    await Promise.all([n.waitForNavigation(), n.evaluate(() => { setTimeout(submitCheckout, 50); })]);
    ok('eski sepet: ödeme katalogdaki bağlantıya gider', odeme.length === 1 && odeme[0].startsWith(gorunen.baglanti + '?'), JSON.stringify(odeme));
  });
  await eskiSepet(false, async ({ n, odeme }) => {
    const sonuc = await n.evaluate(async () => {
      openCart();
      const cekmece = document.getElementById('cart-drawer-items').textContent;
      const araToplam = document.getElementById('cart-drawer-subtotal').textContent;
      openCheckoutModal();
      const pencere = document.getElementById('checkout-modal').classList.contains('active');
      const toast = document.getElementById('portal-toast')?.innerText || '';
      document.getElementById('checkout-email').value = 'a@example.com'; document.getElementById('checkout-terms').checked = true;
      checkoutItems = cart; await submitCheckout();
      return { cekmece, araToplam, pencere, toast, sepet: JSON.parse(localStorage.getItem('suite_cart')).length };
    });
    await bekle(500);
    ok('katalog yok: eski fiyat gösterilmez, ödeme açılmaz, saklanan sepet durur', odeme.length === 0 && !sonuc.pencere && sonuc.araToplam === '—' && !/\$|NaN/.test(sonuc.cekmece) && /kataloğu yüklenemedi/.test(sonuc.cekmece) && /kataloğu yüklenemedi/.test(sonuc.toast) && sonuc.sepet === 2, JSON.stringify({ odeme, ...sonuc }));
  });

  // Okunamayan sepet kaydı betiği durdurmaz: boş sepetle açılır, tekli "Satın Al" çalışır.
  {
    const baglam = await b.createBrowserContext();
    try {
      const n = await baglam.newPage();
      const bozukHata = [];
      n.on('pageerror', (e) => bozukHata.push(e.message));
      await n.setRequestInterception(true);
      n.on('request', (r) => (r.url().startsWith(URL0) ? r.continue() : r.abort()));
      await n.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });
      const sonuclar = [];
      for (const kayit of ['bozuk', '{}', 'null', '[null]']) {
        await n.evaluate((x) => localStorage.setItem('suite_cart', x), kayit);
        await n.reload({ waitUntil: 'networkidle2' });
        sonuclar.push(await n.evaluate((x) => {
          try {
            openCheckoutModal('clean_capture');
            const pencere = document.getElementById('checkout-modal').classList.contains('active');
            addToCart('clean_capture', false);
            return { kayit: x, pencere, sepet: cart.length };
          } catch (e) { return { kayit: x, hata: e.message }; }
        }, kayit));
      }
      ok('okunamayan sepet kaydı: sayfa açılır, satın alma ve sepete ekleme çalışır', bozukHata.length === 0 && sonuclar.every((x) => x.pencere && x.sepet === 1), JSON.stringify({ sonuclar, bozukHata }));
    } finally { await baglam.close(); }
  }

  // Telefon: menü
  const t = await b.newPage();
  await t.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await t.goto(URL0 + '/store/index.html', { waitUntil: 'networkidle2' });
  const once = await t.$eval('.menu', (e) => getComputedStyle(e).visibility);
  await t.tap('.menu-ac');
  await bekle(500);
  const sonra = await t.$eval('.menu', (e) => ({ v: getComputedStyle(e).visibility, n: e.querySelectorAll('a').length }));
  ok('telefon: menü kapalı başlar, düğmeyle açılır', once === 'hidden' && sonra.v === 'visible' && sonra.n === 5, `${once} → ${JSON.stringify(sonra)}`);
  await t.screenshot({ path: path.join(CIKTI, 'etk-3-tel-menu.png') });
  // Telefon: SSS
  await t.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });
  const sss = await t.evaluate(() => { const d = document.querySelectorAll('.sss details')[1]; d.querySelector('summary').click(); return d.open; });
  ok('SSS: soruya dokununca açılıyor', sss);
  // Peekdrop: ödeme yalnız sitedeki pencereden (doğrudan buy.polar.sh bağlantısı yok). Kurulum yolu urunler.json cws.yayinda'ya
  // göre: yayından önce "incelemede" (CWS bağlantısı yok), yayında yalnız ürünün kendi CWS bağlantısı.
  {
    const cwsKaydi = JSON.parse(fs.readFileSync(path.join(KOK, 'urunler.json'), 'utf8')).urunler.peekdrop.cws;
    const baglam = await b.createBrowserContext();
    try {
      const n = await baglam.newPage();
      n.on('pageerror', (e) => hatalar.push(e.message));
      const odeme = [];
      await n.setRequestInterception(true);
      n.on('request', (r) => { const u = r.url(); if (u.startsWith(URL0)) return r.continue(); if (u.includes('buy.polar.sh')) { odeme.push(u); return r.respond({ status: 200, contentType: 'text/html', body: 'polar' }); } r.abort(); });
      await n.evaluateOnNewDocument(() => { try { localStorage.clear(); localStorage.setItem('suite_lang', 'tr'); } catch (e) {} });
      await n.goto(URL0 + '/store/peekdrop/', { waitUntil: 'networkidle2' });
      const dogrudan = await n.evaluate(() => [...document.querySelectorAll('a[href]')].filter((a) => /buy\.polar\.sh/.test(a.href)).length);
      ok('Peekdrop sayfası: doğrudan buy.polar.sh bağlantısı yok', dogrudan === 0, String(dogrudan));
      const kur = await n.evaluate((adres) => { const a = [...document.querySelectorAll('a[href*="chromewebstore.google.com"]')]; return { cws: a.length, baska: a.filter((x) => x.href !== adres).length, inceleme: document.querySelectorAll('.inceleme').length }; }, cwsKaydi.url);
      ok('Peekdrop sayfası: kurulum yolu CWS yayın durumuyla uyumlu', cwsKaydi.yayinda ? kur.cws >= 1 && kur.baska === 0 && kur.inceleme === 0 : kur.cws === 0 && kur.inceleme >= 1, JSON.stringify({ yayinda: cwsKaydi.yayinda, ...kur }));
      await n.click('.kahraman .eylemler button[onclick^="openCheckoutModal"]');
      await bekle(500);
      const pencere = await n.$eval('#checkout-modal', (e) => ({ acik: e.classList.contains('active'), ozet: e.querySelector('#checkout-order-summary').textContent, toplam: e.querySelector('#checkout-total-amount').textContent }));
      ok('Peekdrop: Satın al ödeme penceresini açar, ürün adı ve $9.99', pencere.acik && /Peekdrop Pro/.test(pencere.ozet) && /9\.99/.test(pencere.toplam), JSON.stringify(pencere));
      await n.evaluate(() => { document.getElementById('checkout-email').value = 'a@example.com'; document.getElementById('checkout-terms').checked = true; });
      await Promise.all([n.waitForNavigation(), n.evaluate(() => { setTimeout(submitCheckout, 50); })]);
      ok('Peekdrop: Ödemeye geç Peekdrop Polar bağlantısına gider', odeme.length === 1 && /polar_cl_YSJUCBnx/.test(odeme[0]), odeme.join(' | '));
    } finally { await baglam.close(); }
  }
  // Page Monitor yerine (sabit İngilizce): kayıtlı dil Türkçe olsa da ortak parçalar İngilizce açılır, kayıtlı dil değişmez;
  // ücretsiz kurulum Peekdrop CWS'ine, Pro düğmesi Peekdrop ödeme penceresine gider.
  {
    const baglam = await b.createBrowserContext();
    try {
      const n = await baglam.newPage();
      n.on('pageerror', (e) => hatalar.push(e.message));
      await n.setRequestInterception(true);
      n.on('request', (r) => (r.url().startsWith(URL0) ? r.continue() : r.abort()));
      await n.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('pma')) { localStorage.clear(); localStorage.setItem('suite_lang', 'tr'); sessionStorage.setItem('pma', '1'); } } catch (e) {} });
      await n.goto(URL0 + '/store/peekdrop/page-monitor-alternative/', { waitUntil: 'networkidle2' });
      const d = await n.evaluate(() => ({ lang: document.documentElement.lang, kayit: localStorage.getItem('suite_lang'), magaza: document.querySelector('.menu a[href="/store/"]').textContent.trim(), secici: !!document.getElementById('lang-switch'), cws: [...document.querySelectorAll('a[href*="chromewebstore.google.com"]')].map((a) => a.href) }));
      ok('PMA: kayıtlı dil tr iken sayfa ve menü İngilizce, kayıt değişmedi', d.lang === 'en' && d.magaza === 'Store' && d.kayit === 'tr' && !d.secici, JSON.stringify(d));
      ok('PMA: kurulum bağlantıları yalnız Peekdrop CWS', d.cws.length >= 2 && d.cws.every((u) => u.endsWith('/dcofkachfofmhnnfpbdhalgjkhanmkji')), JSON.stringify(d.cws));
      await n.click('.kahraman .eylemler button[onclick^="openCheckoutModal"]');
      await bekle(500);
      const pencere = await n.$eval('#checkout-modal', (e) => ({ acik: e.classList.contains('active'), ozet: e.querySelector('#checkout-order-summary').textContent, toplam: e.querySelector('#checkout-total-amount').textContent, dugme: document.getElementById('btn-submit-order').textContent.trim() }));
      ok('PMA: Pro düğmesi Peekdrop Pro ödeme penceresini İngilizce açar ($9.99)', pencere.acik && /Peekdrop Pro/.test(pencere.ozet) && /9\.99/.test(pencere.toplam) && !/[çğışöüİ]/.test(pencere.dugme), JSON.stringify(pencere));
      await n.goto(URL0 + '/store/', { waitUntil: 'networkidle2' });
      const sonra = await n.evaluate(() => ({ lang: document.documentElement.lang, kayit: localStorage.getItem('suite_lang') }));
      ok('PMA sonrası mağaza ziyaretçinin dilinde (tr) açılır', sonra.lang === 'tr' && sonra.kayit === 'tr', JSON.stringify(sonra));
    } finally { await baglam.close(); }
  }
  ok('JS hatası yok', hatalar.length === 0, hatalar.join(' | '));
} catch (e) { kaldi++; console.log('✗ TEST DURDU: ' + e.message); }
await b.close(); s.close();
console.log(`\nSONUÇ: ${gecti} geçti, ${kaldi} kaldı`);
process.exit(kaldi ? 1 : 0);
