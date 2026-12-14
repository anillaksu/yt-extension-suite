// Mağaza bağlantı testi (tarayıcı gerektirmez): ücretsiz CWS kurulum düğmeleri, Peekdrop "Page Monitor yerine" sayfası,
// değişen sayfalardaki göreli bağlantılar. Yalnız diskteki üretilmiş HTML okunur; ağ yok.
// Kullanım: node araclar/magaza-baglanti-test.mjs   (çıkış 1 = en az bir denetim kaldı)
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (y) => readFileSync(path.join(KOK, y), 'utf8');
const urun = JSON.parse(oku('urunler.json')).urunler;
let gecti = 0, kaldi = 0;
const ok = (ad, kosul, ek = '') => { if (kosul) { gecti++; console.log('  ✓ ' + ad); } else { kaldi++; console.log('  ✗ ' + ad + (ek ? ' — ' + ek : '')); } };

// CWS kimlikleri (Chrome Web Store listeleri, 14.12.2026). urunler.json ile de eşleşmeli.
const CWS_ID = { yt_accelerator: 'jipjbbmkfedkaaecnfmnfigdjildnmek', clean_capture: 'flmplfhmicdkkanjojbmgjjmmcmfaalh', peekdrop: 'dcofkachfofmhnnfpbdhalgjkhanmkji' };
const CWS_URL = (id) => `https://chromewebstore.google.com/detail/${id}`;
for (const [slug, id] of Object.entries(CWS_ID)) ok(`urunler.json ${slug}: cws adresi doğru kimlikte`, urun[slug]?.cws?.url === CWS_URL(id), urun[slug]?.cws?.url);

