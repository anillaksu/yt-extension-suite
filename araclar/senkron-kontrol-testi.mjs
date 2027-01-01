// urun-senkron --kontrol, normal koşunun yapacağı her farkı (statik metin = i18n tr dahil) bildirmeli.
// Depo geçici bir klasöre kopyalanır; ürün kaydı, sürüm kaydı ve manifestler sahtedir. Gerçek depoya ve
// D:/extension'a dokunmaz, ağ ve git kullanmaz. Geçici kopya silinmez (işletim sisteminin geçici klasöründe kalır).
// Kullanım: node araclar/senkron-kontrol-testi.mjs   (hepsi geçerse çıkış 0)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GECICI = mkdtempSync(path.join(tmpdir(), "senkron-kontrol-"));
const KOPYA = path.join(GECICI, "depo");

function kopyala(goreli) {
  const hedef = path.join(KOPYA, goreli);
  mkdirSync(path.dirname(hedef), { recursive: true });
  copyFileSync(path.join(KOK, goreli), hedef);
}
kopyala("araclar/urun-senkron.mjs");
kopyala("araclar/metin-esitle.mjs");
const { SAYFALAR, turkceSozluk } = await import(pathToFileURL(path.join(KOPYA, "araclar/metin-esitle.mjs")).href);
for (const d of ["i18n.js", "catalog.js", ...SAYFALAR]) kopyala(d);
// Mağazanın gerçek sürümleri sahte kayıttan yüksek: boş başlanır, yoksa sürüm gerilemesi sigortası koşuyu durdurur.
writeFileSync(path.join(KOPYA, "urunler.json"), '{ "urunler": {} }\n');

// Sahte kaynaklar
const json = (yol, v) => { mkdirSync(path.dirname(yol), { recursive: true }); writeFileSync(yol, JSON.stringify(v, null, 2), "utf8"); };
const KAYIT = path.join(GECICI, "katalog", "registry.json");
const urun = (slug, usd) => ({ slug, status: "live", price: { try: usd * 40, usd }, polar: { checkout_url: `https://ornek.invalid/${slug}` } });
const kayit = { products: [urun("yt_accelerator", 19.99), urun("clean_capture", 11.99), urun("bundle_suite", 24.99)] };
json(KAYIT, kayit);
json(path.join(GECICI, "katalog", "surumler.json"), {
  urunler: {},
  surumler: ["yt_accelerator", "clean_capture"].map((u) => ({ urun: u, surum: "1.0.0", durum: "yayinda", tarih: "2026-01-01", ...(u === "yt_accelerator" ? { yayin_tarihi: "2026-02-02" } : {}), ozet: "deneme", degisiklikler: [] })),
});
const ortam = { ...process.env, URUN_KAYIT: KAYIT };
for (const [degisken, ad] of [["KAYNAK_ZEN", "zen"], ["KAYNAK_CAPTURE", "capture"]]) {
  ortam[degisken] = path.join(GECICI, "kaynak", ad);
  json(path.join(ortam[degisken], "manifest.json"), { version: "1.0.0" });
}

// --yayinla hiçbir zaman verilmez
function kos(kontrol) {
  const s = spawnSync(process.execPath, [path.join(KOPYA, "araclar/urun-senkron.mjs"), ...(kontrol ? ["--kontrol"] : [])], { env: ortam, encoding: "utf8", windowsHide: true });
  const satir = (s.stdout || "").split(/\r?\n/).find((x) => x.startsWith("değişen: "));
  return { cikis: s.status, degisen: satir ? satir.slice("değişen: ".length).split(", ").sort() : [], metin: `${s.stdout || ""}${s.stderr || ""}${s.error ? s.error.message : ""}` };
}
function parmakIzi() {
  const iz = [];
  (function gez(d) {
    for (const ad of readdirSync(d).sort()) {
      const y = path.join(d, ad);
      if (statSync(y).isDirectory()) gez(y);
      else iz.push(`${path.relative(KOPYA, y)} ${createHash("sha256").update(readFileSync(y)).digest("hex")}`);
    }
  })(KOPYA);
  return iz.join("\n");
}

let kalan = 0;
function dogrula(ad, kosul, ayrinti = "") {
  console.log(`${kosul ? "GEÇTİ" : "KALDI"}  ${ad}`);
  if (!kosul) { kalan++; if (ayrinti) console.log(ayrinti); }
}
const ayni = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Kopyayı sahte kaynaklarla eşitle: temiz başlangıç
const ilk = kos(false);
dogrula("hazırlık: normal koşu çıkış 0", ilk.cikis === 0, ilk.metin);
const temiz = kos(true);
dogrula("temiz kopya: --kontrol çıkış 0", temiz.cikis === 0 && temiz.degisen.length === 0, temiz.metin);

// "Güncelleme" günü mağazada yayın günüdür (yayin_tarihi), kayıt günü (tarih) değil; yayin_tarihi yoksa tarih.
const guncelleme = JSON.parse(readFileSync(path.join(KOPYA, "urunler.json"), "utf8")).urunler;
dogrula("güncelleme günü = yayin_tarihi (kayıt günü değil)", guncelleme.yt_accelerator.son_guncelleme === "2026-02-02", `bulunan: ${guncelleme.yt_accelerator.son_guncelleme}`);
dogrula("yayin_tarihi yoksa güncelleme günü = tarih", guncelleme.clean_capture.son_guncelleme === "2026-01-01", `bulunan: ${guncelleme.clean_capture.son_guncelleme}`);
const zenSayfa = readFileSync(path.join(KOPYA, "zen-cinema-pro/index.html"), "utf8");
dogrula("ürün sayfası yayın gününü gösterir", zenSayfa.includes('<time datetime="2026-02-02">2026-02-02</time>'));

