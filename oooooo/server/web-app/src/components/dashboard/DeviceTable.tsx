import { useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Cliente } from '@/types/dashboard';
import {
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Check,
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
  /** cluster de controles (MEUS APPS, Exibir IPs, refresh) ao lado do botão Meus Apps */
  headerControls?: ReactNode;
}

type TabId = 'todos' | 'online' | 'offline' | 'bancos';
type SortKey = 'grupo' | 'nome' | 'ip' | 'obs';

const GEN_MENU = [
  { label: 'GERAR APK', icon: Package, path: '/build-apk' },
  { label: 'APK BYPASS', icon: Zap, path: '/apk-bypass' },
  { label: 'EXE WINDOWS', icon: MonitorPlay, path: '/win-builder' },
  { label: 'APK STUDIO', icon: Palette, path: '/apk-studio' },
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
    <th
      className={`px-3 py-2.5 cursor-pointer select-none transition-colors hover:text-[#202223] ${active ? 'text-[#202223] font-medium' : ''} ${className}`}
      onClick={() => onSort(k)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <ChevronDown
          className={`w-4 h-4 transition-transform ${active ? 'opacity-100' : 'opacity-50'} ${active && !sortAsc ? 'rotate-180' : ''}`}
        />
      </span>
    </th>
  );
}

