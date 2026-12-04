'use client';

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Toast — transient notifications.
 *
 * Rules the product follows:
 *   • One toast at a time for confirmations. The stack only grows for
 *     independent background events (an upload finishing, a listing going
 *     live).
 *   • Errors stay until dismissed; successes fade on their own.
 *   • Never a toast for information the user just asked for — inline
 *     messages are better for that.
 */

export type ToastVariant = 'default' | 'success' | 'warning' | 'danger' | 'info';

export interface ToastOptions {
  title: string;
  description?: React.ReactNode;
  variant?: ToastVariant;
  /** Milliseconds before auto-dismiss. `0` keeps it until dismissed. */
  duration?: number;
  /** Optional action button, e.g. "Undo". */
  action?: { label: string; onClick: () => void };
}

interface ToastRecord extends ToastOptions {
  id: number;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void;
  dismiss: (id: number) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, { icon: React.ElementType; accent: string }> = {
  default: { icon: Info, accent: 'text-emerald-700 bg-emerald-50' },
  success: { icon: CheckCircle2, accent: 'text-green-700 bg-green-50' },
  warning: { icon: AlertTriangle, accent: 'text-warning-dark bg-warning/15' },
  danger: { icon: XCircle, accent: 'text-danger bg-danger/10' },
  info: { icon: Info, accent: 'text-info-dark bg-info/10' },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastRecord[]>([]);
  const counter = React.useRef(0);
  const timers = React.useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = React.useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = React.useCallback(
    (options: ToastOptions) => {
      counter.current += 1;
      const id = counter.current;
      const variant = options.variant ?? 'default';
      const duration = options.duration ?? (variant === 'danger' ? 0 : 5000);

      setToasts((current) => [...current, { ...options, id, variant }]);

      if (duration > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), duration),
        );
      }
    },
    [dismiss],
  );

  React.useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const value = React.useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:top-0 sm:items-end sm:justify-start"
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} toast={item} onDismiss={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * Access the toast queue. Returns a no-op when no provider is mounted so
 * components can call it defensively.
 */
export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    return { toast: () => undefined, dismiss: () => undefined };
  }
  return context;
}

function ToastCard({ toast, onDismiss }: { toast: ToastRecord; onDismiss: () => void }) {
  const { icon: Icon, accent } = VARIANT_STYLES[toast.variant];

  return (
    <div
      role={toast.variant === 'danger' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-ink-200 bg-white p-4 shadow-lg',
        'animate-in fade-in-0 slide-in-from-bottom-2 duration-200 sm:slide-in-from-right-2',
      )}
    >
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', accent)}>
        <Icon className="size-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-900">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{toast.description}</p>
        ) : null}
        {toast.action ? (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismiss();
            }}
            className="mt-2 text-[13px] font-semibold text-emerald-700 underline-offset-4 hover:underline"
          >
            {toast.action.label}
          </button>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="-m-1 flex size-7 shrink-0 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
