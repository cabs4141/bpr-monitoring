import * as XLSX from 'xlsx';
import { parseFlexibleNumber } from './formatters.js';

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
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        dot: 'bg-emerald-500',
        hex: '#10b981',
    },
    DPK: {
        name: 'Dalam Perhatian Khusus',
        short: 'DPK',
        badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
        dot: 'bg-sky-500',
        hex: '#0ea5e9',
    },
    KL: {
        name: 'Kurang Lancar',
        short: 'KL',
        badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        dot: 'bg-amber-500',
        hex: '#f59e0b',
    },
    D: {
        name: 'Diragukan',
        short: 'D',
        badge: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800',
        dot: 'bg-orange-500',
        hex: '#f97316',
    },
    M: {
        name: 'Macet',
        short: 'M',
        badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
        dot: 'bg-rose-600',
        hex: '#e11d48',
    },
};

const toNum = parseFlexibleNumber;

const AO_HEADER_ALIASES = [
    'ACCOUNT OFFICER',
    'ACCOUNT OFFICER PJ',
    'PENANGGUNG JAWAB',
    'NAMA AO',
    'AO',
    'PJ',
    'PETUGAS',
];

const LEGACY_COLUMNS = {
    no: 0,
    noRekening: 1,
    namaNasabah: 2,
    alamat: 3,
    tglRealisasi: 4,
    jkw: 5,
    tglJatuhTempo: 6,
    sb: 7,
    plafond: 8,
    bakiDebet: 9,
    tPokok: 10,
    ftp: 11,
    tBunga: 12,
    ftb: 13,
    kol: 14,
    ao: -1,
    angsuranPokok: -1,
    angsuranBunga: -1,
    denda: -1,
};

