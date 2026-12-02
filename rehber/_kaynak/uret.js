// Rüya ve Burç Rehberi sayfalarını üretir.
// Kullanım (depo kökünden): node rehber/_kaynak/uret.js
// Yeni rüya eklemek için ruyalar-*.js dosyalarından birine kayıt ekleyip bu betiği tekrar çalıştırın.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://ersinbahadir276-design.github.io/ersin.github.io/rehber/';
const SITE = 'Rüya ve Burç Rehberi';

const ruyalar = [
  ...require('./ruyalar-1.js'), ...require('./ruyalar-2.js'), ...require('./ruyalar-3.js'), ...require('./ruyalar-4.js'), ...require('./ruyalar-5.js'), ...require('./ruyalar-6.js'), ...require('./ruyalar-7.js'), ...require('./ruyalar-8.js')
].map((r, i) => ({ ...r, sira: i, baslik: r.baslik || `Rüyada ${r.ad} Görmek` }))
 .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));

// Rüya kategorileri. Yeni rüya eklerken buradaki listelerden birine slug'ını yazın.
const KATEGORILER = [
  { slug: 'hayvanlar', ad: 'Hayvanlar', ozet: 'Yılan, köpek, kedi, örümcek ve diğer hayvanları rüyada görmenin anlamları.',
    ruyalar: ['yilan', 'kopek', 'kedi', 'orumcek', 'akrep', 'kurt', 'fare', 'balik', 'at', 'aslan', 'bit', 'hamambocegi', 'kus', 'tavuk', 'inek', 'koyun', 'tilki', 'ayi', 'maymun', 'kaplumbaga', 'kertenkele', 'timsah', 'ari', 'karinca', 'kelebek', 'leylek', 'kartal', 'baykus', 'karga', 'ordek', 'tavsan', 'geyik', 'deve', 'esek', 'keci', 'domuz', 'fil', 'zurafa', 'kaplan', 'yarasa', 'kopekbaligi', 'sinek', 'solucan', 'kene', 'salyangoz'] },
  { slug: 'insanlar-ve-olaylar', ad: 'İnsanlar ve Olaylar', ozet: 'Ölmüş birini görmek, evlenmek, hamilelik, kavga, düşmek ve hayattaki olaylarla ilgili rüyalar.',
    ruyalar: ['olmus-birini', 'bebek', 'eski-sevgiliyi', 'hamile', 'dogum', 'olmek', 'cenaze', 'aglamak', 'gelinlik', 'evlenmek', 'kavga', 'kaza', 'ucmak', 'dusmek', 'okul', 'namaz', 'kovalanmak', 'aldatilmak', 'bosanmak', 'anneyi', 'babayi', 'kardes', 'hirsiz', 'kabe', 'kuran'] },
  { slug: 'doga-ve-hava', ad: 'Doğa ve Gökyüzü', ozet: 'Su, deniz, yağmur, dağ, ağaç, çiçek, ay, güneş ve yıldız rüyalarının anlamları.',
    ruyalar: ['su', 'deniz', 'yagmur', 'kar', 'yangin', 'deprem', 'dag', 'orman', 'agac', 'cicek', 'gul', 'ay', 'gunes', 'yildiz', 'simsek', 'gokkusagi'] },
  { slug: 'esyalar-ve-mekanlar', ad: 'Eşyalar ve Mekânlar', ozet: 'Para, altın, ev, araba, hastane ve yiyeceklerle ilgili rüyalar.',
    ruyalar: ['para', 'altin', 'ev', 'araba', 'ayakkabi', 'hastane', 'ekmek', 'yumurta', 'yuzuk', 'ayna', 'merdiven', 'mezarlik', 'uzum', 'karpuz', 'anahtar', 'kapi', 'telefon', 'canta', 'saat', 'bal', 'sut', 'elma'] },
  { slug: 'vucut-ve-saglik', ad: 'Vücut ve Sağlık', ozet: 'Diş dökülmesi, kan, saç, göz ve tırnak rüyalarının anlamları.',
    ruyalar: ['dis', 'kan', 'sac', 'goz', 'tirnak'] }
];
// Kısa adları gerçek rüyalarla eşleştir ve her rüyanın bir kategorisi olduğunu kontrol et
for (const k of KATEGORILER) {
  k.liste = k.ruyalar.map(kisa => {
    const r = ruyalar.find(x => x.slug.startsWith('ruyada-' + kisa + '-') || x.slug === 'ruyada-' + kisa);
    if (!r) throw new Error('Kategori eşleşmedi: ' + kisa);
    r.kategori = k;
    return r;
  }).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
}
const kategorisiz = ruyalar.filter(r => !r.kategori).map(r => r.slug);
if (kategorisiz.length) throw new Error('Kategorisi olmayan rüyalar: ' + kategorisiz.join(', '));
const burclar = require('./burclar.js');
const sorular = require('./sorular.js');
const BUGUN = new Date().toISOString().slice(0, 10);
const YAYINCI = { '@type': 'Organization', name: 'Rüya ve Burç Rehberi', url: 'https://ersinbahadir276-design.github.io/ersin.github.io/rehber/' };
const makale = (baslik, aciklama, yol) => ({ '@type': 'Article', headline: baslik, description: aciklama.replace(/<[^>]+>/g, ''), inLanguage: 'tr',
  mainEntityOfPage: 'https://ersinbahadir276-design.github.io/ersin.github.io/rehber/' + yol, dateModified: BUGUN, author: YAYINCI, publisher: YAYINCI });

const ruyaMap = Object.fromEntries(ruyalar.map(r => [r.slug, r]));
const burcMap = Object.fromEntries(burclar.map(b => [b.slug, b]));
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const tarih = b => `${b.bas[1]} ${AYLAR[b.bas[0] - 1]} – ${b.bit[1]} ${AYLAR[b.bit[0] - 1]}`;
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const duz = s => s.replace(/<[^>]+>/g, '');

// Benzersizlik kontrolü
if (new Set(ruyalar.map(r => r.slug)).size !== ruyalar.length) throw new Error('Aynı slug iki kez kullanılmış');

// Her sayfadaki arama kutusu. Sonuçlar kutunun hemen altında gösterilir.
function araKutusu() {
  return `<form class="ara" role="search" action="javascript:void(0)" data-ara>
  <div class="ara-satir"><input type="search" name="q" placeholder="Rüyanda ne gördün?" autocomplete="off" enterkeyhint="search" aria-label="Rüya ara"><button type="submit">Ara</button></div>
  <div class="ara-sonuc" aria-live="polite" hidden></div>
</form>`;
}
// Arama dizini (tüm rüyalar) ayrı bir dosyaya yazılır; tarayıcı önbelleği için sürüm numarası eklenir.
const crypto = require('crypto');
const aramaJs = 'var ARAMA = ' + JSON.stringify(ruyalar.map(r => ({ a: r.ad, b: r.baslik, o: r.ozet.split(/[;]/)[0].replace(/\.$/, '') + '.', u: 'ruya/' + r.slug + '/', k: r.durumlar.map(d => d[0]).join(' | ') }))) + ';\n';
fs.writeFileSync(path.join(ROOT, 'assets/arama.js'), aramaJs);
const yorumJs = 'var YORUM = ' + JSON.stringify(ruyalar.map(r => ({ u: 'ruya/' + r.slug + '/', b: r.baslik, a: r.ad, o: r.ozet, d: r.durumlar }))) + ';\n';
fs.writeFileSync(path.join(ROOT, 'assets/yorum.js'), yorumJs);
const V = crypto.createHash('md5').update(aramaJs + yorumJs + fs.readFileSync(path.join(ROOT, 'assets/akis.js')) + fs.readFileSync(path.join(ROOT, 'assets/ortak.js')) + fs.readFileSync(path.join(ROOT, 'assets/style.css'))).digest('hex').slice(0, 8);

