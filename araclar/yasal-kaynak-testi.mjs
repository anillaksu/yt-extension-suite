// sayfa-uret, depodaki sayfadan eski yasal kaynakla hiçbir şey yazmadan hata vermeli.
// Depo geçici bir klasöre kopyalanır, yasal kaynaklar sahtedir; gerçek depoya ve gerçek yasal kaynağa dokunmaz.
// Geçici kopya silinmez (işletim sisteminin geçici klasöründe kalır).
// Kullanım: node araclar/yasal-kaynak-testi.mjs   (hepsi geçerse çıkış 0)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GECICI = mkdtempSync(path.join(tmpdir(), "yasal-kaynak-"));
const SAYFALAR = { gizlilik: ["privacy/index.html", "privacy.html"], kosullar: ["terms/index.html", "terms.html"] };
const DEPO_SURUM = "3.6";

const govde = (surum, isaret) => `<h1>Deneme</h1>\n${surum ? `<p class="fiyat-not">Son güncelleme: 1 Ocak 2026 · Sürüm ${surum}</p>\n` : ""}<div class="yasal-govde"><p>${isaret}</p></div>\n`;

function parmakIzi(kok) {
  const iz = [];
  (function gez(d) {
    for (const ad of readdirSync(d).sort()) {
      const yol = path.join(d, ad);
      if (statSync(yol).isDirectory()) gez(yol);
      else iz.push(`${path.relative(kok, yol)} ${createHash("sha256").update(readFileSync(yol)).digest("hex")}`);
    }
  })(kok);
  return iz.join("\n");
}

// Her durum kendi kopyasında: depodaki yasal sayfalar DEPO_SURUM damgalı sahte sayfalardır.
let sira = 0;
function kos(surumler) {
  const dizin = path.join(GECICI, String(++sira));
  const depo = path.join(dizin, "depo"), yasal = path.join(dizin, "yasal");
  cpSync(KOK, depo, { recursive: true, filter: (k) => ![".git", "node_modules"].includes(path.basename(k)) });
  mkdirSync(yasal, { recursive: true });
  for (const [ad, sayfalar] of Object.entries(SAYFALAR)) {
    for (const s of sayfalar) writeFileSync(path.join(depo, s), govde(DEPO_SURUM, "depodaki"), "utf8");
    writeFileSync(path.join(yasal, `${ad}.html`), govde(surumler[ad], "kaynaktan"), "utf8");
  }
  const once = parmakIzi(depo);
  const s = spawnSync(process.execPath, [path.join(depo, "araclar/sayfa-uret.mjs")], { env: { ...process.env, YASAL_KAYNAK: yasal }, encoding: "utf8", windowsHide: true });
  return {
    cikis: s.status,
    metin: `${s.stdout || ""}${s.stderr || ""}${s.error ? s.error.message : ""}`,
    degisti: parmakIzi(depo) !== once,
    sayfa: (y) => readFileSync(path.join(depo, y), "utf8"),
  };
}

let hata = 0;
function bekle(ad, kosul, ayrinti = "") {
  console.log(`${kosul ? "GECTI" : "KALDI"}  ${ad}`);
  if (!kosul) { hata++; if (ayrinti) console.log(ayrinti.slice(-1500)); }
}

for (const [ad, surumler, ileti] of [
  ["eski gizlilik kaynağı", { gizlilik: "3.3", kosullar: DEPO_SURUM }, "yasal kaynak eski"],
  ["eski koşullar kaynağı", { gizlilik: DEPO_SURUM, kosullar: "3.2" }, "yasal kaynak eski"],
  ["sürüm damgasız kaynak", { gizlilik: "", kosullar: DEPO_SURUM }, "sürüm damgası okunamadı"],
]) {
  const r = kos(surumler);
  bekle(`${ad}: reddedilir`, r.cikis !== 0 && r.metin.includes(ileti), r.metin);
  bekle(`${ad}: hiçbir dosya değişmez`, !r.degisti);
}

for (const [ad, surum] of [["aynı sürüm", DEPO_SURUM], ["yeni sürüm (3.10 > 3.6)", "3.10"]]) {
  const r = kos({ gizlilik: surum, kosullar: surum });
  bekle(`${ad}: üretilir`, r.cikis === 0, r.metin);
  bekle(`${ad}: dört yasal sayfa kaynaktan yazılır`, r.cikis === 0 && Object.values(SAYFALAR).flat().every((y) => r.sayfa(y).includes("kaynaktan")));
}

console.log(hata ? `${hata} denetim kaldı` : "hepsi geçti");
process.exit(hata ? 1 : 0);
