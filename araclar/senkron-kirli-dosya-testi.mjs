// urun-senkron --yayinla, yazacağı dosyada commit'lenmemiş değişiklik varsa hiçbir şey yazmadan hata vermeli.
// Depo geçici bir klasöre kopyalanır; origin aynı yerde bare bir depodur. Ürün kaydı, sürüm kaydı, manifestler ve logolar sahtedir.
// Gerçek depoya, gerçek origin'e ve D:/extension'a dokunmaz: GIT_* ortamı temizlenir, git yalnız "file" protokolüne
// izinlidir (ağ push'u olanaksız), kullanıcı/sistem git ayarı okunmaz. Geçici klasör silinmez.
// Kullanım: node araclar/senkron-kirli-dosya-testi.mjs [sınanacak-urun-senkron.mjs]   (hepsi geçerse çıkış 0)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, readdirSync, statSync, realpathSync, renameSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BETIK = process.argv[2] ? path.resolve(process.argv[2]) : path.join(KOK, "araclar/urun-senkron.mjs");
const GECICI = realpathSync(mkdtempSync(path.join(tmpdir(), "senkron-kirli-")));
const KOPYA = path.join(GECICI, "depo");
const ORIGIN = path.join(GECICI, "origin.git");
const kopyada = (goreli) => path.join(KOPYA, goreli);

function kopyala(kaynak, goreli) {
  mkdirSync(path.dirname(kopyada(goreli)), { recursive: true });
  copyFileSync(kaynak, kopyada(goreli));
}
kopyala(BETIK, "araclar/urun-senkron.mjs");
kopyala(path.join(KOK, "araclar/metin-esitle.mjs"), "araclar/metin-esitle.mjs");
const { SAYFALAR } = await import(pathToFileURL(kopyada("araclar/metin-esitle.mjs")).href);
for (const d of ["i18n.js", "catalog.js", ...SAYFALAR]) kopyala(path.join(KOK, d), d);
// Mağazanın gerçek sürümleri sahte kayıttan yüksek: boş başlanır, yoksa sürüm gerilemesi sigortası koşuyu durdurur.
writeFileSync(path.join(KOPYA, "urunler.json"), '{ "urunler": {} }\n');

// Sahte kaynaklar
const yazDosya = (yol, icerik) => { mkdirSync(path.dirname(yol), { recursive: true }); writeFileSync(yol, icerik); };
const json = (yol, v) => yazDosya(yol, JSON.stringify(v, null, 2));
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
// Başlangıçta yalnız zen'in logosu var; capture logosu "izlenmeyen hedef" denemesinde eklenir
const ikonYaz = (degisken, icerik) => yazDosya(path.join(ortam[degisken], "icons", "icon128.png"), icerik);
ikonYaz("KAYNAK_ZEN", "logo 1");

