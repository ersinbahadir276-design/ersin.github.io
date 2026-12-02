// Rüya araması: her sayfadaki arama kutusu. ARAMA dizisi assets/arama.js içindedir.
// Türkçe karakter olmadan yazılanı ("yilan"), ekli kelimeleri ("kediler")
// ve cümleleri ("rüyamda ölmüş annemi gördüm") de anlar.
(function () {
  var DOLGU = ['ruyada', 'ruyamda', 'ruya', 'ruyalar', 'gormek', 'gordum', 'gordu', 'gorduk', 'goruyorum', 'gorme', 'gorulmesi',
    'ne', 'nedir', 'demek', 'anlami', 'anlamina', 'gelir', 'tabiri', 'yorumu', 'bir', 'bi', 've', 'ile', 'icin', 'da', 'de',
    'cok', 'ben', 'benim', 'beni', 'bana', 'sen', 'seni', 'sana', 'onu', 'ona', 'bu', 'biri', 'birini', 'birisi', 'birinin',
    'sonra', 'gibi', 'ama', 'ki', 'mi', 'mu', 'olmak', 'oldu', 'oldum', 'olan', 'icinde'];
  function norm(s) {
    return s.toLocaleLowerCase('tr')
      .replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u')
      .replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function kelimeler(q) {
    return norm(q).split(' ').filter(function (w) { return w.length >= 2 && DOLGU.indexOf(w) === -1; });
  }
  // Kelimenin kökü: ilk 4 harf (Türkçe ekleri atmak için basit bir yaklaşım)
  // İleri eşleşme: sitedeki kelime, aranan kelimenin köküyle başlıyor ("kediler" → "kedi").
  function ileri(w, hay) {
    var kok = w.slice(0, Math.min(w.length, 4));
    for (var i = 0; i < hay.length; i++) if (hay[i].indexOf(kok) === 0) return true;
    return false;
  }
  // Ters eşleşme: aranan kelime, kısa bir kelimenin ekli hâli ("dislerim" → "dis").
  function ters(w, hay) {
    for (var i = 0; i < hay.length; i++) if (hay[i].length >= 3 && w.indexOf(hay[i]) === 0) return true;
    return false;
  }
  // Ters eşleşme yalnızca kelimenin hiçbir yerde ileri eşleşmesi yoksa kullanılır;
  // böylece "karpuz" yanlışlıkla "kar" ile eşleşmez.
  function eslestirici(ws, tumHay) {
    var mod = {};
    ws.forEach(function (w) {
      // Kısa kelimeler ("kar", "at") birebir geçiyorsa yalnızca birebir eşleşsin
      if (w.length <= 3 && tumHay.some(function (h) { return h.indexOf(w) !== -1; })) mod[w] = 'tam';
      else mod[w] = tumHay.some(function (h) { return ileri(w, h); }) ? 'ileri' : 'ters';
    });
    return function (w, hay) {
      if (mod[w] === 'tam') return hay.indexOf(w) !== -1;
      return mod[w] === 'ileri' ? ileri(w, hay) : ters(w, hay);
    };
  }
  window.RB = { norm: norm, kelimeler: kelimeler, eslestirici: eslestirici };
  var dizin = (window.ARAMA || []).map(function (r) {
    return { r: r, ad: norm(r.a).split(' '), hay: norm(r.a + ' ' + r.b + ' ' + r.k).split(' ') };
  });
  // Arama: önce tüm kelimeleri içeren rüyalar; yoksa her kelimeyi ayrı ayrı arar
  // ("yılan … leylek" → iki rüya). Rüyanın adıyla eşleşenler öne gelir.
  function ara(q) {
    var ws = kelimeler(q);
    if (!ws.length) return { s: [], eksik: [] };
    var eslesir = eslestirici(ws, dizin.map(function (o) { return o.hay; }));
    function sirala(liste) {
      return liste.map(function (o) {
        return { o: o, p: ws.filter(function (w) { return eslesir(w, o.ad); }).length };
      }).sort(function (a, b) { return b.p - a.p; }).map(function (x) { return x.o; });
    }
    var tum = dizin.filter(function (o) { return ws.every(function (w) { return eslesir(w, o.hay); }); });
    if (tum.length) {
      var sirali = sirala(tum);
      // Adı yazılanla birebir aynı olan rüya ("köpek" → Köpek, Köpekbalığı değil) öne ve tek kart olarak
      var tam = sirali.filter(function (o) { return o.ad.join(' ') === ws.join(' ') || (ws.length === 1 && o.ad[0] === ws[0]); });
      if (tam.length === 1) sirali = tam.concat(sirali.filter(function (o) { return o !== tam[0]; }));
      return { s: sirali.map(function (o) { return o.r; }), eksik: [], tam: tam.length === 1 };
    }
    var s = [], eksik = [];
    ws.forEach(function (w) {
      // Önce adında bu kelime geçen rüyalar; yoksa farklı durumlarında geçenler
      var bul = dizin.filter(function (o) { return eslesir(w, o.ad); });
      if (!bul.length) bul = dizin.filter(function (o) { return eslesir(w, o.hay); });
      if (!bul.length && w.length >= 3) eksik.push(w);
      bul.forEach(function (o) { if (s.indexOf(o.r) === -1) s.push(o.r); });
    });
    return { s: s, eksik: eksik };
  }
  function kacis(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  var kok = document.body.getAttribute('data-kok') || '';

  document.querySelectorAll('[data-ara]').forEach(function (form) {
    var kutu = form.querySelector('input');
    var alan = form.querySelector('.ara-sonuc');
    function goster(zorla) {
      var q = kutu.value.trim();
      if (!q) { alan.hidden = true; alan.innerHTML = ''; return []; }
      var sonuc = ara(q), s = sonuc.s;
      var eksikNot = sonuc.eksik.length
        ? '<p class="ara-eksik">' + sonuc.eksik.map(function (w) { return '“' + kacis(w) + '”'; }).join(', ') + ' için henüz yorum yok; yeni rüyalar sürekli ekleniyor.</p>' : '';
      if (s.length === 1 || sonuc.tam) {
        // Tek ya da tam eşleşen sonuç: yorumun özeti hemen görünsün, benzerleri altta
        var r = s[0], diger = s.slice(1, 6);
        alan.innerHTML = '<a class="ara-tek" href="' + kok + r.u + '"><b>' + kacis(r.a) + '</b><span>' + kacis(r.o) + '</span><em>Tüm yorumu oku →</em></a>' +
          (diger.length ? '<p class="ara-benzer">Benzer: ' + diger.map(function (x) { return '<a href="' + kok + x.u + '">' + kacis(x.a) + '</a>'; }).join(', ') + '</p>' : '') + eksikNot;
      } else if (s.length) {
        alan.innerHTML = '<div class="ara-baslik">' + s.length + ' rüya bulundu</div>' +
          s.slice(0, 10).map(function (r) { return '<a href="' + kok + r.u + '"><b>' + kacis(r.a) + '</b><span>' + kacis(r.o) + '</span></a>'; }).join('') + eksikNot;
      } else if (zorla || q.length >= 3) {
        alan.innerHTML = '<div class="ara-baslik">"' + kacis(q) + '" için henüz yorum yok.</div>' +
          '<p>Yeni rüyalar sürekli ekleniyor. Tek kelimeyle aramayı deneyin (ör. yılan, köpek, para) ya da <a href="' + kok + 'ruya/">tüm rüyalara göz atın</a>.</p>';
      } else { alan.hidden = true; return s; }
      alan.hidden = false;
      return s;
    }
    kutu.addEventListener('input', function () { goster(false); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var s = goster(true);
      if (s.length === 1 || (s.length && alan.querySelector('.ara-tek'))) location.href = kok + s[0].u;
      else if (s.length) { kutu.blur(); alan.scrollIntoView({ block: 'nearest' }); }
    });
  });
})();

// Ana menü: telefonda Menü butonu açar/kapatır; açılır menü dışarı tıklanınca kapanır.
(function () {
  var btn = document.querySelector('.menu-btn'), nav = document.getElementById('anamenu');
  if (btn && nav) btn.addEventListener('click', function () {
    var acik = nav.classList.toggle('acik');
    btn.setAttribute('aria-expanded', acik ? 'true' : 'false');
  });
  document.addEventListener('click', function (e) {
    document.querySelectorAll('details.acilir[open]').forEach(function (d) { if (!d.contains(e.target)) d.open = false; });
    document.querySelectorAll('.ust .ara-sonuc:not([hidden])').forEach(function (s) { if (!s.parentNode.contains(e.target)) s.hidden = true; });
  });
})();

// Doğum tarihinden burç bulma. BURCLAR dizisi sayfada tanımlıdır.
function burcBul(ay, gun) {
  for (var i = 0; i < BURCLAR.length; i++) {
    var b = BURCLAR[i], s = b.bas, e = b.bit;
    var sonra = ay > s[0] || (ay === s[0] && gun >= s[1]);
    var once = ay < e[0] || (ay === e[0] && gun <= e[1]);
    if (s[0] > e[0] ? (sonra || once) : (sonra && once)) return b;
  }
  return null;
}