// Her sayfada tek bir statik metni boz: yalnız o sayfa bildirilmeli
const sozluk = turkceSozluk();
const OGE = /<([a-zA-Z][a-zA-Z0-9]*)(\s[^<>]*?\bdata-i18n="([^"]+)"[^<>]*)>([^<]*)<\/\1>/g;
let bozulan = 0;
for (const sayfa of SAYFALAR) {
  const yol = path.join(KOPYA, sayfa);
  const html = readFileSync(yol, "utf8");
  const m = [...html.matchAll(OGE)].find((x) => !x[2].includes("data-urun") && sozluk[x[3]] !== undefined && x[4].trim() === sozluk[x[3]].trim());
  if (!m) { console.log(`ATLANDI  ${sayfa}: bozulacak düz metinli data-i18n öğesi yok`); continue; }
  bozulan++;
  writeFileSync(yol, html.slice(0, m.index) + `<${m[1]}${m[2]}>BOZUK STATİK METİN</${m[1]}>` + html.slice(m.index + m[0].length), "utf8");
  const once = parmakIzi();
  const k = kos(true);
  dogrula(`${sayfa} (${m[3]}) bozuk: --kontrol çıkış 1`, k.cikis === 1, k.metin);
  dogrula(`${sayfa}: yalnız bu sayfa bildirildi`, ayni(k.degisen, [sayfa]), k.metin);
  dogrula(`${sayfa}: --kontrol hiçbir şey yazmadı`, parmakIzi() === once);
  const n = kos(false);
  dogrula(`${sayfa}: normal koşu aynı farkı düzeltti`, n.cikis === 0 && ayni(n.degisen, k.degisen) && !readFileSync(yol, "utf8").includes("BOZUK STATİK METİN"), n.metin);
  const s = kos(true);
  dogrula(`${sayfa}: düzeltme sonrası --kontrol çıkış 0`, s.cikis === 0, s.metin);
}
dogrula("en az bir sayfada statik metin bozulabildi", bozulan > 0);

// Statik nitelikler de (data-i18n-<nitelik>) i18n tr olmalı: meta açıklama ve aria-label bozulunca aynı kural.
for (const [sayfa, nitelik] of [["zen-cinema-pro/index.html", "content"], ["store.html", "aria-label"]]) {
  const yol = path.join(KOPYA, sayfa);
  const html = readFileSync(yol, "utf8");
  const kalip = new RegExp(`(\\s${nitelik}=")[^"]*(" data-i18n-${nitelik}=")`);
  dogrula(`${sayfa}: bozulacak ${nitelik} niteliği var`, kalip.test(html));
  writeFileSync(yol, html.replace(kalip, "$1BOZUK STATİK NİTELİK$2"), "utf8");
  const k = kos(true);
  dogrula(`${sayfa} (${nitelik}) bozuk: --kontrol çıkış 1, yalnız bu sayfa`, k.cikis === 1 && ayni(k.degisen, [sayfa]), k.metin);
  const n = kos(false);
  dogrula(`${sayfa} (${nitelik}): normal koşu eski hâline getirdi`, n.cikis === 0 && readFileSync(yol, "utf8") === html, n.metin);
}

// Fiyat değişince --kontrol'ün sözlüğü de yeni fiyatı kullanmalı: fiyat anahtarını yalnız data-i18n ile
// gösteren bir sayfa, normal koşudakiyle aynı biçimde bildirilmeli.
const fiyatSayfasi = SAYFALAR.find((s) => s === "terms/index.html") ?? SAYFALAR[0];
const fiyatYolu = path.join(KOPYA, fiyatSayfasi);
writeFileSync(fiyatYolu, `${readFileSync(fiyatYolu, "utf8")}\n<span data-i18n="ytBtnBuy">${turkceSozluk().ytBtnBuy}</span>\n`, "utf8");
const ekSonrasi = kos(true);
dogrula("fiyat öğesi eklendi, fiyat aynı: --kontrol çıkış 0", ekSonrasi.cikis === 0, ekSonrasi.metin);
kayit.products[0].price.usd = 29.99;
json(KAYIT, kayit);
const once = parmakIzi();
const kf = kos(true);
dogrula("fiyat değişti: --kontrol çıkış 1", kf.cikis === 1, kf.metin);
dogrula("fiyat değişti: yalnız data-i18n ile fiyat gösteren sayfa da bildirildi", kf.degisen.includes(fiyatSayfasi), kf.metin);
dogrula("fiyat değişti: --kontrol hiçbir şey yazmadı", parmakIzi() === once);
const nf = kos(false);
dogrula("fiyat değişti: --kontrol listesi normal koşununkiyle aynı", nf.cikis === 0 && ayni(kf.degisen, nf.degisen), `kontrol: ${kf.degisen.join(", ")}\nnormal : ${nf.degisen.join(", ")}`);
const sf = kos(true);
dogrula("fiyat eşitlendi: --kontrol çıkış 0", sf.cikis === 0, sf.metin);

if (!existsSync(KOPYA)) dogrula("geçici kopya yerinde", false);
console.log(kalan ? `${kalan} denetim kaldı · kopya: ${KOPYA}` : `tüm denetimler geçti · kopya: ${KOPYA}`);
process.exitCode = kalan ? 1 : 0;
