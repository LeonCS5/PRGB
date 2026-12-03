import React, { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { openModalLayer } from '../context/historyLayers';
import type { NavActionId, NavEntry } from './navModel';

const ITEM = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-ink-800 focus-visible:bg-ink-800';

export const EntryContent: React.FC<{ entry: NavEntry }> = ({ entry: { icon: Icon, label, hint } }) => (
  <>
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink-600 bg-ink-950 text-amp-300"><Icon size={17} aria-hidden="true" /></span>
    <span className="min-w-0">
      <span className="block text-sm font-bold text-ink-100">{label}</span>
      {hint && <span className="block text-xs leading-4 text-ink-300">{hint}</span>}
    </span>
  </>
);

export interface EntryItemProps {
  entry: NavEntry;
  onSelect: (id: NavActionId, event: React.MouseEvent) => void;
  role?: 'menuitem';
  className?: string;
}

/** One place of the site: a link when it has an address of its own, a button otherwise. */
export const EntryItem: React.FC<EntryItemProps> = ({ entry, onSelect, role, className = '' }) => (
  entry.href
    ? (
      <a role={role} href={entry.href} {...(entry.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        onClick={(event) => onSelect(entry.id, event)} className={ITEM + ' ' + className}>
        <EntryContent entry={entry} />
      </a>
    )
    : (
      <button type="button" role={role} onClick={(event) => onSelect(entry.id, event)} className={ITEM + ' ' + className}>
        <EntryContent entry={entry} />
      </button>
    )
);

export interface MenuButtonProps {
  label: React.ReactNode;
  ariaLabel?: string;
  menuLabel: string;
  current?: boolean; // the screen on is one of this menu's
  align?: 'left' | 'right';
  chevron?: boolean;
  className?: string;
  buttonClassName?: string;
  // Receives how to close the menu
  children: (close: () => void) => React.ReactNode;
}

const menuItems = (panel: HTMLElement | null): HTMLElement[] =>
  panel ? [...panel.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter((item) => item.getClientRects().length > 0) : [];

/**
 * A drop-down of the top menu with the keyboard of a menu: arrows, Home, End, Esc, and left/right between menus. It
 * owns an entry of the browser's history while open, so the back button closes it first (see historyLayers.ts).
 */
export const MenuButton: React.FC<MenuButtonProps> = ({
  label, ariaLabel, menuLabel, current = false, align = 'left', chevron = true, className = '', buttonClassName = '', children
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = () => setOpen(false);
  const closeFromOutside = useEffectEvent(close);
  const closeFromBack = useEffectEvent(() => {
    if (rootRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
    setOpen(false);
  });

  useEffect(() => {
    if (!open) return;
    const dropLayer = openModalLayer(() => closeFromBack());
    menuItems(panelRef.current)[0]?.focus({ preventScroll: true });
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeFromOutside();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      dropLayer();
    };
  }, [open]);

  const sibling = (step: number) => {
    const triggers = [...(rootRef.current?.closest('[data-menubar]')?.querySelectorAll<HTMLElement>('[data-menu-trigger]') ?? [])]
      .filter((item) => item.getClientRects().length > 0);
    const index = triggers.indexOf(triggerRef.current as HTMLElement);
    triggers[(index + step + triggers.length) % triggers.length]?.focus();
  };

  const onTriggerKey = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setOpen(false);
      sibling(event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    }
  };

  const onPanelKey = (event: React.KeyboardEvent) => {
    const items = menuItems(panelRef.current);
    const index = items.indexOf(document.activeElement as HTMLElement);
    const moveTo = (next: number) => {
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    };
    if (event.key === 'ArrowDown') moveTo(index + 1);
    else if (event.key === 'ArrowUp') moveTo(index - 1);
    else if (event.key === 'Home') moveTo(0);
    else if (event.key === 'End') moveTo(items.length - 1);
    else if (event.key === 'Escape') {
      event.preventDefault();
      triggerRef.current?.focus();
      close();
    } else if (event.key === 'Tab') {
      triggerRef.current?.focus();
      close();
    }
    else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setOpen(false);
      sibling(event.key === 'ArrowRight' ? 1 : -1);
    }
  };

  return (
    <div ref={rootRef} className={'relative ' + className}>
      <button ref={triggerRef} type="button" data-menu-trigger aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={ariaLabel} aria-current={current ? 'page' : undefined} onClick={() => setOpen(!open)} onKeyDown={onTriggerKey}
        className={'menu-trigger flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-bold whitespace-nowrap text-ink-100 transition hover:bg-ink-800 hover:text-amp-300 ' + buttonClassName}>
        {label}
        {chevron && <ChevronDown size={14} aria-hidden="true" className={'shrink-0 opacity-70 ' + (open ? 'rotate-180' : '')} />}
      </button>
      {open && (
        <div ref={panelRef} id={id} role="menu" aria-label={menuLabel} tabIndex={-1} onKeyDown={onPanelKey}
          // Before the item runs: the trigger gets the focus, so what the item opens comes back to it when it closes
          onClickCapture={() => triggerRef.current?.focus()}
          className={'menu-panel ' + (align === 'right' ? 'right-0' : 'left-0')}>
          {children(close)}
        </div>
      )}
    </div>
  );
};
