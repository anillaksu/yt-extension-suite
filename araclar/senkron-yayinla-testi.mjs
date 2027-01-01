// urun-senkron --yayinla yalnız kendi commit'ini göndermeli: yerelde origin'den önde commit varken hata verir, push etmez.
// Depo geçici bir klasöre kopyalanır; origin aynı yerde bare bir depodur. Ürün kaydı, sürüm kaydı ve manifestler sahtedir.
// Gerçek depoya, gerçek origin'e ve D:/extension'a dokunmaz: GIT_* ortamı temizlenir, git yalnız "file" protokolüne
// izinlidir (ağ push'u olanaksız), kullanıcı/sistem git ayarı okunmaz. Geçici klasör silinmez.
// Kullanım: node araclar/senkron-yayinla-testi.mjs [sınanacak-urun-senkron.mjs]   (hepsi geçerse çıkış 0)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, readdirSync, statSync, realpathSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BETIK = process.argv[2] ? path.resolve(process.argv[2]) : path.join(KOK, "araclar/urun-senkron.mjs");
const GECICI = realpathSync(mkdtempSync(path.join(tmpdir(), "senkron-yayinla-")));
const KOPYA = path.join(GECICI, "depo");
const ORIGIN = path.join(GECICI, "origin.git");

function kopyala(kaynak, goreli) {
  const hedef = path.join(KOPYA, goreli);
  mkdirSync(path.dirname(hedef), { recursive: true });
  copyFileSync(kaynak, hedef);
}
kopyala(BETIK, "araclar/urun-senkron.mjs");
kopyala(path.join(KOK, "araclar/metin-esitle.mjs"), "araclar/metin-esitle.mjs");
const { SAYFALAR } = await import(pathToFileURL(path.join(KOPYA, "araclar/metin-esitle.mjs")).href);
for (const d of ["i18n.js", "catalog.js", ...SAYFALAR]) kopyala(path.join(KOK, d), d);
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
  surumler: ["yt_accelerator", "clean_capture"].map((u) => ({ urun: u, surum: "1.0.0", durum: "yayinda", tarih: "2026-01-01", ozet: "deneme", degisiklikler: [] })),
});
const fiyatDegistir = (usd) => { kayit.products[0].price.usd = usd; json(KAYIT, kayit); };

