import { useState, useMemo, useEffect } from "react";
import { Upload, FileSpreadsheet, AlertTriangle, AlertCircle, Clock, Users, CalendarClock, Search, Download, CheckCircle2, Wallet, Building2, X, RotateCcw, BarChart3, Moon, Sun } from "lucide-react";
import { parseBprExcel, calculateIncentiveRow, analyzeDueDate, KOL_META, INCENTIVE_RATES } from "./utils/excelParser";
import { formatRp, formatCompactRp, formatPercentId } from "./utils/formatters";
import CurrencyInput from "./components/CurrencyInput";
import AngsUploadCard from "./components/AngsUploadCard";
import ExportPdfModal from "./components/ExportPdfModal";
import DepositoModule from "./components/DepositoModule";
import Pagination from "./components/Pagination";
import { parseAngsExcel, integrateAngsWithCredit, normalizeAccountNumber, getAngsSheetStats, pickBestAngsSheet } from "./utils/angsParser";
import DamaraLogo from "./assets/logo bpr damara.png";

function DueStatusBadge({ due }) {
  if (!due) return null;

  if (due.status === "overdue") {
    return (
      <span className="inline-flex items-center gap-1 mt-1 text-xs font-semibold px-2 py-0.5 rounded-sm bg-rose-100 text-rose-800 border border-rose-300 tabular-nums dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800">
        <AlertCircle className="w-3.5 h-3.5 text-rose-700 shrink-0 dark:text-rose-300" />
        <span>Lewat Jatuh Tempo ({due.label})</span>
      </span>
    );
  }

  if (due.status === "upcoming") {
    return (
      <span className="inline-flex items-center gap-1 mt-1 text-xs font-semibold px-2 py-0.5 rounded-sm bg-amber-100 text-amber-900 border border-amber-300 tabular-nums dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800">
        <Clock className="w-3.5 h-3.5 text-amber-800 shrink-0 dark:text-amber-300" />
        <span>Mendekati ({due.label})</span>
      </span>
    );
  }

  if (due.daysDiff !== null) {
    return (
      <span className="inline-flex items-center gap-1 mt-1 text-xs font-semibold px-2 py-0.5 rounded-sm bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 dark:text-emerald-300" />
        <span>Aman ({due.label})</span>
      </span>
    );
  }

  return null;
}

function RealisasiInputCell({ ariaLabel, value, onChange, hintLabel, targetAmount = 0, fillTitle, feeAmount = 0, widthClass = "w-44", readOnly = false }) {
  const roundedTarget = Math.round(targetAmount);
  const showFill = !readOnly && roundedTarget > 0 && Math.round(value) !== roundedTarget;

  return (
    <td className="px-4 py-3.5">
      <CurrencyInput ariaLabel={ariaLabel} value={value} onChange={onChange} readOnly={readOnly} wrapperClassName={`${widthClass} ml-auto`} />
      <div className={`${widthClass} ml-auto flex items-center justify-between gap-1.5 mt-1 text-[11px] text-slate-600 dark:text-slate-400`}>
        <span className="truncate">{hintLabel}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {readOnly && <span className="px-1 py-0.5 rounded-sm bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[10px] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">Otomatis</span>}
          {showFill && (
            <button
              type="button"
              onClick={() => onChange(roundedTarget)}
              title={fillTitle}
              className="px-1.5 py-0.5 rounded-sm bg-slate-100 hover:bg-emerald-100 text-slate-900 hover:text-emerald-900 font-semibold border border-slate-300 transition cursor-pointer dark:bg-slate-800 dark:hover:bg-emerald-950 dark:text-slate-100 dark:hover:text-emerald-200 dark:border-slate-600"
            >
              Isi
            </button>
          )}
          {feeAmount > 0 && <span className="font-semibold text-emerald-700 dark:text-emerald-400">+{formatRp(feeAmount)}</span>}
        </div>
      </div>
    </td>
  );
}

