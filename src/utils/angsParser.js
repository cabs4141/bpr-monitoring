import * as XLSX from 'xlsx';
import { parseFlexibleNumber } from './formatters.js';

const XML_DEC_ENTITY = /&#(\d+);?/g;
const XML_HEX_ENTITY = /&#x([0-9a-fA-F]+);?/g;

export const decodeXmlEntities = (value) => {
    if (typeof value !== 'string') return value;
    return value
        .replace(XML_HEX_ENTITY, (match, hex) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : match;
        })
        .replace(XML_DEC_ENTITY, (match, dec) => {
            const code = Number(dec);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : match;
        })
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
};

export const normalizeAccountNumber = (value) => {
    if (value === null || value === undefined) return '';
    return String(value).trim().replace(/\s+/g, '');
};

const getBytes = (input) => {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) {
        return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    throw new Error('File angsuran tidak dapat dibaca.');
};

export const detectAngsFormat = (input) => {
    const bytes = getBytes(input);
    if (bytes.length < 4) {
        throw new Error('File angsuran tidak dikenali atau kosong.');
    }

    if (
        bytes[0] === 0x50 &&
        bytes[1] === 0x4b &&
        (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
    ) {
        return 'xlsx';
    }

    if (
        bytes[0] === 0xd0 &&
        bytes[1] === 0xcf &&
        bytes[2] === 0x11 &&
        bytes[3] === 0xe0
    ) {
        return 'xls';
    }

    const sample = bytes.subarray(0, Math.min(bytes.length, 65536));
    let text;
    try {
        if (sample[0] === 0xff && sample[1] === 0xfe) {
            text = new TextDecoder('utf-16le').decode(sample);
        } else if (sample[0] === 0xfe && sample[1] === 0xff) {
            text = new TextDecoder('utf-16be').decode(sample);
        } else {
            text = new TextDecoder('utf-8').decode(sample);
        }
    } catch {
        text = '';
    }

    const cleaned = text.replace(/^\uFEFF/, '').trimStart().toLowerCase();
    const startsAsXml = cleaned.startsWith('<?xml') || cleaned.startsWith('<workbook');
    const isSpreadsheetMl =
        startsAsXml &&
        (cleaned.includes('schemas-microsoft-com:office:spreadsheet') ||
            cleaned.includes('progid="excel.sheet"') ||
            cleaned.includes('<workbook'));

    if (isSpreadsheetMl) return 'spreadsheetml';

    throw new Error(
        'Format file tidak didukung. Gunakan file laporan angsuran Excel (.xlsx, .xls) atau XML Spreadsheet.'
    );
};

const FIELD_ALIASES = {
    noRekening: new Set(['norekening', 'nomorrekening', 'norek']),
    namaPeminjam: new Set(['namapeminjam', 'namanasabah', 'namadebitur']),
    alamat: new Set(['alamat', 'alamatnasabah', 'alamatdebitur']),
    tanggalTransaksi: new Set(['tanggaltransaksi', 'tgltransaksi', 'tanggal', 'tgl']),
    noBukti: new Set(['nobukti', 'nomorbukti']),
    status: new Set(['t/ob', 'tob', 'status', 'statustransaksi']),
    no: new Set(['no', 'nomor', 'nomorurut']),
};

const LEAF_ALIASES = {
    pokok: new Set(['pokok']),
    bunga: new Set(['bunga']),
    denda: new Set(['denda']),
    admin: new Set(['admin', 'administrasi', 'biayaadministrasi']),
};

const LEAF_KEY_TO_FIELD = new Map();
Object.entries(LEAF_ALIASES).forEach(([field, aliases]) => {
    aliases.forEach((alias) => LEAF_KEY_TO_FIELD.set(alias, field));
});

const HEADER_VOCAB = new Set([
    ...Object.values(FIELD_ALIASES).flatMap((set) => Array.from(set)),
    ...LEAF_KEY_TO_FIELD.keys(),
    'angsuran',
    'masapinjaman',
    'sb',
    'plafond',
    'bakidebet',
    'tpokok',
    'ftp',
    'tbunga',
    'ftb',
    'kol',
    'keterangan',
    'angsuranpokok',
    'angsuranbunga',
]);

const normalizeHeaderText = (value) => {
    const decoded = decodeXmlEntities(value);
    if (decoded === null || decoded === undefined) return '';
    return String(decoded).replace(/\s+/g, ' ').trim().toLowerCase();
};

const headerKey = (value) =>
    normalizeHeaderText(value)
        .replace(/[^a-z0-9/]/g, '')
        .trim();

const isBlankValue = (value) => {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') return value.trim() === '';
    return false;
};

const decodeRow = (row) =>
    Array.isArray(row) ? row.map((cell) => decodeXmlEntities(cell)) : [];

const isHeaderRow = (row) => {
    if (!Array.isArray(row) || row.length === 0) return false;
    const keys = row.map(headerKey).filter(Boolean);
    if (keys.length === 0) return false;
    const hasNoRekening = keys.some((key) => FIELD_ALIASES.noRekening.has(key));
    if (!hasNoRekening) return false;
    return keys.some(
        (key) =>
            key === 'angsuran' ||
            key === 'no' ||
            FIELD_ALIASES.namaPeminjam.has(key) ||
            FIELD_ALIASES.tanggalTransaksi.has(key) ||
            FIELD_ALIASES.noBukti.has(key)
    );
};

const isSubHeaderRow = (row) => {
    if (!Array.isArray(row) || row.length === 0) return false;
    const keys = row.map(headerKey).filter(Boolean);
    if (keys.length === 0) return false;
    if (!keys.some((key) => LEAF_KEY_TO_FIELD.has(key))) return false;
    return keys.every((key) => LEAF_KEY_TO_FIELD.has(key) || HEADER_VOCAB.has(key));
};

const getCellText = (rawRow, textRow, col) => {
    if (col === null || col === undefined || col < 0) return '';
    const candidates = [textRow?.[col], rawRow?.[col]];
    for (const candidate of candidates) {
        if (candidate === null || candidate === undefined) continue;
        if (candidate instanceof Date) continue;
        const text = typeof candidate === 'string' ? candidate : String(candidate);
        if (text.trim() !== '') return text.trim();
    }
    return '';
};

const rowToText = (rawRow, textRow) => {
    const length = Math.max(rawRow?.length || 0, textRow?.length || 0);
    const parts = [];
    for (let col = 0; col < length; col += 1) {
        const text = getCellText(rawRow, textRow, col);
        if (text) parts.push(text);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
};

const rowIsEmpty = (rawRow, textRow) => {
    const length = Math.max(rawRow?.length || 0, textRow?.length || 0);
    for (let col = 0; col < length; col += 1) {
        if (!isBlankValue(rawRow?.[col]) || !isBlankValue(textRow?.[col])) return false;
    }
    return true;
};

const getFirstNonEmptyText = (rawRow, textRow) => {
    const length = Math.max(rawRow?.length || 0, textRow?.length || 0);
    for (let col = 0; col < length; col += 1) {
        const text = getCellText(rawRow, textRow, col);
        if (text) return text;
    }
    return '';
};

const expandHeaderRow = (row, merges, rowIndex) => {
    const expanded = Array.isArray(row) ? row.slice() : [];
    merges.forEach((merge) => {
        if (rowIndex < merge.s.r || rowIndex > merge.e.r) return;
        const source = row?.[merge.s.c];
        if (isBlankValue(source)) return;
        for (let col = merge.s.c; col <= merge.e.c; col += 1) {
            if (isBlankValue(expanded[col])) expanded[col] = source;
        }
    });
    return expanded;
};

const resolveHeaderLayout = (rawRows, textRows, headerIdx, merges) => {
    const headerRowRaw = rawRows?.[headerIdx] || [];
    const headerRowText = textRows?.[headerIdx] || [];
    const headerSource = headerRowText.length >= headerRowRaw.length ? headerRowText : headerRowRaw;

    const expandedHeader = expandHeaderRow(headerSource, merges, headerIdx);
    const topKeys = expandedHeader.map(headerKey);

    const nextRaw = rawRows?.[headerIdx + 1] || [];
    const nextText = textRows?.[headerIdx + 1] || [];
    const nextSource = nextText.length >= nextRaw.length ? nextText : nextRaw;
    const hasSubHeader = isSubHeaderRow(nextSource);
    const subKeys = hasSubHeader ? nextSource.map(headerKey) : [];

    const findColumn = (aliases) => {
        for (let col = 0; col < topKeys.length; col += 1) {
            if (topKeys[col] && aliases.has(topKeys[col])) return col;
        }
        for (let col = 0; col < subKeys.length; col += 1) {
            if (subKeys[col] && aliases.has(subKeys[col])) return col;
        }
        return null;
    };

    const columns = {
        pokok: null,
        bunga: null,
        denda: null,
        admin: null,
    };
    Object.entries(FIELD_ALIASES).forEach(([field, aliases]) => {
        columns[field] = findColumn(aliases);
    });

    const maxCols = Math.max(topKeys.length, subKeys.length);
    for (let col = 0; col < maxCols; col += 1) {
        const topKey = topKeys[col] || '';
        const subKey = subKeys[col] || '';
        let leafField = null;

        if (subKey && LEAF_KEY_TO_FIELD.has(subKey)) {
            leafField = LEAF_KEY_TO_FIELD.get(subKey);
        } else if (!subKey && topKey && LEAF_KEY_TO_FIELD.has(topKey)) {
            leafField = LEAF_KEY_TO_FIELD.get(topKey);
        }

        if (leafField && (columns[leafField] === null || columns[leafField] === undefined)) {
            columns[leafField] = col;
        }
    }

    const missing = [];
    if (columns.noRekening === null) missing.push('No Rekening');
    if (columns.pokok === null) missing.push('Pokok');
    if (columns.bunga === null) missing.push('Bunga');
    if (columns.denda === null) missing.push('Denda');

    if (missing.length > 0) {
        throw new Error(
            `Format laporan angsuran tidak sesuai. Header wajib tidak ditemukan: ${missing.join(', ')}.`
        );
    }

    return { columns, hasSubHeader };
};

const pad2 = (value) => String(value).padStart(2, '0');

const isValidCalendarDate = (year, month, day) => {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
        return false;
    }
    if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
};

const formatDdMmYyyy = (day, month, year) =>
    `${pad2(day)}/${pad2(month)}/${String(year).padStart(4, '0')}`;

const normalizeTransactionDate = (rawValue, textValue) => {
    if (isBlankValue(rawValue) && isBlankValue(textValue)) {
        return { valid: true, value: '' };
    }

    if (rawValue instanceof Date) {
        if (Number.isNaN(rawValue.getTime())) return { valid: false, value: '' };
        const day = rawValue.getUTCDate();
        const month = rawValue.getUTCMonth() + 1;
        const year = rawValue.getUTCFullYear();
        return isValidCalendarDate(year, month, day)
            ? { valid: true, value: formatDdMmYyyy(day, month, year) }
            : { valid: false, value: '' };
    }

    if (typeof rawValue === 'number') {
        if (!Number.isFinite(rawValue) || rawValue <= 0) return { valid: false, value: '' };
        const parsed = XLSX.SSF.parse_date_code(rawValue);
        if (!parsed || !parsed.y || !parsed.m || !parsed.d) {
            return { valid: false, value: '' };
        }
        return isValidCalendarDate(parsed.y, parsed.m, parsed.d)
            ? { valid: true, value: formatDdMmYyyy(parsed.d, parsed.m, parsed.y) }
            : { valid: false, value: '' };
    }

    const source =
        typeof rawValue === 'string' && rawValue.trim() !== ''
            ? rawValue.trim()
            : typeof textValue === 'string'
              ? textValue.trim()
              : '';
    if (!source) return { valid: true, value: '' };

    let match = source.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
    if (match) {
        const day = Number(match[1]);
        const month = Number(match[2]);
        const year = Number(match[3]);
        return isValidCalendarDate(year, month, day)
            ? { valid: true, value: formatDdMmYyyy(day, month, year) }
            : { valid: false, value: '' };
    }

    match = source.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
    if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        return isValidCalendarDate(year, month, day)
            ? { valid: true, value: formatDdMmYyyy(day, month, year) }
            : { valid: false, value: '' };
    }

    return { valid: false, value: '' };
};

