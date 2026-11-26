import { useEffect, useRef, useState } from 'react';
import type { IconName } from './Icon';
import { Icon } from './Icon';

export type MenuItem = {
  key: string;
  label: string;
  icon?: IconName;
  onSelect: () => void;
  disabled?: boolean;
  separatorBefore?: boolean;
};

type MenuButtonProps = {
  label: string;
  ariaLabel?: string;
  items: MenuItem[];
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'ghost' | 'icon';
  align?: 'left' | 'right';
  className?: string;
  disabled?: boolean;
};

const variantClasses = {
  primary:
    'inline-flex items-center gap-1.5 rounded border border-accent-strong bg-accent-strong px-2.5 py-1.5 text-sm font-medium text-white hover:brightness-110',
  secondary:
    'inline-flex items-center gap-1.5 rounded border border-line-strong bg-surface px-2.5 py-1.5 text-sm text-ink hover:bg-surface-2',
  ghost:
    'inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink',
  icon: 'inline-flex h-8 w-8 items-center justify-center rounded border border-line-strong bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
};

export function MenuButton({
  label,
  ariaLabel,
  items,
  icon,
  variant = 'ghost',
  align = 'right',
  className = '',
  disabled = false,
}: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      const first = items.findIndex((item) => !item.disabled);
      setActiveIndex(first);
      window.requestAnimationFrame(() => {
        if (first >= 0) itemRefs.current[first]?.focus();
      });
    } else {
      setActiveIndex(-1);
    }
  }, [open]);

  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const move = (direction: 1 | -1) => {
    if (items.length === 0) return;
    let index = activeIndex;
    for (let step = 0; step < items.length; step += 1) {
      index = (index + direction + items.length) % items.length;
      if (!items[index]?.disabled) {
        setActiveIndex(index);
        itemRefs.current[index]?.focus();
        return;
      }
    }
  };

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      const first = items.findIndex((item) => !item.disabled);
      if (first >= 0) {
        setActiveIndex(first);
        itemRefs.current[first]?.focus();
      }
    } else if (event.key === 'End') {
      event.preventDefault();
      for (let index = items.length - 1; index >= 0; index -= 1) {
        if (!items[index]?.disabled) {
          setActiveIndex(index);
          itemRefs.current[index]?.focus();
          break;
        }
      }
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div className={`relative ${className}`} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className={variantClasses[variant]}
        aria-label={ariaLabel ?? label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {icon ? <Icon name={icon} size={15} /> : null}
        {variant !== 'icon' ? <span>{label}</span> : null}
        {variant !== 'icon' ? <Icon name="chevron-down" size={13} /> : null}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={ariaLabel ?? label}
          className={`absolute z-50 mt-1.5 min-w-[230px] rounded-md border border-line-strong bg-surface py-1 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item, index) => (
            <div key={item.key}>
              {item.separatorBefore ? (
                <div role="separator" className="my-1 border-t border-line" />
              ) : null}
              <button
                type="button"
                role="menuitem"
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                disabled={item.disabled}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-surface-2 focus-visible:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45"
                onClick={() => {
                  item.onSelect();
                  close();
                }}
              >
                {item.icon ? <Icon name={item.icon} size={15} /> : <span className="w-[15px]" />}
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