function sayfa({ yol, baslik, aciklama, govde, hero = '', betik = '', kirinti = [], ekJs = [], govdeSinif = '', ld = null }) {
  const derinlik = yol ? yol.split('/').filter(Boolean).length : 0;
  const ust = '../'.repeat(derinlik);
  const url = BASE + yol;
  const crumbs = kirinti.length
    ? `<div class="crumbs"><a href="${ust}">Ana sayfa</a>${kirinti.map(([ad, k]) => ' › ' + (k ? `<a href="${ust}${k}">${ad}</a>` : ad)).join('')}</div>`
    : '';
  const jsonld = kirinti.length ? `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [['Ana sayfa', ''], ...kirinti].map(([ad, k], i) => ({ '@type': 'ListItem', position: i + 1, name: ad, item: BASE + (k == null ? yol : k) }))
  })}</script>` : '';
  // Ek yapılandırılmış veri (makale, web sitesi); "<" kaçışı, JSON içinde HTML kapanmasın diye
  const ekLd = ld ? `\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...ld }).replace(/</g, '\\u003c')}</script>` : '';
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(baslik)}</title>
<meta name="description" content="${esc(duz(aciklama))}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(baslik)}">
<meta property="og:description" content="${esc(duz(aciklama))}">
<meta property="og:type" content="article">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="${SITE}">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🌙</text></svg>">
<link rel="stylesheet" href="${ust}assets/style.css?v=${V}">
${jsonld}${ekLd}
<!-- REKLAM: Google AdSense onaylanınca verilen <script async src="https://pagead2.googlesyndication.com/..."> kodunu buraya yapıştırın. -->
</head>
<body data-kok="${ust}">
<header class="site"><div class="wrap ust">
  <a class="logo" href="${ust}">Rüya ve Burç Rehberi</a>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="anamenu">Menü</button>
  <nav class="anamenu" id="anamenu" aria-label="Ana menü">
    <a href="${ust}ruya/">Rüya Tabirleri</a>
    <details class="acilir">
      <summary>Burç Yorumları</summary>
      <div class="acilir-icerik">
${burclar.map(b => `        <a href="${ust}burc/${b.slug}/">${b.ad}</a>`).join('\n')}
        <a class="tumu" href="${ust}burc/">Tüm burçlar →</a>
        <a class="tumu ek" href="${ust}burc/yukselen/">Yükselen burç hesapla →</a>
        <a class="tumu ek" href="${ust}test/burc-enerjisi/">Burç enerjisi testi →</a>
      </div>
    </details>
    <a href="${ust}burc/uyum/">Burç Uyumu</a>
    <a href="${ust}burc/#burcum-ne">Burcum Ne?</a>
    <a href="${ust}soru/">Soru-Cevap</a>
  </nav>
  ${araKutusu()}
</div></header>
${hero}
<main><div class="wrap${govdeSinif ? ' ' + govdeSinif : ''}">
${crumbs}
${govde}
</div></main>
<footer class="site"><div class="wrap">
  <a href="${ust}ruya/">Rüya Tabirleri</a><a href="${ust}burc/">Burçlar</a><a href="${ust}burc/uyum/">Burç Uyumu</a><a href="${ust}hakkinda/">Hakkında</a><a href="${ust}gizlilik/">Gizlilik</a>
  <p>© ${SITE}. Rüya ve burç yorumları geleneksel inanış ve kültürel birikime dayanır; kesin bilgi ya da kehanet değildir.</p>
</div></footer>
<script src="${ust}assets/arama.js?v=${V}"></script>
<script src="${ust}assets/ortak.js?v=${V}"></script>
${ekJs.map(f => `<script src="${ust}assets/${f}?v=${V}"></script>`).join('\n')}
${betik ? `<script>\n${betik}\n</script>` : ''}
</body>
</html>
`;
}

const reklam = id => `<!-- REKLAM ALANI: AdSense reklam birimi kodunu bu div'in içine koyun -->\n<div class="ad-slot" id="${id}"></div>`;

// Aramada kullanılacak anahtar kelimeler: rüyanın adı ve "farklı durumlar" başlıkları
const anahtar = r => [r.ad, r.baslik, ...r.durumlar.map(d => d[0])].join(' | ');
function ruyaListesi(id, ust, liste = ruyalar) {
  return `<div class="tools" id="${id}">
${liste.map(r => `  <a class="tool" href="${ust}ruya/${r.slug}/" data-k="${esc(anahtar(r))}" title="${esc(r.baslik)}">${r.ad}</a>`).join('\n')}
</div>
<p class="empty" id="${id}-bos" hidden>Bu rüya henüz sitede yok. Başka bir kelimeyle deneyin (ör. yılan, diş, para); yeni rüyalar sürekli ekleniyor.</p>`;
}
function burcListesi(ust) {
  return `<div class="tools zodiac">
${burclar.map(b => `  <a class="tool" href="${ust}burc/${b.slug}/"><b>${b.ad}</b><small>${tarih(b)}</small></a>`).join('\n')}
</div>`;
}
const burcVeri = `var BURCLAR = ${JSON.stringify(burclar.map(b => ({ slug: b.slug, ad: b.ad, sembol: b.sembol, bas: b.bas, bit: b.bit, element: b.element, gezegen: b.gezegen })))};`;

function yaz(rel, icerik) {
  const p = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, icerik);
}

// ------------------------------------------------------------ RÜYA SAYFALARI
for (const r of ruyalar) {
  const yol = `ruya/${r.slug}/`;
  const ilgili = (r.ilgili || []).map(s => ruyaMap[s]).filter(Boolean);
  const govde = `<article>
<h1>${r.baslik} Ne Anlama Gelir?</h1>
<div class="summary"><b>Kısaca:</b> ${r.ozet}</div>
${reklam('reklam-ust')}
<h2>${r.baslik} genel olarak ne demek?</h2>
${r.genel.map(p => `<p>${p}</p>`).join('\n')}
<h2>${r.baslik}: dini ve geleneksel tabiri</h2>
${r.geleneksel.map(p => `<p>${p}</p>`).join('\n')}
<h2>Farklı durumlara göre anlamı</h2>
<div class="card">
${r.durumlar.map(([b, m]) => `<div class="case"><h3>${b}</h3><p>${m}</p></div>`).join('\n')}
</div>
${reklam('reklam-orta')}
<h2>${r.baslik}: psikolojik yorumu</h2>
${r.psikolojik.map(p => `<p>${p}</p>`).join('\n')}
<p class="note">Bu yorumlar Türk-İslam rüya tabiri geleneğinde yaygın kabul gören anlamlardan ve psikolojideki genel yaklaşımlardan derlenmiştir. Rüyalar kişiden kişiye farklı anlamlar taşıyabilir; bu bilgiler kesin bir kehanet değildir.</p>
</article>
${ilgili.length ? `<h2>Benzer rüyalar</h2>\n${ruyaListesi('ilgili', '../../', ilgili)}` : ''}
<h2>Tüm rüya tabirleri</h2>
<p><a href="../">Rüya tabirleri listesine dön →</a></p>`;
  yaz(yol + 'index.html', sayfa({
    yol, baslik: `${r.baslik} Ne Demek? Anlamı ve Tabiri | ${SITE}`,
    aciklama: r.ozet, govde, ld: makale(`${r.baslik} Ne Anlama Gelir?`, r.ozet, yol),
    kirinti: [['Rüya Tabirleri', 'ruya/'], [r.baslik, null]]
  }));
}