const parseAmountCell = (rawRow, textRow, col) => {
    if (col === null || col === undefined) {
        return { value: 0, valid: true };
    }

    const rawValue = rawRow?.[col];
    const textValue = textRow?.[col];
    if (isBlankValue(rawValue) && isBlankValue(textValue)) {
        return { value: 0, valid: true };
    }

    if (typeof rawValue === 'number') {
        if (!Number.isFinite(rawValue) || rawValue < 0) {
            return { value: 0, valid: false };
        }
        return { value: rawValue, valid: true };
    }

    if (rawValue instanceof Date) return { value: 0, valid: false };

    const source =
        typeof rawValue === 'string' && rawValue.trim() !== ''
            ? rawValue
            : typeof textValue === 'string'
              ? textValue
              : rawValue !== null && rawValue !== undefined
                ? String(rawValue)
                : '';

    const normalized = source
        .trim()
        .replace(/^rp\.?\s*/i, '')
        .replace(/,-\s*$/, '')
        .replace(/\s+/g, '');

    if (!normalized) return { value: 0, valid: false };
    if (!/^[\d.,]+$/.test(normalized) || !/\d/.test(normalized)) {
        return { value: 0, valid: false };
    }

    const parsed = parseFlexibleNumber(normalized);
    if (!Number.isFinite(parsed) || parsed < 0) return { value: 0, valid: false };
    return { value: parsed, valid: true };
};

