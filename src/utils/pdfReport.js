const rpFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
});
const countFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const MONTHS = {
  januari: '01',
  februari: '02',
  maret: '03',
  april: '04',
  mei: '05',
  juni: '06',
  juli: '07',
  agustus: '08',
  september: '09',
  oktober: '10',
  november: '11',
  desember: '12',
};

const toNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const normalizeSummaryItem = (item) => ({
  ao: String(item?.ao || '').trim() || '-',
  nasabahCount: toNumber(item?.nasabahCount),
  bakiDebet: toNumber(item?.bakiDebet),
  tunggakan: toNumber(item?.tunggakan),
  planFee: toNumber(item?.planFee),
  realAngsuran: toNumber(item?.realAngsuran),
  penerimaanFee: toNumber(item?.penerimaanFee),
});

export function buildRecapReportRows(aoSummary, mode = 'all', selectedAo = '') {
  const items = Array.isArray(aoSummary)
    ? aoSummary.filter(Boolean).map(normalizeSummaryItem)
    : [];
  if (items.length === 0) return { rows: [], total: null };

  if (mode === 'ao') {
    const normalizedAo = String(selectedAo || '').trim() || '-';
    return {
      rows: items.filter((item) => item.ao === normalizedAo),
      total: null,
    };
  }

  const sorted = [...items].sort(
    (a, b) => b.penerimaanFee - a.penerimaanFee || a.ao.localeCompare(b.ao, 'id-ID')
  );
  const total = sorted.reduce(
    (acc, item) => {
      acc.nasabahCount += item.nasabahCount;
      acc.bakiDebet += item.bakiDebet;
      acc.tunggakan += item.tunggakan;
      acc.planFee += item.planFee;
      acc.realAngsuran += item.realAngsuran;
      acc.penerimaanFee += item.penerimaanFee;
      return acc;
    },
    {
      ao: 'Total',
      nasabahCount: 0,
      bakiDebet: 0,
      tunggakan: 0,
      planFee: 0,
      realAngsuran: 0,
      penerimaanFee: 0,
    }
  );
  return { rows: sorted, total };
}

const normalizeAccountRow = (record) => {
  const angsuranPokok = toNumber(record?.angsuranPokok);
  const angsuranBunga = toNumber(record?.angsuranBunga);
  const denda = toNumber(record?.denda);
  return {
    ao: String(record?.ao || '').trim() || '-',
    noRekening: String(record?.noRekening || '').trim() || '-',
    namaNasabah: String(record?.namaNasabah || '').trim() || '-',
    kol: String(record?.kol || '').trim() || '-',
    bakiDebet: toNumber(record?.bakiDebet),
    tPokok: toNumber(record?.tPokok),
    tBunga: toNumber(record?.tBunga),
    realAngsuran: angsuranPokok + angsuranBunga + denda,
    penerimaanFee: toNumber(record?.penerimaan),
  };
};

export function buildAoAccountRows(records, selectedAo = '', paymentFilter = 'all') {
  const normalizedAo = String(selectedAo || '').trim() || '-';
  const items = (Array.isArray(records) ? records : [])
    .filter(Boolean)
    .map(normalizeAccountRow)
    .filter((item) => item.ao === normalizedAo)
    .filter((item) => paymentFilter !== 'paid' || item.realAngsuran > 0);

  const rows = [...items].sort(
    (a, b) =>
      a.namaNasabah.localeCompare(b.namaNasabah, 'id-ID') ||
      a.noRekening.localeCompare(b.noRekening, 'id-ID')
  );

  if (rows.length === 0) return { rows: [], total: null };

  const total = rows.reduce(
    (acc, item) => {
      acc.nasabahCount += 1;
      acc.bakiDebet += item.bakiDebet;
      acc.tPokok += item.tPokok;
      acc.tBunga += item.tBunga;
      acc.realAngsuran += item.realAngsuran;
      acc.penerimaanFee += item.penerimaanFee;
      return acc;
    },
    {
      nasabahCount: 0,
      bakiDebet: 0,
      tPokok: 0,
      tBunga: 0,
      realAngsuran: 0,
      penerimaanFee: 0,
    }
  );

  return { rows, total };
}

const sanitizeFileNamePart = (value, fallback = 'Laporan', maxLength = 60) => {
  const cleaned = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength).replace(/_+$/g, '') || fallback;
};