// ------------------------------------------------------------ RÜYA LİSTESİ
yaz('ruya/index.html', sayfa({
  yol: 'ruya/', baslik: `Rüya Tabirleri A'dan Z'ye – Rüyada Ne Görmek Ne Anlama Gelir? | ${SITE}`,
  aciklama: 'En çok görülen rüyaların anlamları: yılan, diş dökülmesi, ölmüş birini görmek, köpek, kedi, para, altın ve daha fazlası. Geleneksel ve psikolojik yorumlarıyla rüya tabirleri.',
  kirinti: [['Rüya Tabirleri', null]],
  govde: `<h1>Rüya Tabirleri</h1>
<p>Rüyanızda gördüğünüz şeyi yukarıdaki arama kutusuna yazın ya da kategorilerden seçin. Her rüya için genel anlamı, dini ve geleneksel tabirini, farklı durumlara göre yorumunu ve psikolojik açıklamasını bulabilirsiniz.</p>
<p class="chips">${KATEGORILER.map(k => `<a href="#${k.slug}">${k.ad} (${k.liste.length})</a>`).join('')}</p>
${KATEGORILER.map(k => `<h2 id="${k.slug}"><a class="baslik-link" href="kategori/${k.slug}/">${k.ad}</a></h2>\n${ruyaListesi('k-' + k.slug, '../', k.liste)}`).join('\n')}
${reklam('reklam-orta')}
<h2>Rüya tabiri nedir?</h2>
<p>Rüya tabiri, rüyada görülen sembollerin ne anlama geldiğini yorumlama geleneğidir. İslam kültüründe rüyalar; Allah'tan gelen müjdeleyici rüyalar (rüya-yı sadıka), şeytandan gelen korkutucu rüyalar ve kişinin gün içinde düşündüklerinin yansıması olan rüyalar şeklinde üçe ayrılır. Bu nedenle her rüyanın bir anlam taşımadığı, gündelik kaygıların da rüyalara yansıyabileceği kabul edilir.</p>
<p>Modern psikoloji ise rüyaları, beynin uyku sırasında anıları, duyguları ve yaşantıları işlemesinin bir sonucu olarak görür. Sitemizdeki her tabir, bu iki bakış açısını birlikte sunar.</p>`
}));

// ------------------------------------------------------------ BURÇ SAYFALARI
for (const b of burclar) {
  const yol = `burc/${b.slug}/`;
  const uyumlu = b.uyumlu.map(s => burcMap[s]);
  const govde = `<article>
<h1>${b.ad} Burcu Özellikleri</h1>
<div class="summary"><b>Kısaca:</b> ${b.ozet}</div>
<div class="facts">
  <div><small>Tarih aralığı</small><b>${tarih(b)}</b></div>
  <div><small>Element</small><b>${b.element}</b></div>
  <div><small>Nitelik</small><b>${b.nitelik}</b></div>
  <div><small>Yönetici gezegen</small><b>${b.gezegen}</b></div>
</div>
${reklam('reklam-ust')}
<h2>${b.ad} burcu genel özellikleri</h2>
${b.genel.map(p => `<p>${p}</p>`).join('\n')}
<div class="cols">
  <div class="card"><h3 style="margin-top:0">Güçlü yönleri</h3><ul>${b.guclu.map(x => `<li>${x}</li>`).join('')}</ul></div>
  <div class="card"><h3 style="margin-top:0">Zayıf yönleri</h3><ul>${b.zayif.map(x => `<li>${x}</li>`).join('')}</ul></div>
</div>
<h2>${b.ad} burcu aşk ve ilişkiler</h2>
<p>${b.ask}</p>
${reklam('reklam-orta')}
<h2>${b.ad} burcu kariyer ve iş hayatı</h2>
<p>${b.kariyer}</p>
<h2>${b.ad} burcu ile en uyumlu burçlar</h2>
<p>Geleneksel astrolojiye göre ${b.ad} burcu en çok şu burçlarla uyum yakalar: ${uyumlu.map(u => `<a href="../${u.slug}/">${u.ad}</a>`).join(', ')}.</p>
<p><a href="../uyum/?a=${b.slug}">${b.ad} burcunun diğer burçlarla uyumunu hesapla →</a></p>
<p class="note">Bu bilgiler güneş burcuna göre genel astrolojik yorumlardır. Astroloji bilimsel olarak kanıtlanmış bir yöntem değildir; yorumlar eğlence ve kendini tanıma amacıyla okunmalıdır. Doğum tarihi burç sınırına yakın olanlarda (ör. ${b.bas[1]} ${AYLAR[b.bas[0] - 1]}) burç, doğum yılı ve saatine göre bir gün kayabilir.</p>
</article>
<h2>Diğer burçlar</h2>
${burcListesi('../../')}`;
  yaz(yol + 'index.html', sayfa({
    yol, baslik: `${b.ad} Burcu Özellikleri, Aşk ve Kariyer (${tarih(b)}) | ${SITE}`,
    aciklama: b.ozet, govde,
    kirinti: [['Burçlar', 'burc/'], [b.ad + ' Burcu', null]]
  }));
}

// ------------------------------------------------------------ BURÇ LİSTESİ + BURCUM NE
const burcumNe = `<div class="card ui" id="burcum-ne">
  <h2 style="margin-top:0">Burcum ne?</h2>
  <div class="grid2">
    <div><label for="bg">Doğum günü</label><select id="bg">${Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>
    <div><label for="ba">Doğum ayı</label><select id="ba">${AYLAR.map((a, i) => `<option value="${i + 1}">${a}</option>`).join('')}</select></div>
  </div>
  <div class="result" id="burcSonuc"></div>
</div>`;
const burcumNeJs = `${burcVeri}
function burcGoster() {
  var b = burcBul(Number(document.getElementById('ba').value), Number(document.getElementById('bg').value));
  document.getElementById('burcSonuc').innerHTML = b
    ? '<div class="score">' + b.ad + '</div><p>' + b.element + ' elementi · Yönetici gezegen: ' + b.gezegen + '</p><a href="' + KOK + 'burc/' + b.slug + '/">' + b.ad + ' burcunun tüm özelliklerini oku →</a>'
    : '';
}
document.getElementById('bg').addEventListener('change', burcGoster);
document.getElementById('ba').addEventListener('change', burcGoster);
burcGoster();`;