const extractAccountNumber = (rawValue, textValue) => {
    const text = typeof textValue === 'string' ? textValue.trim() : '';
    const rawString =
        typeof rawValue === 'string'
            ? rawValue.trim()
            : typeof rawValue === 'number' && Number.isFinite(rawValue)
              ? Number.isInteger(rawValue)
                  ? String(rawValue)
                  : String(rawValue)
              : '';

    const isDigits = (value) => /^\d+$/.test(value.replace(/\s+/g, ''));
    const isScientific = (value) => /^\d+(\.\d+)?e[+-]?\d+$/i.test(value);

    if (text && !isScientific(text) && isDigits(text)) {
        return text.replace(/\s+/g, '');
    }
    if (rawString && !isScientific(rawString) && isDigits(rawString)) {
        return rawString.replace(/\s+/g, '');
    }
    if (text && !isScientific(text)) return text.replace(/\s+/g, '');
    if (rawString && !isScientific(rawString)) return rawString.replace(/\s+/g, '');
    return text || rawString;
};

const SUMMARY_PATTERNS = [
    /^>>/,
    /^total\s+sampai\s+dengan\s+halaman\b/i,
    /^jumlah\s+pencairan\s+kredit\b/i,
    /^total\s+pencairan\s+kredit\b/i,
    /^jumlah\s+angsuran\b/i,
    /^jumlah\s+pembayaran\b/i,
    /^(sub\s*total|subtotal|grand\s*total|total|jumlah)\b/i,
];

