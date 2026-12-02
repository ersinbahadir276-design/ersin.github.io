// Rüya araması: data-liste="liste-id" olan kutuya yazılanlara göre listeyi süzer.
// Türkçe karakter olmadan yazılanı ("yilan"), ekli kelimeleri ("kediler")
// ve cümleleri ("rüyamda ölmüş annemi gördüm") de anlar.
(function () {
  var DOLGU = ['ruyada', 'ruyamda', 'ruya', 'ruyalar', 'gormek', 'gordum', 'gordu', 'gorduk', 'goruyorum', 'gorme', 'gorulmesi',
    'ne', 'nedir', 'demek', 'anlami', 'anlamina', 'gelir', 'tabiri', 'yorumu', 'bir', 'bi', 've', 'ile', 'icin', 'da', 'de',
    'cok', 'ben', 'benim', 'beni', 'olmak', 'oldu', 'oldum', 'olan', 'icinde'];
  function norm(s) {
    return s.toLocaleLowerCase('tr')
      .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u')
      .replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function kelimeler(q) {
    return norm(q).split(' ').filter(function (w) { return w.length >= 2 && DOLGU.indexOf(w) === -1; });
  }
  // Kelimenin kökü: ilk 4 harf (Türkçe ekleri atmak için yeterli ve basit bir yaklaşım)
  function eslesir(w, hayWords) {
    var kok = w.slice(0, Math.min(w.length, 4));
    for (var i = 0; i < hayWords.length; i++) if (hayWords[i].indexOf(kok) === 0) return true;
    return false;
  }
  document.querySelectorAll('[data-liste]').forEach(function (kutu) {
    var liste = document.getElementById(kutu.dataset.liste);
    var bos = document.getElementById(kutu.dataset.liste + '-bos');
    var ogeler = Array.prototype.map.call(liste.querySelectorAll('a'), function (a) {
      return { a: a, hay: norm(a.textContent + ' ' + (a.dataset.k || '')).split(' ') };
    });
    function suz() {
      var ws = kelimeler(kutu.value);
      var tumu = ogeler.filter(function (o) { return ws.every(function (w) { return eslesir(w, o.hay); }); });
      // Hiçbiri tüm kelimelerle eşleşmezse, en az bir kelimesi tutanları göster
      var sonuc = tumu.length ? tumu : ogeler.filter(function (o) { return ws.some(function (w) { return eslesir(w, o.hay); }); });
      if (!ws.length) sonuc = ogeler;
      ogeler.forEach(function (o) { o.a.hidden = sonuc.indexOf(o) === -1; });
      if (bos) bos.hidden = sonuc.length !== 0 || !kutu.value.trim();
      return sonuc;
    }
    kutu.addEventListener('input', suz);
    kutu.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var s = suz();
      if (s.length) location.href = s[0].a.href;
    });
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