yaz('burc/index.html', sayfa({
  yol: 'burc/', baslik: `Burçlar ve Özellikleri – 12 Burç, Tarihleri ve Uyumu | ${SITE}`,
  aciklama: '12 burcun tarihleri, elementleri, yönetici gezegenleri, kişilik özellikleri, aşk ve kariyer yorumları. Burcunuzu doğum tarihinizle hemen öğrenin.',
  kirinti: [['Burçlar', null]],
  govde: `<h1>Burçlar ve Özellikleri</h1>
<p>Burcunuzu öğrenmek için doğum gününüzü seçin ya da aşağıdaki listeden bir burca tıklayarak kişilik, aşk ve kariyer yorumlarını okuyun.</p>
${burcumNe}
<h2>12 burç ve tarihleri</h2>
${burcListesi('../')}
<p><a href="uyum/">İki burcun uyumunu hesapla →</a></p>
${reklam('reklam-orta')}
<h2>Burçların elementleri</h2>
<p>Astrolojide 12 burç dört elemente ayrılır. <b>Ateş</b> burçları (Koç, Aslan, Yay) enerjik ve tutkulu; <b>toprak</b> burçları (Boğa, Başak, Oğlak) pratik ve istikrarlı; <b>hava</b> burçları (İkizler, Terazi, Kova) zihinsel ve sosyal; <b>su</b> burçları (Yengeç, Akrep, Balık) ise duygusal ve sezgisel olarak tanımlanır.</p>
<p>Burçlar ayrıca üç niteliğe ayrılır: <b>öncü</b> burçlar (Koç, Yengeç, Terazi, Oğlak) başlatıcıdır, <b>sabit</b> burçlar (Boğa, Aslan, Akrep, Kova) kararlı ve sürdürücüdür, <b>değişken</b> burçlar (İkizler, Başak, Yay, Balık) ise esnek ve uyum sağlayıcıdır.</p>`,
  betik: `var KOK = '../';\n${burcumNeJs}`
}));

// ------------------------------------------------------------ BURÇ UYUMU
const secenek = burclar.map(b => `<option value="${b.slug}">${b.ad}</option>`).join('');
yaz('burc/uyum/index.html', sayfa({
  yol: 'burc/uyum/', baslik: `Burç Uyumu Hesaplama – Aşk Uyumu Testi | ${SITE}`,
  aciklama: 'İki burç arasındaki aşk ve ilişki uyumunu elementlere ve burçlar arasındaki açıya göre hesaplayın. Koç-Aslan, Boğa-Başak ve tüm burç eşleşmeleri.',
  kirinti: [['Burçlar', 'burc/'], ['Burç Uyumu', null]],
  govde: `<h1>Burç Uyumu Hesaplama</h1>
<p>İki burcu seçin. Uyum yorumu, geleneksel astrolojide kullanılan iki temel ölçüte dayanır: burçların <b>elementleri</b> ve burç kuşağında aralarındaki <b>açı</b>.</p>
<div class="card ui">
  <div class="grid2">
    <div><label for="a">1. burç</label><select id="a">${secenek}</select></div>
    <div><label for="b">2. burç</label><select id="b">${secenek}</select></div>
  </div>
  <div class="result" id="sonuc"></div>
</div>
${reklam('reklam-orta')}
<h2>Burç uyumu nasıl hesaplanır?</h2>
<p>Astrolojide aynı elementten burçlar (ör. Koç ve Aslan) birbirini doğal olarak anlar. Ateş ile hava, toprak ile su elementleri birbirini tamamlar. Burç kuşağında aralarında 90 derece (kare açı) olan burçlar ise birbirini zorlar. Ancak bu zorlanma, birbirlerinden çok şey öğrenebilecekleri anlamına da gelir.</p>
<p class="note">Burç uyumu yalnızca güneş burcuna dayanan genel bir yorumdur. Bir ilişkinin başarısını belirleyen asıl şey iletişim, saygı ve emektir.</p>`,
  betik: `${burcVeri}
var ACI = {
  0: [78, 'Aynı burç', 'Aynı burçtan iki kişi birbirini çok iyi anlar; ancak aynı güçlü ve zayıf yönleri paylaştıkları için ilişkide denge kurmak için çaba göstermeleri gerekir.'],
  1: [55, 'Komşu burçlar', 'Burç kuşağında yan yana olan bu burçların elementleri ve bakış açıları farklıdır. İlişki, farklılıkları merakla karşıladıkları ölçüde gelişir.'],
  2: [82, 'Altmışlık açı (sekstil)', 'Birbirini tamamlayan elementlerden gelen bu burçlar arasında kolay bir iletişim ve dostluk vardır. Birbirlerini destekler ve motive ederler.'],
  3: [45, 'Kare açı', 'Aynı nitelikten ama farklı elementlerden gelen bu burçlar birbirini zorlayabilir. Çekim güçlüdür ama sürtüşme de olabilir; uzlaşma becerisi bu ilişkinin anahtarıdır.'],
  4: [92, 'Üçgen açı (aynı element)', 'Aynı elementten gelen bu burçlar doğal bir uyum içindedir. Benzer şeylere değer verir, aynı dili konuşurlar. Astrolojide en uyumlu eşleşmelerden biri kabul edilir.'],
  5: [50, 'Yüz elli derece açı', 'Bu iki burcun ihtiyaçları ve yaşam tarzları oldukça farklıdır. İlişki, sürekli birbirine uyum sağlamayı gerektirir; ama emek verildiğinde çok öğretici olabilir.'],
  6: [74, 'Karşıt burçlar', 'Burç kuşağında karşı karşıya duran bu burçlar arasında güçlü bir çekim vardır. Birinin eksiği diğerinde bulunur; dengeyi kurabildiklerinde birbirlerini mükemmel şekilde tamamlarlar.']
};
var a = document.getElementById('a'), b = document.getElementById('b');
var q = new URLSearchParams(location.search);
if (q.get('a')) a.value = q.get('a');
b.value = q.get('b') || 'aslan-burcu';
function hesapla() {
  var i = BURCLAR.findIndex(function (x) { return x.slug === a.value; });
  var j = BURCLAR.findIndex(function (x) { return x.slug === b.value; });
  var d = Math.abs(i - j); d = Math.min(d, 12 - d);
  var A = BURCLAR[i], B = BURCLAR[j], r = ACI[d];
  document.getElementById('sonuc').innerHTML =
    '<div>' + A.ad + ' + ' + B.ad + '</div>' +
    '<div class="score">%' + r[0] + '</div><div class="bar"><i style="width:' + r[0] + '%"></i></div>' +
    '<p><b>' + r[1] + ' · ' + A.element + ' + ' + B.element + '</b></p><p>' + r[2] + '</p>' +
    '<p><a href="../' + A.slug + '/">' + A.ad + ' burcu özellikleri</a> · <a href="../' + B.slug + '/">' + B.ad + ' burcu özellikleri</a></p>';
}
a.addEventListener('change', hesapla); b.addEventListener('change', hesapla); hesapla();`
}));

// ------------------------------------------------------------ KATEGORİ SAYFALARI
for (const k of KATEGORILER) {
  const yol = `ruya/kategori/${k.slug}/`;
  yaz(yol + 'index.html', sayfa({
    yol, baslik: `${k.ad} Rüya Tabirleri (${k.liste.length} Rüya) | ${SITE}`,
    aciklama: k.ozet + ' Geleneksel ve psikolojik yorumlarıyla.',
    kirinti: [['Rüya Tabirleri', 'ruya/'], [k.ad, null]],
    govde: `<h1>${k.ad} Rüya Tabirleri</h1>
<p>${k.ozet} Bu kategoride ${k.liste.length} rüya var.</p>
<div class="liste-ozet">
${k.liste.map(r => `  <a href="../../${r.slug}/"><b>${r.baslik}</b><span>${r.ozet}</span></a>`).join('\n')}
</div>
${reklam('reklam-orta')}
<h2>Diğer kategoriler</h2>
<p class="chips">${KATEGORILER.filter(x => x !== k).map(x => `<a href="../${x.slug}/">${x.ad}</a>`).join('')}</p>`
  }));
}

