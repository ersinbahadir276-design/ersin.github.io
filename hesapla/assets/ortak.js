// Tüm hesaplama sayfalarında kullanılan ortak yardımcılar.

// Türkçe ya da İngilizce yazılmış sayıyı okur: "1.234,56", "1234,56", "1234.56", "1.250.000"
function sayi(str) {
  if (str == null) return NaN;
  let s = String(str).trim().replace(/\s/g, '').replace(/[₺%]/g, '');
  if (s === '') return NaN;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    const dots = (s.match(/\./g) || []).length;
    // Birden fazla nokta ya da noktadan sonra tam 3 rakam: binlik ayırıcıdır (1.250 = bin iki yüz elli)
    if (dots > 1 || /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function tl(n) {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
}

function sayiYaz(n, basamak = 2) {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: basamak });
}

function $(id) { return document.getElementById(id); }

// Seçim düğmeleri (segment) için: tıklanınca "on" sınıfını taşır ve geri çağırır.
function segment(id, onChange) {
  const box = $(id);
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    onChange(b.dataset.v);
  });
  const on = box.querySelector('button.on');
  return on ? on.dataset.v : null;
}

// Bir formdaki her değişiklikte hesaplamayı yeniden çalıştırır.
function canli(formId, fn) {
  const f = $(formId);
  f.addEventListener('input', fn);
  f.addEventListener('change', fn);
  f.addEventListener('submit', e => { e.preventDefault(); fn(); });
  fn();
}