const isSummaryRow = (rawRow, textRow) => {
    const first = getFirstNonEmptyText(rawRow, textRow);
    if (!first) return false;
    if (SUMMARY_PATTERNS.some((pattern) => pattern.test(first))) return true;

    const lead = rowToText(rawRow, textRow).slice(0, 160);
    return /(total\s+sampai\s+dengan\s+halaman|jumlah\s+pencairan\s+kredit|total\s+pencairan\s+kredit)/i.test(
        lead
    );
};

const isDeclaredTotalSummaryRow = (rawRow, textRow) => {
    const first = getFirstNonEmptyText(rawRow, textRow);
    return /(jumlah\s+pencairan\s+kredit|total\s+pencairan\s+kredit)/i.test(first);
};

const readSummaryNumber = (rawRow, textRow, col) => {
    if (col === null || col === undefined) return null;
    const rawValue = rawRow?.[col];
    const textValue = textRow?.[col];
    if (isBlankValue(rawValue) && isBlankValue(textValue)) return null;
    if (typeof rawValue === 'number') {
        return Number.isFinite(rawValue) ? rawValue : null;
    }
    const source =
        typeof rawValue === 'string' && rawValue.trim() !== ''
            ? rawValue
            : typeof textValue === 'string'
              ? textValue
              : '';
    const normalized = source
        .trim()
        .replace(/^rp\.?\s*/i, '')
        .replace(/,-\s*$/, '')
        .replace(/\s+/g, '');
    if (!normalized || !/^[\d.,]+$/.test(normalized)) return null;
    const parsed = parseFlexibleNumber(normalized);
    return Number.isFinite(parsed) ? parsed : null;
};

const formatRowList = (rows) => {
    const visible = rows.slice(0, 10).join(', ');
    return rows.length > 10 ? `${visible}, ...` : visible;
};

