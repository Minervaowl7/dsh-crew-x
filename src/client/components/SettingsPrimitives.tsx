import type { ReactNode } from 'react';
import type { Copy } from '../copy';
import { S } from '../styles';

/** Card: title + one-line description header, then its fields. */
export function CardBlock({ text, fields, gridded = true }: {
  text: { t: string; d: string };
  fields: ReactNode;
  gridded?: boolean;
}) {
  return (
    <div style={S.block}>
      <div>
        <div style={S.settingTitle}>{text.t}</div>
        <div style={S.settingDesc}>{text.d}</div>
      </div>
      {gridded ? <div style={S.blockGrid}>{fields}</div> : fields}
    </div>
  );
}

/** Clickable section header that toggles its section's collapsed state. */
export function SectionHeader({ text, collapsed, toggle, copy }: {
  text: string;
  collapsed: boolean;
  toggle: () => void;
  copy: Copy;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={!collapsed}
      title={collapsed ? copy.expand : copy.collapse}
      onClick={toggle}
      onKeyDown={(e: any) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}
      style={{ ...S.section, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' as const }}
    >
      <span aria-hidden="true" style={{ fontSize: 11, width: 12, flexShrink: 0, textAlign: 'center' as const, opacity: 0.85 }}>{collapsed ? '▸' : '▾'}</span>
      <span>{text}</span>
    </div>
  );
}
