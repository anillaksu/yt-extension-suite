// urun-senkron --yayinla, senkron hedeflerinde commit'lenmemiş çıktı beklerken (ör. bayraksız koşunun bıraktığı)
// "değişiklik yok" deyip 0 dönmemeli: nedenini yazıp hata vermeli, hiçbir şey yazmamalı ve yayınlamamalı.
// Depo geçici bir klasöre kopyalanır; origin aynı yerde bare bir depodur. Ürün kaydı, sürüm kaydı, manifestler ve logolar sahtedir.
// Gerçek depoya, gerçek origin'e ve D:/extension'a dokunmaz: GIT_* ortamı temizlenir, git yalnız "file" protokolüne
// izinlidir (ağ push'u olanaksız), kullanıcı/sistem git ayarı okunmaz. Geçici klasör silinmez.
// Kullanım: node araclar/senkron-bekleyen-cikti-testi.mjs [sınanacak-urun-senkron.mjs]   (hepsi geçerse çıkış 0)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, readdirSync, statSync, realpathSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BETIK = process.argv[2] ? path.resolve(process.argv[2]) : path.join(KOK, "araclar/urun-senkron.mjs");

// Aynı denemeler iki satır sonu ayarıyla koşulur: gerçek depo autocrlf=true (çalışma ağacı CRLF, commit LF).
for (const autocrlf of ["false", "true"]) await deneme(autocrlf);