const parseAngsSheet = (ws, sheetName) => {
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    const rowOffset = range.s.r;

    const rawRows = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        defval: null,
        raw: true,
        blankrows: true,
    }).map(decodeRow);
    const textRows = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        defval: null,
        raw: false,
        blankrows: true,
    }).map(decodeRow);

    const merges = (ws['!merges'] || []).map((merge) => ({
        s: { r: merge.s.r - rowOffset, c: merge.s.c },
        e: { r: merge.e.r - rowOffset, c: merge.e.c },
    }));

    let headerIdx = -1;
    const rowCount = Math.max(rawRows.length, textRows.length);
    for (let idx = 0; idx < rowCount; idx += 1) {
        const textRow = textRows[idx] || rawRows[idx] || [];
        const rawRow = rawRows[idx] || textRows[idx] || [];
        if (isHeaderRow(textRow) || isHeaderRow(rawRow)) {
            headerIdx = idx;
            break;
        }
    }

    if (headerIdx === -1) {
        return {
            sheetName,
            headerFound: false,
            transactions: [],
            emptyRekRows: [],
            invalidValueRows: [],
            invalidDateRows: [],
            period: '',
            declaredTotals: null,
        };
    }

    let period = '';
    let fallbackPeriod = '';
    for (let idx = 0; idx < headerIdx; idx += 1) {
        const joined = rowToText(rawRows[idx], textRows[idx]);
        if (!joined) continue;
        const periodeMatch = joined.match(/\bperiode\b\s*[:.]?\s*(.+)$/i);
        if (periodeMatch && periodeMatch[1]?.trim()) {
            period = periodeMatch[1].trim();
            break;
        }
        if (!fallbackPeriod) {
            const perMatch = joined.match(/\bper\b\s*[:.]?\s*(.+)$/i);
            if (perMatch && perMatch[1]?.trim()) fallbackPeriod = perMatch[1].trim();
        }
    }
    if (!period) period = fallbackPeriod;

    let layout = resolveHeaderLayout(rawRows, textRows, headerIdx, merges);

    const transactions = [];
    const emptyRekRows = [];
    const invalidValueRows = [];
    const invalidDateRows = [];
    let declaredTotals = null;
    let startIdx = headerIdx + (layout.hasSubHeader ? 2 : 1);

    for (let idx = startIdx; idx < rowCount; idx += 1) {
        const rawRow = rawRows[idx] || [];
        const textRow = textRows[idx] || [];
        const excelRow = rowOffset + idx + 1;

        if (rowIsEmpty(rawRow, textRow)) continue;

        if (isHeaderRow(textRow) || isHeaderRow(rawRow)) {
            layout = resolveHeaderLayout(rawRows, textRows, idx, merges);
            if (layout.hasSubHeader) idx += 1;
            continue;
        }

        if (isSubHeaderRow(textRow) || isSubHeaderRow(rawRow)) {
            continue;
        }

        if (isSummaryRow(rawRow, textRow) || isSummaryRow(textRow, rawRow)) {
            if (isDeclaredTotalSummaryRow(rawRow, textRow) || isDeclaredTotalSummaryRow(textRow, rawRow)) {
                const pokok = readSummaryNumber(rawRow, textRow, layout.columns.pokok);
                const bunga = readSummaryNumber(rawRow, textRow, layout.columns.bunga);
                const denda = readSummaryNumber(rawRow, textRow, layout.columns.denda);
                const admin = readSummaryNumber(rawRow, textRow, layout.columns.admin);
                if (pokok !== null || bunga !== null || denda !== null || admin !== null) {
                    declaredTotals = declaredTotals || {
                        pokok: null,
                        bunga: null,
                        denda: null,
                        admin: null,
                    };
                    if (pokok !== null) declaredTotals.pokok = pokok;
                    if (bunga !== null) declaredTotals.bunga = bunga;
                    if (denda !== null) declaredTotals.denda = denda;
                    if (admin !== null) declaredTotals.admin = admin;
                }
            }
            continue;
        }

        const rekRaw = rawRow?.[layout.columns.noRekening];
        const rekText = textRow?.[layout.columns.noRekening];
        const noRekening = extractAccountNumber(rekRaw, rekText);

        const noText = getCellText(rawRow, textRow, layout.columns.no);
        const hasNo = /^\d+$/.test(noText) && Number(noText) > 0;
        const amountCols = ['pokok', 'bunga', 'denda', 'admin']
            .map((field) => layout.columns[field])
            .filter((col) => col !== null && col !== undefined);
        const hasAmountValue = amountCols.some(
            (col) => !isBlankValue(rawRow?.[col]) || !isBlankValue(textRow?.[col])
        );

        if (!noRekening) {
            if (hasNo || hasAmountValue) emptyRekRows.push(excelRow);
            continue;
        }

        const pokokResult = parseAmountCell(rawRow, textRow, layout.columns.pokok);
        const bungaResult = parseAmountCell(rawRow, textRow, layout.columns.bunga);
        const dendaResult = parseAmountCell(rawRow, textRow, layout.columns.denda);

        const invalidFields = [];
        if (!pokokResult.valid) invalidFields.push('Pokok');
        if (!bungaResult.valid) invalidFields.push('Bunga');
        if (!dendaResult.valid) invalidFields.push('Denda');
        if (invalidFields.length > 0) {
            invalidValueRows.push({ row: excelRow, fields: invalidFields });
            continue;
        }

        let admin = 0;
        if (layout.columns.admin !== null && layout.columns.admin !== undefined) {
            const adminResult = parseAmountCell(rawRow, textRow, layout.columns.admin);
            if (adminResult.valid) admin = adminResult.value;
        }

        let tanggalTransaksi = '';
        if (
            layout.columns.tanggalTransaksi !== null &&
            layout.columns.tanggalTransaksi !== undefined
        ) {
            const dateResult = normalizeTransactionDate(
                rawRow?.[layout.columns.tanggalTransaksi],
                textRow?.[layout.columns.tanggalTransaksi]
            );
            if (!dateResult.valid) {
                invalidDateRows.push(excelRow);
                continue;
            }
            tanggalTransaksi = dateResult.value;
        }

        transactions.push({
            rowNumber: excelRow,
            no: noText,
            noRekening,
            namaPeminjam: getCellText(rawRow, textRow, layout.columns.namaPeminjam),
            alamat: getCellText(rawRow, textRow, layout.columns.alamat),
            tanggalTransaksi,
            noBukti: getCellText(rawRow, textRow, layout.columns.noBukti),
            pokok: pokokResult.value,
            bunga: bungaResult.value,
            denda: dendaResult.value,
            admin,
            status: getCellText(rawRow, textRow, layout.columns.status),
        });
    }

    return {
        sheetName,
        headerFound: true,
        transactions,
        emptyRekRows,
        invalidValueRows,
        invalidDateRows,
        period,
        declaredTotals,
    };
};

