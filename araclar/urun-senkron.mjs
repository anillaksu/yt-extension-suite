// Mağazayı ürünlerin gerçek durumuyla eşitler (tek kaynak → tüm yüzeyler).
//   Kaynaklar : catalog/registry.json (fiyat, ad) + her eklentinin kaynak klasörü (manifest sürümü, son değişiklik, logo)
//   Hedefler  : urunler.json (son_notlar = surumler.json'daki yayındaki sürümün notları), assets/logos/*.png, catalog.js fiyatları, i18n.js fiyat metinleri (4 dil),
//               sayfalardaki [data-urun][data-urun-alan] alanları, statik metin = i18n tr (metin-esitle)
// Kullanım:
//   node araclar/urun-senkron.mjs            → yerelde günceller, ne değiştiğini yazar
//   node araclar/urun-senkron.mjs --kontrol  → hiçbir şey yazmaz; fark varsa çıkış 1
//   node araclar/urun-senkron.mjs --yayinla  → günceller; değişiklik varsa yalnız bu dosyaları commit + push (CANLIYA ÇIKAR)
//     Ön koşul: yerel dal origin'deki aynı adlı dalla aynı commit'te. Değilse hiçbir şey yazmadan hata verir
//     (push, push edilmemiş ilgisiz commit'leri de canlıya çıkarırdı). --kontrol ile birlikte verilirse yayın yapılmaz.
//     Ön koşul: yazılacak dosyaların hiçbirinde commit'lenmemiş değişiklik yok (commit dosyanın tamamını alır);
//     sayfa yazılacaksa metin kaynağı i18n.js de temiz. Değilse yine hiçbir şey yazmadan hata verir.
//     Ön koşul: senkron hedeflerinde yayınlanmayı bekleyen commit'lenmemiş fark yok (ör. bayraksız koşunun çıktısı).
//     Bu koşunun yazmayacağı kirli hedef şu iki durumda yayını durdurur: yazılacak hiçbir şey yok ya da
//     o dosyanın commit'teki (HEAD) hali senkrona göre eski. Kendiliğinden yayınlamaz.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { SAYFALAR, turkceSozluk, esitle } from "./metin-esitle.mjs";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KAYIT = process.env.URUN_KAYIT || "D:/extension/catalog/registry.json";

// Her ürünün GERÇEK kaynak klasörü ve fiyatı içeren i18n anahtarları.
// Zen Cinema Pro: sinema modu yalnız Desktop\extension'da var (D:\...\zen-cinema eski kopya).
const URUNLER = {
  yt_accelerator: { ad: "Zen Cinema Pro", dizin: process.env.KAYNAK_ZEN || "D:/extension/zen-cinema/extension", fiyatAnahtarlari: ["p1Price", "ytBtnBuy"] },
  clean_capture: { ad: "Clean Full Page & PDF Capture Pro", dizin: process.env.KAYNAK_CAPTURE || "D:/extension/clean-full-page-pdf-capture/extension", fiyatAnahtarlari: ["p2Price", "capBtnBuy"] },
  bundle_suite: { ad: "Zen Cinema + Clean Capture Bundle", dizin: null, fiyatAnahtarlari: ["bundlePrice"] },
  // bekleyen: registry'de status "pending" (CWS incelemesinde). Sayfa ve satın alma açılır, kurulum düğmesi "incelemede" kalır.
  // catalog.js'i gen-catalog.js yalnız "live" ürünlerle üretir; bekleyen ürünün satın alma girdisi buradan eklenir (aşağıda 3. adım).
  peekdrop: { ad: "Peekdrop Pro", dizin: process.env.KAYNAK_PEEKDROP || "D:/extension/page-change-watch/extension", fiyatAnahtarlari: [], bekleyen: true, nameKey: "s2PdAd" },
};

const arg = new Set(process.argv.slice(2));
const KONTROL = arg.has("--kontrol");
const YAYINLA = arg.has("--yayinla") && !KONTROL;
const degisen = new Set();
const yazimlar = []; // yazımlar biriktirilir: hepsi hesaplanıp yayın denetiminden geçmeden dosyaya dokunulmaz