const aTag = (html) => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => ({ tag: m[0], i: m.index, href: (m[0].match(/\bhref="([^"]*)"/) || [])[1] || '' }));
const cwsLinkleri = (html) => aTag(html).filter((a) => a.href.startsWith('https://chromewebstore.google.com/'));
const yeniSekme = (a) => /\btarget="_blank"/.test(a.tag) && /\brel="[^"]*\bnoopener\b[^"]*"/.test(a.tag);

// 1) Mağaza (store.html): her ürün kartında, CWS'te yayında olan ürün için ücretsiz kurulum bağlantısı satın almadan önce.
{
  const html = oku('store.html');
  const kartlar = html.split('<div class="product-card').slice(1);
  ok('store.html: 4 ürün kartı', kartlar.length === 4, String(kartlar.length));
  for (const kart of kartlar) {
    const slug = (kart.match(/openCheckoutModal\('([a-z_]+)'\)/) || [])[1];
    const cws = cwsLinkleri(kart);
    if (!urun[slug]?.cws?.yayinda) { ok(`store.html ${slug}: CWS'te yayında olmayan kartta kurulum bağlantısı yok`, cws.length === 0); continue; }
    const al = kart.indexOf(`openCheckoutModal('${slug}')" class="btn-primary"`);
    ok(`store.html ${slug}: tek ücretsiz CWS bağlantısı, doğru kimlik`, cws.length === 1 && cws[0].href === CWS_URL(CWS_ID[slug]), JSON.stringify(cws.map((a) => a.href)));
    ok(`store.html ${slug}: yeni sekmede, rel=noopener`, cws.length === 1 && yeniSekme(cws[0]), cws[0]?.tag);
    ok(`store.html ${slug}: Satın al düğmesinden önce ve öne dizilir (cws-ucretsiz)`, cws.length === 1 && al > cws[0].i && /cws-ucretsiz/.test(cws[0].tag));
    ok(`store.html ${slug}: düğme metni çevrilir (s2cKur)`, /data-i18n="s2cKur"/.test(kart.slice(cws[0].i, cws[0].i + 900)));
  }
  const pd = kartlar.find((k) => k.includes("openCheckoutModal('peekdrop')")) || '';
  ok('store.html Peekdrop kartı: Page Monitor sayfasına bağlantı', /href="\/store\/peekdrop\/page-monitor-alternative\/"/.test(pd));
  const css = oku('site.css');
  ok('site.css: ücretsiz kurulum kartta satın almadan önce (order -2 < -1)', /\.card-actions \.cws-ucretsiz \{ order: -2; \}/.test(css) && /\.card-actions \.btn-primary \{ order: -1; \}/.test(css));
}

// 2) Ana sayfa (index.html) ürün satırları: CWS bağlantısı satın almadan önce.
{
  const html = oku('index.html');
  for (const slug of ['yt_accelerator', 'clean_capture']) {
    const al = html.indexOf(`openCheckoutModal('${slug}')`);
    const satirBas = html.lastIndexOf('<div class="urun-satir', al);
    const cws = cwsLinkleri(html.slice(satirBas, al));
    ok(`index.html ${slug}: satırda ücretsiz CWS bağlantısı satın almadan önce, yeni sekmede`, cws.length === 1 && cws[0].href === CWS_URL(CWS_ID[slug]) && yeniSekme(cws[0]), JSON.stringify(cws.map((a) => a.href)));
  }
}

// 3) Ürün sayfaları: kahramandaki ilk eylem ücretsiz kurulum; sayfadaki her CWS bağlantısı yalnız ürünün kendi kimliği.
for (const [sayfa, slug] of [['zen-cinema-pro/index.html', 'yt_accelerator'], ['screen-pdf-capture/index.html', 'clean_capture'], ['peekdrop/index.html', 'peekdrop'], ['peekdrop/page-monitor-alternative/index.html', 'peekdrop']]) {
  const html = oku(sayfa);
  const eylem = (html.match(/<div class="eylemler">([\s\S]*?)<\/div>/) || [])[1] || '';
  const ilk = (eylem.trim().match(/^<(a|button)\b[^>]*>/) || [''])[0];
  ok(`${sayfa}: ilk eylem ücretsiz CWS kurulumu`, ilk.startsWith('<a') && ilk.includes(CWS_URL(CWS_ID[slug])) && yeniSekme({ tag: ilk }), ilk.slice(0, 120));
  ok(`${sayfa}: Pro satın alma sitedeki ödeme penceresinden`, eylem.includes(`openCheckoutModal('${slug}')`) && !/buy\.polar\.sh/.test(html));
  const hepsi = cwsLinkleri(html);
  ok(`${sayfa}: tüm CWS bağlantıları doğru kimlik, yeni sekme`, hepsi.length >= 1 && hepsi.every((a) => a.href === CWS_URL(CWS_ID[slug]) && yeniSekme(a)), JSON.stringify(hepsi.map((a) => a.href)));
}
ok('peekdrop/index.html: Page Monitor sayfasına bağlantı', /href="\/store\/peekdrop\/page-monitor-alternative\/"/.test(oku('peekdrop/index.html')));

// 4) i18n: yeni/ortak anahtarlar dört dilde dolu.
{
  const ctx = { localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {} } };
  vm.createContext(ctx); vm.runInContext(oku('i18n.js') + '\nthis.T = TRANSLATIONS;', ctx);
  for (const k of ['s2cKur', 's2PdPmaBag']) ok(`i18n ${k}: tr/en/es/de dolu`, ['tr', 'en', 'es', 'de'].every((d) => typeof ctx.T[d][k] === 'string' && ctx.T[d][k].trim()), k);
  ok('i18n.js: sabit dilli sayfa desteği (data-sabit-dil, kayıtlı dil değişmez)', /data-sabit-dil/.test(oku('i18n.js')) && /if \(!SABIT_DIL\) localStorage\.setItem/.test(oku('i18n.js')));
}

// 5) Page Monitor yerine sayfası: başlık, açıklama, kanonik, Open Graph, JSON-LD, dürüst içerik.
{
  const Y = 'peekdrop/page-monitor-alternative/index.html';
  const ADRES = 'https://forfor.site/store/peekdrop/page-monitor-alternative/';
  const html = oku(Y);
  const meta = (ad, nit = 'name') => (html.match(new RegExp(`<meta ${nit}="${ad}" content="([^"]*)"`)) || [])[1];
  const baslik = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const aciklama = meta('description') || '';
  ok('PMA: html lang=en ve sabit dil', /<html lang="en" data-sabit-dil="en">/.test(html));
  ok('PMA: <title> 30-65 karakter, "Page Monitor" ve "Peekdrop" geçer', baslik.length >= 30 && baslik.length <= 65 && /Page Monitor/.test(baslik) && /Peekdrop/.test(baslik), `${baslik.length}: ${baslik}`);
  ok('PMA: meta description 70-160 karakter, "Page Monitor" geçer', aciklama.length >= 70 && aciklama.length <= 160 && /Page Monitor/.test(aciklama), `${aciklama.length}`);
  ok('PMA: tek kanonik adres', (html.match(/<link rel="canonical"/g) || []).length === 1 && html.includes(`<link rel="canonical" href="${ADRES}">`));
  ok('PMA: Open Graph (type, title, description, url = kanonik, image)', meta('og:type', 'property') === 'website' && meta('og:title', 'property') === baslik && meta('og:description', 'property') === aciklama && meta('og:url', 'property') === ADRES && /^https:\/\/forfor\.site\/store\/assets\/peekdrop\/en-[^"]+\.png$/.test(meta('og:image', 'property') || ''));
  const ogGorsel = (meta('og:image', 'property') || '').replace('https://forfor.site/store/', '');
  ok('PMA: og:image dosyası depoda var', ogGorsel && existsSync(path.join(KOK, ogGorsel)), ogGorsel);
  const ldMetin = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  let ld = null; try { ld = JSON.parse(ldMetin); } catch (e) { /* aşağıda kalır */ }
  ok('PMA: JSON-LD ayrıştırılıyor', !!ld, String(ldMetin).slice(0, 80));
  ok('PMA: JSON-LD SoftwareApplication, schema.org', ld?.['@context'] === 'https://schema.org' && ld?.['@type'] === 'SoftwareApplication' && ld?.name === 'Peekdrop' && ld?.url === ADRES);
  const fiyatlar = (ld?.offers || []).map((o) => `${o['@type']}:${o.price}:${o.priceCurrency}`).sort();
  ok('PMA: JSON-LD teklifler $0 ve Pro fiyatı (urunler.json) USD', JSON.stringify(fiyatlar) === JSON.stringify([`Offer:0:USD`, `Offer:${urun.peekdrop.fiyat.usd.toFixed(2)}:USD`].sort()), JSON.stringify(fiyatlar));
  ok('PMA: JSON-LD indirme adresi Peekdrop CWS', ld?.downloadUrl === CWS_URL(CWS_ID.peekdrop));
  ok('PMA: JSON-LD uydurma puan/yorum içermez', !/aggregateRating|"review"/.test(ldMetin || ''));
  const govde = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const pro = `$${urun.peekdrop.fiyat.usd.toFixed(2)}`;
  ok('PMA: görünen Pro fiyatı urunler.json ile aynı, başka $9.x fiyat yok', govde.includes(pro) && (govde.match(/\$\d+\.\d\d/g) || []).every((f) => f === pro || f === '$0.00' /* sepet toplamı yer tutucusu */), JSON.stringify([...new Set(govde.match(/\$\d+\.\d\d/g))]));
  ok('PMA: Page Monitor kaldırılma tarihi (31 Aug 2026)', /removed from (the )?Chrome Web Store on 31 Aug(ust)? 2026/.test(govde));
  ok('PMA: rakip fiyatı kaynak notuyla (TechRadar 2025)', /Distill/.test(govde) && /Visualping/.test(govde) && /TechRadar reviews \(2025\)/.test(govde) && /from \$12 \/ month/.test(govde) && /from \$10 \/ month/.test(govde) && !/\$14–15/.test(govde));
  ok('PMA: ücretsiz katman doğru (5 sayfa, 30 dakika)', /up to 5 pages/i.test(govde) && /30 minutes/.test(govde));
  ok('PMA: SSS en az 5 soru', (html.match(/<details/g) || []).length >= 5);
  ok('PMA: dil seçici yok (sabit dil)', !html.includes('id="lang-switch"'));
  const turkce = [...new Set(govde.match(/\S*[çğışöüÇĞİŞÖÜ]\S*/g) || [])].filter((w) => w !== 'Anıl');
  ok('PMA: görünen metinde Türkçe kalmadı (marka dışında)', turkce.length === 0, turkce.join(' '));
}

// 6) Değişen sayfalarda kırık göreli bağlantı yok (href/src; /store/... depo köküne, göreli yol sayfanın klasörüne göre).
{
  const SAYFALAR = ['index.html', 'store.html', 'zen-cinema-pro/index.html', 'screen-pdf-capture/index.html', 'peekdrop/index.html', 'peekdrop/page-monitor-alternative/index.html'];
  const DIS = /^(https?:|mailto:|tel:|data:|javascript:|#|\/\/)/;
  const cozumle = (sayfa, adres) => {
    const yol = adres.split(/[?#]/)[0];
    if (!yol) return null;
    let goreli;
    if (yol.startsWith('/store/') || yol === '/store') goreli = yol.replace(/^\/store\/?/, '');
    else if (yol.startsWith('/')) return { yok: true, neden: 'mağaza dışı kök yolu' };
    else goreli = path.posix.normalize(path.posix.join(path.posix.dirname(sayfa), yol));
    let p = path.join(KOK, goreli);
    if (!goreli || goreli.endsWith('/') || (existsSync(p) && statSync(p).isDirectory())) p = path.join(p, goreli ? 'index.html' : 'store.html');
    return existsSync(p) ? null : { yok: true, neden: path.relative(KOK, p) };
  };
  for (const s of SAYFALAR) {
    const html = oku(s);
    const adresler = [...html.matchAll(/\b(?:href|src|data-dil-src)="([^"]+)"/g)].map((m) => m[1]).filter((a) => !DIS.test(a));
    const kirik = [];
    for (const a of new Set(adresler)) {
      const hedefler = a.includes('{dil}') ? ['tr', 'en'].map((d) => a.replace('{dil}', d)) : [a];
      for (const h of hedefler) { const r = cozumle(s, h); if (r) kirik.push(`${h} (${r.neden})`); }
    }
    ok(`${s}: ${new Set(adresler).size} göreli bağlantı, kırık yok`, kirik.length === 0, kirik.slice(0, 5).join(', '));
  }
}

console.log(`\nSONUÇ: ${gecti} geçti, ${kaldi} kaldı`);
process.exit(kaldi ? 1 : 0);
