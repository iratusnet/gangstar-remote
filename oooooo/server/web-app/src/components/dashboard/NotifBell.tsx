import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { IconBell, IconFilter, IconView, IconExit, IconSidekickVoice, IconOrder } from './navIcons';
import api, { devicesAPI } from '../../services/api';
import type { Device } from '../../types';

// Sino de notificações compartilhado: mesmo comportamento em qualquer página.
// Sinais reais: dispositivos offline, bateria crítica e bancos abertos (activity-feed).
// Popover espelhando o código de referência Polaris (Alerts): Box 12/8/12/12 +
// InlineStack space-between + heading + controls terciários + feed scroll com onboarding.
export default function NotifBell() {
  const [show, setShow] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  // Parede esquerda alinhada no x do ÍCONE do sino; CHÃO alinhado no chão
  // do ÍCONE da Configurações (engrenagem, row acima da conta), clamp em 8px.
  useEffect(() => {
    if (!show) return;
    const el = popRef.current;
    const r = btnRef.current?.getBoundingClientRect();
    const bell = btnRef.current?.firstElementChild?.getBoundingClientRect();
    if (!el || !r || !bell) return;
    const gear = btnRef.current?.parentElement?.parentElement?.parentElement?.previousElementSibling?.firstElementChild?.getBoundingClientRect();
    if (!gear) return;
    let top = gear.bottom - el.offsetHeight;
    if (top < 8) top = 8;
    setPos({ left: bell.left, top });
  }, [show]);

  const [devices, setDevices] = useState<Device[]>([]);
  const [bankEvents, setBankEvents] = useState<any[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await devicesAPI.getAll();
      setDevices(data);
    } catch { /* painel segue sem a lista */ }
    try {
      const { data } = await api.get('/api/activity-feed?limit=20');
      if (Array.isArray(data)) setBankEvents(data);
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

  const unread = useMemo(() => notifs.filter((n) => !readIds.has(n.id)), [notifs, readIds]);
  const list = unreadOnly ? unread : notifs;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={() => {
          const bell = btnRef.current?.firstElementChild?.getBoundingClientRect();
          const gear = btnRef.current?.parentElement?.parentElement?.parentElement?.previousElementSibling?.firstElementChild?.getBoundingClientRect();
          // Estimativa inicial (o useEffect recalcula com a altura real)
          if (bell) setPos({ left: bell.left, top: gear ? gear.bottom - 200 : bell.top - 19 });
          setShow((v) => !v);
        }}
        title="Notificações do Painel"
        className="w-8 h-8 rounded-lg flex items-center justify-center text-[#e1e1e1] opacity-70 hover:opacity-100 hover:bg-white/5 transition-colors relative"
      >
        {/* Sino exato da ref (nested svg do index: shell square-cap + badalo) */}
        <IconBell className="w-4 h-4" />
        {unread.length > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-cyan-400" />
        )}
      </button>
      {show && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShow(false)} />
          <div
            ref={popRef}
            className="fixed w-[400px] max-w-[calc(100vw-16px)] rounded-xl bg-white border border-[#e3e3e3] shadow-2xl z-50"
            style={{ left: pos.left, top: pos.top }}
          >
            {/* header Polaris da ref: Box padding 12/8/12/12 + InlineStack space-between center */}
            <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
              <h3 className="min-w-0 text-[17px] font-semibold leading-6 text-[#303030] truncate">Alertas</h3>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Ver só não lidas"
                  aria-pressed={unreadOnly}
                  disabled={notifs.length === 0}
                  onClick={() => setUnreadOnly((v) => !v)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#616161] hover:bg-[#f6f6f7] disabled:text-[#b8b8b8] disabled:hover:bg-transparent transition-colors"
                >
                  <IconFilter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={unread.length === 0}
                  onClick={() => setReadIds(new Set(notifs.map((n) => n.id)))}
                  className="h-8 px-3 rounded-lg flex items-center gap-1.5 text-[13px] font-medium text-[#616161] hover:bg-[#f6f6f7] disabled:text-[#b8b8b8] disabled:hover:bg-transparent transition-colors"
                >
                  <IconView className="w-4 h-4" />
                  Marcar tudo como lido
                </button>
              </div>
            </div>
            {/* feed Polaris-Scroll: onboarding = caixa acinzentada centralizada (idêntico à ref) */}
            <div className="px-3 pb-3">
              {notifs.length === 0 ? (
                <div className="rounded-xl bg-[#f6f6f7] px-4 py-8 text-center">
                  <p className="text-[13px] text-[#616161]">Alertas sobre sua loja e conta aparecem aqui</p>
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto rounded-xl bg-[#f6f6f7] p-1.5 flex flex-col gap-1.5">
                  {list.length === 0 ? (
                    <p className="text-[13px] text-[#616161] text-center py-6">Tudo lido por aqui.</p>
                  ) : list.map((n) => {
                    // Marcadores do feed na mesma família do index: offline=exit, bateria=nível, banco=recibo
                    const KindIcon = n.kind === 'offline' ? IconExit : n.kind === 'battery' ? IconSidekickVoice : IconOrder;
                    return (
                      <div key={n.id} className="flex items-start gap-2 p-2 rounded-lg bg-white">
                        <KindIcon className="w-4 h-4 mt-0.5 flex-shrink-0 opacity-80 text-[#616161]" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#303030] truncate">{n.title}</p>
                          <p className="text-[12px] text-[#616161] truncate">{n.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}