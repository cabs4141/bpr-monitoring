import * as XLSX from 'xlsx';

// Tarif resmi sesuai rumus di sheet PLAN PUSAT JUNI
export const INCENTIVE_RATES = {
    M: { planPokok: 0.025, planBunga: 0.025, realPokok: 0.025, realBunga: 0.025, realDenda: 0.10 },
    D: { planPokok: 0.020, planBunga: 0.020, realPokok: 0.020, realBunga: 0.020, realDenda: 0.08 },
    KL: { planPokok: 0.015, planBunga: 0.015, realPokok: 0.020, realBunga: 0.020, realDenda: 0.08 },
    DPK: { planPokok: 0.010, planBunga: 0.010, realPokok: 0.015, realBunga: 0.015, realDenda: 0.06 },
    L: { planPokok: 0.000, planBunga: 0.000, realPokok: 0.000, realBunga: 0.000, realDenda: 0.00 },
};

export const KOL_META = {
    L: {
        name: 'Lancar (L)',
        short: 'L',
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-500',
        hex: '#10b981',
    },
    DPK: {
        name: 'Dalam Perhatian Khusus',
        short: 'DPK',
        badge: 'bg-sky-50 text-sky-700 border-sky-200',
        dot: 'bg-sky-500',
        hex: '#0ea5e9',
    },
    KL: {
        name: 'Kurang Lancar',
        short: 'KL',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
        hex: '#f59e0b',
    },
    D: {
        name: 'Diragukan',
        short: 'D',
        badge: 'bg-orange-50 text-orange-800 border-orange-200',
        dot: 'bg-orange-500',
        hex: '#f97316',
    },
    M: {
        name: 'Macet',
        short: 'M',
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-600',
        hex: '#e11d48',
    },
};

const toNum = (val) => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return val;
    const cleaned = String(val).replace(/[^\d.,-]/g, '').replace(',', '.');
    return parseFloat(cleaned) || 0;
};

export const analyzeDueDate = (dateStr) => {
    if (!dateStr) return { text: '-', status: 'normal', daysDiff: null, label: 'Normal' };
    const parts = String(dateStr).trim().split('/');
    if (parts.length !== 3) return { text: String(dateStr), status: 'normal', daysDiff: null, label: 'Normal' };

    const due = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daysDiff = Math.round((due - today) / (1000 * 60 * 60 * 24));
    if (daysDiff < 0) {
        return { text: dateStr, status: 'overdue', daysDiff, label: `Lewat ${Math.abs(daysDiff)} hr` };
    }
    if (daysDiff <= 30) {
        return { text: dateStr, status: 'upcoming', daysDiff, label: `${daysDiff} hr lagi` };
    }
    return { text: dateStr, status: 'normal', daysDiff, label: `${daysDiff} hr lagi` };
};

export const calculateIncentiveRow = (row) => {
    const kol = (row.kol || 'L').toUpperCase().trim();
    const rate = INCENTIVE_RATES[kol] || INCENTIVE_RATES.L;

    const planFeePokok = row.tPokok * rate.planPokok;
    const planFeeBunga = row.tBunga * rate.planBunga;
    const planTotal = planFeePokok + planFeeBunga;

    const realFeePokok = row.angsuranPokok * rate.realPokok;
    const realFeeBunga = row.angsuranBunga * rate.realBunga;
    const realFeeDenda = row.denda * rate.realDenda;
    const penerimaan = realFeePokok + realFeeBunga + realFeeDenda;

    return {
        ...row,
        kol,
        planFeePokok,
        planFeeBunga,
        planTotal,
        realFeePokok,
        realFeeBunga,
        realFeeDenda,
        penerimaan,
    };
};

export async function parseBprExcel(file) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });

    const sheetsData = {};

    workbook.SheetNames.forEach((sheetName) => {
        const ws = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

        let metaTitle = '';
        let metaPeriod = '';
        let metaInstitution = '';
        const records = [];

        rows.forEach((r, idx) => {
            if (!r || r.every((cell) => cell === null || cell === '')) return;

            if (idx < 6 && typeof r[0] === 'string') {
                const text = r[0].trim();
                if (!metaInstitution && text.toUpperCase().includes('BPR')) {
                    metaInstitution = text;
                } else if (text.toUpperCase().includes('LAPORAN') || text.toUpperCase().includes('DAFTAR')) {
                    metaTitle = text;
                } else if (text.toLowerCase().includes('per')) {
                    metaPeriod = text;
                }
            }

            const noVal = Number(r[0]);
            const noRek = r[1] ? String(r[1]).trim() : '';
            const nama = r[2] ? String(r[2]).trim() : '';
            const kolRaw = r[14] ? String(r[14]).trim().toUpperCase() : '';

            if (!isNaN(noVal) && noVal > 0 && noRek && nama && ['L', 'DPK', 'KL', 'D', 'M'].includes(kolRaw)) {
                const hasRealisasiCols = r.length > 18;
                const baseRecord = {
                    id: `${sheetName}-${idx}-${noRek}`,
                    no: noVal,
                    noRekening: noRek,
                    namaNasabah: nama,
                    alamat: r[3] ? String(r[3]).trim() : '-',
                    tglRealisasi: r[4] ? String(r[4]).trim() : '-',
                    jkw: r[5] ? String(r[5]).trim() : '-',
                    tglJatuhTempo: r[6] ? String(r[6]).trim() : '-',
                    sb: r[7] ? String(r[7]).trim() : '-',
                    plafond: toNum(r[8]),
                    bakiDebet: toNum(r[9]),
                    tPokok: toNum(r[10]),
                    ftp: toNum(r[11]),
                    tBunga: toNum(r[12]),
                    ftb: toNum(r[13]),
                    kol: kolRaw,
                    ao: (hasRealisasiCols ? r[25] : r[15]) ? String(hasRealisasiCols ? r[25] : r[15]).trim() : 'UNASSIGNED',
                    angsuranPokok: hasRealisasiCols ? toNum(r[18]) : 0,
                    angsuranBunga: hasRealisasiCols ? toNum(r[19]) : 0,
                    denda: hasRealisasiCols ? toNum(r[20]) : 0,
                };

                records.push(calculateIncentiveRow(baseRecord));
            }
        });

        sheetsData[sheetName] = {
            sheetName,
            metaInstitution: metaInstitution || 'PT BPR DAMARA',
            metaTitle: metaTitle || sheetName,
            metaPeriod,
            records,
        };
    });

    return {
        fileName: file.name,
        sheetNames: workbook.SheetNames,
        sheetsData,
    };
}