// ------------------------------------------------------------ ANA SAYFA
// ------------------------------------------------------------ SORU-CEVAP
function soruLink(ref, ust) {
  const [tur, sl] = ref.split(':');
  if (tur === 'soru') { const q = sorular.find(x => x.slug === sl); return q && [q.soru, `${ust}soru/${sl}/`]; }
  if (tur === 'ruya') { const r = ruyaMap[sl]; return r && [r.baslik, `${ust}ruya/${sl}/`]; }
  if (tur === 'burc') return sl === 'uyum' ? ['Burç uyumu hesaplama', `${ust}burc/uyum/`] : ['12 burç ve özellikleri', `${ust}burc/`];
}
for (const q of sorular) {
  const yol = `soru/${q.slug}/`;
  const ilgili = q.ilgili.map(x => soruLink(x, '../../')).filter(Boolean);
  yaz(yol + 'index.html', sayfa({
    yol, baslik: `${q.soru} | ${SITE}`, aciklama: q.ozet, ld: makale(q.soru, q.ozet, yol),
    kirinti: [['Soru-Cevap', 'soru/'], [q.soru, null]],
    govde: `<article>
<div class="g-ust">${q.konu} · Soru-Cevap</div>
<h1>${q.soru}</h1>
<div class="summary"><b>Kısaca:</b> ${q.ozet}</div>
${reklam('reklam-ust')}
${q.bolumler.map(([h, m]) => `<h2>${h}</h2>\n${m}`).join('\n')}
<p class="note">Bu yazı ${SITE} tarafından genel bilgilendirme amacıyla hazırlanmıştır. Sağlıkla ilgili bir şikâyetiniz varsa bir uzmana danışın.</p>
</article>
${ilgili.length ? `<h2>İlgili yazılar</h2>\n<div class="liste-ozet">${ilgili.map(([b, u]) => `<a href="${u}"><b>${b}</b></a>`).join('')}</div>` : ''}
<h2>Diğer sorular</h2>
<div class="liste-ozet">${sorular.filter(x => x !== q).map(x => `<a href="../${x.slug}/"><b>${x.soru}</b></a>`).join('')}</div>`
  }));
}
yaz('soru/index.html', sayfa({
  yol: 'soru/', baslik: `Rüya ve Burç Soru-Cevap | ${SITE}`,
  aciklama: 'Rüyalar neden unutulur, her rüya bir anlam taşır mı, kâbus neden görülür, burçlar kişiliği etkiler mi? Merak edilen soruların cevapları.',
  kirinti: [['Soru-Cevap', null]],
  govde: `<h1>Soru-Cevap</h1>
<p>Rüyalar ve burçlar hakkında en çok merak edilen soruları cevaplıyoruz.</p>
<div class="liste-ozet">
${sorular.map(q => `  <a href="${q.slug}/"><b>${q.soru}</b><span>${q.ozet}</span></a>`).join('\n')}
</div>`
}));

// ------------------------------------------------------------ YÜKSELEN BURÇ
const sehirler = require('./sehirler.js');
const BURC_ADLARI = burclar.map(b => b.ad);
yaz('burc/yukselen/index.html', sayfa({
  yol: 'burc/yukselen/', baslik: `Yükselen Burç Hesaplama – Doğum Saatine Göre | ${SITE}`,
  aciklama: 'Doğum tarihi, saati ve doğduğunuz şehre göre yükselen burcunuzu hesaplayın. Türkiye\'nin 81 ili ve geçmiş yıllardaki yaz saati uygulamaları dahil.',
  kirinti: [['Burçlar', 'burc/'], ['Yükselen Burç', null]],
  ekJs: ['yukselen.js'],
  govde: `<h1>Yükselen Burç Hesaplama</h1>
<p>Yükselen burç, doğduğunuz anda doğu ufkunda yükselen burçtur. Güneş burcunuzu yalnızca doğum gününüz belirlerken, yükselen burcunuz için <b>doğum saatiniz ve doğduğunuz yer</b> gerekir.</p>
<div class="card ui">
  <form id="yf" class="grid2">
    <div><label for="yt">Doğum tarihi</label><input id="yt" type="date" value="1995-06-15" required></div>
    <div><label for="ys">Doğum saati</label><input id="ys" type="time" value="12:00" required></div>
    <div style="grid-column:1/-1"><label for="yc">Doğduğunuz il</label><select id="yc">${sehirler.map(([ad, en, bo]) => `<option value="${en},${bo}"${ad === 'İstanbul' ? ' selected' : ''}>${ad}</option>`).join('')}</select></div>
    <div style="grid-column:1/-1"><button class="dugme" type="submit">Yükselen burcumu hesapla</button></div>
  </form>
  <div class="result" id="ysonuc" hidden></div>
</div>
${reklam('reklam-orta')}
<h2>Yükselen burç nedir?</h2>
<p>Dünya kendi ekseni etrafında döndüğü için, gün boyunca yaklaşık her iki saatte bir farklı bir burç doğu ufkunda yükselir. Doğduğunuz anda doğu ufkunda hangi burç varsa, o sizin yükselen burcunuzdur. Astrolojide yükselen burcun; kişinin dışarıya nasıl göründüğünü, ilk izlenimini ve hayata yaklaşımını temsil ettiği kabul edilir.</p>
<h2>Nasıl hesaplanır?</h2>
<p>Hesaplama, doğum anının evrensel saate çevrilmesiyle başlar. Türkiye geçmişte farklı yıllarda yaz saati uyguladığı için bu adım önemlidir; araç bu değişiklikleri otomatik olarak hesaba katar. Ardından doğum yerinizin boylamına göre yerel yıldız zamanı bulunur ve enleminizle birlikte doğu ufkundaki burç derecesi hesaplanır.</p>
<p>Sonuç astronomik olarak doğrudur; ancak doğum saatiniz birkaç dakika farklıysa ve sonuç iki burcun sınırına yakınsa yükselen burcunuz değişebilir. Araç böyle durumlarda sizi uyarır.</p>
<p class="note">Astroloji bilimsel olarak kanıtlanmış bir yöntem değildir; yorumlar eğlence ve kendini tanıma amacıyla okunmalıdır. Burada yapılan gökyüzü hesabı ise astronomik olarak doğrudur.</p>`,
  betik: `${burcVeri}
var BURC_ADLARI = ${JSON.stringify(BURC_ADLARI)};
var BURC_SLUG = ${JSON.stringify(burclar.map(b => b.slug))};
document.getElementById('yf').addEventListener('submit', function (e) {
  e.preventDefault();
  var t = document.getElementById('yt').value.split('-').map(Number), s = document.getElementById('ys').value.split(':').map(Number);
  var k = document.getElementById('yc').value.split(',').map(Number), alan = document.getElementById('ysonuc');
  if (t.length < 3 || s.length < 2 || !t[0]) return;
  var r = Yukselen.hesapla(t[0], t[1], t[2], s[0], s[1], k[0], k[1]);
  var gunes = burcBul(t[1], t[2]);
  var sinir = r.burcIci < 1.5 ? BURC_ADLARI[(r.burc + 11) % 12] : r.burcIci > 28.5 ? BURC_ADLARI[(r.burc + 1) % 12] : null;
  alan.hidden = false;
  alan.innerHTML = '<div class="label">Yükselen burcunuz</div><div class="score">' + BURC_ADLARI[r.burc] + '</div>' +
    '<p>' + BURC_ADLARI[r.burc] + ' burcunun ' + (Math.floor(r.burcIci) + 1) + '. derecesi' + (gunes ? ' · Güneş burcunuz: <b>' + gunes.ad + '</b>' : '') + '</p>' +
    (sinir ? '<p><b>Not:</b> Sonuç iki burcun sınırına çok yakın. Doğum saatiniz birkaç dakika farklıysa yükselen burcunuz <b>' + sinir + '</b> olabilir.</p>' : '') +
    '<p><a href="../' + BURC_SLUG[r.burc] + '/">' + BURC_ADLARI[r.burc] + ' burcunun özelliklerini oku →</a></p>' +
    '<button type="button" class="dugme-cerceve" id="ypaylas">Sonucu paylaş</button>';
  document.getElementById('ypaylas').onclick = function () {
    var metin = 'Yükselen burcum ' + BURC_ADLARI[r.burc] + '! Seninki ne? ' + location.href;
    if (navigator.share) navigator.share({ title: 'Yükselen burcum', text: metin }).catch(function () {});
    else window.open('https://wa.me/?text=' + encodeURIComponent(metin), '_blank', 'noopener');
  };
});`
}));

