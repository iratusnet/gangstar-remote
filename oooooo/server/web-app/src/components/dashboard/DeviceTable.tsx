import { useMemo, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Cliente } from '@/types/dashboard';
import {
  ChevronDown,
  Shuffle,
  Trash2,
  XCircle,
  MonitorPlay,
  Smartphone,
  Radio,
  PowerOff,
  Landmark,
  Plus,
  Package,
  LayoutGrid,
  Palette,
  Zap,
} from 'lucide-react';

interface DeviceTableProps {
  clientes: Cliente[];
  loading: boolean;
  onRowClick: (cliente: Cliente) => void;
  onRowContextMenu: (event: MouseEvent, cliente: Cliente) => void;
  onDeleteDevice?: (cliente: Cliente) => void;
  onCreateApk?: () => void;
  onOpenVnc?: (cliente: Cliente) => void;
  onOpenMyApps?: () => void;
}

type TabId = 'todos' | 'online' | 'offline' | 'bancos';
type SortKey = 'grupo' | 'nome' | 'ip' | 'obs';

const GEN_MENU = [
  { label: 'GERAR APK', icon: Package, path: '/build-apk' },
  { label: 'APK BYPASS', icon: Zap, path: '/apk-bypass' },
  { label: 'EXE WINDOWS', icon: MonitorPlay, path: '/win-builder' },
  { label: 'APK STUDIO', icon: Palette, path: '/apk-studio' },
];

const TAG_COLORS = [
  'bg-emerald-500/25 border-emerald-400/50 text-emerald-200',
  'bg-teal-500/25 border-teal-400/50 text-teal-200',
  'bg-cyan-500/25 border-cyan-400/50 text-cyan-200',
];

