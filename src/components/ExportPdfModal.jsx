import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { createPdfRecapReport } from '../utils/pdfReport';
import { buildExportSummary } from '../utils/exportSummary';

function ExportPdfDialog({
  onClose,
  aoSummary,
  records = [],
  sheetName,
  sourceFileName,
  period,
}) {
  const [mode, setMode] = useState('all');
  const [selectedAo, setSelectedAo] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [showSummary, setShowSummary] = useState(false);
  const [manualSummary, setManualSummary] = useState({
    base: null,
    text: '',
  });
  const [debouncedSummary, setDebouncedSummary] = useState('');
  const [includeSummary, setIncludeSummary] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const copyTimerRef = useRef(null);
  const [resultState, setResultState] = useState({
    key: '',
    preview: null,
    error: '',
  });
  const [retryKey, setRetryKey] = useState(0);

  const aoOptions = useMemo(() => {
    const set = new Set(
      (Array.isArray(aoSummary) ? aoSummary : []).map(
        (item) => String(item?.ao || '').trim() || '-'
      )
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [aoSummary]);

  const effectiveAo = aoOptions.includes(selectedAo)
    ? selectedAo
    : aoOptions[0] || '';

  const baseSummary = useMemo(
    () =>
      buildExportSummary({
        mode,
        aoSummary,
        records,
        selectedAo: effectiveAo,
        paymentFilter,
        sheetName,
        period,
      }),
    [mode, aoSummary, records, effectiveAo, paymentFilter, sheetName, period]
  );

  const summaryText =
    manualSummary.base === baseSummary ? manualSummary.text : baseSummary;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSummary(summaryText), 400);
    return () => clearTimeout(timer);
  }, [summaryText]);

  useEffect(
    () => () => {
      clearTimeout(copyTimerRef.current);
    },
    []
  );

  const requestKey = useMemo(
    () =>
      JSON.stringify({
        mode,
        selectedAo: effectiveAo,
        paymentFilter,
        includeSummary,
        summaryText: includeSummary ? debouncedSummary : '',
        retryKey,
        sheetName,
        sourceFileName,
        period,
        aoSummary,
        records,
      }),
    [
      mode,
      effectiveAo,
      paymentFilter,
      includeSummary,
      debouncedSummary,
      retryKey,
      sheetName,
      sourceFileName,
      period,
      aoSummary,
      records,
    ]
  );

  const loading = resultState.key !== requestKey;
  const preview = loading ? null : resultState.preview;
  const error = loading ? '' : resultState.error;

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';

    const generate = async () => {
      try {
        const result = await createPdfRecapReport({
          aoSummary,
          mode,
          selectedAo: mode === 'ao' ? effectiveAo : '',
          paymentFilter,
          records,
          summaryText: includeSummary ? debouncedSummary : '',
          sheetName,
          sourceFileName,
          period,
        });
        if (cancelled) return;
        objectUrl = URL.createObjectURL(result.blob);
        setResultState({
          key: requestKey,
          preview: {
            url: objectUrl,
            fileName: result.fileName,
            pageCount: result.pageCount,
          },
          error: '',
        });
      } catch (err) {
        if (!cancelled) {
          setResultState({
            key: requestKey,
            preview: null,
            error: err?.message || 'Gagal membuat file PDF.',
          });
        }
      }
    };

    generate();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    requestKey,
    mode,
    effectiveAo,
    paymentFilter,
    includeSummary,
    debouncedSummary,
    records,
    aoSummary,
    sheetName,
    sourceFileName,
    period,
  ]);

  const handleDownload = () => {
    if (!preview) return;
    const link = document.createElement('a');
    link.href = preview.url;
    link.download = preview.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCopySummary = async () => {
    const text = summaryText || '';
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard tidak tersedia');
      await navigator.clipboard.writeText(text);
    } catch {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.focus();
      helper.select();
      try {
        document.execCommand('copy');
      } catch {
        // Abaikan bila browser menolak penyalinan otomatis.
      }
      helper.remove();
    }
    setCopyStatus('Tersalin');
    clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyStatus(''), 2000);
  };

  const handleRegenerateSummary = () => {
    setManualSummary({ base: null, text: '' });
    setDebouncedSummary(baseSummary);
    setCopyStatus('');
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 p-3 sm:p-5 flex items-center justify-center"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-pdf-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-6xl h-[88vh] max-h-[880px] bg-white border border-slate-300 rounded-sm shadow-lg flex flex-col overflow-hidden dark:bg-slate-900 dark:border-slate-700"
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 dark:border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-sm bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="export-pdf-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Export PDF
              </h3>
              <p className="text-xs text-slate-600 truncate dark:text-slate-400">
                Rekap Insentif Bulanan per AO
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup export PDF"
            className="p-2 rounded-sm text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer dark:text-slate-300 dark:hover:text-white dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-end justify-between gap-3 shrink-0 dark:border-slate-700 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-1.5 dark:text-slate-400">Jenis laporan</p>
              <div
                role="radiogroup"
                aria-label="Jenis laporan PDF"
                className="inline-flex items-center gap-0.5 p-0.5 bg-white border border-slate-300 rounded-sm dark:bg-slate-900 dark:border-slate-700"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'all'}
                  onClick={() => setMode('all')}
                  className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition cursor-pointer ${
                    mode === 'all'
                      ? 'bg-slate-900 text-white dark:bg-slate-700'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  Semua AO
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'ao'}
                  onClick={() => setMode('ao')}
                  disabled={aoOptions.length === 0}
                  className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    mode === 'ao'
                      ? 'bg-slate-900 text-white dark:bg-slate-700'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  Per AO
                </button>
              </div>
            </div>

            {mode === 'ao' && (
              <>
                <div className="min-w-[200px]">
                  <label
                    htmlFor="export-pdf-ao"
                    className="block text-xs font-semibold text-slate-600 mb-1.5 dark:text-slate-400"
                  >
                    Account Officer / PJ
                  </label>
                  <select
                    id="export-pdf-ao"
                    value={effectiveAo}
                    onChange={(event) => setSelectedAo(event.target.value)}
                    disabled={aoOptions.length === 0}
                    className="w-full h-[34px] px-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700"
                  >
                    {aoOptions.map((ao) => (
                      <option key={ao} value={ao}>
                        {ao}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-[190px]">
                  <label
                    htmlFor="export-pdf-payment-filter"
                    className="block text-xs font-semibold text-slate-600 mb-1.5 dark:text-slate-400"
                  >
                    Filter Rekening
                  </label>
                  <select
                    id="export-pdf-payment-filter"
                    value={paymentFilter}
                    onChange={(event) => setPaymentFilter(event.target.value)}
                    className="w-full h-[34px] px-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700"
                  >
                    <option value="all">Semua Rekening</option>
                    <option value="paid">Sudah Bayar (Realisasi &gt; 0)</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 dark:text-slate-400">
            <span>
              Sheet: <strong className="text-slate-900 dark:text-slate-100">{sheetName || '-'}</strong>
            </span>
            {period && (
              <span>
                Periode: <strong className="text-slate-900 dark:text-slate-100">{period}</strong>
              </span>
            )}
          </div>
        </div>

        {showSummary && (
          <div className="px-4 py-3 border-b border-slate-200 bg-white shrink-0 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Ringkasan KPI
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dihitung otomatis dari data yang akan diekspor; dapat diedit sebelum disalin.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(event) => setIncludeSummary(event.target.checked)}
                    className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                  />
                  Sertakan di PDF
                </label>
                <button
                  type="button"
                  onClick={handleRegenerateSummary}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-600"
                >
                  <RefreshCw className="w-3 h-3" />
                  Hitung Ulang
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {copyStatus === 'Tersalin' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copyStatus || 'Salin'}
                </button>
              </div>
            </div>
            <textarea
              aria-label="Ringkasan KPI"
              value={summaryText}
              onChange={(event) => {
                setManualSummary({
                  base: baseSummary,
                  text: event.target.value,
                });
                setCopyStatus('');
              }}
              rows={8}
              className="w-full max-h-[30vh] overflow-y-auto px-2.5 py-2 text-xs leading-relaxed text-slate-900 bg-slate-50 border border-slate-300 rounded-sm resize-y focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 dark:bg-slate-950/60 dark:text-slate-100 dark:border-slate-700"
            />
          </div>
        )}

        <div className="flex-1 min-h-0 bg-slate-200/70 relative dark:bg-slate-950">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-600 dark:text-slate-300">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-700 dark:text-emerald-400" />
              <span className="text-xs font-semibold">Menyiapkan preview PDF...</span>
            </div>
          )}

          {!loading && error && (
            <div className="absolute inset-0 flex items-center justify-center p-4">
              <div className="max-w-md w-full bg-white border border-rose-300 rounded-sm p-4 text-center dark:bg-slate-900 dark:border-rose-800">
                <AlertTriangle className="w-6 h-6 text-rose-700 mx-auto dark:text-rose-400" />
                <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Preview PDF gagal dibuat
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryKey((value) => value + 1)}
                  className="mt-3 px-3 py-1.5 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  Coba Lagi
                </button>
              </div>
            </div>
          )}

          {!loading && !error && preview && (
            <iframe
              src={preview.url}
              title={`Preview ${preview.fileName}`}
              className="w-full h-full border-0 bg-white"
            />
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-3 flex-wrap shrink-0 dark:border-slate-700 dark:bg-slate-900">
          <div className="min-w-0 text-xs text-slate-600 dark:text-slate-400">
            {preview ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="truncate max-w-full sm:max-w-[430px]">
                  {preview.fileName}
                </span>
                {preview.pageCount > 0 && (
                  <span className="shrink-0">({preview.pageCount} hal.)</span>
                )}
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:text-emerald-700 shrink-0 dark:text-emerald-400 dark:hover:text-emerald-300"
                >
                  Buka di tab baru
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ) : loading ? (
              <span>Menyusun laporan...</span>
            ) : (
              <span>Preview belum tersedia.</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => setShowSummary((value) => !value)}
              aria-expanded={showSummary}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold border transition cursor-pointer ${
                showSummary
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800 dark:hover:bg-emerald-950'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600 dark:hover:bg-slate-700'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {showSummary ? 'Tutup Ringkasan' : 'Ringkasan'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-sm bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-600"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!preview || loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ExportPdfModal(props) {
  if (!props.open) return null;
  return <ExportPdfDialog {...props} />;
}