export function parseAngsBuffer(inputBuffer, fileName = '') {
    const bytes = getBytes(inputBuffer);
    const format = detectAngsFormat(bytes);

    let workbook;
    try {
        workbook = XLSX.read(bytes, {
            type: 'array',
            cellDates: false,
            cellNF: true,
            cellText: true,
        });
    } catch {
        throw new Error(
            'File angsuran tidak dapat dibaca. Pastikan file Excel tidak rusak dan berformat .xlsx, .xls, atau XML Spreadsheet.'
        );
    }

    if (!workbook || !Array.isArray(workbook.SheetNames) || workbook.SheetNames.length === 0) {
        throw new Error('Format laporan angsuran tidak sesuai: sheet laporan tidak ditemukan.');
    }

    const sheetResults = workbook.SheetNames.map((sheetName) =>
        parseAngsSheet(workbook.Sheets[sheetName], sheetName)
    );
    const reportSheets = sheetResults.filter((sheet) => sheet.headerFound);

    if (reportSheets.length === 0) {
        throw new Error(
            'Format laporan angsuran tidak sesuai. Header wajib tidak ditemukan: No Rekening, Pokok, Bunga, Denda.'
        );
    }

    const transactions = reportSheets.flatMap((sheet) => sheet.transactions);
    const emptyRekRows = reportSheets.flatMap((sheet) => sheet.emptyRekRows);
    const invalidValueRows = reportSheets.flatMap((sheet) => sheet.invalidValueRows);
    const invalidDateRows = reportSheets.flatMap((sheet) => sheet.invalidDateRows);

    if (emptyRekRows.length > 0) {
        throw new Error(
            `Nomor rekening kosong pada ${emptyRekRows.length} baris transaksi (baris ${formatRowList(
                emptyRekRows
            )}).`
        );
    }

    if (invalidValueRows.length > 0) {
        const details = invalidValueRows
            .slice(0, 5)
            .map((item) => `baris ${item.row} (${item.fields.join(', ')})`)
            .join('; ');
        const suffix =
            invalidValueRows.length > 5 ? `; dan ${invalidValueRows.length - 5} baris lainnya` : '';
        throw new Error(
            `Nilai realisasi tidak valid pada ${invalidValueRows.length} baris: ${details}${suffix}.`
        );
    }

    if (invalidDateRows.length > 0) {
        throw new Error(
            `Tanggal transaksi tidak valid pada ${invalidDateRows.length} baris (baris ${formatRowList(
                invalidDateRows
            )}). Gunakan format DD/MM/YYYY.`
        );
    }

    if (transactions.length === 0) {
        throw new Error('File angsuran tidak memiliki transaksi pembayaran yang valid.');
    }

    let totalPokok = 0;
    let totalBunga = 0;
    let totalDenda = 0;
    let totalAdmin = 0;
    const uniqueAccounts = new Set();

    transactions.forEach((transaction) => {
        totalPokok += transaction.pokok;
        totalBunga += transaction.bunga;
        totalDenda += transaction.denda;
        totalAdmin += transaction.admin;
        uniqueAccounts.add(normalizeAccountNumber(transaction.noRekening));
    });

    let declaredTotals = null;
    reportSheets.forEach((sheet) => {
        if (!sheet.declaredTotals) return;
        declaredTotals = declaredTotals || { pokok: null, bunga: null, denda: null, admin: null };
        ['pokok', 'bunga', 'denda', 'admin'].forEach((field) => {
            if (sheet.declaredTotals[field] !== null) {
                declaredTotals[field] =
                    (declaredTotals[field] || 0) + sheet.declaredTotals[field];
            }
        });
    });

    if (declaredTotals) {
        const mismatches = [];
        if (
            declaredTotals.pokok !== null &&
            Math.abs(declaredTotals.pokok - totalPokok) > 0.01
        ) {
            mismatches.push(
                `Pokok detail ${totalPokok.toLocaleString('id-ID')} vs laporan ${declaredTotals.pokok.toLocaleString('id-ID')}`
            );
        }
        if (
            declaredTotals.bunga !== null &&
            Math.abs(declaredTotals.bunga - totalBunga) > 0.01
        ) {
            mismatches.push(
                `Bunga detail ${totalBunga.toLocaleString('id-ID')} vs laporan ${declaredTotals.bunga.toLocaleString('id-ID')}`
            );
        }
        if (
            declaredTotals.denda !== null &&
            Math.abs(declaredTotals.denda - totalDenda) > 0.01
        ) {
            mismatches.push(
                `Denda detail ${totalDenda.toLocaleString('id-ID')} vs laporan ${declaredTotals.denda.toLocaleString('id-ID')}`
            );
        }
        if (mismatches.length > 0) {
            throw new Error(
                `Total laporan tidak sesuai dengan detail transaksi (${mismatches.join('; ')}).`
            );
        }
    }

    const period = reportSheets.map((sheet) => sheet.period).find(Boolean) || '';

    return {
        fileName: fileName || '',
        format,
        period,
        transactions,
        declaredTotals,
        summary: {
            transactionCount: transactions.length,
            uniqueAccountCount: uniqueAccounts.size,
            totalPokok,
            totalBunga,
            totalDenda,
            totalAdmin,
        },
    };
}