const formatPeriodForFileName = (period) => {
  const text = String(period || '').trim();
  if (!text) return '';
  const match = text.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (match) {
    const month = MONTHS[match[2].toLowerCase()];
    if (month) {
      return `${match[1].padStart(2, '0')}-${month}-${match[3]}`;
    }
  }
  return sanitizeFileNamePart(text, '', 40);
};

const formatPdfRp = (value) => `Rp ${rpFormatter.format(toNumber(value))}`;
const formatCount = (value) => countFormatter.format(toNumber(value));

const formatPrintDate = (date) => {
  try {
    return date
      .toLocaleString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
      .replace(/[\u00a0\u202f]/g, ' ')
      .replace(/\s+/g, ' ');
  } catch {
    return '';
  }
};

const HEADERS = [
  'No',
  'Account Officer / PJ',
  'Jumlah Rekening',
  'Baki Debet',
  'Total Tunggakan',
  'Rencana Fee',
  'Realisasi Tagih',
  'Fee Insentif Diterima',
];

const toPdfRow = (item, index) => [
  index + 1,
  item.ao,
  formatCount(item.nasabahCount),
  formatPdfRp(item.bakiDebet),
  formatPdfRp(item.tunggakan),
  formatPdfRp(item.planFee),
  formatPdfRp(item.realAngsuran),
  formatPdfRp(item.penerimaanFee),
];

const ACCOUNT_HEADERS = [
  'No',
  'No Rekening',
  'Nama Nasabah',
  'KOL',
  'Baki Debet',
  'Tunggakan Pokok',
  'Tunggakan Bunga',
  'Realisasi Tagih',
  'Fee Insentif Diterima',
];

const toAccountPdfRow = (item, index) => [
  index + 1,
  item.noRekening,
  item.namaNasabah,
  item.kol,
  formatPdfRp(item.bakiDebet),
  formatPdfRp(item.tPokok),
  formatPdfRp(item.tBunga),
  formatPdfRp(item.realAngsuran),
  formatPdfRp(item.penerimaanFee),
];

const toAccountTotalRow = (total) => [
  '',
  'Total',
  `${formatCount(total.nasabahCount)} rek`,
  '',
  formatPdfRp(total.bakiDebet),
  formatPdfRp(total.tPokok),
  formatPdfRp(total.tBunga),
  formatPdfRp(total.realAngsuran),
  formatPdfRp(total.penerimaanFee),
];

