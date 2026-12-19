import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { devicesAPI } from '../../services/api';
import type { Device } from '../../types';

// Sino de notificações compartilhado: mesmo comportamento em qualquer página.
// Sinais reais: dispositivos offline, bateria crítica e bancos abertos (activity-feed).
export default function NotifBell() {
  const [show, setShow] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  // alinhado na MESMA LINHA do gatilho (top = linha), à direita; clamp na viewport quando a linha é colada no fundo
  useEffect(() => {
    if (!show) return;
    const el = popRef.current;
    const r = btnRef.current?.getBoundingClientRect();
    if (!el || !r) return;
    const h = el.offsetHeight;
    let top = r.top;
    if (top + h > window.innerHeight - 8) top = window.innerHeight - 8 - h;
    if (top < 8) top = 8;
    setPos({ left: r.right + 8, top });
  }, [show]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [bankEvents, setBankEvents] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await devicesAPI.getAll();
      setDevices(data);
    } catch { /* painel segue sem a lista */ }
    try {
      const res = await fetch('/api/activity-feed?limit=20', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (res.ok) setBankEvents(await res.json());
    } catch { /* feed opcional */ }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, [load]);

  const notifs = useMemo(() => {
    const out: { id: string; kind: 'offline' | 'battery' | 'bank'; title: string; desc: string }[] = [];
    for (const d of devices) {
      const nome = (d as any).custom_name || [d.manufacturer, d.model].filter(Boolean).join(' ') || d.device_id;
      if (!d.is_online) {
        out.push({
          id: `off-${d.device_id}`,
          kind: 'offline',
          title: `${nome} está offline`,
          desc: d.last_seen ? `Última conexão: ${new Date(d.last_seen).toLocaleString('pt-BR')}` : 'Sem registro de conexão',
        });
      }
      const bat = typeof d.battery_level === 'number' ? d.battery_level : null;
      if (bat !== null && bat <= 20) {
        out.push({
          id: `bat-${d.device_id}`,
          kind: 'battery',
          title: `${nome} com bateria crítica (${bat}%)`,
          desc: d.is_charging ? 'Carregando agora' : 'Conecte o carregador',
        });
      }
    }
    for (const e of bankEvents) {
      out.push({ id: String(e.id), kind: 'bank', title: e.title, desc: `${e.deviceModel} — ${e.description}` });
    }
    return out;
  }, [devices, bankEvents]);

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={() => {
          const r = btnRef.current?.getBoundingClientRect();
          if (r) setPos({ left: r.right + 8, top: r.top });
          setShow((v) => !v);
        }}
        title="Notificações do Painel"
        className="p-2 rounded-full text-slate-300 hover:text-cyan-400 transition-all relative"
      >
        {/* Sino Polaris idêntico à ref (paths do código de referência) */}
        <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" className="w-4 h-4">
          <svg fill="none" height="12" overflow="visible" viewBox="0 0 14 12" width="14" x="1.0752" y="0.5">
            <path
              d="M6.9248 0.75C8.99587 0.75 10.6748 2.42893 10.6748 4.5V5.00977C10.6748 6.29017 11.3489 7.47646 12.4482 8.13281L12.5127 8.1709C13.4997 8.76015 13.1761 10.266 12.0342 10.3975L9.51367 10.6865L8.06641 10.75H5.69531L4.23926 10.6758L1.81641 10.3975C0.674456 10.2661 0.350866 8.76017 1.33789 8.1709L1.40234 8.13281C2.50173 7.47646 3.17478 6.29017 3.1748 5.00977V4.5C3.1748 2.42908 4.85394 0.750245 6.9248 0.75Z"
              fill="none"
              stroke="currentColor"
              strokeLinecap="square"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
          </svg>
          <g transform="translate(5.31836 10.75)">
            <path
              d="M4.48926 0.75C4.50624 0.83121 4.52166 0.919096 4.53613 1.01074C4.58832 1.34113 4.61426 1.67011 4.61426 1.84961C4.61423 2.85179 3.77009 3.70215 2.68164 3.70215C1.59342 3.7019 0.750024 2.85165 0.75 1.84961C0.75 1.67011 0.775937 1.34113 0.828125 1.01074C0.842603 0.919093 0.858015 0.831212 0.875 0.75H4.48926Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </g>
        </svg>
        {notifs.length > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-cyan-400" />
        )}
      </button>
      {show && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShow(false)} />
          <div
            ref={popRef}
            className="fixed w-80 max-h-96 overflow-y-auto rounded-2xl bg-[#060a17]/95 border border-cyan-500/25 shadow-2xl backdrop-blur-xl z-50 p-3"
            style={{ left: pos.left, top: pos.top }}
          >
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-black text-cyan-300 uppercase tracking-wider font-mono">Notificações do Painel</span>
              <span className="text-[10px] font-mono text-slate-500">{notifs.length}</span>
            </div>
            {notifs.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">Nenhuma notificação por aqui.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {notifs.map((n) => (
                  <div key={n.id} className="flex items-start gap-2 p-2 rounded-xl bg-slate-900/60 border border-slate-800/80">
                    <span className="text-sm leading-none mt-0.5">{n.kind === 'offline' ? '📴' : n.kind === 'battery' ? '🔋' : '🚨'}</span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-200 truncate">{n.title}</p>
                      <p className="text-[10px] text-slate-500 truncate">{n.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}