const gitHam = (...a) => execFileSync("git", ["-C", KOK, ...a], { windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
const git = (...a) => gitHam(...a).toString("utf8").trim();

// Yayın ön koşulu, dosyalar yazılmadan önce: dal ucu = origin'deki uç (taze fetch). Böylece push yalnız bu koşunun commit'ini taşır.
function yayinTabani() {
  const dal = git("rev-parse", "--abbrev-ref", "HEAD");
  if (dal === "HEAD") throw new Error("yayın durduruldu: HEAD bir dalda değil (detached); hiçbir şey yazılmadı");
  git("fetch", "-q", "origin", `refs/heads/${dal}`);
  const taban = git("rev-parse", "FETCH_HEAD");
  const [geride, onde] = git("rev-list", "--left-right", "--count", `${taban}...HEAD`).split(/\s+/).map(Number);
  if (onde) throw new Error(`yayın durduruldu: origin/${dal} dalından önde ${onde} push edilmemiş commit var; --yayinla onları da canlıya çıkarırdı. Hiçbir şey yazılmadı, push yapılmadı.\n${git("log", "--oneline", `${taban}..HEAD`)}\nÖnce bu commit'leri inceleyip ayrıca yayınla ya da başka dala al.`);
  if (geride) throw new Error(`yayın durduruldu: yerel dal origin/${dal} dalının ${geride} commit gerisinde; önce güncelle (git pull --ff-only). Hiçbir şey yazılmadı, push yapılmadı.`);
  return { dal, taban };
}
const YAYIN = YAYINLA ? yayinTabani() : null;

// Yayın commit'i dosyanın çalışma ağacındaki tüm içeriğini alır: elle yapılmış, commit'lenmemiş değişiklik
// (hazırlanmış ya da izlenmeyen dahil) taşıyan dosyaya yazılırsa o da canlıya çıkardı.
function temizlikDenetimi(dosyalar) {
  const kirli = git("status", "--porcelain", "--untracked-files=all", "--", ...dosyalar);
  if (kirli) throw new Error(`yayın durduruldu: senkronun kullanacağı dosyalarda commit'lenmemiş değişiklik var; --yayinla onu da canlıya çıkarırdı. Hiçbir şey yazılmadı, push yapılmadı.\n${kirli}\nÖnce bu değişiklikleri incele; commit'leyip ayrıca yayınla ya da kenara al (git stash).`);
}

// Bayraksız koşu çıktıyı commit'lemeden bırakır; sonraki koşuda dosya "değişmemiş" görünür ama canlıdaki eskidir.
// Her hedef için "bu içeriği senkron değiştirir miydi?" sorusu saklanır ve commit'teki (HEAD) hale sorulur.
const hedefler = new Map(); // yol → (HEAD'deki ham içerik) => boolean
function bekleyenDenetimi() {
  const bekleyen = [];
  for (const [yol, eskiMi] of hedefler) {
    if (degisen.has(yol)) continue; // yazılacak dosyalar temizlikDenetimi'nde
    const durum = gitHam("status", "--porcelain", "--untracked-files=all", "--", yol).toString("utf8").trimEnd();
    if (!durum) continue;
    const committe = git("ls-tree", "--name-only", "HEAD", "--", yol);
    if (!degisen.size || !committe || eskiMi(gitHam("cat-file", "blob", `HEAD:${yol}`))) bekleyen.push({ yol, durum });
  }
  if (bekleyen.length) throw new Error(`yayın durduruldu: senkron hedeflerinde commit'lenmemiş değişiklik bekliyor (ör. --yayinla'sız bir koşunun çıktısı); bu koşu onu yayınlamaz, canlıda eski hali kalırdı. Hiçbir şey yazılmadı, push yapılmadı.\n${bekleyen.map((b) => b.durum).join("\n")}\nÖnce incele (git diff). Sonra ya commit'leyip ayrıca yayınla (git push) ya da kenara alıp (git stash push -u -- ${bekleyen.map((b) => b.yol).join(" ")}) --yayinla'yı yeniden koş: senkron kendi çıktısını yeniden üretip yayınlar.`);
}

// Satır sonları LF'ye çevrilerek okunur; yazarken dosyanın kendi biçimi (CRLF/LF) korunur,
// yoksa git autocrlf'li bir kopyada her tur "değişti" sanılır.
const lf = (metin) => metin.replace(/\r\n/g, "\n");
function oku(yol) { return lf(readFileSync(path.join(KOK, yol), "utf8")); }
// uret: dosyanın LF'li mevcut içeriğinden (dosya yoksa boş metin) olması gereken içeriği hesaplar
function yaz(yol, uret) {
  const tam = path.join(KOK, yol);
  const ad = yol.replace(/\\/g, "/");
  hedefler.set(ad, (ham) => { const metin = lf(ham.toString("utf8")); return lf(uret(metin)) !== metin; });
  const eski = existsSync(tam) ? readFileSync(tam, "utf8") : null;
  let icerik = lf(uret(eski === null ? "" : lf(eski)));
  if (eski !== null) {
    if (lf(eski) === icerik) return;
    if (eski.includes("\r\n")) icerik = icerik.replace(/\n/g, "\r\n");
  }
  degisen.add(ad);
  yazimlar.push(() => { mkdirSync(path.dirname(tam), { recursive: true }); writeFileSync(tam, icerik, "utf8"); });
}
const ozet = (b) => createHash("sha256").update(b).digest("hex");

// Kaynak klasördeki en yeni dosya tarihi (gizli klasörler ve node_modules hariç)
function sonDegisiklik(dizin) {
  let en = 0;
  (function gez(d) {
    for (const ad of readdirSync(d)) {
      if (ad.startsWith(".") || ad === "node_modules") continue;
      const y = path.join(d, ad);
      const s = statSync(y);
      if (s.isDirectory()) gez(y);
      else if (s.mtimeMs > en) en = s.mtimeMs;
    }
  })(dizin);
  return new Date(en).toISOString().slice(0, 10);
}

// Fiyat yalnız USD gösterilir: Polar USD tahsil eder, kartın bankası kendi kuruyla çevirir (08.10.2026 kararı).
// Elle yazılmış ₺ tutarları kurdan koptuğu için müşteriye yanlış bilgi veriyordu; registry'deki price.try artık gösterilmez.
const usd = (f) => `$${f.usd.toFixed(2)}`;
const fiyatMetni = usd;
// i18n.js'te yazım: tr/en/es "$19.99", de "19,99 $". Eski çift para biçimleri de tanınır ve tek USD'ye çevrilir.
const FIYAT_BICIMLERI = [
  [/₺\s?[\d.,]+\s*\/\s*\$\s?[\d.,]+/, usd],
  [/\$\s?[\d.,]+\s*\/\s*₺\s?[\d.,]+/, usd],
  [/[\d.,]+\s?\$\s*\/\s*[\d.,]+\s?₺/, (f) => `${f.usd.toFixed(2).replace(".", ",")} $`],
  [/\$\s?\d[\d.,]*/, usd],
  [/\d[\d.,]*\s?\$/, (f) => `${f.usd.toFixed(2).replace(".", ",")} $`],
];
function fiyatiDegistir(metin, f) {
  for (const [kalip, bicim] of FIYAT_BICIMLERI) if (kalip.test(metin)) return metin.replace(kalip, bicim(f));
  return metin;
}

const SURUM_KAYDI = JSON.parse(readFileSync(path.join(path.dirname(KAYIT), "surumler.json"), "utf8").replace(/^﻿/, ""));
const SURUMLER = SURUM_KAYDI.surumler;
// Ana sitedeki sürüm notları sayfası (/surumler) kayıttan türer: scripts/surum-motoru.mjs. Bağlantı anchor'ı kayıttaki site_slug.
const SURUM_NOT_URL = (slug) => `https://forfor.site/surumler/#${SURUM_KAYDI.urunler?.[slug]?.site_slug ?? slug}`;
const surumKarsilastir = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

// 1) Gerçeği topla
const kayit = JSON.parse(readFileSync(KAYIT, "utf8").replace(/^\uFEFF/, ""));
const veri = { kaynak: "catalog/registry.json + eklenti manifestleri", urunler: {} };
const bekleyenKatalog = []; // status "pending" ürünlerin catalog.js girdileri
for (const [slug, u] of Object.entries(URUNLER)) {
  const k = kayit.products.find((p) => p.slug === slug);
  if (!k && u.bekleyen) { console.error(`uyarı: registry'de bekleyen ürün yok, atlandı: ${slug}`); continue; } // yayın öncesi ürün isteğe bağlıdır; live ürünler zorunlu kalır
  if (!k) throw new Error(`registry'de ürün yok: ${slug}`);
  if (k.status !== "live" && !(u.bekleyen && k.status === "pending")) throw new Error(`ürün canlı değil (${k.status}): ${slug} — mağazada gösterilemez`);
  if (u.bekleyen && !(k.polar?.product_id && k.polar?.price_id && k.polar?.checkout_url)) throw new Error(`bekleyen ürünün Polar kaydı eksik: ${slug}`);
  const kayitUrun = { ad: u.ad, fiyat: { try: k.price.try, usd: k.price.usd }, odeme: k.polar?.checkout_url || null };
  // Kurulum yolu tek: Chrome Web Store. yayinda=false iken mağaza düğmesi "incelemede" der, tıklanmaz (zip verilmez).
  if (k.cws?.item_id) kayitUrun.cws = { url: `https://chromewebstore.google.com/detail/${k.cws.item_id}`, yayinda: k.cws.status === "published" };
  if (u.dizin) {
    if (!existsSync(path.join(u.dizin, "manifest.json"))) throw new Error(`kaynak bulunamadı: ${u.dizin}`);
    const m = JSON.parse(readFileSync(path.join(u.dizin, "manifest.json"), "utf8").replace(/^\uFEFF/, ""));
    // Sözleşme §3.4: site yalnız Chrome Web Store'da YAYINDA olan sürümü gösterir (manifest sürümü incelemede olabilir).
    const yayinda = SURUMLER.filter((s) => s.urun === slug && s.durum === "yayinda").sort((a, b) => surumKarsilastir(b.surum, a.surum))[0];
    kayitUrun.surum = yayinda ? yayinda.surum : null;
    // Müşteriye gösterilen "güncelleme" günü yayın günüdür; kayıt günü (tarih) mağaza onayından haftalar önce olabilir.
    kayitUrun.son_guncelleme = yayinda ? (yayinda.yayin_tarihi ?? yayinda.tarih) : null;
    kayitUrun.manifest_surum = m.version;
    // Sürüm notları (yenilikler): surumler.json yayındaki kaydından; mağaza ve ana site aynı kaynaktan konuşur.
    kayitUrun.son_notlar = yayinda
      ? { surum: yayinda.surum, yayin_tarihi: yayinda.yayin_tarihi ?? yayinda.tarih, ozet: yayinda.ozet, degisiklikler: yayinda.degisiklikler ?? [], yazi: yayinda.blog ? `https://forfor.site/yazilar/${yayinda.blog}/` : null, tum_notlar: SURUM_NOT_URL(slug) }
      : null;
    const ikon = path.join(u.dizin, "icons", "icon128.png");
    if (existsSync(ikon)) {
      const hedef = `assets/logos/${slug}.png`;
      const tam = path.join(KOK, hedef);
      const yeni = readFileSync(ikon);
      hedefler.set(hedef, (ham) => ozet(ham) !== ozet(yeni));
      if (!existsSync(tam) || ozet(readFileSync(tam)) !== ozet(yeni)) {
        degisen.add(hedef);
        yazimlar.push(() => { mkdirSync(path.dirname(tam), { recursive: true }); copyFileSync(ikon, tam); });
      }
      kayitUrun.logo = hedef;
    }
  }
  veri.urunler[slug] = kayitUrun;
  if (u.bekleyen) {
    const girdi = { id: k.polar.product_id, slug, productId: k.polar.product_id, nameKey: u.nameKey, icon: k.icon, priceTry: k.price.try, priceUsd: k.price.usd, url: k.portal?.page, polarPriceId: k.polar.price_id, checkoutUrl: k.polar.checkout_url };
    bekleyenKatalog.push(girdi);
  }
}

// 2) urunler.json (herkese açık özet; anahtar/kimlik içermez)
yaz("urunler.json", () => JSON.stringify(veri, null, 2) + "\n");

// 3) catalog.js fiyatları (sepet toplamı buradan hesaplanır)
yaz("catalog.js", (js) => {
  const bas = js.indexOf("const PRODUCTS_DB = ") + "const PRODUCTS_DB = ".length;
  const son = js.indexOf("};", bas) + 1;
  const db = JSON.parse(js.slice(bas, son));
  for (const kayitDb of Object.values(db)) {
    const v = veri.urunler[kayitDb.slug];
    if (v) { kayitDb.priceTry = v.fiyat.try; kayitDb.priceUsd = v.fiyat.usd; }
  }
  // Bekleyen ürün: slug ve Polar ürün kimliği altında (live ürünlerle aynı iki anahtar); girdi her koşuda registry'den yeniden yazılır.
  for (const g of bekleyenKatalog) { db[g.slug] = { ...g }; db[g.productId] = { ...g }; }
  return js.slice(0, bas) + JSON.stringify(db, null, 2) + js.slice(son);
});

// 4) i18n.js fiyat metinleri (4 dil, her dil kendi yazımıyla)
yaz("i18n.js", (js) => {
  for (const [slug, u] of Object.entries(URUNLER)) {
    for (const anahtar of u.fiyatAnahtarlari) {
      const satir = new RegExp(`(\\n\\s*${anahtar}:\\s*")([^"\\n]*)(")`, "g");
      js = js.replace(satir, (t, a, metin, c) => a + fiyatiDegistir(metin, veri.urunler[slug].fiyat) + c);
    }
  }
  return js;
});

// 5) Sayfalardaki veri alanları + statik metni i18n tr ile eşitle
//    <x data-urun="slug" data-urun-alan="surum|guncelleme|fiyat">…</x>
const ALAN = /(<([a-z0-9]+)\b[^>]*\bdata-urun="([a-z_]+)"[^>]*\bdata-urun-alan="([a-z]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g;
function alanIcerigi(v, alan) {
  if (alan === "surum") return v.surum ? `v${v.surum}` : null;
  if (alan === "guncelleme") return v.son_guncelleme ? `<time datetime="${v.son_guncelleme}">${v.son_guncelleme}</time>` : null;
  if (alan === "fiyat") return usd(v.fiyat);
  // Metin boş: aşağıdaki esitle() data-i18n anahtarının Türkçesiyle doldurur (metnin tek kaynağı i18n.js).
  if (alan === "notlar") return v.son_notlar ? `<a href="${v.son_notlar.tum_notlar}" data-i18n="s2SurumNotlari"></a>` : null;
  return null;
}
// Sözlük dosyadan okunur; i18n.js bu noktada henüz yazılmadığı için 4. adımdaki fiyat dönüşümü
// sözlüğe de uygulanır: sayfalar yazılacak i18n.js ile aynı metni alır (--kontrol de aynı sayfaları bildirir).
const sozluk = turkceSozluk();
for (const [slug, u] of Object.entries(URUNLER)) {
  for (const anahtar of u.fiyatAnahtarlari) {
    if (sozluk[anahtar] !== undefined) sozluk[anahtar] = fiyatiDegistir(sozluk[anahtar], veri.urunler[slug].fiyat);
  }
}
const sayfaUret = (html) => esitle(html.replace(ALAN, (t, ac, etiket, slug, alan, ic, kapa) => {
  const v = veri.urunler[slug];
  const yeni = v && alanIcerigi(v, alan);
  return yeni == null ? t : ac + yeni + kapa;
}), sozluk).yeni;
for (const s of SAYFALAR) yaz(s, sayfaUret);

// 6) Yazım: yayında önce denetim. Sayfa metni i18n.js'ten geldiği için sayfa yazılacaksa o da temiz olmalı.
if (YAYIN && degisen.size) {
  const sayfaYazilacak = SAYFALAR.some((s) => degisen.has(s));
  temizlikDenetimi(sayfaYazilacak ? [...new Set([...degisen, "i18n.js"])] : [...degisen]);
}
if (YAYIN) bekleyenDenetimi();
if (!KONTROL) for (const yazim of yazimlar) yazim();

// 7) Rapor + isteğe bağlı yayın
for (const [slug, v] of Object.entries(veri.urunler)) {
  console.log(`${slug.padEnd(15)} ${v.surum ? "v" + v.surum : "-"}  ${v.son_guncelleme || "-"}  ${fiyatMetni(v.fiyat)}`);
}
console.log(degisen.size ? `değişen: ${[...degisen].join(", ")}` : "değişiklik yok");
if (KONTROL && degisen.size) process.exitCode = 1;

if (YAYIN && degisen.size) {
  git("add", "--", ...degisen);
  // Yalnız bu dosyalar: başka hazırlanmış (staged) değişiklik varsa yayına karışmaz
  git("commit", "-q", "-m", `Ürün verisi otomatik güncellendi: ${[...degisen].join(", ")}`, "--", ...degisen);
  const commit = git("rev-parse", "HEAD");
  // Ön denetimden sonra araya başka commit girmiş olabilir: giden tek commit, tabanın hemen üstündeki olmalı
  if (git("rev-parse", `${commit}^`) !== YAYIN.taban) throw new Error(`yayın durduruldu: koşu sırasında dala başka commit girdi; push yapılmadı.\n${git("log", "--oneline", `${YAYIN.taban}..${commit}`)}`);
  // HEAD değil, denetlenen commit gönderilir
  git("push", "-q", "origin", `${commit}:refs/heads/${YAYIN.dal}`);
  console.log(`yayınlandı: ${git("log", "-1", "--format=%h", commit)}`);
}
