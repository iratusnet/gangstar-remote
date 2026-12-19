import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  PanelLeft,
  LayoutGrid,
  Monitor,
  Smartphone,
  Palette,
  Package,
  LogOut,
  Zap,
  User,
  ScrollText,
  PlusCircle,
  Code,
  ChevronRight,
} from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import NotifBell from './NotifBell';
import GlobalSearch from './GlobalSearch';

interface DashboardSidebarProps {
  onLogout: () => void;
  isMobile?: boolean;
  usage?: { total: number; online: number; offline: number; apps: number };
}

export default function DashboardSidebar({ onLogout, isMobile, usage }: DashboardSidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  const username = (typeof window !== 'undefined' && localStorage.getItem('username')) || 'OPERADOR';

  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('gangstar_sidebar_collapsed') === '1');
  const [appsOpen, setAppsOpen] = useState(true);

  useEffect(() => {
    localStorage.setItem('gangstar_sidebar_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  const [accountOpen, setAccountOpen] = useState(false);
  const [accountEmail, setAccountEmail] = useState('');

  useEffect(() => {
    if (!accountOpen || accountEmail) return;
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.email) setAccountEmail(d.email); })
      .catch(() => {});
  }, [accountOpen, accountEmail]);
  const accountRowRef = useRef<HTMLDivElement | null>(null);
  const accountPopRef = useRef<HTMLDivElement | null>(null);
  const [accountPos, setAccountPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  // alinhado na MESMA LINHA da conta (top = linha), à direita; clamp na viewport quando a linha é colada no fundo
  useEffect(() => {
    if (!accountOpen) return;
    const el = accountPopRef.current;
    const r = accountRowRef.current?.getBoundingClientRect();
    if (!el || !r) return;
    const h = el.offsetHeight;
    let top = r.top;
    if (top + h > window.innerHeight - 8) top = window.innerHeight - 8 - h;
    if (top < 8) top = 8;
    setAccountPos({ left: r.right + 8, top });
  }, [accountOpen]);

  const navItems: { id: string; icon: any; label: string; path: string | null; disabled: boolean; hint?: string }[] = [
    { id: 'overview', icon: LayoutGrid, label: t('sidebar.overview'), path: '/overview', disabled: false },
    { id: 'devices', icon: Smartphone, label: t('sidebar.devices'), path: '/dashboard', disabled: false },
    { id: 'windows', icon: Monitor, label: t('sidebar.windows'), path: '/win-builder', disabled: false },
  ];

  if (isMobile) {
    return (
      <nav className="fixed bottom-0 left-0 right-0 bg-[#070d1e]/95 backdrop-blur-xl border-t border-cyan-500/30 safe-bottom z-50">
        <div className="grid grid-cols-5 h-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.path === location.pathname;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                title={item.hint}
                onClick={() => item.path && !item.disabled && navigate(item.path)}
                className={`flex items-center justify-center font-bold transition-all ${
                  item.disabled
                    ? 'text-slate-600 cursor-not-allowed'
                    : active
                      ? 'text-cyan-300 font-black scale-105'
                      : 'text-cyan-400/80 hover:text-cyan-200'
                }`}
              >
                <Icon className={`w-2.5 h-2.5 ${active ? 'text-cyan-300' : 'text-cyan-400/70'}`} />
              </button>
            );
          })}
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center justify-center text-red-400 font-bold hover:text-red-300"
          >
            <LogOut className="w-2.5 h-2.5" />
          </button>
        </div>
      </nav>
    );
  }

  return (
    <aside className={`${collapsed ? 'w-14 p-2' : 'w-[220px] p-2.5'} flex-shrink-0 h-full max-h-screen sticky top-0 bg-[#0a0a0a] flex flex-col justify-between z-30 overflow-y-auto hide-scrollbar`}>
      {/* LogoRow — mesma estrutura da ref: logo à esquerda, controle de recolher quadrado à direita */}
      <div className={`w-full flex items-center justify-between gap-2 mb-2 ${collapsed ? 'justify-center' : 'px-1'}`}>
        {!collapsed && (
          <img
            src="/gangastar-logo.svg"
            alt="Gangstar"
            className="w-7 h-7 flex-shrink-0 select-none"
            draggable={false}
          />
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? 'Expandir sidebar' : 'Encolher sidebar'}
          aria-label={collapsed ? 'Expandir sidebar' : 'Encolher sidebar'}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#8a8a8a] hover:bg-white/5 hover:text-white transition-colors cursor-pointer flex-shrink-0"
        >
          <PanelLeft className="w-5 h-5" />
        </button>
      </div>

      {/* Buscar — veio da navbar de cima para a navbar lateral */}
      {!collapsed && (
        <div className="w-full mb-2">
          <GlobalSearch />
        </div>
      )}

      {/* Lista plana — mesmo padrão do nav do admin: linha ícone + label, ativo = fundo preenchido */}
      <div className="flex flex-col gap-1 w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.path === location.pathname;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              title={item.disabled ? item.hint : item.label}
              onClick={() => item.path && !item.disabled && navigate(item.path)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''} ${
                item.disabled
                  ? 'text-[#666] cursor-not-allowed'
                  : active
                    ? 'bg-[#2e2e2e] text-white'
                    : 'text-[#e1e1e1] hover:bg-white/5'
              }`}
            >
              <Icon className={`w-5 h-5 flex-shrink-0 ${active ? 'text-white' : item.disabled ? 'text-[#666]' : 'text-[#8a8a8a]'}`} />
              <span className={`truncate text-[13px] font-medium ${active ? 'font-semibold' : ''} ${collapsed ? 'hidden' : ''}`}>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => navigate('/apk-studio')}
          title={t('sidebar.apk_studio')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-[#e1e1e1] hover:bg-white/5 transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <Palette className="w-5 h-5 text-[#8a8a8a] flex-shrink-0" />
          <span className={`truncate text-[13px] font-medium ${collapsed ? 'hidden' : ''}`}>{t('sidebar.apk_studio')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/build-apk')}
          title={t('sidebar.apk_builder')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-[#e1e1e1] hover:bg-white/5 transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <Package className="w-5 h-5 text-[#8a8a8a] flex-shrink-0" />
          <span className={`truncate text-[13px] font-medium ${collapsed ? 'hidden' : ''}`}>{t('sidebar.apk_builder')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/apk-bypass')}
          title={t('sidebar.bypass')}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-[#e1e1e1] hover:bg-white/5 transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <Zap className="w-5 h-5 text-[#8a8a8a] flex-shrink-0" />
          <span className={`truncate text-[13px] font-medium ${collapsed ? 'hidden' : ''}`}>{t('sidebar.bypass')}</span>
        </button>

        {/* Seção Apps — heading com caret + linha Add, padrão do nav admin */}
        {!collapsed && (
          <div className="w-full pt-3">
            <button
              type="button"
              onClick={() => setAppsOpen((v) => !v)}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-[13px] font-medium text-[#8a8a8a] hover:text-[#e1e1e1] transition-colors cursor-pointer"
            >
              <span className="truncate">Apps</span>
              <ChevronRight className={`w-3 h-3 flex-shrink-0 transition-transform ${appsOpen ? 'rotate-90' : ''}`} />
            </button>
            {appsOpen && (
              <button
                type="button"
                onClick={() => navigate('/build-apk')}
                title="Adicionar app — gerar APK"
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-[#e1e1e1] hover:bg-white/5 transition-colors cursor-pointer"
              >
                <PlusCircle className="w-5 h-5 text-[#8a8a8a] flex-shrink-0" />
                <span className="truncate text-[13px] font-medium">Add</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Cartão de uso no rodapé — cores neutras do admin */}
      <div className="w-full mt-auto pt-3.5 flex flex-col gap-2">
          {usage && !collapsed && (
          <div className="rounded-xl bg-[#262626] p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#8a8a8a]">
              <span>Aparelhos Online/Total</span>
              <span className="text-[#e1e1e1]">{usage.online}/{usage.total}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-[#3f3f3f] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#e1e1e1] transition-all duration-500"
                style={{ width: `${usage.total ? Math.round((usage.online / usage.total) * 100) : 0}%` }}
              />
            </div>
            <div className="mt-2.5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between text-[#8a8a8a]">
                <span>APKs guardados</span>
                <span className="text-[#e1e1e1]">{usage.apps}</span>
              </div>
              <div className="flex items-center justify-between text-[#8a8a8a]">
                <span>Offline</span>
                <span className="text-[#e1e1e1]">{usage.offline}</span>
              </div>
            </div>
          </div>
          )}
          {/* Conta do operador + sino de notificações na mesma linha, em frente ao usuário */}
          <div className="relative flex items-center gap-1.5 w-full">
          <div
            ref={accountRowRef}
            onClick={(e) => {
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setAccountPos({ left: r.right + 8, top: r.top });
              setAccountOpen((v) => !v);
            }}
            title={`Perfil do Usuário: ${username}`}
            className={`flex-1 min-w-0 flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/5 text-left cursor-pointer transition-colors ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <div className="w-8 h-8 rounded-lg bg-[#2e2e2e] flex items-center justify-center flex-shrink-0">
              <User className="w-4 h-4 text-[#e1e1e1]" />
            </div>
            <div className={`min-w-0 ${collapsed ? 'hidden' : ''}`}>
              <span className="block text-[13px] font-semibold text-[#e1e1e1] truncate">{username.charAt(0).toUpperCase() + username.slice(1)}</span>
            </div>
          </div>
          {accountOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setAccountOpen(false)} />
              <div
                ref={accountPopRef}
                className="fixed w-[300px] rounded-xl bg-white border border-black/10 shadow-[0_8px_28px_rgba(0,0,0,0.35)] z-50 overflow-hidden"
                style={{ left: accountPos.left, top: accountPos.top }}
              >
                {/* Cabeçalho da conta: avatar de iniciais + nome + atalho dev (ref Polaris) */}
                <div className="flex items-center gap-3 px-3 py-2.5 bg-[#f1f2f4]">
                  <div className="w-7 h-7 rounded-full bg-[#ffc453] text-[#1a1a1a] flex items-center justify-center text-[11px] font-bold flex-shrink-0">
                    {username.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="flex-1 min-w-0 truncate text-[14px] font-semibold text-[#303030]">
                    {username.charAt(0).toUpperCase() + username.slice(1)}
                  </span>
                  <Code className="w-4 h-4 text-[#8a8a8a] flex-shrink-0" />
                </div>

                <ul className="p-1">
                  <li>
                    <button
                      onClick={() => { setAccountOpen(false); navigate('/build-apk'); }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#f4f6f8] text-[14px] text-[#303030] cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4 text-[#616161] flex-shrink-0" />
                      <span>Novo APK</span>
                    </button>
                  </li>
                </ul>

                <div className="h-px bg-[#ebebeb]" />

                {/* Linha de perfil: avatar + nome + e-mail subdued (ref Polaris) */}
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#9968d6] text-white flex items-center justify-center text-[11px] font-bold flex-shrink-0">
                    {username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#303030] truncate">
                      {username.charAt(0).toUpperCase() + username.slice(1)}
                    </p>
                    <p className="text-[12px] text-[#8a8a8a] truncate">
                      {accountEmail || `● ${t('sidebar.connected')}`}
                    </p>
                  </div>
                </div>

                <ul className="px-1 pb-1">
                  <li>
                    <button
                      disabled
                      title={t('sidebar.soon')}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[#616161] text-[14px] cursor-not-allowed"
                    >
                      <ScrollText className="w-4 h-4 flex-shrink-0" />
                      <span>{t('sidebar.logs')} · {t('sidebar.soon')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => { setAccountOpen(false); onLogout(); }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#f4f6f8] text-[14px] text-[#303030] cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-[#616161] flex-shrink-0" />
                      <span>{t('sidebar.logout')}</span>
                    </button>
                  </li>
                </ul>
              </div>
            </>
          )}
          <div className={collapsed ? 'hidden' : ''}>
            <NotifBell />
          </div>
          </div>
      </div>
    </aside>
  );
}
