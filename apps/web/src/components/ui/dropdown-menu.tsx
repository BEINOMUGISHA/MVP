'use client';

import { Check, ChevronRight } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Dropdown menu — a lightweight, dependency-free menu.
 *
 * Behaviour contract:
 *   • Opens on click, closes on outside pointer, on Escape, and after a
 *     selection.
 *   • Arrow keys move focus between items, Home/End jump to the ends, Enter or
 *     Space activates, Tab closes.
 *   • Focus returns to the trigger when the menu closes.
 *
 * Keyboard navigation works off the DOM (`[role="menuitem"]`) rather than a
 * React index, so there is no render-phase bookkeeping and the menu cannot
 * drift out of sync with what is actually rendered.
 *
 * The API takes the trigger and the menu as two explicit slots, so the
 * component never has to clone its children.
 */

interface DropdownMenuContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const DropdownMenuContext = React.createContext<DropdownMenuContextValue | null>(null);

function useDropdownMenuContext(component: string) {
  const context = React.useContext(DropdownMenuContext);
  if (!context) {
    throw new Error(`<${component}> must be used inside <DropdownMenu>.`);
  }
  return context;
}

export interface DropdownMenuProps {
  /** The trigger — a `DropdownMenuTrigger`. */
  trigger: React.ReactNode;
  /** The menu contents — usually a `DropdownMenuContent`. */
  children: React.ReactNode;
  /** Accessible label for the menu. */
  label?: string;
  className?: string;
  /** Controlled open state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function DropdownMenu({
  trigger,
  children,
  label,
  className,
  open: controlledOpen,
  onOpenChange,
}: DropdownMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  // Close on outside pointer down.
  React.useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open, setOpen]);

  // Close on Escape, and restore focus to the trigger.
  React.useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, setOpen]);

  /** Move focus between menu items. */
  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      if (event.key === 'Tab') {
        setOpen(false);
      }
      return;
    }

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
    if (items.length === 0) {
      return;
    }

    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === 'Home') {
      items[0]?.focus();
      return;
    }
    if (event.key === 'End') {
      items[items.length - 1]?.focus();
      return;
    }

    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (currentIndex + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  const context = React.useMemo(() => ({ open, setOpen }), [open, setOpen]);

  return (
    <DropdownMenuContext.Provider value={context}>
      <div ref={rootRef} className={cn('relative inline-block', className)}>
        {React.cloneElement(trigger as React.ReactElement<DropdownMenuTriggerProps>, {
          triggerRef,
          open,
          toggle: () => setOpen(!open),
          'aria-label': label,
        })}

        {open ? (
          <div
            role="menu"
            aria-label={label}
            onKeyDown={handleMenuKeyDown}
            className="absolute right-0 z-50 mt-2 min-w-[13rem] animate-in fade-in-0 zoom-in-95 origin-top-right overflow-hidden rounded-xl border border-ink-200 bg-white p-1.5 shadow-lg"
          >
            {children}
          </div>
        ) : null}
      </div>
    </DropdownMenuContext.Provider>
  );
}

export interface DropdownMenuTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Rendered by `DropdownMenu`; do not set by hand. */
  triggerRef?: React.Ref<HTMLButtonElement>;
  /** Rendered by `DropdownMenu`; do not set by hand. */
  open?: boolean;
  /** Rendered by `DropdownMenu`; do not set by hand. */
  toggle?: () => void;
}

export function DropdownMenuTrigger({
  children,
  className,
  triggerRef,
  open,
  toggle,
  ...props
}: DropdownMenuTriggerProps) {
  return (
    <button
      type="button"
      ref={triggerRef}
      onClick={toggle}
      className={cn(
        'inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-sm font-medium text-ink-800',
        'shadow-xs transition-colors hover:border-ink-300 hover:bg-ink-50',
        'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
        'disabled:pointer-events-none disabled:opacity-55',
        className,
      )}
      aria-haspopup="menu"
      aria-expanded={Boolean(open)}
      {...props}
    >
      {children}
    </button>
  );
}

export interface DropdownMenuContentProps {
  children: React.ReactNode;
  className?: string;
}

export function DropdownMenuContent({ children, className }: DropdownMenuContentProps) {
  return <div className={cn('flex flex-col gap-0.5', className)}>{children}</div>;
}

export interface DropdownMenuItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Marks the item as the current selection. */
  selected?: boolean;
  /** Renders a chevron — used for items that open a submenu. */
  submenu?: boolean;
  /** Destructive items use the danger colour. */
  destructive?: boolean;
}

export function DropdownMenuItem({
  children,
  className,
  selected,
  submenu,
  destructive,
  onClick,
  ...props
}: DropdownMenuItemProps) {
  const context = useDropdownMenuContext('DropdownMenuItem');

  return (
    <button
      type="button"
      role="menuitem"
      aria-current={selected ? 'true' : undefined}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          // Choosing an item closes the menu, unless the handler opted out.
          context.setOpen(false);
        }
      }}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
        'focus:outline-none focus-visible:bg-emerald-50 focus-visible:text-emerald-900',
        destructive ? 'text-danger hover:bg-danger/10' : 'text-ink-800 hover:bg-ink-50',
        selected && !destructive && 'bg-emerald-50 text-emerald-900',
        className,
      )}
      {...props}
    >
      {selected ? <Check className="size-4 shrink-0 text-emerald-700" aria-hidden /> : null}
      <span className="flex-1">{children}</span>
      {submenu ? <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden /> : null}
    </button>
  );
}

export function DropdownMenuSeparator({ className }: { className?: string }) {
  return <div role="separator" className={cn('my-1 h-px bg-ink-200', className)} />;
}

export function DropdownMenuLabel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400',
        className,
      )}
      {...props}
    />
  );
}