// ------------------------------------------------------------ TEST: BURÇ ENERJİSİ
// Her cevap bir elemente puan verir: A = Ateş, T = Toprak, H = Hava, S = Su
const TEST = [
  ['Bir hafta sonu planı yaparken…', [['A', 'Yeni ve heyecanlı bir şey denerim.'], ['T', 'Önceden planlarım, sürprizi pek sevmem.'], ['H', 'Arkadaşlarla buluşup sohbet ederim.'], ['S', 'Evde, sevdiklerimle sakin vakit geçiririm.']]],
  ['Bir sorunla karşılaştığında ilk ne yaparsın?', [['A', 'Hemen harekete geçerim.'], ['T', 'Adım adım, mantıklı bir plan yaparım.'], ['H', 'Farklı fikirler toplar, konuşurum.'], ['S', 'Önce ne hissettiğimi anlamaya çalışırım.']]],
  ['Arkadaşların seni nasıl tanımlar?', [['A', 'Cesur ve enerjik.'], ['T', 'Güvenilir ve sağlam.'], ['H', 'Eğlenceli ve meraklı.'], ['S', 'Anlayışlı ve duygusal.']]],
  ['En çok neyden sıkılırsın?', [['A', 'Hareketsizlik ve beklemekten.'], ['T', 'Düzensizlik ve belirsizlikten.'], ['H', 'Tekdüzelik ve rutinden.'], ['S', 'Soğuk ve duygusuz ortamlardan.']]],
  ['Hayalindeki tatil hangisi?', [['A', 'Macera dolu bir doğa gezisi.'], ['T', 'Konforlu, her şeyi düşünülmüş bir otel.'], ['H', 'Yeni şehirler, müzeler, yeni insanlar.'], ['S', 'Deniz kenarında huzurlu bir kaçamak.']]],
  ['Bir tartışmada genelde…', [['A', 'Fikrimi açıkça ve hızlıca söylerim.'], ['T', 'Sakin kalır, gerçeklere bakarım.'], ['H', 'Her iki tarafı da dinler, orta yol ararım.'], ['S', 'Kırılırım ama belli etmemeye çalışırım.']]],
  ['Seni en iyi anlatan kelime?', [['A', 'Tutku'], ['T', 'Kararlılık'], ['H', 'Özgürlük'], ['S', 'Sezgi']]],
  ['Bir hediye seçerken…', [['A', 'Heyecan verici, sıra dışı bir şey alırım.'], ['T', 'İşe yarayacak, kaliteli bir şey alırım.'], ['H', 'Kitap, bilet gibi ilginç bir deneyim alırım.'], ['S', 'Anlamı olan, kişisel bir şey hazırlarım.']]]
];
const ELEMENT = {
  A: { ad: 'Ateş', burclar: ['koc-burcu', 'aslan-burcu', 'yay-burcu'], metin: 'Enerjin yüksek, cesursun ve harekete geçmeyi seviyorsun. Heyecan, macera ve yeni başlangıçlar seni canlı tutuyor. Bazen sabırsız olabilsen de, çevrene ilham veren biri olduğun kesin.' },
  T: { ad: 'Toprak', burclar: ['boga-burcu', 'basak-burcu', 'oglak-burcu'], metin: 'Ayakların yere sağlam basıyor. Güvenilir, sabırlı ve pratiksin; söz verdiğinde tutarsın. Düzen ve istikrar sana huzur veriyor; insanlar zor zamanlarda sana yaslanıyor.' },
  H: { ad: 'Hava', burclar: ['ikizler-burcu', 'terazi-burcu', 'kova-burcu'], metin: 'Meraklı, sosyal ve fikir dolusun. Yeni insanlar, yeni bilgiler ve iyi bir sohbet seni besliyor. Özgürlüğüne düşkünsün ve olaylara farklı açılardan bakabiliyorsun.' },
  S: { ad: 'Su', burclar: ['yengec-burcu', 'akrep-burcu', 'balik-burcu'], metin: 'Duyguların derin, sezgilerin güçlü. İnsanları kolayca anlıyor, sevdiklerine bağlılıkla yaklaşıyorsun. Hassas bir kalbin var ve bu seni hem şefkatli hem de güçlü kılıyor.' }
};
const elementVeri = Object.fromEntries(Object.entries(ELEMENT).map(([k, v]) => [k, { ad: v.ad, metin: v.metin, burclar: v.burclar.map(sl => ({ sl, ad: burcMap[sl].ad })) }]));
yaz('test/burc-enerjisi/index.html', sayfa({
  yol: 'test/burc-enerjisi/', baslik: `Hangi Burcun Enerjisine Sahipsin? Test | ${SITE}`,
  aciklama: '8 soruluk eğlenceli test: Ateş, Toprak, Hava ya da Su… Hangi burç elementinin enerjisini taşıyorsun? Sonucunu arkadaşlarınla paylaş.',
  kirinti: [['Burçlar', 'burc/'], ['Burç Enerjisi Testi', null]],
  govde: `<h1>Hangi Burcun Enerjisine Sahipsin?</h1>
<p>8 kısa soruyu cevapla, kişiliğinin hangi burç elementine (Ateş, Toprak, Hava, Su) daha yakın olduğunu öğren. Doğum tarihine göre burcun ne olursa olsun, sonuç seni şaşırtabilir.</p>
<form id="test" class="test">
${TEST.map(([soru, cevaplar], i) => `<fieldset class="card"><legend><b>${i + 1}.</b> ${soru}</legend>
${cevaplar.map(([el, c]) => `  <label class="secenek"><input type="radio" name="s${i}" value="${el}"> ${c}</label>`).join('\n')}
</fieldset>`).join('\n')}
<button class="dugme" type="submit">Sonucumu göster</button>
<p class="test-uyari" id="testUyari" hidden>Lütfen tüm soruları cevapla.</p>
</form>
<div class="result" id="testSonuc" hidden></div>
${reklam('reklam-orta')}
<p class="note">Bu test eğlence amaçlıdır; bilimsel bir kişilik testi değildir. Cevapların hiçbir yere gönderilmez.</p>`,
  betik: `var ELEMENT = ${JSON.stringify(elementVeri)};
var SORU_SAYISI = ${TEST.length};
document.getElementById('test').addEventListener('submit', function (e) {
  e.preventDefault();
  var puan = { A: 0, T: 0, H: 0, S: 0 }, eksik = 0;
  for (var i = 0; i < SORU_SAYISI; i++) { var c = document.querySelector('input[name=s' + i + ']:checked'); if (c) puan[c.value]++; else eksik++; }
  document.getElementById('testUyari').hidden = !eksik;
  if (eksik) return;
  var sira = Object.keys(puan).sort(function (a, b) { return puan[b] - puan[a]; });
  var el = ELEMENT[sira[0]], ikinci = ELEMENT[sira[1]];
  var alan = document.getElementById('testSonuc'); alan.hidden = false;
  alan.innerHTML = '<div class="label">Senin enerjin</div><div class="score">' + el.ad + '</div>' +
    '<p>' + el.metin + '</p>' +
    '<p>Bu enerjiyi taşıyan burçlar: ' + el.burclar.map(function (b) { return '<a href="../../burc/' + b.sl + '/">' + b.ad + '</a>'; }).join(', ') + '</p>' +
    (puan[sira[1]] > 0 ? '<p>İkinci güçlü enerjin: <b>' + ikinci.ad + '</b> (' + puan[sira[1]] + '/' + SORU_SAYISI + ')</p>' : '') +
    '<button type="button" class="dugme-cerceve" id="tpaylas">Sonucumu paylaş</button>';
  alan.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('tpaylas').onclick = function () {
    var metin = 'Burç enerjim: ' + el.ad + '! Sen hangisisin? Testi çöz: ' + location.href;
    if (navigator.share) navigator.share({ title: 'Burç enerjim', text: metin }).catch(function () {});
    else window.open('https://wa.me/?text=' + encodeURIComponent(metin), '_blank', 'noopener');
  };
});`
}));