export async function parseAngsExcel(file) {
    if (!file) throw new Error('File angsuran belum dipilih.');
    let buffer;
    try {
        buffer = await file.arrayBuffer();
    } catch {
        throw new Error('File angsuran tidak dapat dibaca.');
    }
    return parseAngsBuffer(buffer, file.name || '');
}

export function integrateAngsWithCredit(workbookData, angsData) {
    if (!workbookData || !angsData || !Array.isArray(angsData.transactions)) return null;

    const creditIndex = new Map();
    const sheetNames = Array.isArray(workbookData.sheetNames)
        ? workbookData.sheetNames
        : Object.keys(workbookData.sheetsData || {});

    sheetNames.forEach((sheetName) => {
        const sheet = workbookData.sheetsData?.[sheetName];
        if (!sheet || !Array.isArray(sheet.records)) return;
        sheet.records.forEach((record) => {
            const key = normalizeAccountNumber(record.noRekening);
            if (!key) return;
            if (!creditIndex.has(key)) {
                creditIndex.set(key, {
                    noRekening: record.noRekening,
                    sheets: new Set(),
                    accountOfficers: new Set(),
                });
            }
            const entry = creditIndex.get(key);
            entry.sheets.add(sheetName);
            if (record.ao) entry.accountOfficers.add(record.ao);
        });
    });

    const accountMap = new Map();
    angsData.transactions.forEach((transaction) => {
        const key = normalizeAccountNumber(transaction.noRekening);
        if (!key) return;
        if (!accountMap.has(key)) {
            accountMap.set(key, {
                noRekening: transaction.noRekening,
                normalizedNoRekening: key,
                namaPeminjam: transaction.namaPeminjam || '',
                transactionCount: 0,
                totalPokok: 0,
                totalBunga: 0,
                totalDenda: 0,
                totalAdmin: 0,
            });
        }
        const account = accountMap.get(key);
        account.transactionCount += 1;
        account.totalPokok += transaction.pokok;
        account.totalBunga += transaction.bunga;
        account.totalDenda += transaction.denda;
        account.totalAdmin += transaction.admin;
        if (!account.namaPeminjam && transaction.namaPeminjam) {
            account.namaPeminjam = transaction.namaPeminjam;
        }
    });

    const byAccount = new Map();
    const unmatchedAccounts = [];
    const matchedTotals = { pokok: 0, bunga: 0, denda: 0 };
    const unmatchedTotals = { pokok: 0, bunga: 0, denda: 0 };
    let matchedAccountCount = 0;

    accountMap.forEach((account, key) => {
        if (creditIndex.has(key)) {
            matchedAccountCount += 1;
            byAccount.set(key, account);
            matchedTotals.pokok += account.totalPokok;
            matchedTotals.bunga += account.totalBunga;
            matchedTotals.denda += account.totalDenda;
        } else {
            unmatchedAccounts.push(account);
            unmatchedTotals.pokok += account.totalPokok;
            unmatchedTotals.bunga += account.totalBunga;
            unmatchedTotals.denda += account.totalDenda;
        }
    });

    unmatchedAccounts.sort((a, b) =>
        String(a.noRekening).localeCompare(String(b.noRekening), 'id-ID')
    );

    return {
        byAccount,
        matchedAccountCount,
        unmatchedAccounts,
        matchedTotals,
        unmatchedTotals,
        totalUniqueAccounts: accountMap.size,
        creditIndex,
    };
}

