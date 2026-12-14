import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { S } from '../styles';

export interface SelectOption<T extends string = string> {
  value: T;
  label?: string;
}

export function CustomSelect<T extends string = string>({ value, options, onChange, minWidth }: {
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (v: T) => void;
  minWidth?: number;
}) {
  const [open, setOpen] = useState<{ left: number; top: number; bottom: number; width: number; up: boolean } | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const t = setTimeout(() => document.addEventListener('mousedown', close), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);
  return (
    <>
      <button
        type="button"
        style={{ ...S.input, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', minWidth: minWidth ?? 92, width: '100%', boxSizing: 'border-box' as const, justifyContent: 'space-between' }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const up = window.innerHeight - r.bottom < 240;
          setOpen({ left: r.left, top: r.bottom + 4, bottom: window.innerHeight - r.top + 4, width: Math.max(r.width, 130), up });
        }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current?.label ?? value}</span>
        <span style={{ opacity: 0.5, fontSize: 10 }}>▾</span>
      </button>
      {open && createPortal(
        <div
          style={{
            position: 'fixed', left: open.left, ...(open.up ? { bottom: open.bottom } : { top: open.top }),
            minWidth: open.width, zIndex: 9999, background: 'Canvas', color: 'CanvasText',
            border: '1px solid rgba(128,128,128,0.3)', borderRadius: 8,
            boxShadow: '0 8px 28px rgba(0,0,0,0.22)', padding: 4, maxHeight: 240, overflowY: 'auto',
          }}
          onMouseDown={(e) => e.stopPropagation()}>
          {options.map((o) => (
            <div
              key={o.value}
              onClick={() => { onChange(o.value); setOpen(null); }}
              style={{
                padding: '5px 10px', borderRadius: 5, cursor: 'pointer', fontSize: 12.5, whiteSpace: 'nowrap',
                background: o.value === value ? 'rgba(128,128,128,0.16)' : 'transparent',
                display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(128,128,128,0.24)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = o.value === value ? 'rgba(128,128,128,0.16)' : 'transparent'; }}>
              <span>{o.label ?? o.value}</span>
              {o.value === value && <span style={{ opacity: 0.6, fontSize: 11 }}>✓</span>}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
