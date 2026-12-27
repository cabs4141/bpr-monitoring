import { useLayoutEffect, useRef } from 'react';
import { formatThousandId, parseFlexibleNumber } from '../utils/formatters';

const MAX_DIGITS = 15;

const countDigitsBefore = (text, cursorPos) => {
  let count = 0;
  const limit = Math.max(0, Math.min(cursorPos ?? text.length, text.length));
  for (let i = 0; i < limit; i += 1) {
    if (/\d/.test(text[i])) count += 1;
  }
  return count;
};

const findCursorForDigitCount = (text, digitCount) => {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (/\d/.test(text[i])) {
      seen += 1;
      if (seen === digitCount) return i + 1;
    }
  }
  return text.length;
};

/**
 * Input nominal Rupiah dengan separator ribuan titik (id-ID) dan penjagaan posisi kursor.
 */
export default function CurrencyInput({
  value,
  onChange,
  ariaLabel,
  placeholder = '0',
  className = '',
  wrapperClassName = 'w-44',
  readOnly = false,
}) {
  const inputRef = useRef(null);
  const pendingDigitsBeforeRef = useRef(null);
  const displayValue = formatThousandId(value);

  useLayoutEffect(() => {
    if (pendingDigitsBeforeRef.current === null) return;
    const inputEl = inputRef.current;
    const targetDigits = pendingDigitsBeforeRef.current;
    pendingDigitsBeforeRef.current = null;

    if (inputEl && document.activeElement === inputEl) {
      const nextPos = findCursorForDigitCount(displayValue, targetDigits);
      inputEl.setSelectionRange(nextPos, nextPos);
    }
  }, [displayValue]);

  const emitDigits = (digits, digitsBeforeCursor) => {
    const trimmedDigits = digits.slice(0, MAX_DIGITS);
    const nextNum = trimmedDigits ? Number(trimmedDigits) : 0;
    pendingDigitsBeforeRef.current = Math.min(digitsBeforeCursor, trimmedDigits.length);
    onChange(nextNum);
  };

  const handleChange = (e) => {
    if (readOnly) return;
    const raw = e.target.value;
    const cursorPos = e.target.selectionStart ?? raw.length;
    const digitsBefore = countDigitsBefore(raw, cursorPos);
    const digits = raw.replace(/[^\d]/g, '');
    emitDigits(digits, digitsBefore);
  };

  const handleKeyDown = (e) => {
    if (readOnly) return;
    const inputEl = e.currentTarget;
    const start = inputEl.selectionStart ?? 0;
    const end = inputEl.selectionEnd ?? 0;
    if (start !== end) return;

    // Pastikan Backspace/Delete tepat di sebelah titik separator tetap menghapus digit di sebelahnya
    if (e.key === 'Backspace' && start > 0 && displayValue[start - 1] === '.') {
      e.preventDefault();
      const digitsBefore = countDigitsBefore(displayValue, start);
      const rawDigits = displayValue.replace(/[^\d]/g, '');
      if (digitsBefore > 0) {
        const nextDigits = rawDigits.slice(0, digitsBefore - 1) + rawDigits.slice(digitsBefore);
        emitDigits(nextDigits, digitsBefore - 1);
      }
    } else if (e.key === 'Delete' && start < displayValue.length && displayValue[start] === '.') {
      e.preventDefault();
      const digitsBefore = countDigitsBefore(displayValue, start);
      const rawDigits = displayValue.replace(/[^\d]/g, '');
      if (digitsBefore < rawDigits.length) {
        const nextDigits = rawDigits.slice(0, digitsBefore) + rawDigits.slice(digitsBefore + 1);
        emitDigits(nextDigits, digitsBefore);
      }
    }
  };

  const handlePaste = (e) => {
    if (readOnly) return;
    const pasted = e.clipboardData?.getData('text');
    if (!pasted) return;
    e.preventDefault();

    const parsedNum = Math.max(0, Math.round(parseFlexibleNumber(pasted)));
    const pastedDigits = parsedNum > 0 ? String(parsedNum) : '';

    const inputEl = e.currentTarget;
    const start = inputEl.selectionStart ?? displayValue.length;
    const end = inputEl.selectionEnd ?? displayValue.length;

    const beforeDigits = displayValue.slice(0, start).replace(/[^\d]/g, '');
    const afterDigits = displayValue.slice(end).replace(/[^\d]/g, '');
    const combinedDigits = beforeDigits + pastedDigits + afterDigits;

    emitDigits(combinedDigits, beforeDigits.length + pastedDigits.length);
  };

  return (
    <div className={`relative ${wrapperClassName}`}>
      <span
        aria-hidden="true"
        className={`absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold select-none pointer-events-none ${
          readOnly ? 'text-slate-500 dark:text-slate-400' : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        Rp
      </span>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        aria-readonly={readOnly || undefined}
        readOnly={readOnly}
        tabIndex={readOnly ? -1 : undefined}
        title={readOnly ? 'Terisi otomatis dari file angsuran' : undefined}
        onMouseDown={readOnly ? (e) => e.preventDefault() : undefined}
        value={readOnly ? displayValue || '0' : displayValue}
        placeholder={placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        className={`w-full pl-8 pr-2.5 py-1.5 text-right border rounded-sm text-sm font-semibold placeholder:text-slate-400 tabular-nums focus:outline-none dark:placeholder:text-slate-500 ${className} ${
          readOnly
            ? 'border-slate-300 bg-slate-100 text-slate-700 cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            : 'border-slate-300 bg-white text-slate-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100'
        }`}
      />
    </div>
  );
}
