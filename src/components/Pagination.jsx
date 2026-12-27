import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

function getPageItems(page, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (page >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sorted = [...pages].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
  const items = [];
  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) {
      items.push(`ellipsis-${sorted[index - 1]}`);
    }
    items.push(value);
  });
  return items;
}

export default function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  itemLabel = "rekening",
  ariaLabel = "Pagination tabel",
}) {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);
  const pageItems = getPageItems(safePage, totalPages);

  const baseButtonClass =
    "inline-flex items-center justify-center min-w-[32px] h-8 px-2 rounded-sm border text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
  const idleButtonClass =
    "bg-white text-slate-700 border-slate-300 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800";
  const activeButtonClass =
    "bg-slate-900 text-white border-slate-900 dark:bg-slate-700 dark:text-white dark:border-slate-600";

  return (
    <div
      aria-label={ariaLabel}
      className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-400"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span>
          Menampilkan <strong className="text-slate-900 dark:text-slate-100">{startItem}–{endItem}</strong> dari{" "}
          <strong className="text-slate-900 dark:text-slate-100">{totalItems}</strong> {itemLabel}
        </span>
        <label className="inline-flex items-center gap-1.5">
          <span>Baris</span>
          <select
            aria-label={`Jumlah baris per halaman (${ariaLabel})`}
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 px-2 text-xs font-semibold border border-slate-300 rounded-sm bg-white text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={safePage <= 1}
          aria-label={`Halaman pertama (${ariaLabel})`}
          className={`${baseButtonClass} ${idleButtonClass}`}
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label={`Halaman sebelumnya (${ariaLabel})`}
          className={`${baseButtonClass} ${idleButtonClass}`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {pageItems.map((item) =>
          typeof item === "number" ? (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-label={`Halaman ${item} (${ariaLabel})`}
              aria-current={item === safePage ? "page" : undefined}
              className={`${baseButtonClass} ${item === safePage ? activeButtonClass : idleButtonClass}`}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="px-1 select-none text-slate-500 dark:text-slate-400">
              …
            </span>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label={`Halaman berikutnya (${ariaLabel})`}
          className={`${baseButtonClass} ${idleButtonClass}`}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={safePage >= totalPages}
          aria-label={`Halaman terakhir (${ariaLabel})`}
          className={`${baseButtonClass} ${idleButtonClass}`}
        >
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
