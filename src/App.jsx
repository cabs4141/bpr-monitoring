import { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  AlertCircle,
  Clock,
  TrendingUp,
  Users,
  CalendarClock,
  Search,
  Download,
  CheckCircle2,
  Wallet,
  Building2,
  X,
  RotateCcw,
  BarChart3,
} from 'lucide-react';
import {
  parseBprExcel,
  calculateIncentiveRow,
  analyzeDueDate,
  KOL_META,
  INCENTIVE_RATES,
} from './utils/excelParser';
import { formatRp, formatCompactRp, formatPercentId } from './utils/formatters';
import CurrencyInput from './components/CurrencyInput';

function DueStatusBadge({ due }) {
  if (!due) return null;

  if (due.status === 'overdue') {
    return (
      <span className="inline-flex items-center gap-1 mt-1 text-xs font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-300 tabular-nums">
        <AlertCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
        <span>Lewat Jatuh Tempo ({due.label})</span>
      </span>
    );
  }

  if (due.status === 'upcoming') {
    return (
      <span className="inline-flex items-center gap-1 mt-1 text-xs font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 tabular-nums">
        <Clock className="w-3.5 h-3.5 text-amber-800 shrink-0" />
        <span>Mendekati ({due.label})</span>
      </span>
    );
  }

  if (due.daysDiff !== null) {
    return (
      <span className="inline-flex items-center gap-1 mt-1 text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>Aman ({due.label})</span>
      </span>
    );
  }

  return null;
}