export function getAngsSheetStats(workbookData, integration) {
    if (!workbookData || !integration?.byAccount) return [];

    const sheetNames = Array.isArray(workbookData.sheetNames)
        ? workbookData.sheetNames
        : Object.keys(workbookData.sheetsData || {});

    return sheetNames
        .map((sheetName) => {
            const records = workbookData.sheetsData?.[sheetName]?.records;
            if (!Array.isArray(records) || records.length === 0) return null;

            const matchedKeys = new Set();
            let matchedRecords = 0;

            records.forEach((record) => {
                const key = normalizeAccountNumber(record.noRekening);
                if (!key || !integration.byAccount.has(key)) return;
                matchedRecords += 1;
                matchedKeys.add(key);
            });

            return {
                sheetName,
                totalRecords: records.length,
                matchedRecords,
                matchedAccounts: matchedKeys.size,
            };
        })
        .filter(Boolean);
}

export function pickBestAngsSheet(workbookData, integration, preferredSheet = '') {
    const stats = getAngsSheetStats(workbookData, integration).filter(
        (item) => item.matchedAccounts > 0 || item.matchedRecords > 0
    );
    if (stats.length === 0) return '';

    if (preferredSheet && stats.some((item) => item.sheetName === preferredSheet)) {
        return preferredSheet;
    }

    return [...stats].sort(
        (a, b) =>
            b.matchedAccounts - a.matchedAccounts ||
            b.matchedRecords - a.matchedRecords ||
            a.totalRecords - b.totalRecords ||
            String(a.sheetName).localeCompare(String(b.sheetName), 'id-ID')
    )[0].sheetName;
}