// ------------------------------------------------------------ ANA SAYFA (akış)
const kisaOzet = t => { const c = t.split(/[;.]/)[0]; return c.length > 150 ? c.slice(0, 148).replace(/\s+\S*$/, '') + '…' : c + '.'; };
const gonderiler = [];
const ruyaSirali = [...ruyalar].sort((a, b) => b.sira - a.sira);
const burcSirali = [...burclar];
const soruSirali = [...sorular];
gonderiler.push({ tip: 'burc', etiket: 'Yeni araç', etiketUrl: 'burc/yukselen/', tur: 'Burç', baslik: 'Yükselen burcun ne? Doğum saatine göre hemen hesapla',
  ozet: 'Doğum tarihin, saatin ve doğduğun ili seç; yükselen burcunu astronomik hesapla bul. Türkiye\'nin eski yaz saati uygulamaları dahil.', url: 'burc/yukselen/', alt: '81 il, anında sonuç' });
gonderiler.push({ tip: 'burc', etiket: 'Test', etiketUrl: 'test/burc-enerjisi/', tur: 'Eğlence', baslik: 'Hangi burcun enerjisine sahipsin? 8 soruluk test',
  ozet: 'Ateş, Toprak, Hava ya da Su… Kişiliğin hangi burç elementine yakın? Sonucunu arkadaşlarınla paylaş.', url: 'test/burc-enerjisi/', alt: '8 soru · 1 dakika' });
// Akış sırası: en yeni rüyalar; her 3 rüyada bir soru-cevap, her 4 rüyada bir burç
ruyaSirali.forEach((r, i) => {
  gonderiler.push({ tip: 'ruya', etiket: r.kategori.ad, etiketUrl: `ruya/kategori/${r.kategori.slug}/`, tur: 'Rüya tabiri',
    baslik: `${r.baslik} ne anlama gelir?`, ozet: kisaOzet(r.ozet), url: `ruya/${r.slug}/`, alt: `${r.durumlar.length} farklı durumun yorumu` });
  if (i % 3 === 1 && soruSirali.length) { const q = soruSirali.shift();
    gonderiler.push({ tip: 'soru', etiket: q.konu, etiketUrl: 'soru/', tur: 'Soru-Cevap', baslik: q.soru, ozet: kisaOzet(q.ozet), url: `soru/${q.slug}/`, alt: `${q.bolumler.length} başlıkta cevap` }); }
  if (i % 4 === 3 && burcSirali.length) { const b = burcSirali.shift();
    gonderiler.push({ tip: 'burc', etiket: `${b.element} burcu`, etiketUrl: 'burc/', tur: 'Burç yorumu', baslik: `${b.ad} burcu özellikleri: aşk, kariyer ve uyum`, ozet: kisaOzet(b.ozet), url: `burc/${b.slug}/`, alt: tarih(b) }); }
});
const kart = g => `<article class="gonderi" data-tip="${g.tip}" data-id="${g.url}">
  <div class="g-ust"><a href="${g.etiketUrl}">${g.etiket}</a> · ${g.tur}</div>
  <a class="g-baslik" href="${g.url}">${g.baslik}</a>
  <p class="g-ozet">${g.ozet}</p>
  <div class="g-alt"><a href="${g.url}">${g.alt} · Oku</a><button type="button" class="g-kaydet" data-id="${g.url}">Kaydet</button><button type="button" class="g-paylas" data-url="${g.url}" data-baslik="${esc(g.baslik)}">Paylaş</button></div>
</article>`;
const burcSecenek = burclar.map(b => `<option value="${b.slug}">${b.ad}</option>`).join('');
yaz('index.html', sayfa({
  yol: '', baslik: `Rüya Tabirleri, Burç Yorumları ve Soru-Cevap – ${SITE}`,
  ld: { '@type': 'WebSite', name: SITE, url: BASE, inLanguage: 'tr', description: 'Rüya tabirleri, burç yorumları, yükselen burç hesaplama ve burç uyumu.' },
  aciklama: `Rüyanı anlat, yorumunu hemen gör. ${ruyalar.length} rüyanın anlamı, 12 burcun özellikleri, burç uyumu ve merak edilen soruların cevapları.`,
  govdeSinif: 'akis-sayfa', ekJs: ['yorum.js', 'akis.js'],
  govde: `<div class="akis-duzen">
<div class="akis">
  <div class="card olustur">
    <label for="anlat"><b>Rüyanı anlat, yorumunu hemen gör</b></label>
    <textarea id="anlat" rows="3" maxlength="1000" placeholder="Örn: Rüyamda siyah bir köpek beni kovalıyordu, sonra denize düştüm…"></textarea>
    <div class="o-alt"><small>Yazdıkların hiçbir yere gönderilmez, sadece senin cihazında kalır.</small><button type="button" id="yorumla" class="dugme-kucuk">Yorumla</button></div>
    <div id="yorumSonuc" hidden></div>
  </div>
  <div class="sekmeler" role="tablist">
    <button type="button" class="on" data-sekme="tumu">Tümü</button>
    <button type="button" data-sekme="ruya">Rüyalar</button>
    <button type="button" data-sekme="burc">Burçlar</button>
    <button type="button" data-sekme="soru">Soru-Cevap</button>
    <button type="button" data-sekme="kayitli">Kaydettiklerim</button>
    <button type="button" data-sekme="defter">Rüya defterim</button>
  </div>
  <div id="gonderiler">
${gonderiler.map(kart).join('\n')}
  </div>
  <p class="bos-mesaj" id="akisBos" hidden></p>
  <div id="defter" hidden></div>
  <button type="button" class="dugme-cerceve" id="dahaFazla">Daha fazla göster</button>
</div>
<aside class="yan">
  <div class="card bugun" id="bugun">
    <h2 style="margin-top:0">Bugün</h2>
    <p class="b-tarih" id="bTarih"></p>
    <div class="b-ay"><span class="ay-sekil" id="aySekil" aria-hidden="true"></span><div><b id="ayAd">Ay evresi</b><small id="ayDetay"></small></div></div>
    <div class="b-ruya"><small>Günün rüyası</small><a id="gunRuya" href="ruya/"></a><span id="gunRuyaOzet"></span></div>
  </div>
  <div class="card">
    <h2 style="margin-top:0">Araçlar</h2>
    <ul class="yan-liste">
      <li><a href="burc/yukselen/">Yükselen burç hesapla</a><span>Yeni</span></li>
      <li><a href="test/burc-enerjisi/">Burç enerjisi testi</a><span>Yeni</span></li>
      <li><a href="burc/uyum/">Burç uyumu</a><span></span></li>
      <li><a href="burc/#burcum-ne">Burcum ne?</a><span></span></li>
    </ul>
  </div>
  ${burcumNe}
  <div class="card ui">
    <h2 style="margin-top:0">Burç uyumu</h2>
    <form class="grid2" action="burc/uyum/" method="get">
      <div><label for="ua">1. burç</label><select id="ua" name="a">${burcSecenek}</select></div>
      <div><label for="ub">2. burç</label><select id="ub" name="b">${burcSecenek.replace('value="aslan-burcu"', 'value="aslan-burcu" selected')}</select></div>
      <div style="grid-column:1/-1"><button class="dugme" type="submit">Uyumu gör</button></div>
    </form>
  </div>
  <div class="card">
    <h2 style="margin-top:0">Rüya kategorileri</h2>
    <ul class="yan-liste">${KATEGORILER.map(k => `<li><a href="ruya/kategori/${k.slug}/">${k.ad}</a><span>${k.liste.length}</span></li>`).join('')}</ul>
  </div>
  <div class="card">
    <h2 style="margin-top:0">Burçlar</h2>
    <div class="yan-burc">${burclar.map(b => `<a href="burc/${b.slug}/">${b.ad}</a>`).join('')}</div>
  </div>
  ${reklam('reklam-yan')}
</aside>
</div>`,
  betik: `var KOK = '';\n${burcumNeJs}`
}));

