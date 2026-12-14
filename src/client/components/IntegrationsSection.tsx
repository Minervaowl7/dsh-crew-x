import type { ReactNode } from 'react';
import {
  AGY_ALL_PERMISSION_RULES,
  AGY_SAFE_PERMISSION_RULES,
  agyDesktopPermissionsText,
} from '../agy-permissions-view';
import type { Copy } from '../copy';
import { S } from '../styles';
import type { InstallStatus } from '../types';

export function IntegrationsSection({
  copy,
  status,
  busy,
  act,
  agyAllowSafe,
  setAgyAllowSafe,
  agyAllowDispatch,
  setAgyAllowDispatch,
  agyCopyState,
  copyAgyRules,
}: {
  copy: Copy;
  status: InstallStatus | null;
  busy: boolean;
  act: (target: string, confirmName?: string, extraBody?: Record<string, unknown>) => Promise<void>;
  agyAllowSafe: boolean;
  setAgyAllowSafe: (v: boolean) => void;
  agyAllowDispatch: boolean;
  setAgyAllowDispatch: (v: boolean) => void;
  agyCopyState: string | null;
  copyAgyRules: (key: string, value: string) => Promise<void>;
}) {
  const integrationRow = (
    name: string,
    installed: boolean,
    extra: ReactNode,
    installTarget: string,
    uninstallTarget: string,
    tips: { install: string; update: string; restore: string },
  ) => (
    <div style={S.card}>
      <span style={{ fontWeight: 600, fontSize: 13, minWidth: 92 }}>{name}</span>
      <span style={S.chip(installed)}>{installed ? `● ${copy.installed}` : `○ ${copy.notInstalled}`}</span>
      {extra}
      <span style={{ flex: 1 }} />
      {!installed && <button style={S.btn} title={tips.install} disabled={busy} onClick={() => { void act(installTarget); }}>{copy.install}</button>}
      {installed && <button style={S.btn} title={tips.update} disabled={busy} onClick={() => { void act(installTarget); }}>{copy.update}</button>}
      {installed && <button style={{ ...S.btn, opacity: 0.75 }} title={tips.restore} disabled={busy} onClick={() => { void act(uninstallTarget, name); }}>{copy.restore}</button>}
    </div>
  );

  const agyInstalled = !!status?.agy?.installed;
  const agyMode = status?.agy?.permissions?.mode;
  const agyModeLabel = agyMode ? (copy.agyPermChips[agyMode] ?? agyMode) : null;
  const agyPayload = { allowSafePermissions: agyAllowSafe, allowDispatchPermissions: agyAllowDispatch };
  const selectedRulesText = agyDesktopPermissionsText(agyAllowSafe, agyAllowDispatch);
  const safeRulesText = AGY_SAFE_PERMISSION_RULES.join('\n');
  const allRulesText = AGY_ALL_PERMISSION_RULES.join('\n');
  const agyTips = copy.tips.agy;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {integrationRow(
        'Claude Code',
        !!status?.claude?.installed,
        status?.claude?.installed ? <span style={S.chip(!!status?.claude?.hud)}>{copy.hud}</span> : null,
        'claude',
        'claude-uninstall',
        copy.tips.claude,
      )}
      {integrationRow('Codex', !!status?.codex?.installed, null, 'codex', 'codex-uninstall', copy.tips.codex)}

      <div style={{ ...S.card, flexDirection: 'column' as const, alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const }}>
          <span style={{ fontWeight: 600, fontSize: 13, minWidth: 92 }}>Antigravity</span>
          <span style={S.chip(agyInstalled)}>{agyInstalled ? `● ${copy.installed}` : `○ ${copy.notInstalled}`}</span>
          {agyInstalled && agyModeLabel && (
            <span style={S.chip(agyMode !== 'none')}>{agyModeLabel}</span>
          )}
          <span style={{ flex: 1 }} />
          {!agyInstalled && (
            <button style={S.btn} title={agyTips.install} disabled={busy}
              onClick={() => { void act('agy', undefined, agyPayload); }}>{copy.install}</button>
          )}
          {agyInstalled && (
            <button style={S.btn} title={agyTips.update} disabled={busy}
              onClick={() => { void act('agy', undefined, agyPayload); }}>{copy.update}</button>
          )}
          {agyInstalled && (
            <button style={{ ...S.btn, opacity: 0.75 }} title={agyTips.restore} disabled={busy}
              onClick={() => { void act('agy-uninstall', 'Antigravity'); }}>{copy.restore}</button>
          )}
        </div>
        <div style={{ borderTop: '1px solid rgba(128,128,128,0.16)', paddingTop: 9, display: 'flex', flexDirection: 'column' as const, gap: 8 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, opacity: 0.8 }}>{copy.agyPermsTitle}</div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 7, cursor: 'pointer', fontSize: 12 }}>
            <input type="checkbox" style={{ marginTop: 3 }} checked={agyAllowSafe}
              onChange={(e) => setAgyAllowSafe(e.target.checked)} />
            <span>
              <span>{copy.agyPermsSafe}</span>
              <div style={{ ...S.mono, fontSize: 11, opacity: 0.6 }}>{copy.agyPermsSafeDesc}</div>
            </span>
          </label>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 7, cursor: 'pointer', fontSize: 12 }}>
            <input type="checkbox" style={{ marginTop: 3 }} checked={agyAllowDispatch}
              onChange={(e) => setAgyAllowDispatch(e.target.checked)} />
            <span>
              <span>{copy.agyPermsDispatch}</span>
              <div style={{ ...S.mono, fontSize: 11, opacity: 0.6 }}>{copy.agyPermsDispatchDesc}</div>
            </span>
          </label>
          <div style={{ borderTop: '1px dashed rgba(128,128,128,0.2)', paddingTop: 8, display: 'flex', flexDirection: 'column' as const, gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' as const }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, opacity: 0.8 }}>{copy.agyDesktopTitle}</span>
              <span style={{ flex: 1 }} />
              <button type="button" style={{ ...S.btn, padding: '2px 9px', fontSize: 11.5 }}
                disabled={!selectedRulesText}
                onClick={() => { void copyAgyRules('selected', selectedRulesText); }}>
                {agyCopyState === 'selected' ? `✓ ${copy.copied}` : copy.copyBtn}
              </button>
              <button type="button" style={{ ...S.btn, padding: '2px 9px', fontSize: 11.5, opacity: 0.85 }}
                onClick={() => { void copyAgyRules('safe', safeRulesText); }}>
                {agyCopyState === 'safe' ? `✓ ${copy.copied}` : copy.copySafeBtn}
              </button>
              <button type="button" style={{ ...S.btn, padding: '2px 9px', fontSize: 11.5, opacity: 0.85 }}
                onClick={() => { void copyAgyRules('all', allRulesText); }}>
                {agyCopyState === 'all' ? `✓ ${copy.copied}` : copy.copyAllBtn}
              </button>
            </div>
            <div style={{ fontSize: 11, opacity: 0.6 }}>{copy.agyDesktopHint}</div>
            <textarea
              readOnly
              rows={selectedRulesText ? Math.min(8, selectedRulesText.split('\n').length) : 2}
              value={selectedRulesText}
              placeholder={copy.agyDesktopEmpty}
              style={{
                ...S.input, ...S.mono, width: '100%', boxSizing: 'border-box' as const,
                fontSize: 11.5, resize: 'none' as const, opacity: selectedRulesText ? 0.9 : 0.65,
              }}
            />
          </div>
        </div>
      </div>

      {integrationRow('Grok', !!status?.grok?.installed, null, 'grok', 'grok-uninstall', copy.tips.grok)}
    </div>
  );
}
