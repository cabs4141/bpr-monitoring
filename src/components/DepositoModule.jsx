import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Search, Upload, Users, Wallet, X } from "lucide-react";
import { formatCompactRp, formatRp } from "../utils/formatters";
import { monthLabel, parseDepositoExcel } from "../utils/depositoParser";
import Pagination from "./Pagination";

export default function DepositoModule() {
  const [depositoData, setDepositoData] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [recipientFilter, setRecipientFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const handleFile = async (file) => {
    if (!file) return;
    setError("");
    setIsLoading(true);
    try {
      const parsed = await parseDepositoExcel(file);
      setDepositoData(parsed);
      setSelectedSheet(parsed.defaultSheet || parsed.sheets[0]?.rawName || "");
      setRecipientFilter("ALL");
      setSearchQuery("");
      setPage(1);
    } catch (err) {
      setError(err?.message || "Gagal membaca file Fee Deposito. Pastikan format file valid.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileInput = async (event) => {
    await handleFile(event.target.files?.[0]);
    event.target.value = "";
  };

  const handleDrop = async (event) => {
    event.preventDefault();
    setIsDragging(false);
    await handleFile(event.dataTransfer.files?.[0]);
  };

  const handleRemove = () => {
    setDepositoData(null);
    setError("");
    setSelectedSheet("");
    setRecipientFilter("ALL");
    setSearchQuery("");
    setPage(1);
  };

  const activeRecords = useMemo(() => {
    if (!depositoData) return [];
    return depositoData.records.filter((record) => record.sourceSheet === selectedSheet);
  }, [depositoData, selectedSheet]);

  const selectedSheetInfo = useMemo(() => {
    if (!depositoData) return null;
    return depositoData.sheets.find((sheet) => sheet.rawName === selectedSheet) || null;
  }, [depositoData, selectedSheet]);

  const summary = useMemo(() => {
    const totalFee = activeRecords.reduce((sum, record) => sum + record.monthlyFee, 0);
    const totalPokok = activeRecords.reduce((sum, record) => sum + record.pokok, 0);
    const recipients = new Set(activeRecords.map((record) => record.penerimaFee));
    return {
      totalFee,
      totalPokok,
      recipientCount: recipients.size,
    };
  }, [activeRecords]);

  const filteredRecords = useMemo(() => {
    return activeRecords.filter((record) => {
      if (recipientFilter !== "ALL" && record.penerimaFee !== recipientFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          record.namaNasabah.toLowerCase().includes(q) ||
          record.noRekening.toLowerCase().includes(q) ||
          record.penerimaFee.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [activeRecords, recipientFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safePage, pageSize]);

  const filteredFee = filteredRecords.reduce((sum, record) => sum + record.monthlyFee, 0);

  const handleSheetChange = (value) => {
    setSelectedSheet(value);
    setRecipientFilter("ALL");
    setSearchQuery("");
    setPage(1);
  };

  const handleRecipientChange = (value) => {
    setRecipientFilter(value);
    setPage(1);
  };

  const handleSearchChange = (value) => {
    setSearchQuery(value);
    setPage(1);
  };

  return (
    <div className="w-full space-y-4">
      {error && (
        <div className="w-full rounded-sm bg-rose-50 border border-rose-300 px-4 py-3 text-sm text-rose-900 flex items-center justify-between gap-3 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 dark:text-rose-300" />
            <span className="font-medium">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError("")}
            className="p-1 rounded-sm bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer dark:bg-rose-900/60 dark:text-rose-200 dark:hover:bg-rose-900"
            aria-label="Tutup pesan error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!depositoData ? (
        <div className="mx-auto w-full max-w-3xl">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full bg-white text-slate-900 rounded-sm border border-dashed p-6 sm:p-8 transition dark:bg-slate-900 dark:text-slate-100 ${
              isDragging
                ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
                : "border-slate-300 dark:border-slate-700"
            }`}
          >
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-sm bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Upload Data Fee Deposito
                </h1>
                <p className="text-sm text-slate-600 mt-1 dark:text-slate-400">
                  Pilih file laporan Fee Deposito bulanan atau tarik file ke area ini.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer transition dark:bg-emerald-600 dark:hover:bg-emerald-500">
                    <Upload className="w-4 h-4" />
                    <span>{isLoading ? "Membaca file..." : "Pilih File Excel"}</span>
                    <input type="file" accept=".xlsx,.xls" onChange={handleFileInput} className="hidden" disabled={isLoading} />
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">.xlsx, .xls</span>
                </div>
                <p className="text-xs text-slate-600 mt-3 dark:text-slate-400">
                  Fee dihitung tetap 1% per tahun (pokok × 1% ÷ 12) dan direset setelah 12 bulan.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 p-3 flex flex-wrap items-center justify-between gap-3 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-sm bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-400">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate dark:text-slate-100">
                  {depositoData.fileName}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {depositoData.records.length} baris deposito • {depositoData.sheetCount} sheet bulanan
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-300 cursor-pointer transition dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 dark:border-slate-600">
                <Upload className="w-3.5 h-3.5" />
                {isLoading ? "Membaca..." : "Ganti File"}
                <input type="file" accept=".xlsx,.xls" onChange={handleFileInput} className="hidden" disabled={isLoading} />
              </label>
              <button
                type="button"
                onClick={handleRemove}
                className="px-3 py-1.5 rounded-sm bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold border border-rose-200 cursor-pointer transition dark:bg-rose-950/50 dark:hover:bg-rose-950 dark:text-rose-200 dark:border-rose-800"
              >
                Hapus
              </button>
            </div>
          </div>

          <div className="w-full grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Total Fee / Bulan</span>
                <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              </div>
              <p className="text-2xl font-semibold text-emerald-700 mt-2 dark:text-emerald-400">
                {formatCompactRp(summary.totalFee)}
              </p>
              <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                Sheet {selectedSheetInfo?.name || "-"}
              </p>
            </div>

            <div className="bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Rekening Aktif</span>
                <FileSpreadsheet className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              </div>
              <p className="text-2xl font-semibold text-slate-900 mt-2 dark:text-slate-100">{activeRecords.length}</p>
              <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                Deposito pada sheet terpilih
              </p>
            </div>

            <div className="bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Total Pokok Aktif</span>
                <Wallet className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              </div>
              <p className="text-2xl font-semibold text-slate-900 mt-2 dark:text-slate-100">
                {formatCompactRp(summary.totalPokok)}
              </p>
              <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                Fee flat 1% per tahun
              </p>
            </div>

            <div className="bg-white text-slate-900 rounded-sm border border-slate-300 p-4 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Penerima Fee</span>
                <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              </div>
              <p className="text-2xl font-semibold text-slate-900 mt-2 dark:text-slate-100">{summary.recipientCount}</p>
              <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-200 dark:text-slate-400 dark:border-slate-700">
                Penerima fee pada sheet terpilih
              </p>
            </div>
          </div>

          <div className="w-full bg-white text-slate-900 rounded-sm border border-slate-300 overflow-hidden dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
            <div className="p-3 sm:px-4 border-b border-slate-200 flex flex-wrap items-end justify-between gap-3 dark:border-slate-700">
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label htmlFor="deposito-sheet" className="block text-xs font-semibold text-slate-600 mb-1 dark:text-slate-400">
                    Sheet / Periode Pencairan
                  </label>
                  <select
                    id="deposito-sheet"
                    value={selectedSheet}
                    onChange={(event) => handleSheetChange(event.target.value)}
                    className="h-8 text-xs font-semibold border border-slate-300 rounded-sm px-2 py-1 bg-white text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {depositoData.sheets.map((sheet) => (
                      <option key={sheet.rawName} value={sheet.rawName} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {sheet.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="deposito-recipient" className="block text-xs font-semibold text-slate-600 mb-1 dark:text-slate-400">
                    Penerima Fee
                  </label>
                  <select
                    id="deposito-recipient"
                    value={recipientFilter}
                    onChange={(event) => handleRecipientChange(event.target.value)}
                    className="h-8 text-xs font-medium border border-slate-300 rounded-sm px-2 py-1 bg-white text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                      Semua Penerima
                    </option>
                    {depositoData.recipients.map((recipient) => (
                      <option key={recipient} value={recipient} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {recipient}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <label htmlFor="deposito-search" className="sr-only">
                    Cari nasabah atau rekening
                  </label>
                  <Search className="w-4 h-4 text-slate-500 absolute left-2.5 top-2 pointer-events-none dark:text-slate-400" />
                  <input
                    id="deposito-search"
                    type="text"
                    placeholder="Cari nasabah, rekening"
                    value={searchQuery}
                    onChange={(event) => handleSearchChange(event.target.value)}
                    className="h-8 pl-8 pr-7 w-56 text-xs border border-slate-300 rounded-sm bg-white text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-1.5 top-1.5 p-0.5 rounded-sm text-slate-500 hover:text-slate-900 hover:bg-slate-100 bg-white cursor-pointer dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 dark:bg-slate-900"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
                {filteredRecords.length} rekening • Total {formatRp(filteredFee)}
              </p>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-sm text-left tabular-nums border-collapse">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200 dark:bg-slate-950/50 dark:text-slate-400 dark:border-slate-700">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold min-w-[220px]">Nasabah / Rekening</th>
                    <th className="px-4 py-3.5 font-semibold">Penerima Fee</th>
                    <th className="px-4 py-3.5 font-semibold text-right">Jumlah Deposito</th>
                    <th className="px-4 py-3.5 font-semibold">Tgl Mulai</th>
                    <th className="px-4 py-3.5 font-semibold text-center">Tenor</th>
                    <th className="px-4 py-3.5 font-semibold">Status</th>
                    <th className="px-4 py-3.5 font-semibold text-center">Mulai Fee</th>
                    <th className="px-4 py-3.5 font-semibold text-right">Fee / Bulan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-slate-900 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-100">
                  {pagedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-slate-600 text-sm bg-white dark:text-slate-400 dark:bg-slate-900">
                        Tidak ada data fee deposito yang cocok dengan filter pada sheet ini.
                      </td>
                    </tr>
                  ) : (
                    pagedRecords.map((record) => {
                      const isCapped = record.tenor > 12;
                      return (
                        <tr key={record.id} className="bg-white hover:bg-emerald-50/60 dark:bg-slate-900 dark:hover:bg-slate-800/70">
                          <td className="px-5 py-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{record.namaNasabah}</div>
                            <div className="text-xs text-slate-600 dark:text-slate-400">{record.noRekening}</div>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-900 dark:text-slate-100">{record.penerimaFee}</td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">{formatRp(record.pokok)}</td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-900 dark:text-slate-100">{record.tglMulai}</td>
                          <td className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-400">{record.tenor} bln</td>
                          <td className="px-4 py-3">
                            <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-sm border bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700">
                              {record.keterangan}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {monthLabel(record.startMonthKey)}
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              {record.activeMonths} bln{isCapped ? " (maks 12)" : ""}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">{formatRp(record.monthlyFee)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filteredRecords.length > 0 && (
                  <tfoot className="bg-slate-50 text-slate-900 border-t-2 border-slate-200 font-semibold tabular-nums dark:bg-slate-950/60 dark:text-slate-100 dark:border-slate-700">
                    <tr>
                      <td colSpan={7} className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                        Total ({filteredRecords.length} Rekening)
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">{formatRp(filteredFee)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <Pagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredRecords.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              ariaLabel="Tabel Fee Deposito"
            />
          </div>

          <div className="w-full bg-emerald-50 border border-emerald-200 rounded-sm px-3 py-2 text-xs text-emerald-900 flex items-start gap-2 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
            <span>
              Aturan fee mengikuti Excel: fee per bulan tetap dari pokok × 1% ÷ 12, dibayarkan mulai bulan setelah pencairan, dan dibatasi maksimal 12 bulan. Tenor lebih dari 1 tahun direset setelah 12 bulan.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
