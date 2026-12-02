// Rüya araması: data-ara="kutu-id" olan listeyi, yazılan kelimeye göre süzer.
(function () {
  function norm(s) { return s.toLocaleLowerCase('tr').replace(/rüyada\s*/g, '').trim(); }
  document.querySelectorAll('[data-liste]').forEach(function (kutu) {
    var liste = document.getElementById(kutu.dataset.liste);
    var bos = document.getElementById(kutu.dataset.liste + '-bos');
    kutu.addEventListener('input', function () {
      var q = norm(kutu.value), say = 0;
      liste.querySelectorAll('a').forEach(function (a) {
        var ok = !q || norm(a.textContent).indexOf(q) !== -1;
        a.hidden = !ok;
        if (ok) say++;
      });
      if (bos) bos.hidden = say !== 0;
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
