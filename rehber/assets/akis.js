// Ana sayfa akışı: sekmeler, daha fazla göster, kaydet, paylaş, "Rüyanı anlat" ve rüya defteri.
// Kaydedilenler ve rüya defteri yalnızca ziyaretçinin kendi tarayıcısında (localStorage) tutulur.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var kutu = $('gonderiler');
  if (!kutu) return;

  // ---- Tarayıcı deposu (gizli sekme vb. durumlarda hata vermesin)
  function oku(ad) { try { return JSON.parse(localStorage.getItem(ad)) || []; } catch (e) { return []; } }
  function yazDepo(ad, v) { try { localStorage.setItem(ad, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function kacis(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---- Akış: sekmeler ve sayfalama
  var kartlar = Array.prototype.slice.call(kutu.querySelectorAll('.gonderi'));
  var sekme = 'tumu', gosterilen = 12, ADIM = 12;
  var dahaBtn = $('dahaFazla'), bos = $('akisBos'), defter = $('defter');

  function uygun(k) {
    if (sekme === 'tumu') return true;
    if (sekme === 'kayitli') return oku('rb-kayitli').indexOf(k.dataset.id) !== -1;
    return k.dataset.tip === sekme;
  }
  function ciz() {
    var defterMi = sekme === 'defter';
    kutu.hidden = defterMi; defter.hidden = !defterMi;
    if (defterMi) { defterCiz(); dahaBtn.hidden = true; bos.hidden = true; return; }
    var liste = kartlar.filter(uygun);
    kartlar.forEach(function (k) { k.hidden = true; });
    liste.slice(0, gosterilen).forEach(function (k) { k.hidden = false; });
    dahaBtn.hidden = liste.length <= gosterilen;
    bos.hidden = liste.length !== 0;
    if (!liste.length) bos.textContent = sekme === 'kayitli'
      ? 'Henüz bir şey kaydetmedin. Beğendiğin yazılardaki "Kaydet" düğmesine bas, burada görünsün.'
      : 'Burada henüz gönderi yok.';
  }
  document.querySelector('.sekmeler').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    document.querySelectorAll('.sekmeler button').forEach(function (x) { x.classList.toggle('on', x === b); });
    sekme = b.dataset.sekme; gosterilen = ADIM; ciz();
  });
  dahaBtn.addEventListener('click', function () { gosterilen += ADIM; ciz(); });

  // ---- Kaydet
  function kaydetDugmeleri() {
    var k = oku('rb-kayitli');
    document.querySelectorAll('.g-kaydet').forEach(function (b) {
      var var_ = k.indexOf(b.dataset.id) !== -1;
      b.textContent = var_ ? 'Kaydedildi ✓' : 'Kaydet';
      b.classList.toggle('on', var_);
    });
  }
  kutu.addEventListener('click', function (e) {
    var b = e.target.closest('.g-kaydet');
    if (b) {
      var k = oku('rb-kayitli'), i = k.indexOf(b.dataset.id);
      if (i === -1) k.unshift(b.dataset.id); else k.splice(i, 1);
      yazDepo('rb-kayitli', k); kaydetDugmeleri();
      if (sekme === 'kayitli') ciz();
      return;
    }
    var p = e.target.closest('.g-paylas');
    if (p) paylas(p.dataset.baslik, new URL(p.dataset.url, location.href).href, p);
  });

  // ---- Paylaş: telefonda paylaşım menüsü, yoksa WhatsApp
  function paylas(baslik, url, dugme) {
    if (navigator.share) { navigator.share({ title: baslik, url: url }).catch(function () {}); return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(baslik + ' ' + url), '_blank', 'noopener');
    if (dugme) { var eski = dugme.textContent; dugme.textContent = 'WhatsApp açıldı'; setTimeout(function () { dugme.textContent = eski; }, 2000); }
  }

  // ---- Rüyanı anlat: yazılan rüyadaki sembolleri bulur ve ilgili yorumları gösterir
  var RB = window.RB, VERI = (window.YORUM || []).map(function (r) {
    return { r: r, ad: RB.norm(r.a).split(' '), d: r.d.map(function (x) { return RB.norm(x[0]).split(' '); }) };
  });
  function yorumBul(metin) {
    var ws = RB.kelimeler(metin);
    var tumHay = []; VERI.forEach(function (v) { tumHay.push(v.ad); v.d.forEach(function (h) { tumHay.push(h); }); });
    var eslesir = RB.eslestirici(ws, tumHay);
    var bulunan = [];
    VERI.forEach(function (v) {
      var adEs = ws.filter(function (w) { return eslesir(w, v.ad); });
      if (!adEs.length) return;
      var diger = ws.filter(function (w) { return adEs.indexOf(w) === -1; });
      var durumlar = v.r.d.map(function (d, i) {
        var puan = diger.filter(function (w) { return eslesir(w, v.d[i]); }).length;
        return { d: d, puan: puan };
      }).filter(function (x) { return x.puan > 0; }).sort(function (a, b) { return b.puan - a.puan; }).slice(0, 2);
      bulunan.push({ r: v.r, puan: adEs.length * 3 + durumlar.length, durumlar: durumlar, ilk: ws.indexOf(adEs[0]) });
    });
    // Rüyada önce geçen sembol önce gelsin
    return bulunan.sort(function (a, b) { return a.ilk - b.ilk || b.puan - a.puan; }).slice(0, 5);
  }
  var sonAnlatim = null;
  $('yorumla').addEventListener('click', function () {
    var metin = $('anlat').value.trim(), alan = $('yorumSonuc');
    alan.hidden = false;
    if (metin.length < 3) { alan.innerHTML = '<p class="bos-mesaj">Önce rüyanı birkaç kelimeyle anlat. Örneğin: "rüyamda yılan gördüm".</p>'; return; }
    var s = yorumBul(metin);
    sonAnlatim = { t: new Date().toISOString(), m: metin, s: s.map(function (x) { return x.r.u; }) };
    if (!s.length) {
      alan.innerHTML = '<p class="bos-mesaj">Rüyandaki sembolleri henüz sitede bulamadık. Rüyandaki önemli şeyleri tek tek yazmayı dene (ör. "köpek", "deniz", "para") ya da <a href="ruya/">tüm rüyalara göz at</a>. Yeni rüyalar sürekli ekleniyor.</p>' +
        '<button type="button" class="dugme-cerceve" id="deftereKaydet">Rüya defterime kaydet</button>';
    } else {
      alan.innerHTML = '<div class="y-baslik">Rüyanda ' + s.length + ' sembol bulduk:</div>' + s.map(function (x) {
        return '<div class="y-oge"><a class="y-ad" href="' + x.r.u + '">' + kacis(x.r.b) + ' →</a><p>' + kacis(x.r.o) + '</p>' +
          x.durumlar.map(function (d) { return '<p class="y-durum"><b>' + kacis(d.d[0]) + ':</b> ' + kacis(d.d[1]) + '</p>'; }).join('') + '</div>';
      }).join('') + '<p class="y-not">Bu yorumlar geleneksel inanışlara ve psikolojideki genel yaklaşımlara dayanır; kesin bilgi değildir.</p>' +
        '<button type="button" class="dugme-cerceve" id="deftereKaydet">Rüya defterime kaydet</button>';
    }
  });
  $('yorumSonuc').addEventListener('click', function (e) {
    if (e.target.id !== 'deftereKaydet' || !sonAnlatim) return;
    var d = oku('rb-defter'); d.unshift(sonAnlatim); d = d.slice(0, 100);
    e.target.textContent = yazDepo('rb-defter', d) ? 'Defterine kaydedildi ✓' : 'Bu tarayıcıda kayıt yapılamıyor';
    e.target.disabled = true; sonAnlatim = null;
  });

  // ---- Rüya defteri
  var adlar = {}; (window.YORUM || []).forEach(function (r) { adlar[r.u] = r.b; });
  function defterCiz() {
    var d = oku('rb-defter');
    if (!d.length) {
      defter.innerHTML = '<p class="bos-mesaj">Defterin boş. Yukarıdaki kutuya rüyanı yaz, "Yorumla"ya bas ve "Rüya defterime kaydet" de. Rüyaların sadece bu cihazda saklanır.</p>';
      return;
    }
    defter.innerHTML = d.map(function (x, i) {
      var tarih = new Date(x.t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
      return '<article class="gonderi"><div class="g-ust">' + tarih + ' · Rüya defterim</div><p class="g-metin">' + kacis(x.m) + '</p>' +
        (x.s.length ? '<div class="g-ilgili">' + x.s.map(function (u) { return '<a href="' + u + '">' + kacis(adlar[u] || u) + '</a>'; }).join('') + '</div>' : '') +
        '<div class="g-alt"><button type="button" class="g-sil" data-i="' + i + '">Sil</button></div></article>';
    }).join('') + '<p class="y-not">Defterin yalnızca bu tarayıcıda saklanır; başka cihazdan görünmez.</p>';
  }
  defter.addEventListener('click', function (e) {
    var b = e.target.closest('.g-sil'); if (!b) return;
    var d = oku('rb-defter'); d.splice(Number(b.dataset.i), 1); yazDepo('rb-defter', d); defterCiz();
  });

  kaydetDugmeleri();
  ciz();
})();

// ---- "Bugün" kartı: tarih, ay evresi (yaklaşık astronomik hesap) ve her gün değişen günün rüyası
(function () {
  var kart = document.getElementById('bugun');
  if (!kart) return;
  var simdi = new Date();
  document.getElementById('bTarih').textContent = simdi.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });

  // Ay evresi: bilinen bir yeni aydan (6 Ocak 2000, 18:14 UTC) bu yana geçen süre / ortalama kavuşum ayı
  var SINODIK = 29.530588853, REF = Date.UTC(2000, 0, 6, 18, 14);
  var yas = (((simdi.getTime() - REF) / 864e5) % SINODIK + SINODIK) % SINODIK;
  var aydinlik = Math.round((1 - Math.cos(2 * Math.PI * yas / SINODIK)) / 2 * 100);
  var EVRE = [[1.85, 'Yeni Ay'], [5.54, 'Hilal (büyüyen)'], [9.23, 'İlk Dördün'], [12.92, 'Şişkin Ay (büyüyen)'], [16.61, 'Dolunay'],
              [20.30, 'Şişkin Ay (küçülen)'], [23.99, 'Son Dördün'], [27.68, 'Hilal (küçülen)'], [99, 'Yeni Ay']];
  var ad = EVRE.find(function (e) { return yas < e[0]; })[1];
  var dolunayaKalan = (14.765 - yas + SINODIK) % SINODIK;
  var dolunay = new Date(simdi.getTime() + dolunayaKalan * 864e5);
  document.getElementById('ayAd').textContent = ad;
  document.getElementById('ayDetay').textContent = 'Ayın yaklaşık %' + aydinlik + '\'i aydınlık · ' +
    (dolunayaKalan < 1 ? 'Dolunay bugün' : 'Sonraki dolunay: ' + dolunay.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }));
  // Ay şekli: aydınlık kısmı CSS ile çizilir (büyüyende sağ, küçülende sol taraf aydınlık)
  var sekil = document.getElementById('aySekil');
  sekil.style.setProperty('--kaydir', aydinlik + '%');
  sekil.classList.toggle('kuculen', yas >= SINODIK / 2);

  // Günün rüyası: tarihe göre her gün değişir (herkes aynı gün aynı rüyayı görür)
  var ruyalar = window.YORUM || [];
  if (ruyalar.length) {
    var gun = Math.floor((simdi.getTime() + 3 * 3600e3) / 864e5);
    var r = ruyalar[(gun * 37) % ruyalar.length];
    var a = document.getElementById('gunRuya');
    a.textContent = r.a; a.href = r.u;
    document.getElementById('gunRuyaOzet').textContent = r.o.split(/[;]/)[0];
  }
})();
