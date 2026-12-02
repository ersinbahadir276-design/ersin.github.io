// Rüya ve Burç Rehberi sayfalarını üretir.
// Kullanım (depo kökünden): node rehber/_kaynak/uret.js
// Yeni rüya eklemek için ruyalar-*.js dosyalarından birine kayıt ekleyip bu betiği tekrar çalıştırın.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://ersinbahadir276-design.github.io/ersin.github.io/rehber/';
const SITE = 'Rüya ve Burç Rehberi';

const ruyalar = [
  ...require('./ruyalar-1.js'), ...require('./ruyalar-2.js'), ...require('./ruyalar-3.js'), ...require('./ruyalar-4.js'), ...require('./ruyalar-5.js')
].map((r, i) => ({ ...r, sira: i, baslik: r.baslik || `Rüyada ${r.ad} Görmek` }))
 .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));

// Rüya kategorileri. Yeni rüya eklerken buradaki listelerden birine slug'ını yazın.
const KATEGORILER = [
  { slug: 'hayvanlar', ad: 'Hayvanlar', ozet: 'Yılan, köpek, kedi, örümcek ve diğer hayvanları rüyada görmenin anlamları.',
    ruyalar: ['yilan', 'kopek', 'kedi', 'orumcek', 'akrep', 'kurt', 'fare', 'balik', 'at', 'aslan', 'bit', 'hamambocegi', 'kus', 'tavuk', 'inek', 'koyun', 'tilki', 'ayi', 'maymun', 'kaplumbaga', 'kertenkele', 'timsah', 'ari', 'karinca', 'kelebek'] },
  { slug: 'insanlar-ve-olaylar', ad: 'İnsanlar ve Olaylar', ozet: 'Ölmüş birini görmek, evlenmek, hamilelik, kavga, düşmek ve hayattaki olaylarla ilgili rüyalar.',
    ruyalar: ['olmus-birini', 'bebek', 'eski-sevgiliyi', 'hamile', 'dogum', 'olmek', 'cenaze', 'aglamak', 'gelinlik', 'evlenmek', 'kavga', 'kaza', 'ucmak', 'dusmek', 'okul', 'namaz'] },
  { slug: 'doga-ve-hava', ad: 'Doğa ve Hava', ozet: 'Su, deniz, yağmur, kar, yangın ve deprem rüyalarının anlamları.',
    ruyalar: ['su', 'deniz', 'yagmur', 'kar', 'yangin', 'deprem'] },
  { slug: 'esyalar-ve-mekanlar', ad: 'Eşyalar ve Mekânlar', ozet: 'Para, altın, ev, araba, hastane ve yiyeceklerle ilgili rüyalar.',
    ruyalar: ['para', 'altin', 'ev', 'araba', 'ayakkabi', 'hastane', 'ekmek', 'yumurta'] },
  { slug: 'vucut-ve-saglik', ad: 'Vücut ve Sağlık', ozet: 'Diş dökülmesi, kan ve saç rüyalarının anlamları.',
    ruyalar: ['dis', 'kan', 'sac'] }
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
const aramaJs = 'var ARAMA = ' + JSON.stringify(ruyalar.map(r => ({ b: r.baslik, u: 'ruya/' + r.slug + '/', k: [r.ad, ...r.durumlar.map(d => d[0])].join(' | ') }))) + ';\n';
fs.writeFileSync(path.join(ROOT, 'assets/arama.js'), aramaJs);
const V = crypto.createHash('md5').update(aramaJs + fs.readFileSync(path.join(ROOT, 'assets/ortak.js')) + fs.readFileSync(path.join(ROOT, 'assets/style.css'))).digest('hex').slice(0, 8);

function sayfa({ yol, baslik, aciklama, govde, hero = '', betik = '', kirinti = [] }) {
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
${jsonld}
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
      </div>
    </details>
    <a href="${ust}burc/uyum/">Burç Uyumu</a>
    <a href="${ust}burc/#burcum-ne">Burcum Ne?</a>
  </nav>
  ${araKutusu()}
</div></header>
${hero}
<main><div class="wrap">
${crumbs}
${govde}
</div></main>
<footer class="site"><div class="wrap">
  <a href="${ust}ruya/">Rüya Tabirleri</a><a href="${ust}burc/">Burçlar</a><a href="${ust}burc/uyum/">Burç Uyumu</a><a href="${ust}hakkinda/">Hakkında</a><a href="${ust}gizlilik/">Gizlilik</a>
  <p>© ${SITE}. Rüya ve burç yorumları geleneksel inanış ve kültürel birikime dayanır; kesin bilgi ya da kehanet değildir.</p>
</div></footer>
<script src="${ust}assets/arama.js?v=${V}"></script>
<script src="${ust}assets/ortak.js?v=${V}"></script>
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
${liste.map(r => `  <a class="tool" href="${ust}ruya/${r.slug}/" data-k="${esc(anahtar(r))}">${r.baslik}</a>`).join('\n')}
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
    aciklama: r.ozet, govde,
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
const populer = ['ruyada-yilan-gormek', 'ruyada-dis-dokulmesi', 'ruyada-olmus-birini-gormek', 'ruyada-para-gormek', 'ruyada-bebek-gormek', 'ruyada-eski-sevgiliyi-gormek'].map(s => ruyaMap[s]);
const cokArananlar = [['yılan', 'ruyada-yilan-gormek'], ['diş dökülmesi', 'ruyada-dis-dokulmesi'], ['ölmüş birini görmek', 'ruyada-olmus-birini-gormek'], ['para', 'ruyada-para-gormek'], ['köpek', 'ruyada-kopek-gormek'], ['hamile olmak', 'ruyada-hamile-olmak'], ['altın', 'ruyada-altin-gormek'], ['eski sevgili', 'ruyada-eski-sevgiliyi-gormek']];
const yeniler = [...ruyalar].sort((a, b) => b.sira - a.sira).slice(0, 6);
const burcSecenek = burclar.map(b => `<option value="${b.slug}">${b.ad}</option>`).join('');
const kisaOzet = t => { const c = t.split(/[;.]/)[0]; return c.length > 110 ? c.slice(0, 108).replace(/\s+\S*$/, '') + '…' : c + '.'; };
yaz('index.html', sayfa({
  yol: '', baslik: `Rüya Tabirleri ve Burç Yorumları – ${SITE}`,
  aciklama: `${ruyalar.length} rüyanın anlamı, 12 burcun özellikleri, burç uyumu ve "burcum ne" aracı. Geleneksel ve psikolojik yorumlarıyla rüya tabirleri.`,
  hero: `<section class="hero ana-hero"><div class="wrap genis">
  <h1>Rüyanı yorumla, burcunu keşfet</h1>
  <p>${ruyalar.length} rüyanın geleneksel ve psikolojik anlamı, 12 burcun özellikleri ve burç uyumu tek yerde.</p>
  <p class="chips"><span>Çok arananlar:</span>${cokArananlar.map(([ad, sl]) => `<a href="ruya/${sl}/">${ad}</a>`).join('')}</p>
</div></section>`,
  govde: `<section>
<div class="bolum-baslik"><h2>Rüya kategorileri</h2><a href="ruya/">Tüm rüyalar →</a></div>
<div class="kategoriler">
${KATEGORILER.map(k => `  <div class="kategori">
    <a class="k-ad" href="ruya/kategori/${k.slug}/">${k.ad}</a><small>${k.liste.length} rüya</small>
    <ul>${k.liste.slice(0, 4).map(r => `<li><a href="ruya/${r.slug}/">${r.baslik}</a></li>`).join('')}</ul>
    <a class="k-tumu" href="ruya/kategori/${k.slug}/">Tümünü gör →</a>
  </div>`).join('\n')}
</div>
</section>
${reklam('reklam-ust')}
<section class="iki-kolon">
  ${burcumNe}
  <div class="card ui">
    <h2 style="margin-top:0">Burç uyumu</h2>
    <form class="grid2" action="burc/uyum/" method="get">
      <div><label for="ua">1. burç</label><select id="ua" name="a">${burcSecenek}</select></div>
      <div><label for="ub">2. burç</label><select id="ub" name="b">${burcSecenek.replace('value="aslan-burcu"', 'value="aslan-burcu" selected')}</select></div>
      <div style="grid-column:1/-1"><button class="dugme" type="submit">Uyumu gör</button></div>
    </form>
  </div>
</section>
<section>
<div class="bolum-baslik"><h2>Burç yorumları</h2><a href="burc/">Tüm burçlar →</a></div>
<div class="burc-izgara">
${burclar.map(b => `  <a href="burc/${b.slug}/"><b>${b.ad}</b><small>${tarih(b)}</small><small>${b.element} burcu</small></a>`).join('\n')}
</div>
</section>
<section class="iki-kolon">
  <div>
    <div class="bolum-baslik"><h2>Çok merak edilenler</h2></div>
    <div class="liste-ozet">
${populer.map(r => `      <a href="ruya/${r.slug}/"><b>${r.baslik}</b><span>${kisaOzet(r.ozet)}</span></a>`).join('\n')}
    </div>
  </div>
  <div>
    <div class="bolum-baslik"><h2>Yeni eklenenler</h2></div>
    <div class="liste-ozet">
${yeniler.map(r => `      <a href="ruya/${r.slug}/"><b>${r.baslik}</b><span>${kisaOzet(r.ozet)}</span></a>`).join('\n')}
    </div>
  </div>
</section>
${reklam('reklam-orta')}
<section class="bilgi">
<h2>Rüyalar ve burçlar hakkında</h2>
<p>Rüya tabirleri, rüyada görülen sembollerin anlamını yorumlama geleneğidir. Sitemizdeki her tabir, Türk-İslam kültüründe yaygın kabul gören geleneksel yorumları ve modern psikolojinin rüyalara bakışını birlikte sunar. Burç yorumları ise geleneksel astrolojideki element, nitelik ve gezegen bilgilerine dayanır.</p>
<p>Bu yorumlar inanç ve kültürel birikime dayanır; kesin bilgi ya da kehanet değildir.</p>
</section>`,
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
const urller = ['', 'ruya/', ...KATEGORILER.map(k => `ruya/kategori/${k.slug}/`), ...ruyalar.map(r => `ruya/${r.slug}/`), 'burc/', 'burc/uyum/', ...burclar.map(b => `burc/${b.slug}/`), 'hakkinda/', 'gizlilik/'];
yaz('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urller.map(u => `  <url><loc>${BASE}${u}</loc><lastmod>${bugun}</lastmod></url>`).join('\n')}
</urlset>
`);

// Kırık iç bağlantı kontrolü
const eksik = ruyalar.flatMap(r => (r.ilgili || []).filter(s => !ruyaMap[s]).map(s => `${r.slug} → ${s}`));
if (eksik.length) console.warn('Uyarı, olmayan benzer rüyalar:', eksik);
console.log(`Üretildi: ${ruyalar.length} rüya, ${burclar.length} burç, toplam ${urller.length} sayfa`);
