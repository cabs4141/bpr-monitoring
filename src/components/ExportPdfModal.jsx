import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import { createPdfRecapReport } from '../utils/pdfReport';

function ExportPdfDialog({
  onClose,
  aoSummary,
  sheetName,
  sourceFileName,
  period,
}) {
  const [mode, setMode] = useState('all');
  const [selectedAo, setSelectedAo] = useState('');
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

  const requestKey = useMemo(
    () =>
      JSON.stringify({
        mode,
        effectiveAo,
        retryKey,
        sheetName,
        sourceFileName,
        period,
        aoSummary,
      }),
    [
      mode,
      effectiveAo,
      retryKey,
      sheetName,
      sourceFileName,
      period,
      aoSummary,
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
        className="w-full max-w-6xl h-[88vh] max-h-[880px] bg-white border border-slate-300 rounded-sm shadow-lg flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-sm bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="export-pdf-title" className="text-sm font-semibold text-slate-900">
                Export PDF
              </h3>
              <p className="text-xs text-slate-600 truncate">
                Rekap Insentif Bulanan per AO
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup export PDF"
            className="p-2 rounded-sm text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-end justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-1.5">Jenis laporan</p>
              <div
                role="radiogroup"
                aria-label="Jenis laporan PDF"
                className="inline-flex items-center gap-0.5 p-0.5 bg-white border border-slate-300 rounded-sm"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === 'all'}
                  onClick={() => setMode('all')}
                  className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition cursor-pointer ${
                    mode === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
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
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Per AO
                </button>
              </div>
            </div>

            {mode === 'ao' && (
              <div className="min-w-[200px]">
                <label
                  htmlFor="export-pdf-ao"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Account Officer / PJ
                </label>
                <select
                  id="export-pdf-ao"
                  value={effectiveAo}
                  onChange={(event) => setSelectedAo(event.target.value)}
                  disabled={aoOptions.length === 0}
                  className="w-full h-[34px] px-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30"
                >
                  {aoOptions.map((ao) => (
                    <option key={ao} value={ao}>
                      {ao}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Sheet: <strong className="text-slate-900">{sheetName || '-'}</strong>
            </span>
            {period && (
              <span>
                Periode: <strong className="text-slate-900">{period}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-slate-200/70 relative">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              <span className="text-xs font-semibold">Menyiapkan preview PDF...</span>
            </div>
          )}

          {!loading && error && (
            <div className="absolute inset-0 flex items-center justify-center p-4">
              <div className="max-w-md w-full bg-white border border-rose-300 rounded-sm p-4 text-center">
                <AlertTriangle className="w-6 h-6 text-rose-700 mx-auto" />
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  Preview PDF gagal dibuat
                </p>
                <p className="mt-1 text-xs text-slate-600">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryKey((value) => value + 1)}
                  className="mt-3 px-3 py-1.5 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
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

        <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="min-w-0 text-xs text-slate-600">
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
                  className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:text-emerald-700 shrink-0"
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
              onClick={onClose}
              className="px-3 py-1.5 rounded-sm bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition cursor-pointer"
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