function git(dizin, ...a) {
  const s = spawnSync("git", ["-C", dizin, ...a], { env: ortam, encoding: "utf8", windowsHide: true });
  if (s.status !== 0) throw new Error(`git ${a.join(" ")} (${dizin}) -> ${s.status}: ${s.stderr || s.error?.message || ""}`);
  return s.stdout.trimEnd();
}
function kos(...bayraklar) {
  const s = spawnSync(process.execPath, [kopyada("araclar/urun-senkron.mjs"), ...bayraklar], { env: ortam, encoding: "utf8", windowsHide: true });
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
const durum = () => git(KOPYA, "status", "--porcelain", "--untracked-files=all");
const hazirlanan = () => git(KOPYA, "diff", "--cached");
const commitDosyalari = (aralik) => git(ORIGIN, "diff", "--name-only", aralik).split("\n").filter(Boolean).sort();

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

const EK = "\n<!-- yarım kalmış elle değişiklik -->\n";
const ekle = (goreli) => writeFileSync(kopyada(goreli), readFileSync(kopyada(goreli), "utf8") + EK, "utf8");
// Geçici depoyu son commit'teki haline döndürür; izlenmeyen dosya silinmez, kenara taşınır
let kenar = 0;
function temizle() {
  for (const satir of durum().split("\n").filter(Boolean)) {
    const dosya = satir.slice(3);
    if (satir.startsWith("??")) renameSync(kopyada(dosya), path.join(GECICI, `kenar-${++kenar}`));
    else git(KOPYA, "checkout", "-q", "HEAD", "--", dosya);
  }
  if (durum()) throw new Error(`deneme deposu temizlenemedi:\n${durum()}`);
}

// Engel denemesi: senkron "yazilacak" dosyayı yazmak istiyor, "kirli" dosyada commit'lenmemiş değişiklik var
function engellenmeli(ad, kirli, kirlet, yazilacak = kirli) {
  kirlet();
  const plan = kos("--kontrol");
  dogrula(`${ad}: ön koşul, senkron ${yazilacak} dosyasını yazacak ve ${kirli} kirli`, plan.degisen.includes(yazilacak) && durum().split("\n").some((s) => s.slice(3) === kirli), `${plan.metin}\n${durum()}`);
  const once = { origin: originRefleri(), yerel: yerelUcu(), iz: parmakIzi(), durum: durum(), hazir: hazirlanan() };
  const s = kos("--yayinla");
  dogrula(`${ad}: --yayinla çıkış sıfır değil`, s.cikis !== 0 && s.cikis !== null, s.metin);
  dogrula(`${ad}: origin değişmedi`, originRefleri() === once.origin, s.metin);
  dogrula(`${ad}: hiçbir dosya yazılmadı, commit/hazırlama yok`, parmakIzi() === once.iz && yerelUcu() === once.yerel && durum() === once.durum && hazirlanan() === once.hazir, `${durum()}\n${s.metin}`);
  dogrula(`${ad}: hata nedeni ve dosya adı açık`, s.metin.includes("commit'lenmemiş değişiklik") && s.metin.split(/\r?\n/).some((x) => x.endsWith(` ${kirli}`)), s.metin);
  temizle();
}

// 1) Metin dosyaları: fiyat değişti, hedeflerden birinde yarım elle değişiklik var
fiyatDegistir(29.99);
for (const d of ["catalog.js", "i18n.js", "store.html", "urunler.json"]) engellenmeli(`kirli ${d}`, d, () => ekle(d));

// 2) Yalnız hazırlanmış (staged) değişiklik: çalışma ağacı commit'tekiyle aynı
engellenmeli("hazırlanmış catalog.js", "catalog.js", () => {
  const asil = readFileSync(kopyada("catalog.js"));
  ekle("catalog.js");
  git(KOPYA, "add", "catalog.js");
  writeFileSync(kopyada("catalog.js"), asil);
});
fiyatDegistir(19.99);

// 3) Metin kaynağı i18n.js kirli, kendisi yazılmayacak ama metni yazılacak sayfaya akardı
engellenmeli("kirli i18n.js metni sayfaya akar", "i18n.js", () => {
  const js = readFileSync(kopyada("i18n.js"), "utf8");
  const sayfa = readFileSync(kopyada("store.html"), "utf8");
  const anahtar = [...sayfa.matchAll(/data-i18n="(\w+)"/g)].map((m) => m[1]).find((a) => new RegExp(`\\n\\s*${a}:\\s*"`).test(js));
  if (!anahtar) throw new Error("store.html içinde i18n.js'te karşılığı olan data-i18n anahtarı bulunamadı");
  writeFileSync(kopyada("i18n.js"), js.replace(new RegExp(`(\\n\\s*${anahtar}:\\s*")`), "$1YARIM "), "utf8");
}, "store.html");

// 4) Logo: izlenen dosyada elle değişiklik
ikonYaz("KAYNAK_ZEN", "logo 2");
engellenmeli("kirli logo", "assets/logos/yt_accelerator.png", () => writeFileSync(kopyada("assets/logos/yt_accelerator.png"), "elle konan logo"));
ikonYaz("KAYNAK_ZEN", "logo 1");

// 5) Logo: hedef yolda izlenmeyen dosya
ikonYaz("KAYNAK_CAPTURE", "capture logosu");
engellenmeli("izlenmeyen logo", "assets/logos/clean_capture.png", () => yazDosya(kopyada("assets/logos/clean_capture.png"), "izlenmeyen elle konan logo"));

// 6) Senkronun yazmayacağı dosyalar kirliyse yayın engellenmez, onlar yayına karışmaz
// (capture logosu 5'te eklendi: temiz depoda urunler.json ve yeni logo yazılır, aşağıdaki üçü yazılmaz)
const YAZILMAYAN = ["catalog.js", "i18n.js", "store.html"];
for (const d of YAZILMAYAN) ekle(d);
let once = originUcu();
const kismi = kos("--yayinla");
dogrula("yazılmayacak dosyalar kirli: --yayinla çıkış 0", kismi.cikis === 0, kismi.metin);
dogrula("yazılmayacak dosyalar kirli: origin'e yalnız senkronun yazdıkları gitti", ayni(commitDosyalari(`${once}..master`), ["assets/logos/clean_capture.png", "urunler.json"]), `${commitDosyalari(`${once}..master`).join(", ")}\n${kismi.metin}`);
dogrula("yazılmayacak dosyalar kirli: elle değişiklikler yerelde commit'lenmeden duruyor", ayni(durum().split("\n").map((s) => s.slice(3)).sort(), YAZILMAYAN) && YAZILMAYAN.every((d) => readFileSync(kopyada(d), "utf8").endsWith(EK)), durum());
temizle();

// 7) Temiz depo: yayın çalışır; yazılan sayfalar yazılan i18n.js ile tutarlıdır
fiyatDegistir(29.99);
once = originUcu();
const temiz = kos("--yayinla");
dogrula("temiz depo: --yayinla çıkış 0", temiz.cikis === 0, temiz.metin);
dogrula("temiz depo: origin tam bir commit ilerledi, yerel uç = origin ucu", originUcu() !== once && git(ORIGIN, "rev-list", "--count", `${once}..master`) === "1" && yerelUcu() === originUcu(), temiz.metin);
dogrula("temiz depo: giden dosyalar = senkronun bildirdiği dosyalar (catalog, i18n, sayfa, urunler)", ayni(commitDosyalari(`${once}..master`), temiz.degisen) && ["catalog.js", "i18n.js", "store.html", "urunler.json"].every((d) => temiz.degisen.includes(d)), `${commitDosyalari(`${once}..master`).join(", ")}\n${temiz.metin}`);
dogrula("temiz depo: çalışma ağacı temiz", durum() === "", durum());
const sonra = kos("--kontrol");
dogrula("temiz depo: ardından --kontrol fark bulmaz (çıkış 0)", sonra.cikis === 0, sonra.metin);

// 8) --yayinla olmadan davranış aynı: kirli dosyaya yazar, commit/push yapmaz
fiyatDegistir(31.99);
ekle("catalog.js");
once = originRefleri();
const yerel = yerelUcu();
const yerelKosu = kos();
dogrula("--yayinla yok: çıkış 0, kirli catalog.js güncellendi, elle ek korundu, commit/push yok", yerelKosu.cikis === 0 && readFileSync(kopyada("catalog.js"), "utf8").includes("31.99") && readFileSync(kopyada("catalog.js"), "utf8").replace(/\r\n/g, "\n").endsWith(EK.replace(/\r\n/g, "\n")) && originRefleri() === once && yerelUcu() === yerel, yerelKosu.metin);

console.log(kalan ? `${kalan} denetim kaldı · kopya: ${KOPYA}` : `tüm denetimler geçti · kopya: ${KOPYA}`);
process.exitCode = kalan ? 1 : 0;
