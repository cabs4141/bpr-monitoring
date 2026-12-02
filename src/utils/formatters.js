const idNumberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const idCurrencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

/**
 * Format angka menjadi format Rupiah lengkap dengan separator ribuan titik (contoh: Rp 1.500.000).
 */
export const formatRp = (num) => idCurrencyFormatter.format(num || 0);

/**
 * Format angka menjadi format ringkas Rupiah menggunakan separator desimal koma (contoh: Rp 1,25 M).
 */
export const formatCompactRp = (num) => {
  const safeNum = num || 0;
  const abs = Math.abs(safeNum);
  if (abs >= 1_000_000_000) {
    const val = (safeNum / 1_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `Rp ${val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (safeNum / 1_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `Rp ${val} Jt`;
  }
  return formatRp(safeNum);
};

/**
 * Format bilangan bulat dengan separator ribuan titik (contoh: 1500000 -> "1.500.000").
 * Mengembalikan string kosong jika nilai 0 atau tidak valid agar input placeholder tampil rapi.
 */
export const formatThousandId = (num) => {
  const rounded = Math.round(Number(num) || 0);
  if (rounded <= 0) return '';
  return idNumberFormatter.format(rounded);
};

/**
 * Format persentase sesuai konvensi Indonesia (koma sebagai pemisah desimal).
 */
export const formatPercentId = (num, fractionDigits = 1) => {
  const formatted = (Number(num) || 0).toLocaleString('id-ID', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  return `${formatted}%`;
};

/**
 * Mengurai angka dari string dengan dukungan separator ribuan/desimal Indonesia maupun US.
 * Contoh: "Rp 1.500.000,-" -> 1500000, "1.500.000,50" -> 1500000.5, "1,500,000.50" -> 1500000.5.
 */
export const parseFlexibleNumber = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;

  // Bersihkan akhiran ",-" khas penulisan nominal Rupiah sebelum menghapus karakter non-angka
  let s = String(val).trim().replace(/,-\s*$/, '').replace(/[^\d.,-]/g, '');
  if (!s) return 0;

  const negative = s.startsWith('-');
  s = s.replace(/-/g, '');
  if (!s) return 0;

  const dotCount = (s.match(/\./g) || []).length;
  const commaCount = (s.match(/,/g) || []).length;

  if (dotCount > 0 && commaCount > 0) {
    // Separator terakhir yang muncul dianggap pemisah desimal
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (commaCount > 0) {
    if (commaCount > 1) {
      s = s.replace(/,/g, '');
    } else {
      const [before, after] = s.split(',');
      if (after.length === 3 && before.length >= 1 && before !== '0') {
        s = s.replace(',', '');
      } else {
        s = s.replace(',', '.');
      }
    }
  } else if (dotCount > 0) {
    if (dotCount > 1) {
      s = s.replace(/\./g, '');
    } else {
      const [before, after] = s.split('.');
      if (after.length === 3 && before.length >= 1 && before !== '0') {
        s = s.replace('.', '');
      }
    }
  }

  const parsed = parseFloat(s);
  if (!Number.isFinite(parsed)) return 0;
  return negative ? -parsed : parsed;
};