// ------------------------------------------------------------ HAKKINDA / GİZLİLİK
yaz('hakkinda/index.html', sayfa({
  yol: 'hakkinda/', baslik: `Hakkında | ${SITE}`, kirinti: [['Hakkında', null]],
  aciklama: `${SITE}, rüya tabirleri ve burç yorumlarını anlaşılır ve özenli şekilde sunan bir rehber sitesidir.`,
  govde: `<h1>Hakkında</h1>
<p>${SITE}, en çok merak edilen rüyaların anlamlarını ve burçların özelliklerini tek bir yerde, anlaşılır ve özenli bir dille sunmak için hazırlandı.</p>
<p><b>Rüya tabirleri</b>, Türk-İslam kültüründe yaygın kabul gören geleneksel yorumlar ve modern psikolojinin rüyalara bakışı birlikte değerlendirilerek yazılır. <b>Burç yorumları</b> ise geleneksel astrolojideki element, nitelik ve gezegen bilgilerine dayanır.</p>
<p>Rüya ve burç yorumları inanç ve kültürel birikime dayanır; bilimsel olarak kanıtlanmış bilgiler değildir. Sağlık, hukuk ya da para gibi önemli kararlarınızı bu yorumlara göre vermeyin.</p>`
}));
yaz('gizlilik/index.html', sayfa({
  yol: 'gizlilik/', baslik: `Gizlilik Politikası | ${SITE}`, kirinti: [['Gizlilik', null]],
  aciklama: `${SITE} gizlilik politikası ve çerez kullanımı.`,
  govde: `<h1>Gizlilik Politikası</h1>
<h3>Girdiğiniz bilgiler</h3>
<p>Arama kutusuna yazdıklarınız ve "burcum ne" aracına girdiğiniz doğum tarihi yalnızca tarayıcınızda işlenir; sunucuya gönderilmez ve saklanmaz.</p>
<h3>Çerezler ve reklamlar</h3>
<p>Bu site, masraflarını karşılamak için Google AdSense gibi üçüncü taraf reklam hizmetleri kullanabilir. Google dahil üçüncü taraf sağlayıcılar, bu siteye ve diğer sitelere önceki ziyaretlerinize dayalı reklam sunmak için çerez kullanabilir. Google'ın reklam çerezlerini kullanması, Google ve iş ortaklarının size bu siteye ve/veya internetteki diğer sitelere yaptığınız ziyaretlere göre reklam sunmasını sağlar.</p>
<p>Kişiselleştirilmiş reklamları <a href="https://www.google.com/settings/ads" rel="nofollow">Google Reklam Ayarları</a> sayfasından kapatabilirsiniz. Ayrıntılar için <a href="https://policies.google.com/technologies/ads" rel="nofollow">Google'ın reklam politikasına</a> bakabilirsiniz.</p>
<h3>Değişiklikler</h3>
<p>Bu politika gerektiğinde güncellenebilir; güncel hali her zaman bu sayfadadır.</p>`
}));

// ------------------------------------------------------------ SITEMAP
const bugun = new Date().toISOString().slice(0, 10);
const urller = ['', 'ruya/', ...KATEGORILER.map(k => `ruya/kategori/${k.slug}/`), ...ruyalar.map(r => `ruya/${r.slug}/`), 'burc/', 'burc/uyum/', 'burc/yukselen/', 'test/burc-enerjisi/', 'soru/', ...sorular.map(q => `soru/${q.slug}/`), ...burclar.map(b => `burc/${b.slug}/`), 'hakkinda/', 'gizlilik/'];
yaz('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urller.map(u => `  <url><loc>${BASE}${u}</loc><lastmod>${bugun}</lastmod></url>`).join('\n')}
</urlset>
`);

// Kırık iç bağlantı kontrolü
const eksik = ruyalar.flatMap(r => (r.ilgili || []).filter(s => !ruyaMap[s]).map(s => `${r.slug} → ${s}`));
if (eksik.length) console.warn('Uyarı, olmayan benzer rüyalar:', eksik);
console.log(`Üretildi: ${ruyalar.length} rüya, ${burclar.length} burç, toplam ${urller.length} sayfa`);