function RealisasiInputCell({
  ariaLabel,
  value,
  onChange,
  hintLabel,
  targetAmount = 0,
  fillTitle,
  feeAmount = 0,
  widthClass = 'w-44',
}) {
  const roundedTarget = Math.round(targetAmount);
  const showFill = roundedTarget > 0 && Math.round(value) !== roundedTarget;

  return (
    <td className="px-4 py-3.5">
      <CurrencyInput
        ariaLabel={ariaLabel}
        value={value}
        onChange={onChange}
        wrapperClassName={`${widthClass} ml-auto`}
      />
      <div
        className={`${widthClass} ml-auto flex items-center justify-between gap-1.5 mt-1 text-[11px] text-[#334155]`}
      >
        <span className="truncate">{hintLabel}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {showFill && (
            <button
              type="button"
              onClick={() => onChange(roundedTarget)}
              title={fillTitle}
              className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-emerald-100 text-[#0f172a] hover:text-emerald-900 font-bold border border-slate-300 transition cursor-pointer"
            >
              Isi
            </button>
          )}
          {feeAmount > 0 && (
            <span className="font-semibold text-emerald-700">+{formatRp(feeAmount)}</span>
          )}
        </div>
      </div>
    </td>
  );
}

export default function App() {
  const [workbookData, setWorkbookData] = useState(null);
  const [activeSheet, setActiveSheet] = useState('');
  const [activeTab, setActiveTab] = useState('monitoring');
  const [kolFilter, setKolFilter] = useState('ALL');
  const [dueFilter, setDueFilter] = useState('ALL');
  const [aoFilter, setAoFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (!selectedRowId) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedRowId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedRowId]);

  const processFile = async (file) => {
    if (!file) return;
    setUploadError('');
    try {
      const parsed = await parseBprExcel(file);
      setWorkbookData(parsed);
      setActiveSheet(parsed.sheetNames[0] || '');
      setKolFilter('ALL');
      setDueFilter('ALL');
      setAoFilter('ALL');
      setSearchQuery('');
      setSelectedRowId(null);
    } catch (err) {
      setUploadError(
        err?.message || 'Gagal membaca file Excel. Pastikan format file (.xlsx/.xls/.csv) valid.'
      );
    }
  };

  const handleFileUpload = async (e) => {
    await processFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const currentRecords = useMemo(() => {
    if (!workbookData || !activeSheet) return [];
    return workbookData.sheetsData[activeSheet]?.records || [];
  }, [workbookData, activeSheet]);

  const selectedRow = useMemo(
    () => (selectedRowId ? currentRecords.find((r) => r.id === selectedRowId) || null : null),
    [currentRecords, selectedRowId]
  );

  const aoOptions = useMemo(() => {
    const set = new Set(currentRecords.map((r) => r.ao).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [currentRecords]);

  const updateRecordFields = (id, patch) => {
    setWorkbookData((prev) => {
      if (!prev || !activeSheet || !prev.sheetsData[activeSheet]) return prev;
      const updatedRecords = prev.sheetsData[activeSheet].records.map((item) =>
        item.id === id ? calculateIncentiveRow({ ...item, ...patch }) : item
      );
      return {
        ...prev,
        sheetsData: {
          ...prev.sheetsData,
          [activeSheet]: {
            ...prev.sheetsData[activeSheet],
            records: updatedRecords,
          },
        },
      };
    });
  };

  const handleRealisasiChange = (id, field, rawValue) => {
    const numVal =
      typeof rawValue === 'number'
        ? Math.max(0, Math.round(rawValue) || 0)
        : Math.max(0, Number(String(rawValue).replace(/[^\d]/g, '')) || 0);
    updateRecordFields(id, { [field]: numVal });
  };

  const handleResetRealisasiRow = (id) => {
    updateRecordFields(id, { angsuranPokok: 0, angsuranBunga: 0, denda: 0 });
  };

  const summary = useMemo(() => {
    const totalPlafond = currentRecords.reduce((s, r) => s + r.plafond, 0);
    const totalBakiDebet = currentRecords.reduce((s, r) => s + r.bakiDebet, 0);
    const totalTPokok = currentRecords.reduce((s, r) => s + r.tPokok, 0);
    const totalTBunga = currentRecords.reduce((s, r) => s + r.tBunga, 0);
    const totalTunggakan = totalTPokok + totalTBunga;

    const nplBakiDebet = currentRecords
      .filter((r) => ['KL', 'D', 'M'].includes(r.kol))
      .reduce((s, r) => s + r.bakiDebet, 0);
    const nplRatio = totalBakiDebet > 0 ? (nplBakiDebet / totalBakiDebet) * 100 : 0;

    const totalPlanInsentif = currentRecords.reduce((s, r) => s + r.planTotal, 0);
    const totalRealPenerimaan = currentRecords.reduce((s, r) => s + r.penerimaan, 0);
    const totalRealAngsuran = currentRecords.reduce(
      (s, r) => s + r.angsuranPokok + r.angsuranBunga + r.denda,
      0
    );

    const byKol = ['L', 'DPK', 'KL', 'D', 'M'].map((k) => {
      const items = currentRecords.filter((r) => r.kol === k);
      const baki = items.reduce((s, r) => s + r.bakiDebet, 0);
      const tunggakan = items.reduce((s, r) => s + r.tPokok + r.tBunga, 0);
      return {
        kol: k,
        count: items.length,
        baki,
        tunggakan,
        pct: totalBakiDebet > 0 ? (baki / totalBakiDebet) * 100 : 0,
      };
    });

    const overdueCount = currentRecords.filter(
      (r) => analyzeDueDate(r.tglJatuhTempo).status === 'overdue'
    ).length;
    const upcomingCount = currentRecords.filter(
      (r) => analyzeDueDate(r.tglJatuhTempo).status === 'upcoming'
    ).length;

    return {
      totalPlafond,
      totalBakiDebet,
      totalTPokok,
      totalTBunga,
      totalTunggakan,
      nplBakiDebet,
      nplRatio,
      totalPlanInsentif,
      totalRealPenerimaan,
      totalRealAngsuran,
      byKol,
      overdueCount,
      upcomingCount,
    };
  }, [currentRecords]);

  const filteredRecords = useMemo(() => {
    return currentRecords.filter((r) => {
      if (kolFilter !== 'ALL' && r.kol !== kolFilter) return false;
      if (aoFilter !== 'ALL' && r.ao !== aoFilter) return false;

      const due = analyzeDueDate(r.tglJatuhTempo);
      if (dueFilter === 'OVERDUE' && due.status !== 'overdue') return false;
      if (dueFilter === 'UPCOMING' && due.status !== 'upcoming') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          r.namaNasabah.toLowerCase().includes(q) ||
          r.noRekening.toLowerCase().includes(q) ||
          r.ao.toLowerCase().includes(q) ||
          r.alamat.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [currentRecords, kolFilter, aoFilter, dueFilter, searchQuery]);

  const filteredTotals = useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => {
        acc.bakiDebet += r.bakiDebet;
        acc.tPokok += r.tPokok;
        acc.tBunga += r.tBunga;
        acc.planTotal += r.planTotal;
        acc.angsuranPokok += r.angsuranPokok;
        acc.angsuranBunga += r.angsuranBunga;
        acc.denda += r.denda;
        acc.penerimaan += r.penerimaan;
        return acc;
      },
      {
        bakiDebet: 0,
        tPokok: 0,
        tBunga: 0,
        planTotal: 0,
        angsuranPokok: 0,
        angsuranBunga: 0,
        denda: 0,
        penerimaan: 0,
      }
    );
  }, [filteredRecords]);

  const aoSummary = useMemo(() => {
    const map = {};
    currentRecords.forEach((r) => {
      if (!map[r.ao]) {
        map[r.ao] = {
          ao: r.ao,
          nasabahCount: 0,
          bakiDebet: 0,
          tunggakan: 0,
          planFee: 0,
          realAngsuran: 0,
          penerimaanFee: 0,
        };
      }
      map[r.ao].nasabahCount += 1;
      map[r.ao].bakiDebet += r.bakiDebet;
      map[r.ao].tunggakan += r.tPokok + r.tBunga;
      map[r.ao].planFee += r.planTotal;
      map[r.ao].realAngsuran += r.angsuranPokok + r.angsuranBunga + r.denda;
      map[r.ao].penerimaanFee += r.penerimaan;
    });
    return Object.values(map).sort(
      (a, b) => b.penerimaanFee - a.penerimaanFee || b.tunggakan - a.tunggakan
    );
  }, [currentRecords]);

  const aoTotals = useMemo(() => {
    return aoSummary.reduce(
      (acc, ao) => {
        acc.nasabahCount += ao.nasabahCount;
        acc.bakiDebet += ao.bakiDebet;
        acc.tunggakan += ao.tunggakan;
        acc.planFee += ao.planFee;
        acc.realAngsuran += ao.realAngsuran;
        acc.penerimaanFee += ao.penerimaanFee;
        return acc;
      },
      {
        nasabahCount: 0,
        bakiDebet: 0,
        tunggakan: 0,
        planFee: 0,
        realAngsuran: 0,
        penerimaanFee: 0,
      }
    );
  }, [aoSummary]);

  const maxAoFee = useMemo(
    () => Math.max(1, ...aoSummary.map((a) => Math.max(a.penerimaanFee, a.planFee))),
    [aoSummary]
  );

  const hasActiveFilters =
    kolFilter !== 'ALL' || dueFilter !== 'ALL' || aoFilter !== 'ALL' || searchQuery.trim() !== '';

  const resetFilters = () => {
    setKolFilter('ALL');
    setDueFilter('ALL');
    setAoFilter('ALL');
    setSearchQuery('');
  };

  const handleExportExcel = () => {
    const exportRows = currentRecords.map((r, i) => ({
      No: i + 1,
      'No Rekening': r.noRekening,
      'Nama Nasabah': r.namaNasabah,
      KOL: r.kol,
      'Jatuh Tempo': r.tglJatuhTempo,
      Plafond: r.plafond,
      'Baki Debet': r.bakiDebet,
      'Tunggakan Pokok': r.tPokok,
      'Tunggakan Bunga': r.tBunga,
      'Rencana Fee Total': Math.round(r.planTotal),
      'Realisasi Pokok': r.angsuranPokok,
      'Realisasi Bunga': r.angsuranBunga,
      'Realisasi Denda': r.denda,
      'Penerimaan Fee Insentif': Math.round(r.penerimaan),
      'Account Officer': r.ao,
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Monitoring_Insentif');
    XLSX.writeFile(wb, `Monitoring_Kredit_Insentif_${activeSheet.trim()}.xlsx`);
  };

  return (
    <div className="w-full min-h-screen bg-[#f1f5f9] text-[#0f172a]">
      {/* Top Bar */}
      <header className="w-full bg-slate-900 text-white sticky top-0 z-30 border-b border-slate-800 shadow-md">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center font-bold shrink-0 shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm sm:text-base text-white truncate">
                  Dashboard Monitoring Kredit &amp; Insentif
                </span>
                <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950 text-emerald-300 border border-emerald-700 shrink-0">
                  Executive Monitor
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate">
                {workbookData
                  ? `${workbookData.sheetsData[activeSheet]?.metaInstitution} • ${workbookData.fileName}`
                  : 'Pantauan Nominatif Kredit, Jatuh Tempo & Insentif AO'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {workbookData && (
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-white text-xs sm:text-sm font-semibold border border-slate-600 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span className="hidden sm:inline">Export Excel</span>
              </button>
            )}
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-slate-950 text-xs sm:text-sm font-bold cursor-pointer shadow transition focus-within:ring-2 focus-within:ring-emerald-300">
              <Upload className="w-4 h-4 text-slate-950" />
              <span>{workbookData ? 'Upload Baru' : 'Upload Excel'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-6 lg:px-8 py-6">
        {uploadError && (
          <div className="w-full mb-5 rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-sm text-rose-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
              <span className="font-medium">{uploadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadError('')}
              className="p-1 rounded-md bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer"
              aria-label="Tutup pesan error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!workbookData ? (
          /* Upload Dropzone Full Width */
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full bg-white text-[#0f172a] rounded-2xl border-2 border-dashed p-8 sm:p-12 lg:p-16 text-center transition ${
              isDragging
                ? 'border-emerald-600 bg-emerald-50'
                : 'border-slate-300 shadow-sm'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center justify-center mx-auto mb-5">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0f172a]">
              Monitoring Kredit &amp; Kalkulator Insentif Pegawai
            </h1>
            <p className="text-sm text-[#334155] mt-2 max-w-2xl mx-auto leading-relaxed">
              Tarik dan lepas file Excel nominatif kredit (seperti <strong>TEST.xlsx</strong>) ke sini.
              Sistem otomatis memetakan kolektibilitas, rasio NPL, status jatuh tempo, dan tarif
              insentif per AO.
            </p>
            <div className="mt-7 flex items-center justify-center">
              <label className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-sm font-semibold cursor-pointer shadow transition">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>Pilih File Excel (.xlsx / .xls / .csv)</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div className="mt-10 pt-6 border-t border-slate-200 w-full grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-left sm:text-center">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-bold text-[#0f172a] text-sm">Otomatis NPL</p>
                <p className="text-[#334155] mt-1">Hitung rasio KL + D + M secara instan</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-bold text-[#0f172a] text-sm">Alert Jatuh Tempo</p>
                <p className="text-[#334155] mt-1">Pantau rekening Overdue &amp; ≤ 30 Hari</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-bold text-[#0f172a] text-sm">Fee Insentif AO</p>
                <p className="text-[#334155] mt-1">Kalkulasi realisasi sesuai tarif KOL</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full space-y-6">
            {/* Document Banner & Sheet Switcher */}
            <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0f172a] flex items-center justify-center border border-slate-200 shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-[#0f172a]">
                      {workbookData.sheetsData[activeSheet]?.metaTitle}
                    </h2>
                    {workbookData.sheetsData[activeSheet]?.metaPeriod && (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-[#334155] border border-slate-300">
                        {workbookData.sheetsData[activeSheet]?.metaPeriod}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#334155] mt-0.5 tabular-nums">
                    Menampilkan <strong className="text-[#0f172a]">{currentRecords.length}</strong>{' '}
                    rekening nasabah aktif pada sheet terpilih
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200 overflow-x-auto max-w-full">
                {workbookData.sheetNames.map((name) => {
                  const count = workbookData.sheetsData[name]?.records.length || 0;
                  const active = activeSheet === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setActiveSheet(name);
                        setSelectedRowId(null);
                        resetFilters();
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'bg-white/70 text-[#334155] hover:bg-white hover:text-[#0f172a] border border-slate-200/80'
                      }`}
                    >
                      {name.trim()}{' '}
                      <span className={active ? 'text-emerald-300 ml-1' : 'text-[#334155] ml-1'}>
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Executive KPI Cards */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
              {/* Baki Debet */}
              <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Total Baki Debet
                  </span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-[#0f172a] border border-slate-200">
                    {currentRecords.length} Rek
                  </span>
                </div>
                <p className="text-2xl font-extrabold text-[#0f172a] mt-2">
                  {formatCompactRp(summary.totalBakiDebet)}
                </p>
                <p
                  className="text-xs text-[#334155] mt-1 truncate"
                  title={formatRp(summary.totalBakiDebet)}
                >
                  Penuh: {formatRp(summary.totalBakiDebet)}
                </p>
                <p className="text-xs text-[#334155] mt-2.5 pt-2.5 border-t border-slate-200">
                  Plafond: <strong className="text-[#0f172a]">{formatCompactRp(summary.totalPlafond)}</strong>
                </p>
              </div>

              {/* NPL Ratio */}
              <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Rasio NPL (KL+D+M)
                  </span>
                  <AlertTriangle
                    className={`w-4 h-4 ${
                      summary.nplRatio > 5 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  />
                </div>
                <p
                  className={`text-2xl font-extrabold mt-2 ${
                    summary.nplRatio > 5 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {formatPercentId(summary.nplRatio, 2)}
                </p>
                <p className="text-xs text-[#334155] mt-1">
                  Baki Bermasalah:{' '}
                  <strong className="text-[#0f172a]">{formatCompactRp(summary.nplBakiDebet)}</strong>
                </p>
                <p className="text-xs text-[#334155] mt-2.5 pt-2.5 border-t border-slate-200">
                  Ambang batas sehat BI/OJK: ≤ 5,00%
                </p>
              </div>

              {/* Tunggakan & Jatuh Tempo */}
              <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Total Tunggakan
                  </span>
                  <CalendarClock className="w-4 h-4 text-amber-700" />
                </div>
                <p className="text-2xl font-extrabold text-[#0f172a] mt-2">
                  {formatCompactRp(summary.totalTunggakan)}
                </p>
                <p className="text-xs text-[#334155] mt-1">
                  Pokok {formatCompactRp(summary.totalTPokok)} • Bunga{' '}
                  {formatCompactRp(summary.totalTBunga)}
                </p>
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('monitoring');
                      setDueFilter(dueFilter === 'OVERDUE' ? 'ALL' : 'OVERDUE');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold transition cursor-pointer ${
                      dueFilter === 'OVERDUE'
                        ? 'bg-rose-700 text-white border-rose-800'
                        : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    <AlertCircle className="w-3 h-3" />
                    {summary.overdueCount} lewat jatuh tempo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('monitoring');
                      setDueFilter(dueFilter === 'UPCOMING' ? 'ALL' : 'UPCOMING');
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold transition cursor-pointer ${
                      dueFilter === 'UPCOMING'
                        ? 'bg-amber-600 text-white border-amber-700'
                        : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {summary.upcomingCount} ≤ 30 hr
                  </button>
                </div>
              </div>

              {/* Insentif AO */}
              <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Penerimaan Fee AO
                  </span>
                  <Wallet className="w-4 h-4 text-emerald-700" />
                </div>
                <p className="text-2xl font-extrabold text-emerald-700 mt-2">
                  {formatCompactRp(summary.totalRealPenerimaan)}
                </p>
                <p className="text-xs text-[#334155] mt-1">
                  Realisasi Tagih:{' '}
                  <strong className="text-[#0f172a]">
                    {formatCompactRp(summary.totalRealAngsuran)}
                  </strong>
                </p>
                <p className="text-xs text-[#334155] mt-2.5 pt-2.5 border-t border-slate-200">
                  Potensi Rencana:{' '}
                  <strong className="text-[#0f172a]">
                    {formatCompactRp(summary.totalPlanInsentif)}
                  </strong>
                </p>
              </div>
            </div>

            {/* Kolektibilitas Visual Breakdown */}
            <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-[#0f172a]">
                    Komposisi Portofolio per Kolektibilitas (KOL)
                  </h3>
                  <p className="text-xs text-[#334155] mt-0.5">
                    Klik salah satu kategori untuk memfilter daftar rekening di bawah
                  </p>
                </div>
                {kolFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setKolFilter('ALL')}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f172a] bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg border border-slate-300 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Reset KOL ({kolFilter})
                  </button>
                )}
              </div>

              {/* Stacked Bar */}
              <div className="w-full h-3.5 bg-slate-200 rounded-full overflow-hidden flex gap-0.5 mb-5">
                {summary.byKol.map((item) =>
                  item.pct > 0 ? (
                    <button
                      key={item.kol}
                      type="button"
                      onClick={() => setKolFilter(kolFilter === item.kol ? 'ALL' : item.kol)}
                      style={{ width: `${item.pct}%`, backgroundColor: KOL_META[item.kol].hex }}
                      className="h-full transition-all hover:opacity-85 cursor-pointer"
                      title={`${KOL_META[item.kol].name}: ${formatPercentId(item.pct, 1)} (${formatRp(item.baki)})`}
                    />
                  ) : null
                )}
              </div>

              {/* 5 KOL Cards */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 tabular-nums">
                {summary.byKol.map((item) => {
                  const meta = KOL_META[item.kol];
                  const selected = kolFilter === item.kol;
                  return (
                    <button
                      key={item.kol}
                      type="button"
                      onClick={() => setKolFilter(selected ? 'ALL' : item.kol)}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        selected
                          ? 'border-slate-900 bg-slate-100 text-[#0f172a] ring-2 ring-slate-900/20'
                          : 'border-slate-200 bg-white text-[#0f172a] hover:border-slate-400 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md border ${meta.badge}`}
                        >
                          {item.kol}
                        </span>
                        <span className="text-xs font-bold text-[#334155]">{item.count} rek</span>
                      </div>
                      <p className="text-sm font-extrabold text-[#0f172a] mt-2.5">
                        {formatCompactRp(item.baki)}
                      </p>
                      <div className="flex items-center justify-between text-xs text-[#334155] mt-1">
                        <span>{formatPercentId(item.pct, 1)} baki</span>
                        <span>Tgk: {formatCompactRp(item.tunggakan)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Workspace Tabs & Toolbar */}
            <div className="w-full bg-white text-[#0f172a] rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white">
                {/* Tabs */}
                <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200 w-fit max-w-full overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setActiveTab('monitoring')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                      activeTab === 'monitoring'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-transparent text-[#334155] hover:bg-white hover:text-[#0f172a]'
                    }`}
                  >
                    Monitoring Kredit &amp; Jatuh Tempo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('insentif')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer ${
                      activeTab === 'insentif'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-transparent text-[#334155] hover:bg-white hover:text-[#0f172a]'
                    }`}
                  >
                    Kalkulator Insentif
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ao')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer tabular-nums ${
                      activeTab === 'ao'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-transparent text-[#334155] hover:bg-white hover:text-[#0f172a]'
                    }`}
                  >
                    Rekap AO ({aoSummary.length})
                  </button>
                </div>

                {/* Search & Filters */}
                {activeTab !== 'ao' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-semibold text-[#334155] tabular-nums mr-1">
                      {filteredRecords.length} / {currentRecords.length} rek
                    </span>

                    <select
                      aria-label="Filter Account Officer"
                      value={aoFilter}
                      onChange={(e) => setAoFilter(e.target.value)}
                      className="text-xs font-bold border border-slate-300 rounded-xl px-3 py-2 bg-white text-[#0f172a] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 cursor-pointer"
                    >
                      {aoOptions.map((ao) => (
                        <option key={ao} value={ao} className="bg-white text-[#0f172a]">
                          {ao === 'ALL' ? 'Semua AO / PJ' : ao}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter Status Jatuh Tempo"
                      value={dueFilter}
                      onChange={(e) => setDueFilter(e.target.value)}
                      className="text-xs font-bold border border-slate-300 rounded-xl px-3 py-2 bg-white text-[#0f172a] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 cursor-pointer"
                    >
                      <option value="ALL" className="bg-white text-[#0f172a]">
                        Semua Jatuh Tempo
                      </option>
                      <option value="OVERDUE" className="bg-white text-[#0f172a]">
                        Lewat Jatuh Tempo
                      </option>
                      <option value="UPCOMING" className="bg-white text-[#0f172a]">
                        Jatuh Tempo ≤ 30 Hari
                      </option>
                    </select>

                    <div className="relative flex-1 sm:flex-initial min-w-[200px]">
                      <Search className="w-4 h-4 text-[#334155] absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Cari nasabah, rek, AO..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-8 py-1.5 text-sm border border-slate-300 rounded-xl w-full sm:w-64 bg-white text-[#0f172a] placeholder:text-slate-500 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Hapus pencarian"
                          className="absolute right-2 top-2 p-0.5 rounded-md text-[#334155] hover:text-[#0f172a] hover:bg-slate-100 bg-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        title="Reset semua filter"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reset
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* TAB 1: MONITORING */}
              {activeTab === 'monitoring' && (
                <div className="w-full overflow-x-auto bg-white">
                  <table className="w-full text-sm text-left tabular-nums border-collapse">
                    <thead className="bg-slate-100 text-[#0f172a] text-xs uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3.5 font-bold">Nasabah / Rekening</th>
                        <th className="px-4 py-3.5 font-bold">KOL</th>
                        <th className="px-4 py-3.5 font-bold">Jatuh Tempo</th>
                        <th className="px-4 py-3.5 font-bold text-right">Baki Debet</th>
                        <th className="px-4 py-3.5 font-bold text-right">Tunggakan Pokok</th>
                        <th className="px-4 py-3.5 font-bold text-right">Tunggakan Bunga</th>
                        <th className="px-4 py-3.5 font-bold text-center">FTP/FTB</th>
                        <th className="px-5 py-3.5 font-bold">Account Officer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white text-[#0f172a]">
                      {filteredRecords.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-6 py-12 text-center text-[#334155] text-sm bg-white"
                          >
                            Tidak ada data rekening yang cocok dengan filter saat ini.
                          </td>
                        </tr>
                      ) : (
                        filteredRecords.map((r) => {
                          const due = analyzeDueDate(r.tglJatuhTempo);
                          const meta = KOL_META[r.kol] || KOL_META.L;
                          return (
                            <tr
                              key={r.id}
                              onClick={() => setSelectedRowId(r.id)}
                              className="bg-white hover:bg-emerald-50/60 transition cursor-pointer"
                            >
                              <td className="px-5 py-3.5">
                                <div className="font-bold text-[#0f172a]">{r.namaNasabah}</div>
                                <div className="text-xs text-[#334155] truncate max-w-md xl:max-w-xl">
                                  {r.noRekening} • {r.alamat}
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-block text-xs font-bold px-2.5 py-1 rounded-md border ${meta.badge}`}
                                >
                                  {r.kol}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="font-semibold text-[#0f172a]">{r.tglJatuhTempo}</div>
                                <DueStatusBadge due={due} />
                              </td>
                              <td className="px-4 py-3.5 text-right font-bold text-[#0f172a]">
                                {formatRp(r.bakiDebet)}
                              </td>
                              <td className="px-4 py-3.5 text-right font-bold text-rose-700">
                                {formatRp(r.tPokok)}
                              </td>
                              <td className="px-4 py-3.5 text-right font-bold text-amber-800">
                                {formatRp(r.tBunga)}
                              </td>
                              <td className="px-4 py-3.5 text-center text-xs font-bold text-[#334155]">
                                {r.ftp}x / {r.ftb}x
                              </td>
                              <td className="px-5 py-3.5 text-xs font-bold text-[#0f172a]">
                                {r.ao}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {filteredRecords.length > 0 && (
                      <tfoot className="bg-slate-50 text-[#0f172a] border-t-2 border-slate-200 font-bold tabular-nums">
                        <tr>
                          <td colSpan={3} className="px-5 py-3 text-xs uppercase tracking-wider text-[#334155]">
                            Total ({filteredRecords.length} Rekening)
                          </td>
                          <td className="px-4 py-3 text-right text-[#0f172a]">
                            {formatRp(filteredTotals.bakiDebet)}
                          </td>
                          <td className="px-4 py-3 text-right text-rose-700">
                            {formatRp(filteredTotals.tPokok)}
                          </td>
                          <td className="px-4 py-3 text-right text-amber-800">
                            {formatRp(filteredTotals.tBunga)}
                          </td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}

              {/* TAB 2: KALKULATOR INSENTIF */}
              {activeTab === 'insentif' && (
                <div className="w-full bg-white">
                  <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Isi angka <strong>Realisasi Pokok, Bunga, atau Denda</strong> — Fee Insentif
                        per nasabah dan rekap AO otomatis terhitung.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 tabular-nums">
                      <span className="text-emerald-900">
                        Total Realisasi:{' '}
                        <strong className="text-emerald-950">
                          {formatRp(
                            filteredTotals.angsuranPokok +
                              filteredTotals.angsuranBunga +
                              filteredTotals.denda
                          )}
                        </strong>
                      </span>
                      <span className="font-bold text-emerald-900 bg-white/80 px-2.5 py-1 rounded-lg border border-emerald-200">
                        Total Fee Ditampilkan: {formatRp(filteredTotals.penerimaan)}
                      </span>
                    </div>
                  </div>

                  {/* Referensi Tarif Insentif per KOL */}
                  <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-[11px] text-[#334155] tabular-nums">
                    <span className="font-bold uppercase tracking-wider text-[#0f172a] mr-1">
                      Tarif Realisasi:
                    </span>
                    {['M', 'D', 'KL', 'DPK', 'L'].map((k) => {
                      const r = INCENTIVE_RATES[k];
                      const m = KOL_META[k];
                      return (
                        <span
                          key={k}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold ${m.badge}`}
                        >
                          <strong>{k}</strong>: {formatPercentId(r.realPokok * 100, 1)} (Denda{' '}
                          {formatPercentId(r.realDenda * 100, 0)})
                        </span>
                      );
                    })}
                  </div>

                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-sm text-left tabular-nums border-collapse">
                      <thead className="bg-slate-100 text-[#0f172a] text-xs uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3.5 font-bold min-w-[220px]">
                            Nasabah &amp; Tarif KOL
                          </th>
                          <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">
                            Target Fee
                          </th>
                          <th className="px-4 py-3.5 font-bold text-right">Realisasi Pokok</th>
                          <th className="px-4 py-3.5 font-bold text-right">Realisasi Bunga</th>
                          <th className="px-4 py-3.5 font-bold text-right">Denda</th>
                          <th className="px-4 py-3.5 font-bold text-right whitespace-nowrap">
                            Fee Diterima
                          </th>
                          <th className="px-5 py-3.5 font-bold whitespace-nowrap">PJ / AO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white text-[#0f172a]">
                        {filteredRecords.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-6 py-12 text-center text-[#334155] text-sm bg-white"
                            >
                              Tidak ada data rekening yang cocok dengan filter saat ini.
                            </td>
                          </tr>
                        ) : (
                          filteredRecords.map((r) => {
                            const rate = INCENTIVE_RATES[r.kol] || INCENTIVE_RATES.L;
                            const meta = KOL_META[r.kol] || KOL_META.L;
                            const rowRealTotal = r.angsuranPokok + r.angsuranBunga + r.denda;
                            const realisasiFields = [
                              {
                                key: 'angsuranPokok',
                                ariaLabel: `Realisasi Pokok ${r.namaNasabah}`,
                                value: r.angsuranPokok,
                                hintLabel: `Tgk: ${formatRp(r.tPokok)}`,
                                targetAmount: r.tPokok,
                                fillTitle: 'Isi sesuai tunggakan pokok',
                                feeAmount: r.realFeePokok,
                                widthClass: 'w-44',
                              },
                              {
                                key: 'angsuranBunga',
                                ariaLabel: `Realisasi Bunga ${r.namaNasabah}`,
                                value: r.angsuranBunga,
                                hintLabel: `Tgk: ${formatRp(r.tBunga)}`,
                                targetAmount: r.tBunga,
                                fillTitle: 'Isi sesuai tunggakan bunga',
                                feeAmount: r.realFeeBunga,
                                widthClass: 'w-44',
                              },
                              {
                                key: 'denda',
                                ariaLabel: `Realisasi Denda ${r.namaNasabah}`,
                                value: r.denda,
                                hintLabel: `Denda ${formatPercentId(rate.realDenda * 100, 0)}`,
                                targetAmount: 0,
                                feeAmount: r.realFeeDenda,
                                widthClass: 'w-40',
                              },
                            ];
                            return (
                              <tr key={r.id} className="bg-white hover:bg-slate-50 align-top">
                                <td className="px-5 py-3.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-[#0f172a]">{r.namaNasabah}</span>
                                    <span
                                      className={`text-xs font-bold px-2 py-0.5 rounded border ${meta.badge}`}
                                    >
                                      {r.kol} • {formatPercentId(rate.realPokok * 100, 1)}
                                    </span>
                                  </div>
                                  <div className="text-xs text-[#334155] mt-1">
                                    {r.noRekening} • Tgk Total: {formatRp(r.tPokok + r.tBunga)}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <div className="text-[#334155] font-semibold">
                                    {formatRp(r.planTotal)}
                                  </div>
                                  {r.planTotal > 0 && (
                                    <div className="text-[11px] text-slate-500 mt-1">
                                      Tarif {formatPercentId(rate.planPokok * 100, 1)}
                                    </div>
                                  )}
                                </td>
                                {realisasiFields.map((fieldCfg) => (
                                  <RealisasiInputCell
                                    key={fieldCfg.key}
                                    ariaLabel={fieldCfg.ariaLabel}
                                    value={fieldCfg.value}
                                    onChange={(val) =>
                                      handleRealisasiChange(r.id, fieldCfg.key, val)
                                    }
                                    hintLabel={fieldCfg.hintLabel}
                                    targetAmount={fieldCfg.targetAmount}
                                    fillTitle={fieldCfg.fillTitle}
                                    feeAmount={fieldCfg.feeAmount}
                                    widthClass={fieldCfg.widthClass}
                                  />
                                ))}
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <div className="font-extrabold text-emerald-700">
                                    {formatRp(r.penerimaan)}
                                  </div>
                                  {rowRealTotal > 0 && (
                                    <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-[#334155]">
                                      <span>Tagih: {formatRp(rowRealTotal)}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleResetRealisasiRow(r.id)}
                                        title="Reset input baris ini"
                                        className="p-0.5 rounded text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                                        aria-label={`Reset realisasi ${r.namaNasabah}`}
                                      >
                                        <RotateCcw className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-xs font-bold text-[#0f172a] whitespace-nowrap">
                                  {r.ao}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {filteredRecords.length > 0 && (
                        <tfoot className="bg-slate-50 text-[#0f172a] border-t-2 border-slate-200 font-bold tabular-nums">
                          <tr>
                            <td className="px-5 py-3 text-xs uppercase tracking-wider text-[#334155]">
                              Total ({filteredRecords.length} Rekening)
                            </td>
                            <td className="px-4 py-3 text-right text-[#334155]">
                              {formatRp(filteredTotals.planTotal)}
                            </td>
                            <td className="px-4 py-3 text-right text-[#0f172a]">
                              {formatRp(filteredTotals.angsuranPokok)}
                            </td>
                            <td className="px-4 py-3 text-right text-[#0f172a]">
                              {formatRp(filteredTotals.angsuranBunga)}
                            </td>
                            <td className="px-4 py-3 text-right text-[#0f172a]">
                              {formatRp(filteredTotals.denda)}
                            </td>
                            <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                              {formatRp(filteredTotals.penerimaan)}
                            </td>
                            <td />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: REKAP & GRAFIK AO */}
              {activeTab === 'ao' && (
                <div className="w-full p-5 sm:p-6 space-y-6 bg-white text-[#0f172a] tabular-nums">
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-emerald-700" />
                        <h4 className="text-sm font-bold text-[#0f172a]">
                          Perbandingan Penerimaan Fee vs Potensi Target per AO
                        </h4>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Fee Diterima
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#334155]">
                          <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" /> Potensi Rencana
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {aoSummary.length === 0 ? (
                        <p className="text-xs text-[#334155]">Belum ada data AO pada sheet ini.</p>
                      ) : (
                        aoSummary.map((ao) => {
                          const realPct = Math.min(100, (ao.penerimaanFee / maxAoFee) * 100);
                          const planPct = Math.min(100, (ao.planFee / maxAoFee) * 100);
                          return (
                            <div key={ao.ao} className="space-y-1">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAoFilter(ao.ao);
                                    setActiveTab('monitoring');
                                  }}
                                  className="font-bold text-[#0f172a] hover:text-emerald-700 bg-transparent cursor-pointer text-left"
                                >
                                  {ao.ao}{' '}
                                  <span className="text-[#334155] font-normal">
                                    ({ao.nasabahCount} rek)
                                  </span>
                                </button>
                                <span className="font-bold text-emerald-800">
                                  {formatRp(ao.penerimaanFee)}{' '}
                                  <span className="text-[#334155] font-normal">
                                    / {formatCompactRp(ao.planFee)}
                                  </span>
                                </span>
                              </div>
                              <div className="relative h-2.5 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${planPct}%` }}
                                  className="absolute inset-y-0 left-0 bg-slate-400/80 rounded-full"
                                />
                                <div
                                  style={{ width: `${realPct}%` }}
                                  className="relative z-10 h-full bg-emerald-600 rounded-full transition-all"
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto border border-slate-200 rounded-xl bg-white">
                    <table className="w-full text-sm text-left tabular-nums border-collapse">
                      <thead className="bg-slate-100 text-[#0f172a] text-xs uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3 font-bold">Account Officer / PJ</th>
                          <th className="px-4 py-3 font-bold text-center">Rekening</th>
                          <th className="px-4 py-3 font-bold text-right">Baki Debet</th>
                          <th className="px-4 py-3 font-bold text-right">Total Tunggakan</th>
                          <th className="px-4 py-3 font-bold text-right">Potensi Fee</th>
                          <th className="px-4 py-3 font-bold text-right">Realisasi Tagih</th>
                          <th className="px-4 py-3 font-bold text-right">Total Fee Diterima</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white text-[#0f172a]">
                        {aoSummary.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-6 py-10 text-center text-[#334155] text-sm">
                              Belum ada data rekap AO pada sheet ini.
                            </td>
                          </tr>
                        ) : (
                          aoSummary.map((ao) => (
                            <tr key={ao.ao} className="bg-white hover:bg-slate-50">
                              <td className="px-4 py-3 font-bold text-[#0f172a]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAoFilter(ao.ao);
                                    setActiveTab('monitoring');
                                  }}
                                  className="inline-flex items-center gap-2 text-[#0f172a] hover:text-emerald-700 bg-transparent cursor-pointer"
                                >
                                  <Users className="w-4 h-4 text-[#334155]" />
                                  {ao.ao}
                                </button>
                              </td>
                              <td className="px-4 py-3 text-center font-semibold text-[#0f172a]">
                                {ao.nasabahCount}
                              </td>
                              <td className="px-4 py-3 text-right text-[#0f172a]">
                                {formatRp(ao.bakiDebet)}
                              </td>
                              <td className="px-4 py-3 text-right text-rose-700 font-bold">
                                {formatRp(ao.tunggakan)}
                              </td>
                              <td className="px-4 py-3 text-right text-[#334155] font-medium">
                                {formatRp(ao.planFee)}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-[#0f172a]">
                                {formatRp(ao.realAngsuran)}
                              </td>
                              <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                                {formatRp(ao.penerimaanFee)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {aoSummary.length > 0 && (
                        <tfoot className="bg-slate-50 text-[#0f172a] border-t-2 border-slate-200 font-bold tabular-nums">
                          <tr>
                            <td className="px-4 py-3 text-xs uppercase tracking-wider text-[#334155]">
                              Total ({aoSummary.length} AO)
                            </td>
                            <td className="px-4 py-3 text-center text-[#0f172a]">
                              {aoTotals.nasabahCount}
                            </td>
                            <td className="px-4 py-3 text-right text-[#0f172a]">
                              {formatRp(aoTotals.bakiDebet)}
                            </td>
                            <td className="px-4 py-3 text-right text-rose-700">
                              {formatRp(aoTotals.tunggakan)}
                            </td>
                            <td className="px-4 py-3 text-right text-[#334155]">
                              {formatRp(aoTotals.planFee)}
                            </td>
                            <td className="px-4 py-3 text-right text-[#0f172a]">
                              {formatRp(aoTotals.realAngsuran)}
                            </td>
                            <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                              {formatRp(aoTotals.penerimaanFee)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Drawer Detail Nasabah */}
      {selectedRow && (
        <div
          onClick={() => setSelectedRowId(null)}
          className="fixed inset-0 z-40 bg-slate-950/50 flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white text-[#0f172a] h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto tabular-nums"
          >
            <div>
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <span
                    className={`inline-block text-xs font-bold px-2.5 py-0.5 rounded-md border ${
                      (KOL_META[selectedRow.kol] || KOL_META.L).badge
                    }`}
                  >
                    KOL {selectedRow.kol}
                  </span>
                  <h3 className="text-lg font-extrabold text-[#0f172a] mt-2">
                    {selectedRow.namaNasabah}
                  </h3>
                  <p className="text-xs text-[#334155]">No. Rek: {selectedRow.noRekening}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRowId(null)}
                  aria-label="Tutup detail nasabah"
                  className="p-2 rounded-lg text-[#334155] hover:text-[#0f172a] bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-sm">
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                  <p className="text-xs font-bold uppercase text-[#334155]">Alamat &amp; AO</p>
                  <p className="font-medium text-[#0f172a] mt-1">{selectedRow.alamat}</p>
                  <p className="text-xs font-bold text-emerald-800 mt-1.5">
                    PJ / Account Officer: {selectedRow.ao}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                    <p className="text-xs text-[#334155]">Tgl Realisasi</p>
                    <p className="font-bold text-[#0f172a] mt-0.5">{selectedRow.tglRealisasi}</p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                    <p className="text-xs text-[#334155]">
                      Jatuh Tempo (JKW {selectedRow.jkw})
                    </p>
                    <p className="font-bold text-[#0f172a] mt-0.5">{selectedRow.tglJatuhTempo}</p>
                    <DueStatusBadge due={analyzeDueDate(selectedRow.tglJatuhTempo)} />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-white">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#334155]">Plafond</span>
                    <span className="font-semibold text-[#0f172a]">
                      {formatRp(selectedRow.plafond)}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#334155]">Baki Debet</span>
                    <span className="font-bold text-[#0f172a]">
                      {formatRp(selectedRow.bakiDebet)}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#334155]">Tunggakan Pokok ({selectedRow.ftp}x)</span>
                    <span className="font-bold text-rose-700">{formatRp(selectedRow.tPokok)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-[#334155]">Tunggakan Bunga ({selectedRow.ftb}x)</span>
                    <span className="font-bold text-amber-800">{formatRp(selectedRow.tBunga)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 bg-emerald-50">
                    <span className="font-bold text-emerald-950">Estimasi Fee Diterima</span>
                    <span className="font-extrabold text-emerald-800">
                      {formatRp(selectedRow.penerimaan)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab('insentif');
                setSearchQuery(selectedRow.namaNasabah);
                setSelectedRowId(null);
              }}
              className="mt-6 w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer"
            >
              Input Realisasi di Kalkulator Insentif
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