const normalizeHeaderKey = (value) =>
    String(value ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

const normalizeAccountKey = (value) => String(value ?? '').trim().replace(/\s+/g, '');

const getCell = (row, index) => (index >= 0 && index < row.length ? row[index] : null);

const isNoRekeningHeader = (row) => {
    if (!Array.isArray(row)) return false;
    const first = normalizeHeaderKey(row[0]);
    const second = normalizeHeaderKey(row[1]);
    return (first === 'NO' || first === 'NOMOR') && second.includes('NO REKENING');
};

const buildColumnMap = (rows, headerIndex) => {
    const headerKeys = (rows[headerIndex] || []).map(normalizeHeaderKey);
    const subHeaderKeys = (rows[headerIndex + 1] || []).map(normalizeHeaderKey);
    const findColumn = (aliases, keys = headerKeys) =>
        keys.findIndex((key) => aliases.includes(key));
    const pick = (aliases, fallbackIndex) => {
        const index = findColumn(aliases);
        return index >= 0 ? index : fallbackIndex;
    };
    const pickWithSubHeader = (aliases, fallbackIndex) => {
        const index = findColumn(aliases);
        if (index >= 0) return index;
        const subIndex = findColumn(aliases, subHeaderKeys);
        return subIndex >= 0 ? subIndex : fallbackIndex;
    };

    return {
        no: pick(['NO', 'NOMOR'], 0),
        noRekening: pick(['NO REKENING', 'NOMOR REKENING'], 1),
        namaNasabah: pick(['NAMA NASABAH', 'NAMA PEMINJAM', 'NAMA'], 2),
        alamat: pick(['ALAMAT NASABAH', 'ALAMAT'], 3),
        tglRealisasi: pickWithSubHeader(['REALISASI', 'TANGGAL REALISASI', 'TGL REALISASI'], 4),
        jkw: pickWithSubHeader(['JKW'], 5),
        tglJatuhTempo: pickWithSubHeader(
            ['J TEMPO', 'JATUH TEMPO', 'TANGGAL JATUH TEMPO', 'TGL JATUH TEMPO'],
            6
        ),
        sb: pick(['SB'], 7),
        plafond: pick(['PLAFOND', 'PLAFON'], 8),
        bakiDebet: pick(['BAKI DEBET'], 9),
        tPokok: pick(['T POKOK', 'TUNGGAKAN POKOK'], 10),
        ftp: pick(['FTP'], 11),
        tBunga: pick(['T BUNGA', 'TUNGGAKAN BUNGA'], 12),
        ftb: pick(['FTB'], 13),
        kol: pick(['KOL', 'KOLEKTIBILITAS'], 14),
        ao: findColumn(AO_HEADER_ALIASES),
        angsuranPokok: findColumn(['ANGSURAN POKOK', 'REALISASI POKOK']),
        angsuranBunga: findColumn(['ANGSURAN BUNGA', 'REALISASI BUNGA']),
        denda: findColumn(['DENDA', 'REALISASI DENDA']),
    };
};

const toTrimmedText = (value, fallback = '-') => {
    if (value === null || value === undefined) return fallback;
    const text = String(value).trim();
    return text || fallback;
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
            if (idx >= 6 || !r || !r[0] || typeof r[0] !== 'string') return;
            const text = r[0].trim();
            if (!metaInstitution && text.toUpperCase().includes('BPR')) {
                metaInstitution = text;
            } else if (text.toUpperCase().includes('LAPORAN') || text.toUpperCase().includes('DAFTAR')) {
                metaTitle = text;
            } else if (text.toLowerCase().includes('per')) {
                metaPeriod = text;
            }
        });

        const headerIndex = rows.findIndex(isNoRekeningHeader);
        const columns = headerIndex >= 0 ? buildColumnMap(rows, headerIndex) : LEGACY_COLUMNS;
        const dataStartIndex = headerIndex >= 0 ? headerIndex + 1 : 0;

        for (let idx = dataStartIndex; idx < rows.length; idx += 1) {
            const r = rows[idx];
            if (!r || r.length === 0) continue;

            const noVal = Number(getCell(r, columns.no));
            const noRek = toTrimmedText(getCell(r, columns.noRekening), '');
            const nama = toTrimmedText(getCell(r, columns.namaNasabah), '');
            const kolRaw = normalizeHeaderKey(getCell(r, columns.kol));

            if (
                !isNaN(noVal) &&
                noVal > 0 &&
                noRek &&
                nama &&
                ['L', 'DPK', 'KL', 'D', 'M'].includes(kolRaw)
            ) {
                const baseRecord = {
                    id: `${sheetName}-${idx}-${noRek}`,
                    no: noVal,
                    noRekening: noRek,
                    namaNasabah: nama,
                    alamat: toTrimmedText(getCell(r, columns.alamat)),
                    tglRealisasi: toTrimmedText(getCell(r, columns.tglRealisasi)),
                    jkw: toTrimmedText(getCell(r, columns.jkw)),
                    tglJatuhTempo: toTrimmedText(getCell(r, columns.tglJatuhTempo)),
                    sb: toTrimmedText(getCell(r, columns.sb)),
                    plafond: toNum(getCell(r, columns.plafond)),
                    bakiDebet: toNum(getCell(r, columns.bakiDebet)),
                    tPokok: toNum(getCell(r, columns.tPokok)),
                    ftp: toNum(getCell(r, columns.ftp)),
                    tBunga: toNum(getCell(r, columns.tBunga)),
                    ftb: toNum(getCell(r, columns.ftb)),
                    kol: kolRaw,
                    ao: toTrimmedText(getCell(r, columns.ao), ''),
                    angsuranPokok:
                        columns.angsuranPokok >= 0
                            ? toNum(getCell(r, columns.angsuranPokok))
                            : 0,
                    angsuranBunga:
                        columns.angsuranBunga >= 0
                            ? toNum(getCell(r, columns.angsuranBunga))
                            : 0,
                    denda: columns.denda >= 0 ? toNum(getCell(r, columns.denda)) : 0,
                };

                records.push(calculateIncentiveRow(baseRecord));
            }
        }

        sheetsData[sheetName] = {
            sheetName,
            metaInstitution: metaInstitution || 'PT BPR DAMARA',
            metaTitle: metaTitle || sheetName,
            metaPeriod,
            records,
        };
    });

    const aoLookup = new Map();
    Object.values(sheetsData).forEach((sheet) => {
        sheet.records.forEach((record) => {
            const ao = String(record.ao || '').trim();
            if (!ao || ao.toUpperCase() === 'UNASSIGNED') return;
            const key = normalizeAccountKey(record.noRekening);
            if (!key) return;
            if (!aoLookup.has(key)) aoLookup.set(key, new Map());
            const counts = aoLookup.get(key);
            counts.set(ao, (counts.get(ao) || 0) + 1);
        });
    });

    Object.values(sheetsData).forEach((sheet) => {
        sheet.records.forEach((record) => {
            if (!record.ao) {
                const counts = aoLookup.get(normalizeAccountKey(record.noRekening));
                if (counts && counts.size > 0) {
                    const ranked = [...counts.entries()].sort(
                        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id-ID')
                    );
                    if (ranked.length === 1 || ranked[0][1] > ranked[1][1]) {
                        record.ao = ranked[0][0];
                    }
                }
            }
            if (!record.ao) record.ao = 'UNASSIGNED';
        });
    });

    return {
        fileName: file.name,
        sheetNames: workbook.SheetNames,
        sheetsData,
    };
}