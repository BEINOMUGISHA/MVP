'use client';

import { X } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Dialog — modal overlays built on the native `<dialog>` element.
 *
 * Using the platform primitive buys focus trapping, `Escape` handling,
 * inert background content and the top layer for free, and it behaves
 * correctly on mobile browsers, where a hand-rolled overlay often does not.
 *
 * Layout: on phones the dialog is a bottom sheet (edge to edge, anchored
 * to the bottom); from `sm` up it becomes a centred panel.
 */

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  /** Accessible name for the dialog. */
  label?: string;
  className?: string;
  /** Hide the default close button when the dialog supplies its own actions. */
  showCloseButton?: boolean;
}

export function Dialog({
  open,
  onOpenChange,
  children,
  label,
  className,
  showCloseButton = true,
}: DialogProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      onClose={() => onOpenChange(false)}
      onCancel={(event) => {
        event.preventDefault();
        onOpenChange(false);
      }}
      className={cn(
        'w-full max-w-full bg-transparent p-0 text-ink-900 backdrop:bg-emerald-950/50',
        'sm:mx-auto sm:my-auto sm:max-w-lg',
        className,
      )}
    >
      <div
        className={cn(
          'flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl',
          'sm:max-h-[85vh] sm:rounded-2xl sm:border sm:border-ink-200',
          'animate-in fade-in-0 slide-in-from-bottom-4 duration-200 sm:zoom-in-95 sm:slide-in-from-bottom-0',
        )}
      >
        {showCloseButton ? (
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close dialog"
            className="absolute right-4 top-4 z-10 flex size-8 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
        {children}
      </div>
    </dialog>
  );
}

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'relative flex flex-col gap-1.5 border-b border-ink-100 px-6 pb-5 pt-6',
        className,
      )}
      {...props}
    />
  );
}

export function DialogTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn('font-display text-h3 font-bold tracking-[-0.014em] text-ink-900', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-body-sm text-ink-500', className)} {...props} />;
}

export function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex-1 overflow-y-auto px-6 py-5', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 border-t border-ink-100 bg-ink-50/60 px-6 py-4',
        'sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  );
}
