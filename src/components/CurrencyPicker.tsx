import {Check, ChevronDown} from 'lucide-react';
import {type CSSProperties, useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  CURRENCIES,
  type CurrencyCode,
  getCurrency,
} from '../lib/currencies';
import {saveCurrency} from '../lib/storage';

interface CurrencyPickerProps {
  value: CurrencyCode;
  onChange: (code: CurrencyCode) => void;
  variant?: 'amount' | 'subtle';
  align?: 'left' | 'right';
}

export function CurrencyPicker({
  value,
  onChange,
  variant = 'amount',
  align = 'right',
}: CurrencyPickerProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = getCurrency(value);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = 256;
    const maxHeight = Math.min(320, window.innerHeight - rect.bottom - 20);
    const openUp = maxHeight < 180 && rect.top > 240;

    let left = align === 'right' ? rect.right - width : rect.left;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));

    if (openUp) {
      setMenuStyle({
        position: 'fixed',
        left: `${left}px`,
        bottom: `${window.innerHeight - rect.top + 8}px`,
        width: `${width}px`,
        maxHeight: `${Math.min(300, rect.top - 20)}px`,
        zIndex: 9999,
      });
    } else {
      setMenuStyle({
        position: 'fixed',
        left: `${left}px`,
        top: `${rect.bottom + 8}px`,
        width: `${width}px`,
        maxHeight: `${Math.max(180, maxHeight)}px`,
        zIndex: 9999,
      });
    }
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const handleSelect = (code: CurrencyCode) => {
    saveCurrency(code);
    onChange(code);
    setOpen(false);
  };

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select currency (${selected.code})`}
        className={
          variant === 'amount'
            ? 'inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-3 py-1.5 text-xs font-semibold tracking-tight text-zinc-900 backdrop-blur-md transition-all hover:border-violet-400/60 hover:bg-zinc-200/80 active:scale-95 whitespace-nowrap dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-50 dark:hover:border-violet-400/40 dark:hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400'
            : 'inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-zinc-200 bg-white/90 px-3 py-1 text-xs font-semibold tracking-tight text-zinc-800 backdrop-blur-md transition-all hover:border-zinc-300 hover:text-zinc-950 active:scale-95 whitespace-nowrap dark:border-white/10 dark:bg-[#111113]/90 dark:text-zinc-200 dark:hover:border-white/20 dark:hover:text-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400'
        }
      >
        <span aria-hidden="true" className="text-sm leading-none">
          {selected.flag}
        </span>
        <span className="font-mono">{selected.code}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-500 transition-transform duration-150 dark:text-zinc-400 ${
            open ? 'rotate-180 text-violet-500 dark:text-violet-300' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label="Choose currency"
            style={menuStyle}
            className="animate-splitzo-pop overflow-y-auto no-scrollbar rounded-2xl border border-zinc-200 bg-white/98 p-1.5 shadow-2xl shadow-zinc-900/20 backdrop-blur-xl dark:border-white/10 dark:bg-[#111113]/98 dark:shadow-black/80"
          >
            <div className="space-y-0.5">
              {CURRENCIES.map((currency) => {
                const isSelected = currency.code === value;
                return (
                  <button
                    key={currency.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(currency.code);
                    }}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-all active:scale-[0.98] ${
                      isSelected
                        ? 'bg-violet-500/15 text-zinc-950 dark:bg-violet-500/20 dark:text-zinc-50'
                        : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span aria-hidden="true" className="text-base leading-none shrink-0">
                        {currency.flag}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-xs font-semibold tracking-tight">
                          <span className="font-mono">{currency.code}</span>
                          <span className="font-normal text-zinc-500 dark:text-zinc-400">
                            {currency.symbol}
                          </span>
                        </span>
                        <span className="block truncate text-[11px] text-zinc-500">
                          {currency.name}
                        </span>
                      </span>
                    </span>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
