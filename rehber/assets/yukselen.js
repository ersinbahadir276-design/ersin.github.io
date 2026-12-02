// Yükselen burç (ascendant) hesabı. Doğum yerinin yerel saati Europe/Istanbul saat dilimine göre
// UTC'ye çevrilir (Türkiye'nin geçmişteki yaz saati uygulamaları tarayıcının saat dilimi verisinden gelir).
var Yukselen = (function () {
  var R = Math.PI / 180;

  // İstanbul yerel saatini UTC milisaniyeye çevirir.
  function istanbuldanUTC(y, ay, g, s, dk) {
    var hedef = Date.UTC(y, ay - 1, g, s, dk);
    var fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Istanbul', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    function yerel(ms) {
      var p = {}; fmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    }
    var utc = hedef - 3 * 3600e3;
    for (var i = 0; i < 3; i++) utc += hedef - yerel(utc);
    return utc;
  }

  function hesapla(y, ay, g, s, dk, enlem, boylam) {
    var utc = istanbuldanUTC(y, ay, g, s, dk);
    var jd = utc / 864e5 + 2440587.5;
    var d = jd - 2451545.0, T = d / 36525;
    var gmst = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000;
    var lst = ((gmst + boylam) % 360 + 360) % 360;                 // yerel yıldız zamanı (derece) = RAMC
    var eps = (23.4392911 - 0.0130042 * T) * R;                  // ekliptik eğikliği
    var ramc = lst * R, phi = enlem * R;
    var asc = Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / R;
    asc = (asc % 360 + 360) % 360;
    return { derece: asc, burc: Math.floor(asc / 30), burcIci: asc % 30, utc: utc };
  }
  return { hesapla: hesapla, istanbuldanUTC: istanbuldanUTC };
})();