async function deneme(autocrlf) {
  const GECICI = realpathSync(mkdtempSync(path.join(tmpdir(), "senkron-bekleyen-")));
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
  // Her çağrı daha önce kullanılmamış bir fiyat verir: sonraki denemede senkronun yapacağı gerçek bir iş olur
  let fiyatSirasi = 0;
  const yeniFiyat = () => { const usd = 30 + ++fiyatSirasi + 0.99; kayit.products[0].price.usd = usd; json(KAYIT, kayit); return usd.toFixed(2); };

  // Yalıtılmış git ortamı
  const GIT_AYARI = path.join(GECICI, "gitconfig");
  writeFileSync(GIT_AYARI, `[user]\n\tname = deneme\n\temail = deneme@ornek.invalid\n[core]\n\tautocrlf = ${autocrlf}\n`, "utf8");
  const ortam = Object.fromEntries(Object.entries(process.env).filter(([ad]) => !ad.toUpperCase().startsWith("GIT_")));
  Object.assign(ortam, { URUN_KAYIT: KAYIT, GIT_CONFIG_GLOBAL: GIT_AYARI, GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0", GIT_CEILING_DIRECTORIES: GECICI });
  for (const [degisken, ad] of [["KAYNAK_ZEN", "zen"], ["KAYNAK_CAPTURE", "capture"]]) {
    ortam[degisken] = path.join(GECICI, "kaynak", ad);
    json(path.join(ortam[degisken], "manifest.json"), { version: "1.0.0" });
  }
  // Başlangıçta yalnız zen'in logosu var; capture logosu "yeni (izlenmeyen) hedef" denemesinde eklenir
  const ikonYaz = (degisken, icerik) => yazDosya(path.join(ortam[degisken], "icons", "icon128.png"), icerik);
  ikonYaz("KAYNAK_ZEN", "logo 0");
  let logoSirasi = 0;
  const yeniLogo = () => ikonYaz("KAYNAK_ZEN", `logo ${++logoSirasi}`);
  const LOGO = "assets/logos/yt_accelerator.png";
  const YENI_LOGO = "assets/logos/clean_capture.png";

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
  const kirliler = () => durum().split("\n").filter(Boolean).map((s) => s.slice(3)).sort();
  const hazirlanan = () => git(KOPYA, "diff", "--cached");
  const originde = (dosya) => git(ORIGIN, "show", `master:${dosya}`);

  let kalan = 0;
  function dogrula(ad, kosul, ayrinti = "") {
    console.log(`${kosul ? "GEÇTİ" : "KALDI"}  [autocrlf=${autocrlf}] ${ad}`);
    if (!kosul) { kalan++; process.exitCode = 1; if (ayrinti) console.log(ayrinti); }
  }

  // --yayinla durmalı: çıkış sıfır değil, neden ve dosya adları yazılı, origin/yerel/dosyalar/hazırlık aynı
  function durmali(ad, dosyalar) {
    const once = { origin: originRefleri(), yerel: yerelUcu(), iz: parmakIzi(), durum: durum(), hazir: hazirlanan() };
    const s = kos("--yayinla");
    dogrula(`${ad}: --yayinla çıkış sıfır değil`, s.cikis !== 0 && s.cikis !== null, s.metin);
    dogrula(`${ad}: origin değişmedi`, originRefleri() === once.origin, s.metin);
    dogrula(`${ad}: hiçbir dosya yazılmadı, commit/hazırlama yok`, parmakIzi() === once.iz && yerelUcu() === once.yerel && durum() === once.durum && hazirlanan() === once.hazir, `${durum()}\n${s.metin}`);
    const satirlar = s.metin.split(/\r?\n/);
    dogrula(`${ad}: neden ve dosya adı yazılı (${dosyalar.join(", ")})`, s.metin.includes("commit'lenmemiş değişiklik") && dosyalar.every((d) => satirlar.some((x) => /^[ MADRCU?]{1,2} /.test(x) && x.endsWith(` ${d}`))), s.metin);
  }
  // Bekleyen her şeyi kenara alır (silmez) ve güncel hali yayınlar: sonraki deneme temiz ve güncel depodan başlar
  function toparla(ad) {
    if (durum()) git(KOPYA, "stash", "push", "-q", "-u");
    const s = kos("--yayinla");
    dogrula(`${ad}: kenara aldıktan sonra --yayinla çıkış 0, temiz, yerel uç = origin ucu`, s.cikis === 0 && durum() === "" && yerelUcu() === originUcu(), `${durum()}\n${s.metin}`);
  }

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
  // Dosyalar git'in bu ayarda yazacağı satır sonlarıyla yeniden çıkarılır (autocrlf=true: CRLF)
  git(KOPYA, "rm", "-r", "-q", "--cached", ".");
  git(KOPYA, "reset", "-q", "--hard", "HEAD");

  // 1) Temiz ve güncel depo
  let once = originRefleri();
  const guncel = kos("--yayinla");
  dogrula("temiz ve güncel depo: --yayinla çıkış 0, origin aynı", guncel.cikis === 0 && originRefleri() === once && durum() === "", `${durum()}\n${guncel.metin}`);

  // 2) Görevin kendisi: bayraksız koşu yazar, commit'lemez; --yayinla "değişiklik yok" deyip 0 dönemez
  const fiyat = yeniFiyat();
  const yerelKosu = kos();
  const bekleyen = kirliler();
  dogrula("bayraksız koşu: çıkış 0, çıktı commit'lenmeden duruyor, origin aynı", yerelKosu.cikis === 0 && ["catalog.js", "i18n.js", "store.html", "urunler.json"].every((d) => bekleyen.includes(d)) && originRefleri() === once, `${durum()}\n${yerelKosu.metin}`);
  durmali("bekleyen çıktı", bekleyen);

  // 3) Aynı çıktı hazırlanmış (staged) halde: yine durur
  git(KOPYA, "add", "-A");
  durmali("hazırlanmış bekleyen çıktı", bekleyen);
  git(KOPYA, "reset", "-q");

  // 4) Önerilen çıkış yolu: kenara al, yeniden koş → yeni fiyat canlıya gider
  toparla("bekleyen çıktı");
  dogrula("bekleyen çıktı: yeni fiyat origin'de", originde("urunler.json").includes(fiyat) && originde("catalog.js").includes(fiyat), originde("urunler.json"));

  // 5) Karışık durum: tek bir hedefin çıktısı beklerken senkronun yazacağı başka (temiz) bir dosya da var.
  //    Yalnız onu yayınlamak bekleyeni canlıda eski bırakırdı.
  for (const unutulan of ["catalog.js", "i18n.js", "store.html", "urunler.json", LOGO]) {
    const ad = `yalnız ${unutulan} bekliyor`;
    yeniFiyat();
    if (unutulan === LOGO) yeniLogo(); // logo beklerken commit'lenecek başka çıktı fiyattan gelir
    kos();
    git(KOPYA, "add", "-A");
    git(KOPYA, "reset", "-q", "--", unutulan);
    git(KOPYA, "commit", "-q", "-m", `${unutulan} dışındakiler`);
    git(KOPYA, "push", "-q", "origin", "master");
    dogrula(`${ad}: ön koşul, tek kirli dosya o`, JSON.stringify(kirliler()) === JSON.stringify([unutulan]), durum());
    durmali(`${ad}, yazılacak başka şey yok`, [unutulan]);
    // Senkrona bekleyen dosyaya dokunmayan bir iş daha çıkar: logo bekliyorsa fiyat, değilse logo değişir
    if (unutulan === LOGO) yeniFiyat(); else yeniLogo();
    const plan = kos("--kontrol");
    dogrula(`${ad}: ön koşul, senkron ${unutulan} dışında dosya yazacak`, plan.degisen.length > 0 && !plan.degisen.includes(unutulan), plan.metin);
    durmali(`${ad}, yazılacak başka dosya var`, [unutulan]);
    toparla(ad);
  }

  // 6) Commit'te hiç olmayan hedef (yeni logo) beklerken
  ikonYaz("KAYNAK_CAPTURE", "capture logosu");
  kos();
  git(KOPYA, "add", "--", "urunler.json");
  git(KOPYA, "commit", "-q", "-m", "yalnız urunler.json");
  git(KOPYA, "push", "-q", "origin", "master");
  dogrula("izlenmeyen yeni logo: ön koşul, tek kirli dosya o", JSON.stringify(kirliler()) === JSON.stringify([YENI_LOGO]), durum());
  yeniLogo();
  durmali("izlenmeyen yeni logo, yazılacak başka dosya var", [YENI_LOGO]);
  toparla("izlenmeyen yeni logo");

  // 7) Senkron farkı olmayan elle değişiklik: yazılacak şey yoksa yine "değişiklik yok, 0" denmez
  writeFileSync(kopyada("terms/index.html"), readFileSync(kopyada("terms/index.html"), "utf8") + "\n<!-- elle ek -->\n", "utf8");
  durmali("elle değişen hedef, yazılacak şey yok", ["terms/index.html"]);
  toparla("elle değişen hedef");

  // 8) Hedef olmayan dosyalardaki fark yayını engellemez
  writeFileSync(kopyada("ilgisiz-yeni.txt"), "izlenmeyen\n", "utf8");
  writeFileSync(kopyada("araclar/metin-esitle.mjs"), readFileSync(kopyada("araclar/metin-esitle.mjs"), "utf8") + "\n// elle ek\n", "utf8");
  once = originRefleri();
  const ilgisiz = kos("--yayinla");
  dogrula("hedef olmayan kirli dosyalar: --yayinla çıkış 0, origin aynı", ilgisiz.cikis === 0 && originRefleri() === once, ilgisiz.metin);

  console.log(kalan ? `[autocrlf=${autocrlf}] ${kalan} denetim kaldı · kopya: ${KOPYA}` : `[autocrlf=${autocrlf}] tüm denetimler geçti · kopya: ${KOPYA}`);
}