// Yalıtılmış git ortamı
const GIT_AYARI = path.join(GECICI, "gitconfig");
writeFileSync(GIT_AYARI, "[user]\n\tname = deneme\n\temail = deneme@ornek.invalid\n[core]\n\tautocrlf = false\n", "utf8");
const ortam = Object.fromEntries(Object.entries(process.env).filter(([ad]) => !ad.toUpperCase().startsWith("GIT_")));
Object.assign(ortam, { URUN_KAYIT: KAYIT, GIT_CONFIG_GLOBAL: GIT_AYARI, GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0", GIT_CEILING_DIRECTORIES: GECICI });
for (const [degisken, ad] of [["KAYNAK_ZEN", "zen"], ["KAYNAK_CAPTURE", "capture"]]) {
  ortam[degisken] = path.join(GECICI, "kaynak", ad);
  json(path.join(ortam[degisken], "manifest.json"), { version: "1.0.0" });
}

function git(dizin, ...a) {
  const s = spawnSync("git", ["-C", dizin, ...a], { env: ortam, encoding: "utf8", windowsHide: true });
  if (s.status !== 0) throw new Error(`git ${a.join(" ")} (${dizin}) -> ${s.status}: ${s.stderr || s.error?.message || ""}`);
  return s.stdout.trim();
}
function kos(...bayraklar) {
  const s = spawnSync(process.execPath, [path.join(KOPYA, "araclar/urun-senkron.mjs"), ...bayraklar], { env: ortam, encoding: "utf8", windowsHide: true });
  const satir = (s.stdout || "").split(/\r?\n/).find((x) => x.startsWith("değişen: "));
  return { cikis: s.status, degisen: satir ? satir.slice("değişen: ".length).split(", ").sort() : [], metin: `${s.stdout || ""}${s.stderr || ""}${s.error ? s.error.message : ""}` };
}
// Çalışma ağacının içeriği (.git hariç)
function parmakIzi() {
  const iz = [];
  (function gez(d) {
    for (const ad of readdirSync(d).sort()) {
      if (ad === ".git") continue;
      const y = path.join(d, ad);
      if (statSync(y).isDirectory()) gez(y);
      else iz.push(`${path.relative(KOPYA, y)} ${createHash("sha256").update(readFileSync(y)).digest("hex")}`);
    }
  })(KOPYA);
  return iz.join("\n");
}
const originRefleri = () => git(ORIGIN, "for-each-ref", "--format=%(refname) %(objectname)");
const originUcu = () => git(ORIGIN, "rev-parse", "refs/heads/master");
const yerelUcu = () => git(KOPYA, "rev-parse", "HEAD");
const commitDosyalari = (dizin, aralik) => git(dizin, "diff", "--name-only", aralik).split("\n").filter(Boolean).sort();

let kalan = 0;
function dogrula(ad, kosul, ayrinti = "") {
  console.log(`${kosul ? "GEÇTİ" : "KALDI"}  ${ad}`);
  if (!kosul) { kalan++; if (ayrinti) console.log(ayrinti); }
}
const ayni = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Hazırlık: kopya sahte kaynaklarla eşitlenir, commit'lenir, bare origin'e gönderilir
const ilk = kos();
dogrula("hazırlık: normal koşu çıkış 0", ilk.cikis === 0, ilk.metin);
git(GECICI, "init", "-q", "--bare", "-b", "master", ORIGIN);
git(GECICI, "init", "-q", "-b", "master", KOPYA);
git(KOPYA, "add", "-A");
git(KOPYA, "commit", "-q", "-m", "başlangıç");
git(KOPYA, "remote", "add", "origin", ORIGIN);
// Emniyet: push hedefi geçici bare depo değilse hiçbir --yayinla koşulmaz
const hedef = git(KOPYA, "remote", "get-url", "--push", "origin");
if (path.resolve(hedef) !== ORIGIN) throw new Error(`push hedefi geçici origin değil: ${hedef}`);
git(KOPYA, "push", "-q", "origin", "master");

// 1) Önde commit yok: yalnız senkron dosyaları gider (ilgisiz çalışma ağacı ve hazırlanmış değişiklikler kalır)
writeFileSync(path.join(KOPYA, "ilgisiz-hazir.txt"), "hazırlanmış ama yayınlanmayacak\n", "utf8");
git(KOPYA, "add", "ilgisiz-hazir.txt");
writeFileSync(path.join(KOPYA, "ilgisiz-yeni.txt"), "izlenmeyen\n", "utf8");
fiyatDegistir(29.99);
let once = originUcu();
const temiz = kos("--yayinla");
dogrula("önde commit yok: --yayinla çıkış 0", temiz.cikis === 0, temiz.metin);
dogrula("önde commit yok: origin tam bir commit ilerledi", originUcu() !== once && git(ORIGIN, "rev-list", "--count", `${once}..master`) === "1", temiz.metin);
dogrula("önde commit yok: giden dosyalar = senkronun bildirdiği dosyalar", temiz.degisen.length > 0 && ayni(commitDosyalari(ORIGIN, `${once}..master`), temiz.degisen), `${commitDosyalari(ORIGIN, `${once}..master`).join(", ")}\n${temiz.metin}`);
dogrula("önde commit yok: yerel uç = origin ucu", yerelUcu() === originUcu());
dogrula("önde commit yok: hazırlanmış ilgisiz dosya yerelde hazırlanmış kaldı", git(KOPYA, "diff", "--cached", "--name-only") === "ilgisiz-hazir.txt");

// 2) Değişiklik yokken: başarılı, push yok
once = originRefleri();
const bos = kos("--yayinla");
dogrula("değişiklik yok: --yayinla çıkış 0, origin aynı", bos.cikis === 0 && originRefleri() === once, bos.metin);

// 3) --kontrol ile birlikte yayın yapılmaz
fiyatDegistir(31.99);
let yerel = yerelUcu();
let iz = parmakIzi();
const kontrollu = kos("--kontrol", "--yayinla");
dogrula("--kontrol --yayinla: çıkış 1 (fark var), commit/push/yazma yok", kontrollu.cikis === 1 && originRefleri() === once && yerelUcu() === yerel && parmakIzi() === iz, kontrollu.metin);

// 4) Önde ilgisiz commit varken: hata, origin değişmez, hiçbir şey yazılmaz
git(KOPYA, "commit", "-q", "-m", "ilgisiz yerel iş", "--", "ilgisiz-hazir.txt");
yerel = yerelUcu();
iz = parmakIzi();
const onde = kos("--yayinla");
dogrula("önde commit var: --yayinla çıkış sıfır değil", onde.cikis !== 0 && onde.cikis !== null, onde.metin);
dogrula("önde commit var: origin değişmedi", originRefleri() === once, onde.metin);
dogrula("önde commit var: hata nedeni ve commit adı açık", onde.metin.includes("önde 1 push edilmemiş commit") && onde.metin.includes("ilgisiz yerel iş"), onde.metin);
dogrula("önde commit var: yerel commit atılmadı, dosya yazılmadı", yerelUcu() === yerel && parmakIzi() === iz);

// 5) Önde commit var, senkron değişikliği yok: yine hata
fiyatDegistir(29.99);
const ondeBos = kos("--yayinla");
dogrula("önde commit var, değişiklik yok: çıkış sıfır değil, origin aynı", ondeBos.cikis !== 0 && originRefleri() === once, ondeBos.metin);

// 6) İzleme ref'i bayat/yanıltıcı olsa da gerçek origin ucu esas alınır
git(KOPYA, "update-ref", "refs/remotes/origin/master", yerel);
fiyatDegistir(31.99);
const bayat = kos("--yayinla");
dogrula("yanıltıcı origin/master ref'i: çıkış sıfır değil, origin aynı", bayat.cikis !== 0 && originRefleri() === once, bayat.metin);

// 7) Detached HEAD: hata
git(KOPYA, "checkout", "-q", "--detach", originUcu());
const kopuk = kos("--yayinla");
dogrula("detached HEAD: çıkış sıfır değil, origin aynı", kopuk.cikis !== 0 && originRefleri() === once && kopuk.metin.includes("detached"), kopuk.metin);

// 8) Yerel geride: hata, yerelde artık commit kalmaz
git(KOPYA, "checkout", "-q", "-B", "master", originUcu());
const DIGER = path.join(GECICI, "diger");
git(GECICI, "clone", "-q", ORIGIN, DIGER);
writeFileSync(path.join(DIGER, "baskasi.txt"), "başka kopyadan\n", "utf8");
git(DIGER, "add", "baskasi.txt");
git(DIGER, "commit", "-q", "-m", "başka kopyadan yayın");
git(DIGER, "push", "-q", "origin", "master");
once = originRefleri();
yerel = yerelUcu();
iz = parmakIzi();
const geride = kos("--yayinla");
dogrula("geride: çıkış sıfır değil, origin aynı", geride.cikis !== 0 && originRefleri() === once && geride.metin.includes("gerisinde"), geride.metin);
dogrula("geride: yerel commit atılmadı, dosya yazılmadı", yerelUcu() === yerel && parmakIzi() === iz);

// 9) Koşu sırasında araya commit girerse push edilmez (post-commit kancası araya commit koyar)
git(KOPYA, "pull", "-q", "--ff-only", "origin", "master");
const kanca = path.join(KOPYA, ".git", "hooks", "post-commit");
mkdirSync(path.dirname(kanca), { recursive: true });
writeFileSync(kanca, "#!/bin/sh\n[ -f .git/araya-girildi ] && exit 0\n: > .git/araya-girildi\ngit commit -q --allow-empty -m 'araya giren commit'\n", { encoding: "utf8", mode: 0o755 });
once = originRefleri();
const araya = kos("--yayinla");
dogrula("araya commit girdi: kanca gerçekten çalıştı", git(KOPYA, "log", "-1", "--format=%s") === "araya giren commit", araya.metin);
dogrula("araya commit girdi: çıkış sıfır değil, origin aynı", araya.cikis !== 0 && originRefleri() === once && araya.metin.includes("başka commit girdi"), araya.metin);

console.log(kalan ? `${kalan} denetim kaldı · kopya: ${KOPYA}` : `tüm denetimler geçti · kopya: ${KOPYA}`);
process.exitCode = kalan ? 1 : 0;
