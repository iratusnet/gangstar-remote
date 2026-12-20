import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { devicesAPI } from '../../services/api';
import type { Device } from '../../types';
import { useTranslation } from '../../utils/i18n';

// Normaliza para busca sem acento/caixa: "dispositivo" acha "Dispositivos"
const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Busca global do painel: páginas do menu + dispositivos, traduzida e estilosa.
// Atalho Ctrl+K abre e foca; Esc fecha; clique fora fecha.
export default function GlobalSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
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
        setTimeout(() => inputRef.current?.focus(), 0);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const nq = norm(q.trim());

  const pages = useMemo(
    () =>
      [
        { label: t('sidebar.overview'), path: '/overview' },
        { label: t('sidebar.devices'), path: '/dashboard' },
        { label: t('sidebar.windows'), path: '/win-builder' },
        { label: t('sidebar.apk_studio'), path: '/apk-studio' },
        { label: t('sidebar.apk_builder'), path: '/build-apk' },
        { label: t('sidebar.bypass'), path: '/apk-bypass' },
        { label: t('nav.profile'), path: '/dashboard' },
      ].filter((p) => !nq || norm(p.label).includes(nq)),
    [t, nq]
  );

  const hits = useMemo(
    () =>
      devices
        .filter((d) => {
          const nome = (d as any).custom_name || [d.manufacturer, d.model].filter(Boolean).join(' ');
          return (
            !nq ||
            norm(nome).includes(nq) ||
            norm(d.device_id).includes(nq) ||
            norm((d as any).ip_address || '').includes(nq)
          );
        })
        .slice(0, 8),
    [devices, nq]
  );

  return (
    <div className="relative flex-1 max-w-md min-w-[180px]">
      {/* Pill na geometria do shell da ref (.as-search): 29-32px de altura, raio 13,
          inset 14, fundo white/19 sobre #0a0a0a (= #303030), texto 13px weight 450 */}
      <div className="flex items-center gap-1.5 w-full h-8 px-5 rounded-[13px] bg-[#303030] text-[#e1e1e1] focus-within:bg-[#3a3a3a] transition-colors">
        <Search className="w-4 h-4 text-[#e1e1e1] flex-shrink-0" strokeWidth={1.5} />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={t('nav.search')}
          aria-keyshortcuts="Control+K Meta+K"
          className="flex-1 bg-transparent outline-none text-[13px] font-[450] text-[#e1e1e1] placeholder-[#e1e1e1] min-w-0"
        />
        <span className="text-[13px] font-[450] text-[#e1e1e1] flex-shrink-0">Ctrl K</span>
      </div>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-2 w-full rounded-xl bg-[#1a1a1a] border border-white/10 shadow-2xl z-50 p-1.5 max-h-96 overflow-y-auto">
            {pages.length > 0 && (
              <>
                <p className="px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-[#8a8a8a]">Páginas</p>
                {pages.map((p) => (
                  <button
                    key={p.path + p.label}
                    onClick={() => {
                      setOpen(false);
                      setQ('');
                      navigate(p.path);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/5 text-[13px] font-medium text-[#e1e1e1] cursor-pointer"
                  >
                    <span className="truncate">{p.label}</span>
                  </button>
                ))}
              </>
            )}
            {hits.length > 0 && (
              <>
                <p className="px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-[#8a8a8a]">Dispositivos</p>
                {hits.map((d) => {
                  const nome = (d as any).custom_name || [d.manufacturer, d.model].filter(Boolean).join(' ') || d.device_id;
                  return (
                    <button
                      key={d.device_id}
                      onClick={() => {
                        setOpen(false);
                        setQ('');
                        navigate(`/device/${d.device_id}`);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/5 text-[13px] text-[#e1e1e1] cursor-pointer"
                    >
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${d.is_online ? 'bg-emerald-400' : 'bg-red-500'}`} />
                      <span className="truncate">{nome}</span>
                      <span className="ml-auto text-[10px] font-mono text-[#8a8a8a] truncate">{(d as any).ip_address || d.device_id}</span>
                    </button>
                  );
                })}
              </>
            )}
            {pages.length === 0 && hits.length === 0 && (
              <p className="px-3 py-4 text-center text-[12px] text-[#8a8a8a]">
                Nada encontrado para "{q}"
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}