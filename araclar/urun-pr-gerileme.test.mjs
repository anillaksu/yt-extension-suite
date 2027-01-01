// Sürüm gerilemesi sigortası: urun-pr.ps1, mağazadaki urunler.json'dan DÜŞÜK sürüm üreten kaynakla PR hazırlamaz;
// eşit sürümde değişiklik yok, yüksek sürümde hazırlar. Kaynak, deponun çalışma ağacından değil origin/master'ından okunur.
// Geçici depolarda, -Deneme ile koşar (push/PR yok). Kullanım: node --test araclar/urun-pr-gerileme.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, cpSync, existsSync, readdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BETIK = process.env.SINANAN_BETIK || path.join(KOK, "araclar/urun-senkron.mjs");
const GECICI = mkdtempSync(path.join(tmpdir(), "urun-gerileme-"));
const GIT_AYARI = path.join(GECICI, "gitconfig");
writeFileSync(GIT_AYARI, "[user]\n\tname = sinama\n\temail = sinama@example.invalid\n[core]\n\tautocrlf = false\n");

const ortam = { ...process.env, GIT_CONFIG_GLOBAL: GIT_AYARI, GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0" };
for (const ad of ["URUN_KAYIT", "KAYNAK_ZEN", "KAYNAK_CAPTURE", "KAYNAK_PEEKDROP", "KAYNAK_DEPO"]) delete ortam[ad];
const git = (dizin, ...a) => execFileSync("git", ["-C", dizin, ...a], { env: ortam, encoding: "utf8", windowsHide: true, stdio: "pipe" }).trim();
const yazJson = (yol, veri) => { mkdirSync(path.dirname(yol), { recursive: true }); writeFileSync(yol, JSON.stringify(veri, null, 2) + "\n"); };

const URUNLER = [
  { slug: "yt_accelerator", dizin: "zen-cinema/extension" },
  { slug: "clean_capture", dizin: "clean-full-page-pdf-capture/extension" },
];

function depoKur(ad) {
  const uzak = path.join(GECICI, `${ad}.git`), kopya = path.join(GECICI, ad);
  execFileSync("git", ["init", "-q", "--bare", "-b", "master", uzak], { env: ortam, windowsHide: true });
  execFileSync("git", ["clone", "-q", uzak, kopya], { env: ortam, windowsHide: true, stdio: "pipe" });
  git(kopya, "checkout", "-q", "-B", "master");
  return kopya;
}
const gonder = (kopya, mesaj) => { git(kopya, "add", "-A"); git(kopya, "commit", "-q", "--allow-empty", "-m", mesaj); git(kopya, "push", "-q", "origin", "master"); };

// Kaynak deposuna verilen sürümü "yayında" olarak yazar
function kaynakYaz(kopya, surum) {
  yazJson(path.join(kopya, "catalog/registry.json"), {
    products: [...URUNLER.map((u) => u.slug), "bundle_suite"].map((slug) => ({ slug, status: "live", price: { usd: 9.99, try: 299 }, polar: { checkout_url: `https://example.invalid/${slug}` } })),
  });
  yazJson(path.join(kopya, "catalog/surumler.json"), {
    surumler: URUNLER.map((u) => ({ urun: u.slug, surum, durum: "yayinda", tarih: "2026-01-01", yayin_tarihi: "2026-01-01", ozet: {}, degisiklikler: [] })),
  });
  for (const u of URUNLER) yazJson(path.join(kopya, u.dizin, "manifest.json"), { version: surum });
}

// Mağaza deposu: gerçek betikler + sayfalar; urunler.json 1.2.0 ile eşitlenmiş halde master'da
function magazaKur(ad, kaynak) {
  const magaza = depoKur(ad);
  for (const giris of readdirSync(KOK)) {
    if ([".git", "node_modules", "araclar", "urunler.json"].includes(giris)) continue;
    cpSync(path.join(KOK, giris), path.join(magaza, giris), { recursive: true });
  }
  mkdirSync(path.join(magaza, "araclar"), { recursive: true });
  copyFileSync(BETIK, path.join(magaza, "araclar/urun-senkron.mjs"));
  for (const dosya of ["metin-esitle.mjs", "urun-pr.ps1"]) copyFileSync(path.join(KOK, "araclar", dosya), path.join(magaza, "araclar", dosya));
  kaynakYaz(kaynak, "1.2.0");
  gonder(kaynak, "1.2.0");
  execFileSync(process.execPath, [path.join(magaza, "araclar/urun-senkron.mjs")], { env: { ...ortam, KAYNAK_DEPO: kaynak }, windowsHide: true, stdio: "pipe" });
  gonder(magaza, "magaza 1.2.0");
  return magaza;
}

function urunPr(ad, magaza, kaynak) {
  const calisma = path.join(GECICI, `${ad}-pr`, "calisma");
  const s = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(magaza, "araclar/urun-pr.ps1"), "-Depo", magaza, "-Calisma", calisma, "-Deneme"],
    { env: { ...ortam, KAYNAK_DEPO: kaynak }, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const gunluk = path.join(path.dirname(calisma), "urun-pr.log");
  return { kod: s.status, gunluk: existsSync(gunluk) ? readFileSync(gunluk, "utf8") : s.stderr, calisma };
}

const SECENEK = { skip: process.platform !== "win32" && "urun-pr.ps1 Windows PowerShell ister", timeout: 300000 };

test("düşük sürüm: hiçbir şey yazılmaz, PR hazırlanmaz", SECENEK, () => {
  const kaynak = depoKur("kaynak-dusuk");
  const magaza = magazaKur("magaza-dusuk", kaynak);
  kaynakYaz(kaynak, "1.1.9");
  gonder(kaynak, "geri");
  const s = urunPr("dusuk", magaza, kaynak);
  assert.equal(s.kod, 1, s.gunluk);
  assert.match(s.gunluk, /HATA: .*SÜRÜM GERİLEMESİ.*yt_accelerator\.surum 1\.2\.0 -> 1\.1\.9/);
  assert.doesNotMatch(s.gunluk, /DENEME: degisecek|PR acildi/);
  assert.equal(git(s.calisma, "status", "--porcelain"), "");
});

test("eşit sürüm: hata yok, değişiklik yok", SECENEK, () => {
  const kaynak = depoKur("kaynak-esit");
  const magaza = magazaKur("magaza-esit", kaynak);
  const s = urunPr("esit", magaza, kaynak);
  assert.equal(s.kod, 0, s.gunluk);
  assert.match(s.gunluk, /degisiklik yok; PR acilmadi/);
});

test("yüksek sürüm origin/master'dan okunur (çalışma ağacı geride olsa da) ve PR hazırlanır", SECENEK, () => {
  const kaynak = depoKur("kaynak-yuksek");
  const magaza = magazaKur("magaza-yuksek", kaynak);
  const eskiUc = git(kaynak, "rev-parse", "HEAD");
  kaynakYaz(kaynak, "1.3.0");
  gonder(kaynak, "1.3.0");
  git(kaynak, "reset", "-q", "--hard", eskiUc); // ağaç eski; origin/master yeni
  const s = urunPr("yuksek", magaza, kaynak);
  assert.equal(s.kod, 0, s.gunluk);
  assert.match(s.gunluk, /DENEME: degisecek .*urunler\.json/);
  assert.equal(JSON.parse(readFileSync(path.join(s.calisma, "urunler.json"), "utf8")).urunler.yt_accelerator.surum, "1.3.0");
  assert.equal(git(kaynak, "rev-parse", "HEAD"), eskiUc);
});