export default function App() {
  const [workbookData, setWorkbookData] = useState(null);
  const [activeSheet, setActiveSheet] = useState("");
  const [activeTab, setActiveTab] = useState("monitoring");
  const [activeModule, setActiveModule] = useState("kredit");
  const [kolFilter, setKolFilter] = useState("ALL");
  const [dueFilter, setDueFilter] = useState("ALL");
  const [aoFilter, setAoFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [angsData, setAngsData] = useState(null);
  const [angsLoading, setAngsLoading] = useState(false);
  const [angsError, setAngsError] = useState("");
  const [angsAutoNotice, setAngsAutoNotice] = useState(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [paginationResetKey, setPaginationResetKey] = useState(0);
  const [monitoringPagination, setMonitoringPagination] = useState({ signature: "", page: 1, pageSize: 25 });
  const [insentifPagination, setInsentifPagination] = useState({ signature: "", page: 1, pageSize: 25 });
  const paginationSignature = JSON.stringify([paginationResetKey, activeSheet, kolFilter, aoFilter, dueFilter, searchQuery]);
  const monitoringPageSize = monitoringPagination.pageSize;
  const monitoringPage = monitoringPagination.signature === paginationSignature ? monitoringPagination.page : 1;
  const insentifPageSize = insentifPagination.pageSize;
  const insentifPage = insentifPagination.signature === paginationSignature ? insentifPagination.page : 1;

  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem("bpr-theme") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem("bpr-theme", isDark ? "dark" : "light");
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
  }, [isDark]);

  useEffect(() => {
    if (!selectedRowId) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setSelectedRowId(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedRowId]);

  const processFile = async (file) => {
    if (!file) return;
    setUploadError("");
    try {
      const parsed = await parseBprExcel(file);
      const defaultSheet = parsed.sheetNames[0] || "";
      const nextIntegration = angsData ? integrateAngsWithCredit(parsed, angsData) : null;
      const matchedSheet = nextIntegration ? pickBestAngsSheet(parsed, nextIntegration) : "";
      const targetSheet = matchedSheet || defaultSheet;
      setWorkbookData(parsed);
      setActiveSheet(targetSheet);
      setKolFilter("ALL");
      setDueFilter("ALL");
      setAoFilter("ALL");
      setSearchQuery("");
      setSelectedRowId(null);
      setPaginationResetKey((value) => value + 1);
      if (nextIntegration && matchedSheet && matchedSheet !== defaultSheet) {
        const targetStat = getAngsSheetStats(parsed, nextIntegration).find((item) => item.sheetName === matchedSheet);
        setAngsAutoNotice({
          fromSheet: defaultSheet,
          toSheet: matchedSheet,
          matchedAccounts: targetStat?.matchedAccounts || targetStat?.matchedRecords || nextIntegration.matchedAccountCount,
        });
      } else {
        setAngsAutoNotice(null);
      }
    } catch (err) {
      setUploadError(err?.message || "Gagal membaca file Excel. Pastikan format file (.xlsx/.xls/.csv) valid.");
    }
  };

  const handleFileUpload = async (e) => {
    await processFile(e.target.files?.[0]);
    e.target.value = "";
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const handleAngsFileSelect = async (file) => {
    if (!file) return;
    setAngsError("");
    if (!workbookData) {
      setAngsError("File kredit (TEST.xlsx) belum diunggah. Unggah file kredit terlebih dahulu sebelum file angsuran.");
      return;
    }
    setAngsLoading(true);
    try {
      const parsed = await parseAngsExcel(file);
      const nextIntegration = integrateAngsWithCredit(workbookData, parsed);
      const targetSheet = pickBestAngsSheet(workbookData, nextIntegration, activeSheet);
      setAngsData(parsed);
      setAngsAutoNotice(null);
      if (nextIntegration?.matchedAccountCount > 0 && targetSheet && targetSheet !== activeSheet) {
        const targetStat = getAngsSheetStats(workbookData, nextIntegration).find((item) => item.sheetName === targetSheet);
        setActiveSheet(targetSheet);
        setKolFilter("ALL");
        setDueFilter("ALL");
        setAoFilter("ALL");
        setSearchQuery("");
        setSelectedRowId(null);
        setPaginationResetKey((value) => value + 1);
        setAngsAutoNotice({
          fromSheet: activeSheet,
          toSheet: targetSheet,
          matchedAccounts: targetStat?.matchedAccounts || targetStat?.matchedRecords || nextIntegration.matchedAccountCount,
        });
      }
    } catch (err) {
      setAngsError(err?.message || "Gagal memproses file angsuran. Pastikan format laporan angsuran valid.");
    } finally {
      setAngsLoading(false);
    }
  };

  const handleRemoveAngs = () => {
    setAngsData(null);
    setAngsError("");
    setAngsAutoNotice(null);
    setPaginationResetKey((value) => value + 1);
  };

  const baseCurrentRecords = useMemo(() => {
    if (!workbookData || !activeSheet) return [];
    return workbookData.sheetsData[activeSheet]?.records || [];
  }, [workbookData, activeSheet]);

  const angsIntegration = useMemo(() => (workbookData && angsData ? integrateAngsWithCredit(workbookData, angsData) : null), [workbookData, angsData]);

  const angsSheetStats = useMemo(() => (angsData && angsIntegration ? getAngsSheetStats(workbookData, angsIntegration) : []), [workbookData, angsData, angsIntegration]);

  const angsSheetMatchMap = useMemo(() => new Map(angsSheetStats.map((item) => [item.sheetName, item])), [angsSheetStats]);

  const matchedAccountCount = angsIntegration?.matchedAccountCount ?? 0;
  const activeSheetAngsMatch = angsSheetMatchMap.get(activeSheet);
  const activeSheetMatchedAccounts = activeSheetAngsMatch?.matchedAccounts ?? 0;
  const matchedSheetCount = useMemo(() => angsSheetStats.filter((item) => item.matchedAccounts > 0).length, [angsSheetStats]);

  const currentRecords = useMemo(() => {
    if (!angsData || !angsIntegration || baseCurrentRecords.length === 0) {
      return baseCurrentRecords;
    }
    return baseCurrentRecords.map((record) => {
      const key = normalizeAccountNumber(record.noRekening);
      const aggregate = angsIntegration.byAccount.get(key);
      return calculateIncentiveRow({
        ...record,
        angsuranPokok: aggregate ? aggregate.totalPokok : 0,
        angsuranBunga: aggregate ? aggregate.totalBunga : 0,
        denda: aggregate ? aggregate.totalDenda : 0,
      });
    });
  }, [baseCurrentRecords, angsData, angsIntegration]);

  const selectedRow = useMemo(() => (selectedRowId ? currentRecords.find((r) => r.id === selectedRowId) || null : null), [currentRecords, selectedRowId]);

  const aoOptions = useMemo(() => {
    const set = new Set(currentRecords.map((r) => r.ao).filter(Boolean));
    return ["ALL", ...Array.from(set)];
  }, [currentRecords]);

  const updateRecordFields = (id, patch) => {
    setWorkbookData((prev) => {
      if (!prev || !activeSheet || !prev.sheetsData[activeSheet]) return prev;
      const updatedRecords = prev.sheetsData[activeSheet].records.map((item) => (item.id === id ? calculateIncentiveRow({ ...item, ...patch }) : item));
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
    if (angsData) return;
    const numVal = typeof rawValue === "number" ? Math.max(0, Math.round(rawValue) || 0) : Math.max(0, Number(String(rawValue).replace(/[^\d]/g, "")) || 0);
    updateRecordFields(id, { [field]: numVal });
  };

  const handleResetRealisasiRow = (id) => {
    if (angsData) return;
    updateRecordFields(id, { angsuranPokok: 0, angsuranBunga: 0, denda: 0 });
  };

  const summary = useMemo(() => {
    const totalPlafond = currentRecords.reduce((s, r) => s + r.plafond, 0);
    const totalBakiDebet = currentRecords.reduce((s, r) => s + r.bakiDebet, 0);
    const totalTPokok = currentRecords.reduce((s, r) => s + r.tPokok, 0);
    const totalTBunga = currentRecords.reduce((s, r) => s + r.tBunga, 0);
    const totalTunggakan = totalTPokok + totalTBunga;

    const nplBakiDebet = currentRecords.filter((r) => ["KL", "D", "M"].includes(r.kol)).reduce((s, r) => s + r.bakiDebet, 0);
    const nplRatio = totalBakiDebet > 0 ? (nplBakiDebet / totalBakiDebet) * 100 : 0;

    const totalPlanInsentif = currentRecords.reduce((s, r) => s + r.planTotal, 0);
    const totalRealPenerimaan = currentRecords.reduce((s, r) => s + r.penerimaan, 0);
    const totalRealAngsuran = currentRecords.reduce((s, r) => s + r.angsuranPokok + r.angsuranBunga + r.denda, 0);

    const byKol = ["L", "DPK", "KL", "D", "M"].map((k) => {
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

    const overdueCount = currentRecords.filter((r) => analyzeDueDate(r.tglJatuhTempo).status === "overdue").length;
    const upcomingCount = currentRecords.filter((r) => analyzeDueDate(r.tglJatuhTempo).status === "upcoming").length;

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
      if (kolFilter !== "ALL" && r.kol !== kolFilter) return false;
      if (aoFilter !== "ALL" && r.ao !== aoFilter) return false;

      const due = analyzeDueDate(r.tglJatuhTempo);
      if (dueFilter === "OVERDUE" && due.status !== "overdue") return false;
      if (dueFilter === "UPCOMING" && due.status !== "upcoming") return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match = r.namaNasabah.toLowerCase().includes(q) || r.noRekening.toLowerCase().includes(q) || r.ao.toLowerCase().includes(q) || r.alamat.toLowerCase().includes(q);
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
      },
    );
  }, [filteredRecords]);

  const monitoringTotalPages = Math.max(1, Math.ceil(filteredRecords.length / monitoringPageSize));
  const insentifTotalPages = Math.max(1, Math.ceil(filteredRecords.length / insentifPageSize));
  const safeMonitoringPage = Math.min(monitoringPage, monitoringTotalPages);
  const safeInsentifPage = Math.min(insentifPage, insentifTotalPages);

  const pagedMonitoringRecords = useMemo(() => {
    const start = (safeMonitoringPage - 1) * monitoringPageSize;
    return filteredRecords.slice(start, start + monitoringPageSize);
  }, [filteredRecords, safeMonitoringPage, monitoringPageSize]);

  const pagedInsentifRecords = useMemo(() => {
    const start = (safeInsentifPage - 1) * insentifPageSize;
    return filteredRecords.slice(start, start + insentifPageSize);
  }, [filteredRecords, safeInsentifPage, insentifPageSize]);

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
    return Object.values(map).sort((a, b) => b.penerimaanFee - a.penerimaanFee || b.tunggakan - a.tunggakan);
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
      },
    );
  }, [aoSummary]);

  const maxAoFee = useMemo(() => Math.max(1, ...aoSummary.map((a) => Math.max(a.penerimaanFee, a.planFee))), [aoSummary]);

  const hasActiveFilters = kolFilter !== "ALL" || dueFilter !== "ALL" || aoFilter !== "ALL" || searchQuery.trim() !== "";

  const resetFilters = () => {
    setKolFilter("ALL");
    setDueFilter("ALL");
    setAoFilter("ALL");
    setSearchQuery("");
  };

  const handleSelectSheet = (name) => {
    setActiveSheet(name);
    setIsExportOpen(false);
    setSelectedRowId(null);
    setPaginationResetKey((value) => value + 1);
    resetFilters();
    setAngsAutoNotice(null);
  };

  return (
    <div className="w-full min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="w-full bg-slate-900 text-white sticky top-0 z-30 border-b border-slate-700 dark:bg-slate-950 dark:border-slate-800">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-14 h-14 rounded-sm  flex items-center justify-center shrink-0">
              <img src={DamaraLogo} alt="logo bpr damara" />
            </div>
            <div className="min-w-0">
              <span className="font-semibold text-sm text-white truncate block">
                {activeModule === "deposito" ? "Monitoring Fee Deposito" : "Monitoring Kredit & Insentif"}
              </span>
              {activeModule === "kredit" && workbookData && <p className="text-[11px] text-slate-400 truncate">{workbookData.fileName}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 bg-slate-800 p-0.5 rounded-sm border border-slate-700">
              <button
                type="button"
                onClick={() => setActiveModule("kredit")}
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition cursor-pointer ${
                  activeModule === "kredit" ? "bg-emerald-600 text-white" : "text-slate-300 hover:text-white hover:bg-slate-700"
                }`}
              >
                Kredit
              </button>
              <button
                type="button"
                onClick={() => setActiveModule("deposito")}
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition cursor-pointer ${
                  activeModule === "deposito" ? "bg-emerald-600 text-white" : "text-slate-300 hover:text-white hover:bg-slate-700"
                }`}
              >
                Deposito
              </button>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              aria-label="Mode gelap"
              title={isDark ? "Matikan mode gelap" : "Aktifkan mode gelap"}
              onClick={() => setIsDark((value) => !value)}
              className="relative inline-flex h-7 w-14 items-center rounded-full border border-slate-600 bg-slate-800 hover:bg-slate-700 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Sun className={`w-3.5 h-3.5 absolute left-2 transition-colors ${isDark ? "text-slate-500" : "text-amber-400"}`} />
              <Moon className={`w-3.5 h-3.5 absolute right-2 transition-colors ${isDark ? "text-sky-400" : "text-slate-500"}`} />
              <span
                className={`absolute left-1 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full flex items-center justify-center shadow-sm transition-transform duration-200 ${
                  isDark
                    ? "translate-x-7 bg-slate-950 text-sky-400 ring-1 ring-slate-600"
                    : "translate-x-0 bg-white text-amber-500"
                }`}
              >
                {isDark ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
              </span>
            </button>
            {activeModule === "kredit" && workbookData && (
              <button
                type="button"
                onClick={() => setIsExportOpen(true)}
                disabled={currentRecords.length === 0 || aoSummary.length === 0}
                title={currentRecords.length === 0 ? "Tidak ada data untuk diexport" : "Preview dan unduh PDF"}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-600 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export PDF</span>
              </button>
            )}
            {activeModule === "kredit" && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer transition focus-within:ring-2 focus-within:ring-emerald-300">
                <Upload className="w-3.5 h-3.5" />
                <span>{workbookData ? "Ganti File" : "Upload Excel"}</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
              </label>
            )}
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-6 lg:px-8 py-6">
        {activeModule === "deposito" ? (
          <DepositoModule />
        ) : (
          <>
        {uploadError && (
          <div className="w-full mb-5 rounded-sm bg-rose-50 border border-rose-300 px-4 py-3 text-sm text-rose-900 flex items-center justify-between gap-3 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 dark:text-rose-300" />
              <span className="font-medium">{uploadError}</span>
            </div>
            <button type="button" onClick={() => setUploadError("")} className="p-1 rounded-sm bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer dark:bg-rose-900/60 dark:text-rose-200 dark:hover:bg-rose-900" aria-label="Tutup pesan error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!workbookData ? (
          <div className="mx-auto w-full max-w-3xl">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`w-full bg-white text-slate-900 rounded-sm border border-dashed p-6 sm:p-8 transition dark:bg-slate-900 dark:text-slate-100 ${isDragging ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : "border-slate-300 dark:border-slate-700"}`}
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-sm bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">Upload Data Kredit</h1>
                  <p className="text-sm text-slate-600 mt-1 dark:text-slate-400">Pilih file nominatif kredit atau tarik file ke area ini.</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer transition dark:bg-emerald-600 dark:hover:bg-emerald-500">
                      <Upload className="w-4 h-4" />
                      <span>Pilih File Excel</span>
                      <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
                    </label>
                    <span className="text-xs text-slate-500 dark:text-slate-400">.xlsx, .xls, .csv</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full space-y-4">
            {/* Document Banner & Sheet Switcher */}
            <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-3 flex flex-wrap items-center justify-between gap-3 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-slate-500 shrink-0 dark:text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-900 truncate dark:text-slate-100">{workbookData.sheetsData[activeSheet]?.metaTitle}</h2>
                {workbookData.sheetsData[activeSheet]?.metaPeriod && <span className="text-xs text-slate-600 border-l border-slate-300 pl-2 whitespace-nowrap dark:text-slate-400 dark:border-slate-700">{workbookData.sheetsData[activeSheet]?.metaPeriod}</span>}
              </div>

              <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-sm border border-slate-300 overflow-x-auto max-w-full dark:bg-slate-950/60 dark:border-slate-700">
                {workbookData.sheetNames.map((name) => {
                  const count = workbookData.sheetsData[name]?.records.length || 0;
                  const active = activeSheet === name;
                  const matchedCount = angsData ? angsSheetMatchMap.get(name)?.matchedAccounts || 0 : 0;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleSelectSheet(name)}
                      className={`px-2.5 py-1.5 rounded-sm text-xs font-semibold whitespace-nowrap transition cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 inline-flex items-center ${
                        active ? "bg-slate-900 text-white dark:bg-slate-700" : "bg-white text-slate-600 hover:text-slate-900 border border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white dark:border-slate-700"
                      }`}
                    >
                      {name.trim()}
                      <span className={active ? "text-slate-300 ml-1 dark:text-slate-300" : "text-slate-500 ml-1 dark:text-slate-400"}>({count})</span>
                      {matchedCount > 0 && (
                        <span
                          title={`${matchedCount} rekening cocok dengan data angsuran`}
                          className={`ml-1.5 inline-flex items-center px-1 py-0.5 rounded-sm border text-[10px] font-semibold ${
                            active ? "bg-emerald-900 text-emerald-200 border-emerald-700 dark:bg-emerald-800 dark:text-emerald-100 dark:border-emerald-600" : "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                          }`}
                        >
                          {matchedCount} cocok
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Upload Data Angsuran */}
            <AngsUploadCard
              hasCreditData={Boolean(workbookData)}
              angsData={angsData}
              integration={angsIntegration}
              isLoading={angsLoading}
              error={angsError}
              notice={angsAutoNotice}
              activeSheetName={activeSheet}
              activeSheetMatchCount={activeSheetMatchedAccounts}
              matchedSheetCount={matchedSheetCount}
              matchedAccountCount={matchedAccountCount}
              onFileSelect={handleAngsFileSelect}
              onRemove={handleRemoveAngs}
            />

            {/* Ringkasan */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
              {/* Baki Debet */}
              <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Total Baki Debet</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{currentRecords.length} rek</span>
                </div>
                <p className="text-2xl font-semibold text-slate-900 mt-2 dark:text-slate-100">{formatCompactRp(summary.totalBakiDebet)}</p>
                <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                  Plafond: <span className="font-semibold text-slate-900 dark:text-slate-100">{formatCompactRp(summary.totalPlafond)}</span>
                </p>
              </div>

              {/* NPL Ratio */}
              <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Rasio NPL (KL+D+M)</span>
                  <AlertTriangle className={`w-4 h-4 ${summary.nplRatio > 5 ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`} />
                </div>
                <p className={`text-2xl font-semibold mt-2 ${summary.nplRatio > 5 ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`}>{formatPercentId(summary.nplRatio, 2)}</p>
                <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                  Baki bermasalah: <span className="font-semibold text-slate-900 dark:text-slate-100">{formatCompactRp(summary.nplBakiDebet)}</span>
                </p>
              </div>

              {/* Tunggakan & Jatuh Tempo */}
              <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Total Tunggakan</span>
                  <CalendarClock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                </div>
                <p className="text-2xl font-semibold text-slate-900 mt-2 dark:text-slate-100">{formatCompactRp(summary.totalTunggakan)}</p>
                <div className="mt-2 pt-2 border-t border-slate-200 flex flex-wrap items-center gap-1.5 text-xs dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("monitoring");
                      setDueFilter(dueFilter === "OVERDUE" ? "ALL" : "OVERDUE");
                    }}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-semibold transition cursor-pointer ${
                      dueFilter === "OVERDUE" ? "bg-rose-700 text-white border-rose-800" : "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800 dark:hover:bg-rose-950"
                    }`}
                  >
                    {summary.overdueCount} lewat tempo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("monitoring");
                      setDueFilter(dueFilter === "UPCOMING" ? "ALL" : "UPCOMING");
                    }}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-semibold transition cursor-pointer ${
                      dueFilter === "UPCOMING" ? "bg-amber-600 text-white border-amber-700" : "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800 dark:hover:bg-amber-950"
                    }`}
                  >
                    {summary.upcomingCount} ≤ 30 hari
                  </button>
                </div>
              </div>

              {/* Insentif AO */}
              <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Penerimaan Fee AO</span>
                  <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                </div>
                <p className="text-2xl font-semibold text-emerald-700 mt-2 dark:text-emerald-400">{formatCompactRp(summary.totalRealPenerimaan)}</p>
                <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                  Realisasi tagih: <span className="font-semibold text-slate-900 dark:text-slate-100">{formatCompactRp(summary.totalRealAngsuran)}</span>
                  <span className="block mt-0.5">
                    Rencana: <span className="font-semibold text-slate-900 dark:text-slate-100">{formatCompactRp(summary.totalPlanInsentif)}</span>
                  </span>
                </p>
              </div>
            </div>

            {/* Kolektibilitas */}
            <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-4 sm:p-5 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Komposisi Portofolio per KOL</h3>
                {kolFilter !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setKolFilter("ALL")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-sm border border-slate-300 transition cursor-pointer dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:border-slate-600"
                  >
                    <X className="w-3 h-3" /> Reset KOL ({kolFilter})
                  </button>
                )}
              </div>

              {/* Stacked Bar */}
              <div className="w-full h-2.5 bg-slate-200 rounded-sm overflow-hidden flex gap-px mb-4 dark:bg-slate-800">
                {summary.byKol.map((item) =>
                  item.pct > 0 ? (
                    <button
                      key={item.kol}
                      type="button"
                      onClick={() => setKolFilter(kolFilter === item.kol ? "ALL" : item.kol)}
                      style={{ width: `${item.pct}%`, backgroundColor: KOL_META[item.kol].hex }}
                      className="h-full transition-all hover:opacity-85 cursor-pointer"
                      title={`${KOL_META[item.kol].name}: ${formatPercentId(item.pct, 1)} (${formatRp(item.baki)})`}
                    />
                  ) : null,
                )}
              </div>

              {/* 5 KOL Cards */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 tabular-nums">
                {summary.byKol.map((item) => {
                  const meta = KOL_META[item.kol];
                  const selected = kolFilter === item.kol;
                  return (
                    <button
                      key={item.kol}
                      type="button"
                      onClick={() => setKolFilter(selected ? "ALL" : item.kol)}
                      className={`p-3 rounded-sm border text-left transition cursor-pointer ${selected ? "border-slate-900 bg-slate-100 text-slate-900 dark:border-emerald-400 dark:bg-slate-800 dark:text-slate-100" : "border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-slate-800"}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-xs font-semibold px-1.5 py-0.5 rounded-sm border ${meta.badge}`}>{item.kol}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{item.count} rek</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 mt-2 dark:text-slate-100">{formatCompactRp(item.baki)}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 mt-1 dark:text-slate-400">
                        <span>{formatPercentId(item.pct, 1)}</span>
                        <span>Tgk {formatCompactRp(item.tunggakan)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Workspace Tabs & Toolbar */}
            <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 overflow-hidden dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="p-3 sm:px-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white dark:bg-slate-900 dark:border-slate-700">
                {/* Tabs */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-sm border border-slate-300 w-fit max-w-full overflow-x-auto dark:bg-slate-950/60 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setActiveTab("monitoring")}
                    className={`px-3 py-1.5 rounded-sm text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                      activeTab === "monitoring" ? "bg-slate-900 text-white dark:bg-slate-700" : "bg-transparent text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    }`}
                  >
                    Monitoring Kredit &amp; Jatuh Tempo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("insentif")}
                    className={`px-3 py-1.5 rounded-sm text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                      activeTab === "insentif" ? "bg-slate-900 text-white dark:bg-slate-700" : "bg-transparent text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    }`}
                  >
                    Kalkulator Insentif
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("ao")}
                    className={`px-3 py-1.5 rounded-sm text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer tabular-nums ${
                      activeTab === "ao" ? "bg-slate-900 text-white dark:bg-slate-700" : "bg-transparent text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    }`}
                  >
                    Rekap AO ({aoSummary.length})
                  </button>
                </div>

                {/* Search & Filters */}
                {activeTab !== "ao" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {filteredRecords.length} / {currentRecords.length} rek
                    </span>

                    <select
                      aria-label="Filter Account Officer"
                      value={aoFilter}
                      onChange={(e) => setAoFilter(e.target.value)}
                      className="text-xs font-medium border border-slate-300 rounded-sm px-2 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {aoOptions.map((ao) => (
                        <option key={ao} value={ao} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                          {ao === "ALL" ? "Semua AO / PJ" : ao}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter Status Jatuh Tempo"
                      value={dueFilter}
                      onChange={(e) => setDueFilter(e.target.value)}
                      className="text-xs font-medium border border-slate-300 rounded-sm px-2 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="ALL" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        Semua Jatuh Tempo
                      </option>
                      <option value="OVERDUE" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        Lewat Jatuh Tempo
                      </option>
                      <option value="UPCOMING" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        Jatuh Tempo ≤ 30 Hari
                      </option>
                    </select>

                    <div className="relative flex-1 sm:flex-initial min-w-[200px]">
                      <Search className="w-4 h-4 text-slate-500 absolute left-2.5 top-2 pointer-events-none dark:text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari nasabah, rekening, AO"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 pr-7 py-1.5 text-sm border border-slate-300 rounded-sm w-full sm:w-60 bg-white text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Hapus pencarian"
                          className="absolute right-1.5 top-1.5 p-0.5 rounded-sm text-slate-500 hover:text-slate-900 hover:bg-slate-100 bg-white cursor-pointer dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 dark:bg-slate-900"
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
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm text-xs font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 transition cursor-pointer dark:text-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-950 dark:border-rose-800"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reset
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* TAB 1: MONITORING */}
              {activeTab === "monitoring" && (
                <div className="w-full bg-white dark:bg-slate-900">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-sm text-left tabular-nums border-collapse">
                      <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200 dark:bg-slate-950/50 dark:text-slate-400 dark:border-slate-700">
                        <tr>
                          <th className="px-5 py-3.5 font-semibold">Nasabah / Rekening</th>
                          <th className="px-4 py-3.5 font-semibold">KOL</th>
                          <th className="px-4 py-3.5 font-semibold">Jatuh Tempo</th>
                          <th className="px-4 py-3.5 font-semibold text-right">Baki Debet</th>
                          <th className="px-4 py-3.5 font-semibold text-right">Tunggakan Pokok</th>
                          <th className="px-4 py-3.5 font-semibold text-right">Tunggakan Bunga</th>
                          <th className="px-4 py-3.5 font-semibold text-center">FTP/FTB</th>
                          <th className="px-5 py-3.5 font-semibold">Account Officer</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white text-slate-900 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-100">
                        {filteredRecords.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-6 py-12 text-center text-slate-600 text-sm bg-white dark:text-slate-400 dark:bg-slate-900">
                              Tidak ada data rekening yang cocok dengan filter saat ini.
                            </td>
                          </tr>
                        ) : (
                          pagedMonitoringRecords.map((r) => {
                            const due = analyzeDueDate(r.tglJatuhTempo);
                            const meta = KOL_META[r.kol] || KOL_META.L;
                            return (
                              <tr key={r.id} onClick={() => setSelectedRowId(r.id)} className="bg-white hover:bg-emerald-50/60 transition cursor-pointer dark:bg-slate-900 dark:hover:bg-slate-800/70">
                                <td className="px-5 py-3.5">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">{r.namaNasabah}</div>
                                  <div className="text-xs text-slate-600 truncate max-w-md xl:max-w-xl dark:text-slate-400">
                                    {r.noRekening} • {r.alamat}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-sm border ${meta.badge}`}>{r.kol}</span>
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">{r.tglJatuhTempo}</div>
                                  <DueStatusBadge due={due} />
                                </td>
                                <td className="px-4 py-3.5 text-right font-semibold text-slate-900 dark:text-slate-100">{formatRp(r.bakiDebet)}</td>
                                <td className="px-4 py-3.5 text-right font-semibold text-rose-700 dark:text-rose-400">{formatRp(r.tPokok)}</td>
                                <td className="px-4 py-3.5 text-right font-semibold text-amber-800 dark:text-amber-300">{formatRp(r.tBunga)}</td>
                                <td className="px-4 py-3.5 text-center text-xs font-semibold text-slate-600 dark:text-slate-400">
                                  {r.ftp}x / {r.ftb}x
                                </td>
                                <td className="px-5 py-3.5 text-xs font-semibold text-slate-900 dark:text-slate-100">{r.ao}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {filteredRecords.length > 0 && (
                        <tfoot className="bg-slate-50 text-slate-900 border-t-2 border-slate-200 font-semibold tabular-nums dark:bg-slate-950/60 dark:text-slate-100 dark:border-slate-700">
                          <tr>
                            <td colSpan={3} className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                              Total ({filteredRecords.length} Rekening)
                            </td>
                            <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(filteredTotals.bakiDebet)}</td>
                            <td className="px-4 py-3 text-right text-rose-700 dark:text-rose-400">{formatRp(filteredTotals.tPokok)}</td>
                            <td className="px-4 py-3 text-right text-amber-800 dark:text-amber-300">{formatRp(filteredTotals.tBunga)}</td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                  <Pagination
                    page={safeMonitoringPage}
                    pageSize={monitoringPageSize}
                    totalItems={filteredRecords.length}
                    onPageChange={(nextPage) => setMonitoringPagination({ signature: paginationSignature, page: nextPage, pageSize: monitoringPageSize })}
                    onPageSizeChange={(nextSize) => setMonitoringPagination({ signature: paginationSignature, page: 1, pageSize: nextSize })}
                    ariaLabel="Tabel Monitoring"
                  />
                </div>
              )}

              {/* TAB 2: KALKULATOR INSENTIF */}
              {activeTab === "insentif" && (
                <div className="w-full bg-white dark:bg-slate-900">
                  <div
                    className={`px-4 py-2.5 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
                      angsData && activeSheetMatchedAccounts === 0
                        ? "bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200"
                        : "bg-emerald-50 border-emerald-200 text-emerald-950 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {angsData && activeSheetMatchedAccounts === 0 ? <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 dark:text-amber-300" /> : <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 dark:text-emerald-400" />}
                      {angsData ? (
                        activeSheetMatchedAccounts > 0 ? (
                          <span>
                            Realisasi otomatis dari <strong>{angsData.fileName}</strong>.
                          </span>
                        ) : (
                          <span>
                            Sheet <strong>{activeSheet}</strong> tidak memiliki rekening cocok.
                            {matchedAccountCount > 0 ? " Pilih tab bertanda “cocok”." : " Periksa file kredit."}
                          </span>
                        )
                      ) : (
                        <span>Realisasi diisi manual. Upload file angsuran untuk mengisi otomatis.</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 tabular-nums">
                      <span className={angsData && activeSheetMatchedAccounts === 0 ? "text-amber-900 dark:text-amber-200" : "text-emerald-900 dark:text-emerald-200"}>
                        Realisasi: <strong>{formatRp(filteredTotals.angsuranPokok + filteredTotals.angsuranBunga + filteredTotals.denda)}</strong>
                      </span>
                      <span className={`font-semibold bg-white/80 px-2 py-0.5 rounded-sm border dark:bg-slate-900/80 ${angsData && activeSheetMatchedAccounts === 0 ? "text-amber-900 border-amber-200 dark:text-amber-200 dark:border-amber-800" : "text-emerald-900 border-emerald-200 dark:text-emerald-200 dark:border-emerald-800"}`}>
                        Fee: {formatRp(filteredTotals.penerimaan)}
                      </span>
                    </div>
                  </div>

                  {/* Referensi Tarif Insentif per KOL */}
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 tabular-nums dark:bg-slate-950/50 dark:border-slate-700 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 mr-1 dark:text-slate-100">Tarif:</span>
                    {["M", "D", "KL", "DPK", "L"].map((k) => {
                      const r = INCENTIVE_RATES[k];
                      const m = KOL_META[k];
                      return (
                        <span key={k} className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-semibold ${m.badge}`}>
                          <strong>{k}</strong>: {formatPercentId(r.realPokok * 100, 1)} (Denda {formatPercentId(r.realDenda * 100, 0)})
                        </span>
                      );
                    })}
                  </div>

                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-sm text-left tabular-nums border-collapse">
                      <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200 dark:bg-slate-950/50 dark:text-slate-400 dark:border-slate-700">
                        <tr>
                          <th className="px-5 py-3.5 font-semibold min-w-[220px]">Nasabah &amp; Tarif KOL</th>
                          <th className="px-4 py-3.5 font-semibold text-right whitespace-nowrap">Target Fee</th>
                          <th className="px-4 py-3.5 font-semibold text-right">Realisasi Pokok</th>
                          <th className="px-4 py-3.5 font-semibold text-right">Realisasi Bunga</th>
                          <th className="px-4 py-3.5 font-semibold text-right">Denda</th>
                          <th className="px-4 py-3.5 font-semibold text-right whitespace-nowrap">Fee Diterima</th>
                          <th className="px-5 py-3.5 font-semibold whitespace-nowrap">PJ / AO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white text-slate-900 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-100">
                        {filteredRecords.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-6 py-12 text-center text-slate-600 text-sm bg-white dark:text-slate-400 dark:bg-slate-900">
                              Tidak ada data rekening yang cocok dengan filter saat ini.
                            </td>
                          </tr>
                        ) : (
                          pagedInsentifRecords.map((r) => {
                            const rate = INCENTIVE_RATES[r.kol] || INCENTIVE_RATES.L;
                            const meta = KOL_META[r.kol] || KOL_META.L;
                            const rowRealTotal = r.angsuranPokok + r.angsuranBunga + r.denda;
                            const realisasiFields = [
                              {
                                key: "angsuranPokok",
                                ariaLabel: `Realisasi Pokok ${r.namaNasabah}`,
                                value: r.angsuranPokok,
                                hintLabel: `Tgk: ${formatRp(r.tPokok)}`,
                                targetAmount: r.tPokok,
                                fillTitle: "Isi sesuai tunggakan pokok",
                                feeAmount: r.realFeePokok,
                                widthClass: "w-44",
                              },
                              {
                                key: "angsuranBunga",
                                ariaLabel: `Realisasi Bunga ${r.namaNasabah}`,
                                value: r.angsuranBunga,
                                hintLabel: `Tgk: ${formatRp(r.tBunga)}`,
                                targetAmount: r.tBunga,
                                fillTitle: "Isi sesuai tunggakan bunga",
                                feeAmount: r.realFeeBunga,
                                widthClass: "w-44",
                              },
                              {
                                key: "denda",
                                ariaLabel: `Realisasi Denda ${r.namaNasabah}`,
                                value: r.denda,
                                hintLabel: `Denda ${formatPercentId(rate.realDenda * 100, 0)}`,
                                targetAmount: 0,
                                feeAmount: r.realFeeDenda,
                                widthClass: "w-40",
                              },
                            ];
                            return (
                              <tr key={r.id} className="bg-white hover:bg-slate-50 align-top dark:bg-slate-900 dark:hover:bg-slate-800/60">
                                <td className="px-5 py-3.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">{r.namaNasabah}</span>
                                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-sm border ${meta.badge}`}>
                                      {r.kol} • {formatPercentId(rate.realPokok * 100, 1)}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-600 mt-1 dark:text-slate-400">
                                    {r.noRekening} • Tgk Total: {formatRp(r.tPokok + r.tBunga)}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <div className="text-slate-600 font-semibold dark:text-slate-300">{formatRp(r.planTotal)}</div>
                                  {r.planTotal > 0 && <div className="text-[11px] text-slate-500 mt-1 dark:text-slate-400">Tarif {formatPercentId(rate.planPokok * 100, 1)}</div>}
                                </td>
                                {realisasiFields.map((fieldCfg) => (
                                  <RealisasiInputCell
                                    key={fieldCfg.key}
                                    ariaLabel={fieldCfg.ariaLabel}
                                    value={fieldCfg.value}
                                    onChange={(val) => handleRealisasiChange(r.id, fieldCfg.key, val)}
                                    hintLabel={fieldCfg.hintLabel}
                                    targetAmount={fieldCfg.targetAmount}
                                    fillTitle={fieldCfg.fillTitle}
                                    feeAmount={fieldCfg.feeAmount}
                                    widthClass={fieldCfg.widthClass}
                                    readOnly={Boolean(angsData)}
                                  />
                                ))}
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">{formatRp(r.penerimaan)}</div>
                                  {rowRealTotal > 0 && (
                                    <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                                      <span>Tagih: {formatRp(rowRealTotal)}</span>
                                      {!angsData && (
                                        <button
                                          type="button"
                                          onClick={() => handleResetRealisasiRow(r.id)}
                                          title="Reset input baris ini"
                                          className="p-0.5 rounded-sm text-rose-700 hover:bg-rose-100 transition cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/60"
                                          aria-label={`Reset realisasi ${r.namaNasabah}`}
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-xs font-semibold text-slate-900 whitespace-nowrap dark:text-slate-100">{r.ao}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {filteredRecords.length > 0 && (
                        <tfoot className="bg-slate-50 text-slate-900 border-t-2 border-slate-200 font-semibold tabular-nums dark:bg-slate-950/60 dark:text-slate-100 dark:border-slate-700">
                          <tr>
                            <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">Total ({filteredRecords.length} Rekening)</td>
                            <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{formatRp(filteredTotals.planTotal)}</td>
                            <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(filteredTotals.angsuranPokok)}</td>
                            <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(filteredTotals.angsuranBunga)}</td>
                            <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(filteredTotals.denda)}</td>
                            <td className="px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">{formatRp(filteredTotals.penerimaan)}</td>
                            <td />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                  <Pagination
                    page={safeInsentifPage}
                    pageSize={insentifPageSize}
                    totalItems={filteredRecords.length}
                    onPageChange={(nextPage) => setInsentifPagination({ signature: paginationSignature, page: nextPage, pageSize: insentifPageSize })}
                    onPageSizeChange={(nextSize) => setInsentifPagination({ signature: paginationSignature, page: 1, pageSize: nextSize })}
                    ariaLabel="Tabel Kalkulator Insentif"
                  />
                </div>
              )}

              {/* TAB 3: REKAP & GRAFIK AO */}
              {activeTab === "ao" && (
                <div className="w-full p-4 space-y-4 bg-white text-slate-900 tabular-nums dark:bg-slate-900 dark:text-slate-100">
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-sm p-4 dark:bg-slate-950/50 dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Fee Diterima vs Rencana per AO</h4>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-500" /> Diterima
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                          <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 dark:bg-slate-500" /> Rencana
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {aoSummary.length === 0 ? (
                        <p className="text-xs text-slate-600 dark:text-slate-400">Belum ada data AO pada sheet ini.</p>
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
                                    setActiveTab("monitoring");
                                  }}
                                  className="font-semibold text-slate-900 hover:text-emerald-700 bg-transparent cursor-pointer text-left dark:text-slate-100 dark:hover:text-emerald-400"
                                >
                                  {ao.ao} <span className="text-slate-600 font-normal dark:text-slate-400">({ao.nasabahCount} rek)</span>
                                </button>
                                <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                                  {formatRp(ao.penerimaanFee)} <span className="text-slate-600 font-normal dark:text-slate-400">/ {formatCompactRp(ao.planFee)}</span>
                                </span>
                              </div>
                              <div className="relative h-2.5 bg-slate-200 rounded-sm overflow-hidden dark:bg-slate-800">
                                <div style={{ width: `${planPct}%` }} className="absolute inset-y-0 left-0 bg-slate-400/80 rounded-sm dark:bg-slate-600" />
                                <div style={{ width: `${realPct}%` }} className="relative z-10 h-full bg-emerald-600 rounded-sm transition-all dark:bg-emerald-500" />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto border border-slate-200 rounded-sm bg-white dark:border-slate-700 dark:bg-slate-900">
                    <table className="w-full text-sm text-left tabular-nums border-collapse">
                      <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200 dark:bg-slate-950/50 dark:text-slate-400 dark:border-slate-700">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Account Officer / PJ</th>
                          <th className="px-4 py-2.5 font-semibold text-center">Rekening</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Baki Debet</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Total Tunggakan</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Rencana Fee</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Realisasi Tagih</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Fee Diterima</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white text-slate-900 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-100">
                        {aoSummary.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-6 py-10 text-center text-slate-600 text-sm dark:text-slate-400">
                              Belum ada data rekap AO pada sheet ini.
                            </td>
                          </tr>
                        ) : (
                          aoSummary.map((ao) => (
                            <tr key={ao.ao} className="bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60">
                              <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAoFilter(ao.ao);
                                    setActiveTab("monitoring");
                                  }}
                                  className="inline-flex items-center gap-2 text-slate-900 hover:text-emerald-700 bg-transparent cursor-pointer dark:text-slate-100 dark:hover:text-emerald-400"
                                >
                                  <Users className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                                  {ao.ao}
                                </button>
                              </td>
                              <td className="px-4 py-3 text-center font-semibold text-slate-900 dark:text-slate-100">{ao.nasabahCount}</td>
                              <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(ao.bakiDebet)}</td>
                              <td className="px-4 py-3 text-right text-rose-700 font-semibold dark:text-rose-400">{formatRp(ao.tunggakan)}</td>
                              <td className="px-4 py-3 text-right text-slate-600 font-medium dark:text-slate-300">{formatRp(ao.planFee)}</td>
                              <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">{formatRp(ao.realAngsuran)}</td>
                              <td className="px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">{formatRp(ao.penerimaanFee)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {aoSummary.length > 0 && (
                        <tfoot className="bg-slate-50 text-slate-900 border-t-2 border-slate-200 font-semibold tabular-nums dark:bg-slate-950/60 dark:text-slate-100 dark:border-slate-700">
                          <tr>
                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">Total ({aoSummary.length} AO)</td>
                            <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{aoTotals.nasabahCount}</td>
                            <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(aoTotals.bakiDebet)}</td>
                            <td className="px-4 py-3 text-right text-rose-700 dark:text-rose-400">{formatRp(aoTotals.tunggakan)}</td>
                            <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">{formatRp(aoTotals.planFee)}</td>
                            <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">{formatRp(aoTotals.realAngsuran)}</td>
                            <td className="px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">{formatRp(aoTotals.penerimaanFee)}</td>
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
          </>
        )}
      </main>

      {/* Drawer Detail Nasabah */}
      {activeModule === "kredit" && selectedRow && (
        <div onClick={() => setSelectedRowId(null)} className="fixed inset-0 z-40 bg-slate-950/50 flex justify-end">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white text-slate-900 h-full shadow-lg p-6 flex flex-col justify-between overflow-y-auto tabular-nums dark:bg-slate-900 dark:text-slate-100">
            <div>
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-sm border ${(KOL_META[selectedRow.kol] || KOL_META.L).badge}`}>KOL {selectedRow.kol}</span>
                  <h3 className="text-lg font-semibold text-slate-900 mt-2 dark:text-slate-100">{selectedRow.namaNasabah}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">No. Rek: {selectedRow.noRekening}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRowId(null)}
                  aria-label="Tutup detail nasabah"
                  className="p-2 rounded-sm text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer dark:text-slate-300 dark:hover:text-white dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-sm">
                <div className="bg-slate-50 rounded-sm p-3 border border-slate-200 dark:bg-slate-950/50 dark:border-slate-700">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Alamat &amp; AO</p>
                  <p className="font-medium text-slate-900 mt-1 dark:text-slate-100">{selectedRow.alamat}</p>
                  <p className="text-xs font-semibold text-emerald-800 mt-1.5 dark:text-emerald-300">PJ / Account Officer: {selectedRow.ao}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 rounded-sm p-3 border border-slate-200 dark:bg-slate-950/50 dark:border-slate-700">
                    <p className="text-xs text-slate-600 dark:text-slate-400">Tgl Realisasi</p>
                    <p className="font-semibold text-slate-900 mt-0.5 dark:text-slate-100">{selectedRow.tglRealisasi}</p>
                  </div>
                  <div className="bg-slate-50 rounded-sm p-3 border border-slate-200 dark:bg-slate-950/50 dark:border-slate-700">
                    <p className="text-xs text-slate-600 dark:text-slate-400">Jatuh Tempo (JKW {selectedRow.jkw})</p>
                    <p className="font-semibold text-slate-900 mt-0.5 dark:text-slate-100">{selectedRow.tglJatuhTempo}</p>
                    <DueStatusBadge due={analyzeDueDate(selectedRow.tglJatuhTempo)} />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-sm divide-y divide-slate-200 bg-white dark:border-slate-700 dark:divide-slate-700 dark:bg-slate-900">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-600 dark:text-slate-400">Plafond</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{formatRp(selectedRow.plafond)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-600 dark:text-slate-400">Baki Debet</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{formatRp(selectedRow.bakiDebet)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-600 dark:text-slate-400">Tunggakan Pokok ({selectedRow.ftp}x)</span>
                    <span className="font-semibold text-rose-700 dark:text-rose-400">{formatRp(selectedRow.tPokok)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="text-slate-600 dark:text-slate-400">Tunggakan Bunga ({selectedRow.ftb}x)</span>
                    <span className="font-semibold text-amber-800 dark:text-amber-300">{formatRp(selectedRow.tBunga)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/50">
                    <span className="font-semibold text-emerald-950 dark:text-emerald-200">Fee Diterima</span>
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">{formatRp(selectedRow.penerimaan)}</span>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab("insentif");
                setSearchQuery(selectedRow.namaNasabah);
                setSelectedRowId(null);
              }}
              className="mt-6 w-full py-2 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition cursor-pointer dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              Buka di Kalkulator Insentif
            </button>
          </div>
        </div>
      )}

      <ExportPdfModal open={isExportOpen && activeModule === "kredit"} onClose={() => setIsExportOpen(false)} aoSummary={aoSummary} records={currentRecords} sheetName={activeSheet} sourceFileName={workbookData?.fileName || ""} period={angsData?.period || ""} />
    </div>
  );
}