function SortTh({
  k,
  label,
  sortKey,
  sortAsc,
  onSort,
  className = '',
}: {
  k: SortKey;
  label: string;
  sortKey: SortKey | null;
  sortAsc: boolean;
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const active = sortKey === k;
  return (
    <th className={`px-3 py-2.5 cursor-pointer select-none transition-colors hover:text-cyan-200 ${active ? 'text-cyan-300' : ''} ${className}`} onClick={() => onSort(k)}>
      <span className="inline-flex items-center gap-1">
        {label}
        <ChevronDown
          className={`w-3 h-3 transition-transform ${active ? 'opacity-100' : 'opacity-25'} ${active && !sortAsc ? 'rotate-180' : ''}`}
        />
      </span>
    </th>
  );
}

export default function DeviceTable({
  clientes,
  loading,
  onRowClick,
  onRowContextMenu,
  onDeleteDevice,
  onCreateApk,
  onOpenVnc,
  onOpenMyApps,
}: DeviceTableProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabId>('todos');
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [genOpen, setGenOpen] = useState(false);

  const counts = useMemo(
    () => ({
      todos: clientes.length,
      online: clientes.filter((c) => c.status === 'online').length,
      offline: clientes.filter((c) => c.status === 'offline').length,
      bancos: clientes.filter((c) => !!c.activeBank).length,
    }),
    [clientes]
  );

  const rows = useMemo(() => {
    let list = clientes;
    if (tab === 'online') list = list.filter((c) => c.status === 'online');
    else if (tab === 'offline') list = list.filter((c) => c.status === 'offline');
    else if (tab === 'bancos') list = list.filter((c) => !!c.activeBank);

    if (!sortKey) return list;
    const val = (c: Cliente) =>
      sortKey === 'nome'
        ? (c.customName || c.modelName || '').toLowerCase()
        : sortKey === 'grupo'
          ? (c.tag || '').toLowerCase()
          : sortKey === 'ip'
            ? c.ip || ''
            : c.status;
    return [...list].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * (sortAsc ? 1 : -1);
    });
  }, [clientes, tab, sortKey, sortAsc]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortAsc((v) => !v);
    else {
      setSortKey(k);
      setSortAsc(true);
    }
  };

  const toggleRow = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allChecked = rows.length > 0 && rows.every((c) => selected.has(c.deviceId));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((c) => c.deviceId)));

  const selectedOnline = rows.filter((c) => selected.has(c.deviceId) && c.status === 'online');
  const selectedOffline = rows.filter((c) => selected.has(c.deviceId) && c.status === 'offline');

  const obsOf = (c: Cliente) =>
    c.status === 'online' ? (c.isLocked ? 'TELA BLOQUEADA' : 'TELA LIVRE') : 'DESCONECTADO';

  const TABS: { id: TabId; label: string; icon: typeof Radio }[] = [
    { id: 'todos', label: 'TODOS', icon: LayoutGrid },
    { id: 'online', label: 'ONLINE', icon: Radio },
    { id: 'offline', label: 'OFFLINE', icon: PowerOff },
    { id: 'bancos', label: 'BANCOS', icon: Landmark },
  ];

  const iconBtn =
    'p-2 rounded-lg border border-transparent text-slate-400 hover:text-cyan-200 hover:bg-cyan-500/15 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-all inline-flex items-center justify-center';

  return (
    <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-[#061229]/95 via-[#040d20]/95 to-[#020a1a]/95 backdrop-blur-2xl shadow-[0_25px_70px_rgba(0,0,0,0.85)] overflow-hidden">
      {/* ==================== BARRA DE AÇÕES (padrão BitBrowser: criar + ações) ==================== */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3 flex-wrap">
        <div className="relative">
          <button
            type="button"
            onClick={() => setGenOpen((v) => !v)}
            className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white rounded-xl text-xs font-black uppercase font-mono tracking-wider shadow-lg shadow-cyan-500/25 border border-cyan-300/40 transition-all cursor-pointer active:scale-95 inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Gerar Apk</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${genOpen ? 'rotate-180' : ''}`} />
          </button>
          {genOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setGenOpen(false)} />
              <div className="absolute left-0 top-full mt-2 z-30 w-56 rounded-xl border border-cyan-500/40 bg-[#040b1e]/98 backdrop-blur-xl shadow-[0_18px_45px_rgba(0,0,0,0.8)] p-1.5 flex flex-col gap-1">
                {GEN_MENU.map((m) => (
                  <button
                    key={m.path}
                    type="button"
                    onClick={() => {
                      setGenOpen(false);
                      navigate(m.path);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] font-mono font-black uppercase text-cyan-200 hover:bg-cyan-500/20 hover:text-white transition-all cursor-pointer"
                  >
                    <m.icon className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {onOpenMyApps && (
          <button
            type="button"
            onClick={onOpenMyApps}
            className="px-4 py-2.5 bg-slate-900/80 hover:bg-cyan-500/15 text-cyan-200 border border-cyan-500/40 hover:border-cyan-300 rounded-xl text-xs font-black uppercase font-mono tracking-wider transition-all cursor-pointer active:scale-95 inline-flex items-center gap-2"
          >
            <Package className="w-4 h-4 text-cyan-400" />
            <span>Meus Apps</span>
          </button>
        )}
      </div>

      {/* ==================== ABAS DE FILTRO (padrão BitBrowser: tabs com underline) ==================== */}
      <div className="flex items-center gap-1 px-4 border-b border-cyan-500/20 overflow-x-auto">
        {TABS.map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-[11px] font-mono font-black uppercase tracking-wider whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                active
                  ? 'border-cyan-400 text-cyan-300'
                  : 'border-transparent text-slate-400 hover:text-cyan-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tb.label}</span>
              <span className={active ? 'text-cyan-400/70' : 'text-slate-600'}>({counts[tb.id]})</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TABELA (padrão BitBrowser: checkbox + sort + chips) ==================== */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left border-collapse">
          <thead>
            <tr className="bg-[#040b1e]/80 text-cyan-300/70 font-mono text-[10px] uppercase tracking-widest">
              <th className="pl-4 pr-2 py-2.5 w-10">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={toggleAll}
                  className="accent-cyan-400 size-3.5 cursor-pointer align-middle"
                />
              </th>
              <th className="px-2 py-2.5 w-16">#</th>
              <SortTh k="grupo" label="Grupo" sortKey={sortKey} sortAsc={sortAsc} onSort={toggleSort} />
              <SortTh k="nome" label="Nome" sortKey={sortKey} sortAsc={sortAsc} onSort={toggleSort} />
              <SortTh k="ip" label="Proxy IP" sortKey={sortKey} sortAsc={sortAsc} onSort={toggleSort} />
              <th className="px-3 py-2.5">Tarefas</th>
              <th className="px-3 py-2.5">Tags</th>
              <SortTh k="obs" label="Observação" sortKey={sortKey} sortAsc={sortAsc} onSort={toggleSort} className="pr-4" />
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-16 text-center">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-400 mx-auto mb-3 shadow-[0_0_15px_rgba(6,182,212,0.5)]" />
                  <p className="font-mono text-[11px] uppercase tracking-widest text-cyan-300 font-bold">Carregando aparelhos...</p>
                </td>
              </tr>
            )}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-14 px-6 text-center">
                  <Smartphone className="w-12 h-12 mx-auto stroke-1 text-cyan-400/40 mb-3 animate-pulse" />
                  <p className="text-cyan-200 font-black text-sm mb-1 uppercase font-mono tracking-wider">
                    {clientes.length === 0 ? 'Nenhum dispositivo conectado' : 'Nada neste filtro'}
                  </p>
                  <p className="text-blue-300/60 text-xs mb-5 max-w-md mx-auto font-mono">
                    {clientes.length === 0
                      ? 'Aguardando conexões de novos aparelhos Android ou computadores Windows. Gere um APK/EXE no topo para conectar.'
                      : 'Troque a aba de filtro acima para ver os outros aparelhos.'}
                  </p>
                  {clientes.length === 0 && onCreateApk && (
                    <button
                      type="button"
                      onClick={onCreateApk}
                      className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white rounded-xl text-xs font-black uppercase font-mono tracking-wider shadow-lg shadow-cyan-500/25 border border-cyan-300/40 transition-all cursor-pointer active:scale-95 inline-flex items-center gap-2"
                    >
                      <Zap className="w-4 h-4 text-cyan-200" />
                      <span>Gerar Novo Apk</span>
                    </button>
                  )}
                </td>
              </tr>
            )}

            {rows.map((c, idx) => {
              const isSel = selected.has(c.deviceId);
              return (
                <tr
                  key={c.deviceId}
                  onClick={() => onRowClick(c)}
                  onContextMenu={(e) => onRowContextMenu(e, c)}
                  className={`border-t border-cyan-500/15 transition-colors cursor-pointer ${
                    isSel ? 'bg-cyan-500/10' : 'hover:bg-cyan-500/10'
                  } ${c.status === 'offline' ? 'opacity-60' : ''}`}
                >
                  {/* SELEÇÃO */}
                  <td className="pl-4 pr-2 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={isSel}
                      onChange={() => toggleRow(c.deviceId)}
                      className="accent-cyan-400 size-3.5 cursor-pointer align-middle"
                    />
                  </td>

                  {/* # + AÇÃO RÁPIDA VNC */}
                  <td className="px-2 py-3 whitespace-nowrap">
                    <span className="text-slate-400 font-mono text-xs align-middle">{idx + 1}</span>
                    {onOpenVnc && c.status === 'online' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenVnc(c);
                        }}
                        title="VNC ao vivo"
                        className="ml-1.5 p-1 rounded text-cyan-400 hover:text-white hover:bg-cyan-500/20 cursor-pointer inline-flex align-middle"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>

                  {/* GRUPO */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {c.tag ? (
                      <span className="text-[11px] font-mono text-cyan-200 bg-cyan-950/70 border border-cyan-500/40 rounded px-2 py-0.5">
                        {c.tag}
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-500">Sem Grupo</span>
                    )}
                  </td>

                  {/* NOME */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className="text-sm font-mono font-bold text-white">
                      {c.customName || c.modelName || c.deviceId}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500">
                      {c.deviceId.substring(0, 20)}
                    </span>
                  </td>

                  {/* PROXY IP */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className="text-xs font-mono font-bold text-cyan-100">
                      <span className="mr-1">{c.country || 'BR'}</span>
                      {c.ip || '—'}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500">
                      {c.networkType || 'Wi-Fi'}
                    </span>
                  </td>

                  {/* TAREFAS (app/banco em foco) */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {c.activeBank ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-mono font-black uppercase">
                        🏦 {c.activeBank.appName || c.activeBank.package}
                      </span>
                    ) : c.foregroundApp ? (
                      <span className="text-[11px] font-mono text-cyan-200/80">{c.foregroundApp}</span>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-600">—</span>
                    )}
                  </td>

                  {/* TAGS (chips quadrados como na referência) */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {c.badges && c.badges.length > 0 ? (
                      <span className="inline-flex gap-1">
                        {c.badges.map((b, bi) => (
                          <span
                            key={b}
                            className={`w-5 h-5 rounded border text-[9px] font-black font-mono inline-flex items-center justify-center ${TAG_COLORS[bi % TAG_COLORS.length]}`}
                            title={b}
                          >
                            {b.substring(0, 1)}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-600">—</span>
                    )}
                  </td>

                  {/* OBSERVAÇÃO */}
                  <td className="px-3 py-3 pr-4 whitespace-nowrap">
                    <span
                      className={`text-[11px] font-mono uppercase tracking-wide ${
                        c.status === 'online' ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {obsOf(c)}
                    </span>
                    {c.status === 'online' && typeof c.batteryLevel === 'number' && (
                      <span className="block text-[10px] font-mono text-slate-500">
                        Bateria {c.batteryLevel}%
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ==================== BARRA INFERIOR (ações em massa + total) ==================== */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-cyan-500/20 bg-[#040b1e]/60">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Abrir VNC do selecionado"
            disabled={selectedOnline.length === 0 || !onOpenVnc}
            onClick={() => onOpenVnc && onOpenVnc(selectedOnline[0])}
            className={iconBtn}
          >
            <MonitorPlay className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Limpar seleção"
            disabled={selected.size === 0}
            onClick={() => setSelected(new Set())}
            className={iconBtn}
          >
            <XCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Excluir offline selecionados"
            disabled={selectedOffline.length === 0 || !onDeleteDevice}
            onClick={() => selectedOffline.forEach((c) => onDeleteDevice && onDeleteDevice(c))}
            className={`${iconBtn} hover:text-red-400 hover:bg-red-500/15`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          Total de {rows.length}
          {selected.size > 0 && <span className="text-cyan-300"> • {selected.size} selecionado(s)</span>}
        </span>
      </div>
    </div>
  );
}