export async function createPdfRecapReport({
  aoSummary,
  records = [],
  mode = 'all',
  selectedAo = '',
  paymentFilter = 'all',
  summaryText = '',
  sheetName = '',
  sourceFileName = '',
  period = '',
  generatedAt = new Date(),
}) {
  if (!Array.isArray(aoSummary) || aoSummary.length === 0) {
    throw new Error('Belum ada data AO pada sheet ini.');
  }

  const isPerAo = mode === 'ao';
  const normalizedAo = String(selectedAo || '').trim() || '-';
  const isPaidOnly = isPerAo && paymentFilter === 'paid';
  const paymentLabel = isPaidOnly ? 'Sudah Bayar (Realisasi > 0)' : 'Semua Rekening';
  let rows;
  let total;

  if (isPerAo) {
    const recap = buildAoAccountRows(records, normalizedAo, paymentFilter);
    rows = recap.rows;
    total = recap.total;
    if (rows.length === 0) {
      throw new Error(
        isPaidOnly
          ? `Tidak ada rekening dengan realisasi > 0 untuk AO ${normalizedAo}.`
          : `AO ${normalizedAo} tidak memiliki data rekening pada sheet ini.`
      );
    }
  } else {
    const recap = buildRecapReportRows(aoSummary, 'all');
    rows = recap.rows;
    total = recap.total;
    if (rows.length === 0) {
      throw new Error('Belum ada data AO pada sheet ini.');
    }
  }

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const safeSheet = String(sheetName || '').trim() || '-';
  const title = 'Rekap Insentif Bulanan per AO';

  doc.setProperties({
    title: `${title} - ${safeSheet}`,
    subject: isPerAo
      ? `Daftar rekening AO ${normalizedAo} - ${paymentLabel}`
      : 'Rekap insentif seluruh AO',
    author: 'Monitoring Kredit & Insentif',
    creator: 'Monitoring Kredit & Insentif',
  });

  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, pageWidth, 2.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(title, marginX, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dicetak: ${formatPrintDate(generatedAt)}`, pageWidth - marginX, 17, {
    align: 'right',
  });

  const metaParts = [
    isPerAo
      ? `Jenis: Per AO (${normalizedAo}) - ${paymentLabel}`
      : 'Jenis: Seluruh AO',
    `Sheet: ${safeSheet}`,
  ];
  if (sourceFileName) metaParts.push(`Sumber: ${sourceFileName}`);
  if (period) metaParts.push(`Periode: ${period}`);

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const metaLines = doc.splitTextToSize(metaParts.join(' | '), contentWidth);
  doc.text(metaLines, marginX, 23.5);
  const dividerY = 23.5 + metaLines.length * 4 + 1.5;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(marginX, dividerY, pageWidth - marginX, dividerY);

  let tableStartY = dividerY + 5;
  const summaryContent = String(summaryText || '').trim();
  if (summaryContent) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Ringkasan Eksekutif', marginX, tableStartY + 3);

    let summaryY = tableStartY + 8.5;
    const lineHeight = 4.1;
    const bottomLimit = pageHeight - 18;
    const paragraphs = summaryContent
      .split(/\n+/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    paragraphs.forEach((paragraph) => {
      const lines = doc.splitTextToSize(paragraph, contentWidth);
      lines.forEach((line) => {
        if (summaryY > bottomLimit) {
          doc.addPage();
          doc.setFillColor(5, 150, 105);
          doc.rect(0, 0, pageWidth, 2.2, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.8);
          doc.setTextColor(51, 65, 85);
          summaryY = 18;
        }
        doc.text(line, marginX, summaryY);
        summaryY += lineHeight;
      });
      summaryY += 2.2;
    });
    tableStartY = summaryY + 1.5;
  }

  const body = isPerAo
    ? rows.map(toAccountPdfRow)
    : rows.map(toPdfRow);
  const foot = total
    ? [isPerAo ? toAccountTotalRow(total) : toPdfRow(total, body.length)]
    : [];
  const feeColumnIndex = isPerAo ? 8 : 7;

  autoTable(doc, {
    startY: tableStartY,
    head: [isPerAo ? ACCOUNT_HEADERS : HEADERS],
    body,
    foot,
    showFoot: 'lastPage',
    theme: 'grid',
    margin: { top: 16, right: marginX, bottom: 18, left: marginX },
    styles: {
      font: 'helvetica',
      fontSize: isPerAo ? 8 : 8.5,
      cellPadding: { top: 2.6, right: 2.2, bottom: 2.6, left: 2.2 },
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      textColor: [15, 23, 42],
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [248, 250, 252],
      fontStyle: 'bold',
      fontSize: 8,
      lineColor: [15, 23, 42],
      valign: 'middle',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: isPerAo
      ? {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 29, halign: 'left' },
          2: { cellWidth: 63, halign: 'left' },
          3: { cellWidth: 12, halign: 'center' },
          4: { cellWidth: 31, halign: 'right' },
          5: { cellWidth: 31, halign: 'right' },
          6: { cellWidth: 31, halign: 'right' },
          7: { cellWidth: 32, halign: 'right' },
          8: { cellWidth: 31, halign: 'right' },
        }
      : {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 57, halign: 'left' },
          2: { cellWidth: 24, halign: 'right' },
          3: { cellWidth: 37, halign: 'right' },
          4: { cellWidth: 37, halign: 'right' },
          5: { cellWidth: 34, halign: 'right' },
          6: { cellWidth: 34, halign: 'right' },
          7: { cellWidth: 36, halign: 'right' },
        },
    didParseCell: (data) => {
      if (data.column.index === feeColumnIndex && data.section === 'body') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = [4, 120, 87];
      }
      if (data.column.index === feeColumnIndex && data.section === 'foot') {
        data.cell.styles.textColor = [4, 120, 87];
      }
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${title} - Sheet: ${safeSheet}`,
      marginX,
      pageHeight - 7
    );
    doc.text(
      `Halaman ${page} dari ${pageCount}`,
      pageWidth - marginX,
      pageHeight - 7,
      { align: 'right' }
    );
  }

  const periodFilePart = formatPeriodForFileName(period);
  const scopeFilePart = isPerAo
    ? `AO_${sanitizeFileNamePart(normalizedAo, 'AO')}${isPaidOnly ? '_Sudah_Bayar' : ''}`
    : 'Semua_AO';
  const fileNameParts = [
    'Rekap_Insentif_Bulanan',
    scopeFilePart,
    sanitizeFileNamePart(safeSheet, 'Sheet'),
    periodFilePart,
  ].filter(Boolean);
  const fileName = `${fileNameParts.join('_')}.pdf`;

  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });

  return { blob, fileName, pageCount, rowCount: rows.length };
}
