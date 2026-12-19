import { useState, useEffect, useMemo, useCallback } from 'react';
import { Bell } from 'lucide-react';
import { devicesAPI } from '../../services/api';
import type { Device } from '../../types';

// Sino de notificações compartilhado: mesmo comportamento em qualquer página.
// Sinais reais: dispositivos offline, bateria crítica e bancos abertos (activity-feed).
export default function NotifBell({ dropUp = false }: { dropUp?: boolean }) {
  const [show, setShow] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [bankEvents, setBankEvents] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await devicesAPI.getAll();
      setDevices(data);
    } catch { /* painel segue sem a lista */ }
    try {
      const res = await fetch('/api/activity-feed?limit=20');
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
        onClick={() => setShow((v) => !v)}
        title="Notificações do Painel"
        className="p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 transition-all relative"
      >
        <Bell className="w-4 h-4" />
        {notifs.length > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-cyan-400" />
        )}
      </button>
      {show && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShow(false)} />
          <div className={`absolute right-0 w-80 max-h-96 overflow-y-auto rounded-2xl bg-[#060a17]/95 border border-cyan-500/25 shadow-2xl backdrop-blur-xl z-50 p-3 ${dropUp ? 'bottom-full mb-2' : 'top-full mt-2'}`}>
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