import * as XLSX from 'xlsx';
import { parseFlexibleNumber } from './formatters.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const MONTH_BY_NAME = {
    jan: 1,
    januari: 1,
    january: 1,
    feb: 2,
    peb: 2,
    pebruari: 2,
    februari: 2,
    february: 2,
    mar: 3,
    maret: 3,
    march: 3,
    apr: 4,
    april: 4,
    mei: 5,
    may: 5,
    jun: 6,
    juni: 6,
    june: 6,
    jul: 7,
    juli: 7,
    july: 7,
    agu: 8,
    ags: 8,
    agustus: 8,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    okt: 10,
    oct: 10,
    oktober: 10,
    october: 10,
    nov: 11,
    nop: 11,
    nopember: 11,
    november: 11,
    des: 12,
    dec: 12,
    desember: 12,
    december: 12,
};

export const DEPOSITO_MONTHLY_RATE = 0.01 / 12;
export const DEPOSITO_MAX_MONTHS = 12;

const normalizeHeader = (value) =>
    String(value ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

const cleanText = (value, fallback = '') => {
    if (value === null || value === undefined) return fallback;
    const text = String(value).trim().replace(/^'/, '');
    return text || fallback;
};

export const monthKeyFromParts = (year, month) => year * 12 + (month - 1);

export const monthLabel = (monthKey) => {
    const year = Math.floor(monthKey / 12);
    const monthIndex = ((monthKey % 12) + 12) % 12;
    return `${MONTH_NAMES[monthIndex]} ${String(year).slice(-2)}`;
};

const parsePeriodFromSheetName = (sheetName) => {
    const match = String(sheetName ?? '')
        .trim()
        .match(/^([A-Za-z]+)\s+(\d{2,4})$/);
    if (!match) return null;
    const month = MONTH_BY_NAME[match[1].toLowerCase()];
    if (!month) return null;
    const rawYear = Number(match[2]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    return { monthKey: monthKeyFromParts(year, month), year, month };
};

const isHeaderRow = (row) => {
    if (!Array.isArray(row)) return false;
    return row.some((cell) => normalizeHeader(cell).includes('NO REKENING'));
};

export async function parseDepositoExcel(file) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });

    const records = [];
    const monthsSet = new Set();
    const sheets = [];
    let parsedPeriodCount = 0;
    let latestPeriodKey = null;
    let latestSheetName = "";

    workbook.SheetNames.forEach((sheetName) => {
        const period = parsePeriodFromSheetName(sheetName);
        if (!period) return;

        const ws = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        const headerIndex = rows.findIndex(isHeaderRow);
        if (headerIndex < 0) return;

        const headerRow = rows[headerIndex] || [];
        const normHeader = headerRow.map(normalizeHeader);
        const ketIndex = normHeader.findIndex((cell) => cell === 'KETERANGAN');
        const hasKet = ketIndex >= 0;
        const offset = hasKet ? 1 : 0;

        parsedPeriodCount += 1;
        const sheetInfo = {
            name: sheetName.trim(),
            rawName: sheetName,
            periodKey: period.monthKey,
            periodLabel: monthLabel(period.monthKey),
            count: 0,
        };
        sheets.push(sheetInfo);
        if (latestPeriodKey === null || period.monthKey > latestPeriodKey) {
            latestPeriodKey = period.monthKey;
            latestSheetName = sheetName;
        }

        for (let rowIndex = headerIndex + 2; rowIndex < rows.length; rowIndex += 1) {
            const row = rows[rowIndex];
            if (!Array.isArray(row) || row.length === 0) continue;

            const noText = cleanText(row[0]);
            if (!/^\d+$/.test(noText)) continue;

            const noRekening = cleanText(row[1]);
            const namaNasabah = cleanText(row[2]);
            if (!noRekening || !namaNasabah) continue;

            const pokok = parseFlexibleNumber(row[3]);
            const keterangan = hasKet ? cleanText(row[4]) : '';
            const tglMulai = cleanText(row[4 + offset]);
            const tenorRaw = cleanText(row[5 + offset]);
            const tenor = Number(tenorRaw.replace(/[^\d]/g, '')) || 0;
            const penerimaFee = cleanText(row[6 + offset], '-');

            const activeMonths = Math.min(Math.max(tenor, 0), DEPOSITO_MAX_MONTHS);
            const startMonthKey = period.monthKey + 1;
            const monthlyFee = pokok * DEPOSITO_MONTHLY_RATE;
            const totalFee = monthlyFee * activeMonths;
            const schedule = [];
            for (let index = 0; index < activeMonths; index += 1) {
                const key = startMonthKey + index;
                schedule.push(key);
                monthsSet.add(key);
            }

            records.push({
                id: `${sheetName}-${rowIndex}-${noRekening}`,
                no: Number(noText),
                noRekening,
                namaNasabah,
                pokok,
                keterangan: keterangan || '-',
                tglMulai,
                tenor,
                activeMonths,
                penerimaFee,
                periodKey: period.monthKey,
                periodLabel: monthLabel(period.monthKey),
                startMonthKey,
                monthlyFee,
                totalFee,
                schedule,
                sourceSheet: sheetName,
            });
            sheetInfo.count += 1;
        }
    });

    if (parsedPeriodCount === 0) {
        throw new Error('File deposito tidak dikenali. Gunakan file laporan Fee Deposito bulanan (.xlsx/.xls).');
    }

    if (records.length === 0) {
        throw new Error('Tidak ada data deposito yang dapat dibaca dari file.');
    }

    const months = Array.from(monthsSet).sort((a, b) => a - b);
    const preferredMonthKey = latestPeriodKey !== null ? latestPeriodKey + 1 : months[0];
    const defaultMonthKey = months.includes(preferredMonthKey) ? preferredMonthKey : months[0];

    const recipients = Array.from(
        new Set(records.map((record) => record.penerimaFee).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, 'id'));

    return {
        fileName: file.name,
        sheetCount: parsedPeriodCount,
        records,
        sheets,
        defaultSheet: latestSheetName || sheets[0]?.rawName || "",
        months,
        defaultMonthKey,
        recipients,
    };
}
