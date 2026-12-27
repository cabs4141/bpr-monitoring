import { useRef, useState } from 'react';
import {
    Upload,
    FileSpreadsheet,
    CheckCircle2,
    AlertTriangle,
    AlertCircle,
    Trash2,
    Loader2,
    RefreshCw,
} from 'lucide-react';
import { formatRp } from '../utils/formatters';

const FORMAT_LABELS = {
    xlsx: 'Excel XLSX',
    xls: 'Excel XLS',
    spreadsheetml: 'XML Spreadsheet',
};

export default function AngsUploadCard({
    hasCreditData = false,
    angsData = null,
    integration = null,
    isLoading = false,
    error = '',
    notice = null,
    activeSheetName = '',
    activeSheetMatchCount = 0,
    matchedSheetCount = 0,
    matchedAccountCount: matchedAccountCountProp = null,
    onFileSelect,
    onRemove,
}) {
    const inputRef = useRef(null);
    const [isDragging, setIsDragging] = useState(false);

    const canUpload = hasCreditData && !isLoading;

    const openPicker = () => {
        if (!canUpload) return;
        inputRef.current?.click();
    };

    const submitFile = (file) => {
        if (!file || !canUpload) return;
        onFileSelect?.(file);
    };

    const handleInputChange = (event) => {
        const file = event.target.files?.[0];
        if (file) submitFile(file);
        event.target.value = '';
    };

    const handleDragOver = (event) => {
        if (!canUpload) return;
        event.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setIsDragging(false);
    };

    const handleDrop = (event) => {
        event.preventDefault();
        setIsDragging(false);
        if (!canUpload) return;
        const file = event.dataTransfer?.files?.[0];
        if (file) submitFile(file);
    };

    const summary = angsData?.summary;
    const unmatchedAccounts = integration?.unmatchedAccounts || [];
    const matchedAccountCount =
        matchedAccountCountProp ?? integration?.matchedAccountCount ?? 0;
    const unmatchedAccountCount = unmatchedAccounts.length;
    const period = angsData?.period || '-';
    const formatLabel = FORMAT_LABELS[angsData?.format] || 'Excel';

    return (
        <section
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative w-full bg-white text-slate-900 rounded-sm border transition overflow-hidden dark:bg-slate-900 dark:text-slate-100 ${
                isDragging
                    ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                    : 'border-slate-300 dark:border-slate-700'
            }`}
        >
            <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls,.xml"
                onChange={handleInputChange}
                className="hidden"
                aria-label="Pilih file angsuran"
            />

            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 dark:border-slate-700">
                <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0 dark:text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Upload Data Angsuran
                    </h3>
                </div>

                {angsData && (
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={openPicker}
                            disabled={isLoading}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Ganti File
                        </button>
                        <button
                            type="button"
                            onClick={onRemove}
                            disabled={isLoading}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-white hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed text-rose-700 text-xs font-semibold border border-rose-300 transition cursor-pointer dark:bg-slate-900 dark:hover:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                        </button>
                    </div>
                )}
            </div>

            <div className="p-4 space-y-3">
                {!hasCreditData && (
                    <div className="rounded-sm bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900 flex items-start gap-2 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>Upload file kredit terlebih dahulu.</span>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="rounded-sm bg-rose-50 border border-rose-300 px-3 py-2 text-xs text-rose-900 flex items-start gap-2 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200"
                    >
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-700 dark:text-rose-300" />
                        <div className="min-w-0">
                            <p className="font-semibold">{error}</p>
                            {angsData && (
                                <p className="mt-0.5 text-rose-800 dark:text-rose-300">Data sebelumnya tetap digunakan.</p>
                            )}
                        </div>
                    </div>
                )}

                {angsData && notice && (
                    <div
                        role="status"
                        className="rounded-sm bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs text-emerald-950 flex items-start gap-2 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200"
                    >
                        <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                        <span>
                            Sheet <strong>{notice.fromSheet}</strong> tidak memiliki rekening cocok.
                            Dibuka otomatis: <strong>{notice.toSheet}</strong> ({notice.matchedAccounts}{' '}
                            rekening).
                        </span>
                    </div>
                )}

                {angsData && matchedAccountCount === 0 && (
                    <div
                        role="alert"
                        className="rounded-sm bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950 flex items-start gap-2 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200"
                    >
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
                        <div className="min-w-0">
                            <p className="font-semibold">Tidak ada rekening yang cocok.</p>
                            <p className="mt-0.5 text-amber-900 dark:text-amber-300">
                                Periksa file kredit yang diunggah.
                            </p>
                        </div>
                    </div>
                )}

                {angsData &&
                    matchedAccountCount > 0 &&
                    activeSheetName &&
                    activeSheetMatchCount === 0 && (
                        <div
                            role="status"
                            className="rounded-sm bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950 flex items-start gap-2 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200"
                        >
                            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
                            <span>
                                Sheet <strong>{activeSheetName}</strong> tidak memiliki rekening
                                cocok. Pilih tab bertanda “cocok” ({matchedSheetCount} sheet).
                            </span>
                        </div>
                    )}

                {hasCreditData && !angsData && (
                    <div
                        className={`w-full rounded-sm border border-dashed p-4 transition ${
                            isDragging
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                                : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/50'
                        }`}
                    >
                        {isLoading ? (
                            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                <Loader2 className="w-4 h-4 text-emerald-700 animate-spin dark:text-emerald-400" />
                                <span>Membaca file angsuran...</span>
                            </div>
                        ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                        Tarik file angsuran ke sini
                                    </p>
                                    <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                                        .xlsx, .xls, atau XML Spreadsheet
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={openPicker}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                                >
                                    <Upload className="w-3.5 h-3.5" />
                                    Pilih File
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {hasCreditData && angsData && (
                    <>
                        <div className="rounded-sm border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 dark:border-slate-700 dark:bg-slate-950/50">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-sm bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 dark:bg-slate-900 dark:border-emerald-800 dark:text-emerald-400">
                                    <FileSpreadsheet className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-900 truncate dark:text-slate-100">
                                        {angsData.fileName || 'File angsuran'}
                                    </p>
                                    <p className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 mt-0.5 dark:text-slate-400">
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm bg-white border border-slate-200 text-[11px] font-semibold dark:bg-slate-900 dark:border-slate-700">
                                            {formatLabel}
                                        </span>
                                        {isLoading ? (
                                            <span className="inline-flex items-center gap-1 text-amber-800 font-semibold dark:text-amber-300">
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                Membaca file pengganti...
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold dark:text-emerald-300">
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                Terbaca
                                            </span>
                                        )}
                                    </p>
                                </div>
                            </div>

                            {isDragging && (
                                <span className="text-xs font-semibold text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-sm px-2 py-1 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700">
                                    Lepas file untuk mengganti
                                </span>
                            )}
                        </div>

                        <div className="space-y-3" aria-live="polite">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                <div className="rounded-sm border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                        Periode Laporan
                                    </p>
                                    <p className="text-sm font-semibold text-slate-900 mt-1 dark:text-slate-100">
                                        {period}
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                                    <div className="rounded-sm border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                            Jumlah Transaksi
                                        </p>
                                        <p className="text-sm font-semibold text-slate-900 mt-1 dark:text-slate-100">
                                            {summary?.transactionCount ?? 0}
                                        </p>
                                    </div>
                                    <div className="rounded-sm border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/50">
                                        <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">
                                            Rekening Dicocokkan
                                        </p>
                                        <p className="text-sm font-semibold text-emerald-800 mt-1 dark:text-emerald-300">
                                            {matchedAccountCount}
                                        </p>
                                    </div>
                                    <div
                                        className={`rounded-sm border p-3.5 ${
                                            unmatchedAccountCount > 0
                                                ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50'
                                                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                                        }`}
                                    >
                                        <p
                                            className={`text-[11px] font-semibold text-slate-600 dark:text-slate-400 ${
                                                unmatchedAccountCount > 0
                                                    ? 'text-amber-900 dark:text-amber-200'
                                                    : 'text-slate-600 dark:text-slate-400'
                                            }`}
                                        >
                                            Rekening Tidak Ditemukan
                                        </p>
                                        <p
                                            className={`text-sm font-semibold mt-1 ${
                                                unmatchedAccountCount > 0
                                                    ? 'text-amber-900 dark:text-amber-200'
                                                    : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                        >
                                            {unmatchedAccountCount}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                                <div className="rounded-sm border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                        Total Realisasi Pokok
                                    </p>
                                    <p className="text-sm sm:text-base font-semibold text-slate-900 mt-1 dark:text-slate-100">
                                        {formatRp(summary?.totalPokok || 0)}
                                    </p>
                                </div>
                                <div className="rounded-sm border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                        Total Realisasi Bunga
                                    </p>
                                    <p className="text-sm sm:text-base font-semibold text-slate-900 mt-1 dark:text-slate-100">
                                        {formatRp(summary?.totalBunga || 0)}
                                    </p>
                                </div>
                                <div className="rounded-sm border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
                                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                        Total Denda
                                    </p>
                                    <p className="text-sm sm:text-base font-semibold text-slate-900 mt-1 dark:text-slate-100">
                                        {formatRp(summary?.totalDenda || 0)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {unmatchedAccountCount === 0 ? (
                            <div className="rounded-sm bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900 flex items-center gap-2 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200">
                                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                                Semua rekening cocok. Realisasi terisi otomatis.
                            </div>
                        ) : (
                            <div className="rounded-sm border border-amber-300 bg-amber-50 overflow-hidden dark:border-amber-800 dark:bg-amber-950/50">
                                <div className="px-3 py-2 flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200">
                                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
                                    <p className="font-semibold">
                                        {unmatchedAccountCount} rekening tidak ditemukan pada data
                                        kredit
                                    </p>
                                </div>
                                <div className="max-h-64 overflow-auto border-t border-amber-200 bg-white dark:border-amber-800 dark:bg-slate-900">
                                    <table className="w-full text-xs text-left tabular-nums border-collapse">
                                        <thead className="bg-amber-50 text-amber-950 text-xs font-semibold sticky top-0 dark:bg-amber-950/60 dark:text-amber-200">
                                            <tr>
                                                <th className="px-3 py-2 font-semibold">No Rekening</th>
                                                <th className="px-3 py-2 font-semibold">Nama Peminjam</th>
                                                <th className="px-3 py-2 font-semibold text-center">
                                                    Trx
                                                </th>
                                                <th className="px-3 py-2 font-semibold text-right">
                                                    Pokok
                                                </th>
                                                <th className="px-3 py-2 font-semibold text-right">
                                                    Bunga
                                                </th>
                                                <th className="px-3 py-2 font-semibold text-right">
                                                    Denda
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-amber-100 text-slate-900 dark:divide-amber-900/50 dark:text-slate-100">
                                            {unmatchedAccounts.map((account) => (
                                                <tr
                                                    key={account.normalizedNoRekening}
                                                    className="hover:bg-amber-50/50 dark:hover:bg-amber-950/30"
                                                >
                                                    <td className="px-3 py-2 font-semibold whitespace-nowrap">
                                                        {account.noRekening}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {account.namaPeminjam || '-'}
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        {account.transactionCount}
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap">
                                                        {formatRp(account.totalPokok)}
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap">
                                                        {formatRp(account.totalBunga)}
                                                    </td>
                                                    <td className="px-3 py-2 text-right whitespace-nowrap">
                                                        {formatRp(account.totalDenda)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot className="bg-amber-50 text-amber-950 font-semibold border-t border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800">
                                            <tr>
                                                <td colSpan={3} className="px-3 py-2">
                                                    Total Tidak Cocok
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    {formatRp(
                                                        integration?.unmatchedTotals?.pokok || 0
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    {formatRp(
                                                        integration?.unmatchedTotals?.bunga || 0
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    {formatRp(
                                                        integration?.unmatchedTotals?.denda || 0
                                                    )}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
