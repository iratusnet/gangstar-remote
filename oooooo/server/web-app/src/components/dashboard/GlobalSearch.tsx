import { useState, useEffect, useRef, useMemo, useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconSearch } from './navIcons';
import { X, SlidersHorizontal, CornerDownLeft } from 'lucide-react';
import { devicesAPI } from '../../services/api';
import type { Device } from '../../types';
import { useTranslation } from '../../utils/i18n';

// Normaliza para busca sem acento/caixa: "dispositivo" acha "Dispositivos"
const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

type TabKey = 'all' | 'devices' | 'pages';

interface Entry {
  key: string;
  title: string;
  subtitle?: string;
  icon: string;
  iconBg: string;
  path: string;
  kind: 'devices' | 'pages';
}

// Command palette branco no estilo da referência (busca global do painel).
// Clique no pill da sidebar ou Ctrl+K abre; Esc fecha; setas navegam; Enter abre.
export default function GlobalSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<TabKey>('all');
  const [sel, setSel] = useState(0);
  const [devices, setDevices] = useState<Device[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setDevices(await devicesAPI.getAll());
    } catch { /* busca segue com páginas */ }
  }, []);

  useEffect(() => {
    load();
    const iv = setInterval(load, 15000);
    return () => clearInterval(iv);
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setSel(0);
    const tmr = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(tmr);
  }, [open, q, tab]);

  const pages = useMemo<Entry[]>(() => [
    { key: 'overview', title: t('sidebar.overview'), subtitle: 'Visão geral e monitoramento ao vivo', icon: '📊', iconBg: '#3b82f6', path: '/overview', kind: 'pages' },
    { key: 'devices', title: t('sidebar.devices'), subtitle: 'Lista de aparelhos conectados', icon: '📱', iconBg: '#10b981', path: '/dashboard', kind: 'pages' },
    { key: 'windows', title: t('sidebar.windows'), subtitle: 'Agentes e controle remoto Windows', icon: '🖥️', iconBg: '#6366f1', path: '/win-builder', kind: 'pages' },
    { key: 'apk_studio', title: t('sidebar.apk_studio'), subtitle: 'Gerar APK personalizado', icon: '🛠️', iconBg: '#f59e0b', path: '/apk-studio', kind: 'pages' },
    { key: 'apk_builder', title: t('sidebar.apk_builder'), subtitle: 'Criar APK rápido', icon: '📦', iconBg: '#14b8a6', path: '/build-apk', kind: 'pages' },
    { key: 'bypass', title: t('sidebar.bypass'), subtitle: 'Empacotar e disfarçar APK', icon: '🚀', iconBg: '#ec4899', path: '/apk-bypass', kind: 'pages' },
    { key: 'telegram', title: 'Crypter Telegram', subtitle: 'Configurar bot e notificações', icon: '✈️', iconBg: '#0ea5e9', path: '/telegram', kind: 'pages' },
    { key: 'settings', title: t('sidebar.settings'), subtitle: 'Perfil, idioma e cor do sistema', icon: '⚙️', iconBg: '#64748b', path: '/settings', kind: 'pages' },
  ], [t]);

  const deviceHits = useMemo(() => {
    const nq = norm(q.trim());
    return devices
      .filter((d) => {
        const nome = (d as any).custom_name || [d.manufacturer, d.model].filter(Boolean).join(' ');
        return (
          !nq ||
          norm(nome).includes(nq) ||
          norm(d.device_id).includes(nq) ||
          norm((d as any).ip_address || '').includes(nq)
        );
      })
      .slice(0, 12);
  }, [devices, q]);

  const pageHits = useMemo(() => {
    const nq = norm(q.trim());
    return pages.filter((p) => !nq || norm(p.title).includes(nq) || norm(p.subtitle || '').includes(nq));
  }, [pages, q]);

  const entries = useMemo<Entry[]>(() => {
    const devEntries: Entry[] = deviceHits.map((d) => {
      const nome = (d as any).custom_name || [d.manufacturer, d.model].filter(Boolean).join(' ') || d.device_id;
      const sub = [d.model && d.model !== nome ? d.model : '', d.android_version ? `Android ${d.android_version}` : '', (d as any).ip_address || '']
        .filter(Boolean)
        .join(' · ');
      return {
        key: 'dev:' + d.device_id,
        title: nome,
        subtitle: sub || d.device_id,
        icon: '📲',
        iconBg: d.is_online ? '#10b981' : '#ef4444',
        path: `/device/${d.device_id}`,
        kind: 'devices' as const,
      };
    });
    if (tab === 'devices') return devEntries;
    if (tab === 'pages') return pageHits;
    return [...pageHits, ...devEntries];
  }, [tab, deviceHits, pageHits]);

  const go = (path: string) => {
    setOpen(false);
    setQ('');
    setTab('all');
    navigate(path);
  };

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(entries.length - 1, s + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = entries[sel];
      if (target) go(target.path);
    }
  };

  return (
    <>
      {/* Pill na sidebar — clique abre o command palette */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 w-full h-9 px-5 rounded-[12.35px] bg-[#525252] text-[#b5b5b5] hover:bg-[#5c5c5c] hover:text-[#e3e3e3] transition-colors text-left"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <IconSearch className="w-4 h-4 text-[#dcdcdc] flex-shrink-0" />
        <span className="flex-1 text-[13px] font-[450] leading-5 truncate">{t('nav.search')}</span>
        <span className="text-[13px] font-[450] text-current flex-shrink-0">Ctrl K</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[9999] bg-black/45 flex items-start justify-center pt-[9vh] px-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-[690px] bg-white rounded-[16px] shadow-[0_24px_70px_rgba(0,0,0,0.35)] border border-black/10 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input row */}
            <div className="flex items-center gap-3 px-4 h-[54px] border-b border-[#ececec]">
              <IconSearch className="w-[18px] h-[18px] text-[#303030] flex-shrink-0" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder={t('nav.search')}
                className="flex-1 bg-transparent outline-none text-[15px] text-[#1f1f1f] placeholder-[#9aa0a6]"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => { setQ(''); inputRef.current?.focus(); }}
                  className="p-1.5 rounded-md hover:bg-[#f1f2f4] text-[#616161]"
                  title="Limpar"
                >
                  <X className="w-[18px] h-[18px]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-md hover:bg-[#f1f2f4] text-[#616161]"
                title="Fechar"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
              <SlidersHorizontal className="w-[18px] h-[18px] text-[#616161] flex-shrink-0" />
            </div>

            {/* Pills de categoria */}
            <div className="flex items-center gap-2 px-4 pt-3 pb-2">
              {([
                { k: 'all' as TabKey, label: 'Tudo', count: deviceHits.length + pageHits.length },
                { k: 'devices' as TabKey, label: 'Dispositivos', count: deviceHits.length },
                { k: 'pages' as TabKey, label: 'Páginas', count: pageHits.length },
              ]).map((c) => (
                <button
                  key={c.k}
                  type="button"
                  onClick={() => { setTab(c.k); setSel(0); }}
                  className={`px-3 py-1 rounded-[8px] text-[13px] font-medium transition-colors ${
                    tab === c.k
                      ? 'bg-[#e7e8ea] text-[#1f1f1f]'
                      : 'bg-[#f4f5f6] text-[#4a4a4a] hover:bg-[#ececee]'
                  }`}
                >
                  {c.label} {c.count}
                </button>
              ))}
            </div>

            {/* Lista */}
            <div className="max-h-[380px] overflow-y-auto px-2 pb-2">
              {entries.length === 0 ? (
                <p className="px-3 py-10 text-center text-[13px] text-[#8a8a8a]">
                  Nada encontrado para "{q}"
                </p>
              ) : (
                entries.map((item, idx) => (
                  <button
                    key={item.key}
                    type="button"
                    onMouseEnter={() => setSel(idx)}
                    onClick={() => go(item.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-left transition-colors ${
                      idx === sel ? 'bg-[#f1f2f4]' : 'bg-transparent hover:bg-[#f7f7f8]'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[16px] flex-shrink-0"
                      style={{ background: item.iconBg }}
                    >
                      <span className="no-invert">{item.icon}</span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-medium text-[#1f1f1f] truncate">{item.title}</span>
                      {item.subtitle && (
                        <span className="block text-[13px] text-[#616161] truncate">{item.subtitle}</span>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 px-4 h-[46px] border-t border-[#ececec] text-[13px] text-[#616161]">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-2">
                  Buscar no painel
                  <kbd className="px-1.5 py-0.5 rounded-[6px] bg-[#f1f2f4] border border-[#e3e3e3] text-[11px] font-medium text-[#303030]">Ctrl K</kbd>
                </span>
              </div>
              <span className="flex items-center gap-2">
                Abrir
                <kbd className="px-1.5 py-0.5 rounded-[6px] bg-[#f1f2f4] border border-[#e3e3e3] text-[11px] font-medium text-[#303030] inline-flex items-center gap-1">
                  <CornerDownLeft className="w-3 h-3" />
                </kbd>
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