// Checkbox Polaris (ref): quadrado 20px, borda #8c9196, radius 4, marcado #202223 com check branco
function PolarisCheckbox({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`size-5 rounded-[4px] border inline-flex items-center justify-center cursor-pointer transition-colors align-middle ${
        checked
          ? 'bg-[#202223] border-[#202223]'
          : 'bg-white border-[#8c9196] hover:border-[#202223]'
      }`}
    >
      {checked && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
    </button>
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
  headerControls,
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
    'size-8 rounded-[8px] border border-[#e3e3e3] bg-[#f1f2f2] text-[#303030] hover:bg-[#e9ebec] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors inline-flex items-center justify-center';

  return (
    <div className="overview-card-shadow w-full rounded-[12px] border border-[#e3e3e3] bg-white overflow-hidden text-[#202223]">
      {/* ==================== HEADER (padrão ref: barra #f6f6f7, ícone + heading 14px, ação terciária) ==================== */}
      <div className="bg-[#f6f6f7] px-5 py-2.5 flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="w-4 h-4 text-[#616161] shrink-0" />
          <h2 className="text-[14px] leading-5 font-semibold text-[#202223]">Dispositivos</h2>
        </div>

        <div className="ml-auto flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-2 text-[14px] leading-5 text-[#616161]">
            <span
              className={`size-4 rounded-full border-2 inline-flex items-center justify-center shrink-0 ${
                counts.online > 0 ? 'border-[#008060]' : 'border-[#c9cccf]'
              }`}
            >
              {counts.online > 0 && <span className="size-1.5 rounded-full bg-[#008060]" />}
            </span>
            {counts.online} de {counts.todos} online
          </span>

          {onOpenMyApps && (
            <button
              type="button"
              onClick={onOpenMyApps}
              className="text-[14px] leading-5 text-[#303030] hover:underline cursor-pointer"
            >
              Meus Apps
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setGenOpen((v) => !v)}
              className="text-[14px] leading-5 text-[#303030] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Gerar APK</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${genOpen ? 'rotate-180' : ''}`} />
            </button>
            {genOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setGenOpen(false)} />
                <div className="absolute right-0 top-full mt-2 z-30 w-56 rounded-[12px] border border-[#e3e3e3] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.12)] p-1.5 flex flex-col gap-0.5">
                  {GEN_MENU.map((m) => (
                    <button
                      key={m.path}
                      type="button"
                      onClick={() => {
                        setGenOpen(false);
                        navigate(m.path);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] text-[#303030] hover:bg-[#f6f6f7] transition-colors cursor-pointer text-left"
                    >
                      <m.icon className="w-4 h-4 text-[#616161]" />
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ==================== ABAS DE FILTRO (padrão ref: underline escuro) ==================== */}
      <div className="flex items-center gap-1 px-4 border-b border-[#e3e3e3] overflow-x-auto">
        {TABS.map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-[13px] leading-5 whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#202223] text-[#202223] font-medium'
                  : 'border-transparent text-[#616161] hover:text-[#202223]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tb.label}</span>
              <span className={active ? 'text-[#616161]' : 'text-[#8c9196]'}>({counts[tb.id]})</span>
            </button>
          );
        })}
        {headerControls && (
          <div className="ml-auto flex items-center shrink-0">{headerControls}</div>
        )}
      </div>

      {/* ==================== TABELA (padrão ref: clara, borda #e3e3e3, pills) ==================== */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left border-collapse">
          <thead>
            <tr className="border-b border-[#e3e3e3] text-[13px] leading-5 text-[#616161]">
              <th className="pl-4 pr-2 py-2.5 w-10">
                <PolarisCheckbox checked={allChecked} onToggle={toggleAll} label="Selecionar todos" />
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
                  <div className="animate-spin rounded-full h-10 w-10 border-2 border-[#e3e3e3] border-t-[#202223] mx-auto mb-3" />
                  <p className="text-[13px] leading-5 text-[#616161]">Carregando aparelhos...</p>
                </td>
              </tr>
            )}

            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-14 px-6 text-center">
                  <span className="size-12 rounded-full bg-[#f1f2f2] border border-[#e3e3e3] inline-flex items-center justify-center mb-4">
                    <Smartphone className="w-6 h-6 text-[#616161]" />
                  </span>
                  <p className="text-base leading-6 font-medium text-[#202223] mb-1">
                    {clientes.length === 0 ? 'Nenhum dispositivo conectado' : 'Nada neste filtro'}
                  </p>
                  <p className="text-[13px] leading-5 text-[#616161] mb-5 max-w-md mx-auto">
                    {clientes.length === 0
                      ? 'Aguardando conexões de novos aparelhos Android ou computadores Windows. Gere um APK/EXE no topo para conectar.'
                      : 'Troque a aba de filtro acima para ver os outros aparelhos.'}
                  </p>
                  {clientes.length === 0 && onCreateApk && (
                    <button
                      type="button"
                      onClick={onCreateApk}
                      className="h-9 px-4 rounded-full bg-[#202223] hover:bg-black text-white text-[13px] leading-5 font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Zap className="w-4 h-4" />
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
                  className={`border-b border-[#f1f2f2] last:border-b-0 transition-colors cursor-pointer ${
                    isSel ? 'bg-[#f6f6f7]' : 'hover:bg-[#f6f6f7]'
                  } ${c.status === 'offline' ? 'opacity-60' : ''}`}
                >
                  {/* SELEÇÃO */}
                  <td className="pl-4 pr-2 py-3" onClick={(e) => e.stopPropagation()}>
                    <PolarisCheckbox
                      checked={isSel}
                      onToggle={() => toggleRow(c.deviceId)}
                      label={`Selecionar ${c.customName || c.modelName || c.deviceId}`}
                    />
                  </td>

                  {/* # + AÇÃO RÁPIDA VNC */}
                  <td className="px-2 py-3 whitespace-nowrap">
                    <CircleDashed className="w-4 h-4 text-[#8c9196] align-middle mr-1.5" />
                    <span className="text-[13px] text-[#616161] align-middle">{idx + 1}</span>
                    {onOpenVnc && c.status === 'online' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenVnc(c);
                        }}
                        title="VNC ao vivo"
                        className="ml-1.5 size-7 rounded-[8px] text-[#616161] hover:text-[#202223] hover:bg-[#f1f2f2] cursor-pointer inline-flex items-center justify-center align-middle transition-colors"
                      >
                        <MonitorPlay className="w-4 h-4" />
                      </button>
                    )}
                  </td>

                  {/* GRUPO */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {c.tag ? (
                      <span className="inline-flex items-center h-6 px-2.5 rounded-full bg-[#f1f2f2] border border-[#e3e3e3] text-[12px] leading-4 text-[#303030]">
                        {c.tag}
                      </span>
                    ) : (
                      <span className="text-[13px] text-[#616161]">Sem Grupo</span>
                    )}
                  </td>

                  {/* NOME */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className="text-sm leading-5 font-medium text-[#202223]">
                      {c.customName || c.modelName || c.deviceId}
                    </span>
                    <span className="block text-[13px] leading-5 text-[#616161]">
                      {c.deviceId.substring(0, 20)}
                    </span>
                  </td>

                  {/* PROXY IP */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className="text-sm leading-5 font-medium text-[#202223]">
                      <span className="mr-1">{c.country || 'BR'}</span>
                      {c.ip || '—'}
                    </span>
                    <span className="block text-[13px] leading-5 text-[#616161]">
                      {c.networkType || 'Wi-Fi'}
                    </span>
                  </td>

                  {/* TAREFAS (app/banco em foco) */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {c.activeBank ? (
                      <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-[#e6f4ea] text-[#137333] text-[12px] leading-4 font-medium">
                        <span className="size-1.5 rounded-full bg-[#137333]" />
                        {c.activeBank.appName || c.activeBank.package}
                      </span>
                    ) : c.foregroundApp ? (
                      <span className="text-[13px] text-[#303030]">{c.foregroundApp}</span>
                    ) : (
                      <span className="text-[13px] text-[#616161]">—</span>
                    )}
                  </td>

                  {/* TAGS (quadrados claros como na ref) */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    {c.badges && c.badges.length > 0 ? (
                      <span className="inline-flex gap-1">
                        {c.badges.map((b) => (
                          <span
                            key={b}
                            className="size-6 rounded-[6px] bg-[#f6f6f7] border border-[#e3e3e3] text-[11px] font-medium text-[#303030] inline-flex items-center justify-center"
                            title={b}
                          >
                            {b.substring(0, 1)}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-[13px] text-[#616161]">—</span>
                    )}
                  </td>

                  {/* OBSERVAÇÃO */}
                  <td className="px-3 py-3 pr-4 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium tracking-wide text-[#303030]">
                      <span
                        className={`size-1.5 rounded-full ${c.status === 'online' ? 'bg-[#008060]' : 'bg-[#c9cccf]'}`}
                      />
                      {obsOf(c)}
                    </span>
                    {c.status === 'online' && typeof c.batteryLevel === 'number' && (
                      <span className="block text-[13px] leading-5 text-[#616161]">
                        Bateria {c.batteryLevel}%
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-[#616161] align-middle ml-2" />
                  </td>
                </tr>
              );
            })}
            {/* Reserva de altura: card sempre comporta no mínimo 4 instâncias */}
            {!loading && rows.length > 0 &&
              Array.from({ length: Math.min(4 - rows.length, 4) }).map((_, i) => (
                <tr key={`reserve-${i}`}>
                  <td colSpan={8} className="py-3 h-[64px]" />
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* ==================== BARRA INFERIOR (ações em massa + total) ==================== */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-[#e3e3e3] bg-white">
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
            className={iconBtn}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <span className="text-[13px] leading-5 text-[#616161]">
          Total de {rows.length}
          {selected.size > 0 && <span className="text-[#202223]"> • {selected.size} selecionado(s)</span>}
        </span>
      </div>
    </div>
  );
}
