import { formatPercentId } from './formatters.js';

const rpFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const countFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const toNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const formatRpText = (value) => `Rp ${rpFormatter.format(toNumber(value))}`;
const formatCountText = (value) => countFormatter.format(toNumber(value));

const normalizeAo = (value) => String(value ?? '').trim() || '-';

const listKolCounts = (records) => {
  const counts = new Map();
  (Array.isArray(records) ? records : []).forEach((record) => {
    const kol = String(record?.kol || '').trim().toUpperCase();
    if (!kol) return;
    counts.set(kol, (counts.get(kol) || 0) + 1);
  });
  return ['M', 'D', 'KL', 'DPK', 'L']
    .filter((kol) => counts.has(kol))
    .map((kol) => `${kol} ${formatCountText(counts.get(kol))} rek`);
};

const accountRealization = (record) =>
  toNumber(record?.angsuranPokok) +
  toNumber(record?.angsuranBunga) +
  toNumber(record?.denda);

export function buildExportSummary({
  mode = 'all',
  aoSummary,
  records = [],
  selectedAo = '',
  paymentFilter = 'all',
  sheetName = '',
  period = '',
}) {
  const summaryItems = (Array.isArray(aoSummary) ? aoSummary : []).filter(
    Boolean
  );
  if (summaryItems.length === 0) {
    return 'Belum ada data yang dapat dirangkum pada sheet ini.';
  }

  const safeRecords = Array.isArray(records) ? records.filter(Boolean) : [];
  const isPerAo = mode === 'ao';
  const isPaidOnly = isPerAo && paymentFilter === 'paid';
  const paymentLabel = isPaidOnly ? 'Sudah Bayar (Realisasi > 0)' : 'Semua Rekening';
  const normalizedAo = normalizeAo(selectedAo);
  const safeSheet = String(sheetName || '').trim() || '-';

  const headerParts = [`RINGKASAN KPI - SHEET: ${safeSheet}`];
  if (String(period || '').trim()) headerParts.push(`PERIODE: ${String(period).trim()}`);
  headerParts.push(
    isPerAo
      ? `CAKUPAN: Per AO (${normalizedAo}) - ${paymentLabel}`
      : 'CAKUPAN: Seluruh AO'
  );

  const lines = [headerParts.join(' | ')];

  let rekeningCount = 0;
  let bakiDebet = 0;
  let tPokok = 0;
  let tBunga = 0;
  let planFee = 0;
  let realAngsuran = 0;
  let penerimaanFee = 0;
  let includedRecords;
  let bestAo = null;
  let worstAo = null;
  let achievedAoCount = 0;

  if (isPerAo) {
    includedRecords = safeRecords.filter((record) => {
      if (normalizeAo(record?.ao) !== normalizedAo) return false;
      if (isPaidOnly && accountRealization(record) <= 0) return false;
      return true;
    });
    includedRecords.forEach((record) => {
      rekeningCount += 1;
      bakiDebet += toNumber(record.bakiDebet);
      tPokok += toNumber(record.tPokok);
      tBunga += toNumber(record.tBunga);
      planFee += toNumber(record.planTotal);
      realAngsuran += accountRealization(record);
      penerimaanFee += toNumber(record.penerimaan);
    });
  } else {
    summaryItems.forEach((item) => {
      const ao = normalizeAo(item?.ao);
      const itemPenerimaan = toNumber(item?.penerimaanFee);
      const itemPlan = toNumber(item?.planFee);
      rekeningCount += toNumber(item?.nasabahCount);
      bakiDebet += toNumber(item?.bakiDebet);
      planFee += itemPlan;
      penerimaanFee += itemPenerimaan;
      realAngsuran += toNumber(item?.realAngsuran);
      if (itemPlan > 0 && itemPenerimaan >= itemPlan) achievedAoCount += 1;
      const candidate = { ao, penerimaanFee: itemPenerimaan };
      if (!bestAo || candidate.penerimaanFee > bestAo.penerimaanFee) {
        bestAo = candidate;
      }
      if (!worstAo || candidate.penerimaanFee < worstAo.penerimaanFee) {
        worstAo = candidate;
      }
    });
    includedRecords = safeRecords;
  }

  const totalTunggakan =
    isPerAo
      ? tPokok + tBunga
      : summaryItems.reduce((sum, item) => sum + toNumber(item?.tunggakan), 0);

  lines.push(
    `Portofolio: Laporan mencakup ${formatCountText(rekeningCount)} rekening dengan total Baki Debet ${formatRpText(bakiDebet)} dan total tunggakan ${formatRpText(totalTunggakan)}.`
  );

  const capaian =
    planFee > 0 ? formatPercentId((penerimaanFee / planFee) * 100, 1) : '-';
  lines.push(
    `Kinerja Insentif: Rencana Fee ${formatRpText(planFee)}; Realisasi Tagih ${formatRpText(realAngsuran)}; Fee Insentif Diterima ${formatRpText(penerimaanFee)} (capaian ${capaian} dari rencana).`
  );

  const totalForPayment = isPerAo ? includedRecords.length : safeRecords.length;
  const paidBase = isPerAo
    ? includedRecords.filter((record) => accountRealization(record) > 0).length
    : safeRecords.filter((record) => accountRealization(record) > 0).length;
  const paidPct =
    totalForPayment > 0 ? formatPercentId((paidBase / totalForPayment) * 100, 1) : '0%';
  if (isPaidOnly) {
    lines.push(
      `Status Pembayaran: Seluruh ${formatCountText(includedRecords.length)} rekening pada daftar ini telah memiliki realisasi pembayaran (Realisasi > 0).`
    );
  } else {
    lines.push(
      `Status Pembayaran: Sebanyak ${formatCountText(paidBase)} dari ${formatCountText(totalForPayment)} rekening (${paidPct}) telah memiliki realisasi pembayaran (Realisasi > 0), sedangkan ${formatCountText(Math.max(0, totalForPayment - paidBase))} rekening belum.`
    );
  }

  const kolParts = listKolCounts(includedRecords);
  if (kolParts.length > 0) {
    lines.push(`Komposisi KOL: ${kolParts.join(', ')}.`);
  }

  if (isPerAo) {
    const aoPct =
      planFee > 0 ? formatPercentId((penerimaanFee / planFee) * 100, 1) : '-';
    lines.push(
      `Penilaian AO: ${normalizedAo} mencatat capaian Fee Insentif ${aoPct} dari rencana ${formatRpText(planFee)} dengan realisasi tagih ${formatRpText(realAngsuran)} pada daftar rekening ini.`
    );
  } else if (bestAo && worstAo) {
    const achievedPct = formatPercentId(
      (achievedAoCount / summaryItems.length) * 100,
      1
    );
    lines.push(
      `Penilaian AO: Dari ${formatCountText(summaryItems.length)} AO, Fee Insentif Diterima tertinggi diperoleh ${bestAo.ao} (${formatRpText(bestAo.penerimaanFee)}) dan terendah ${worstAo.ao} (${formatRpText(worstAo.penerimaanFee)}). Sebanyak ${formatCountText(achievedAoCount)} AO (${achievedPct}) telah mencapai atau melampaui rencana fee.`
    );
  }

  return lines.join('\n\n');
}
