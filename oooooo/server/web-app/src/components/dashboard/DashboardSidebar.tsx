import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronsLeft,
  ChevronsRight,
  LayoutGrid,
  Monitor,
  Smartphone,
  ScrollText,
  Palette,
  Package,
  LogOut,
  Zap,
  User,
} from 'lucide-react';
import { useTranslation } from '../../utils/i18n';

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

  useEffect(() => {
    localStorage.setItem('gangstar_sidebar_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  const navItems: { id: string; icon: any; label: string; path: string | null; disabled: boolean; hint?: string }[] = [
    { id: 'overview', icon: LayoutGrid, label: t('sidebar.overview'), path: '/overview', disabled: false },
    { id: 'devices', icon: Smartphone, label: t('sidebar.devices'), path: '/dashboard', disabled: false },
    { id: 'windows', icon: Monitor, label: t('sidebar.windows'), path: '/win-builder', disabled: false },
  ];

  if (isMobile) {
    return (
      <nav className="fixed bottom-0 left-0 right-0 bg-[#070d1e]/95 backdrop-blur-xl border-t border-cyan-500/30 safe-bottom z-50 shadow-[0_-5px_25px_rgba(0,0,0,0.8)]">
        <div className="grid grid-cols-5 h-14">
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
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all ${
                  item.disabled
                    ? 'text-slate-600 cursor-not-allowed'
                    : active
                      ? 'text-cyan-300 font-black scale-105'
                      : 'text-cyan-400/80 hover:text-cyan-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(0,240,255,0.8)]' : 'text-cyan-400/70'}`} />
                <span>{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            disabled
            title={t('sidebar.soon')}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-600 cursor-not-allowed"
          >
            <ScrollText className="w-5 h-5 text-slate-600" />
            <span>{t('sidebar.logs').split(' ')[0]}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] text-red-400 font-bold hover:text-red-300"
          >
            <LogOut className="w-5 h-5" />
            <span>{t('nav.logout')}</span>
          </button>
        </div>
      </nav>
    );
  }

  return (
    <aside className={`${collapsed ? 'w-14 p-2' : 'w-56 p-3.5'} flex-shrink-0 h-full max-h-screen sticky top-0 bg-[#030919]/70 backdrop-blur-2xl flex flex-col justify-between z-30 overflow-y-auto hide-scrollbar`}>
      {/* Encolher/expandir a própria sidebar — botão mora nela */}
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        title={collapsed ? 'Expandir sidebar' : 'Encolher sidebar'}
        className={`w-full flex items-center gap-3 rounded-xl border border-cyan-500/20 text-slate-400 hover:text-cyan-300 hover:border-cyan-400/40 transition-all cursor-pointer mb-4 py-2 ${collapsed ? 'justify-center' : 'px-3.5'}`}
      >
        {collapsed ? (
          <ChevronsRight className="w-4 h-4 flex-shrink-0" />
        ) : (
          <>
            <ChevronsLeft className="w-4 h-4 flex-shrink-0" />
            <span className="truncate text-xs font-bold">Encolher</span>
          </>
        )}
      </button>
      <div className="flex flex-col gap-5 w-full">
        {/* Lista de Abas Limpas e Modernas */}
        <div className="flex flex-col gap-2 w-full">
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
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all duration-300 relative border cursor-pointer ${collapsed ? 'justify-center px-0' : ''} ${
                  item.disabled
                    ? 'text-slate-600 border-slate-800/40 cursor-not-allowed bg-slate-950/40'
                    : active
                      ? 'bg-gradient-to-r from-cyan-500/35 via-blue-600/30 to-cyan-500/20 text-cyan-200 border-cyan-400 shadow-[0_0_20px_rgba(0,240,255,0.45)]'
                      : 'bg-slate-900/60 text-slate-300 border-cyan-500/15 hover:text-cyan-200 hover:bg-cyan-500/20 hover:border-cyan-400/60 hover:shadow-[0_0_15px_rgba(0,240,255,0.25)]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1.5 bg-cyan-400 rounded-r-full shadow-[0_0_10px_rgba(0,240,255,1)]" />
                )}
                <Icon className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${active ? 'text-cyan-200 drop-shadow-[0_0_8px_rgba(0,240,255,0.8)]' : 'text-cyan-400'}`} />
                <span className={`truncate ${collapsed ? 'hidden' : ''}`}>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Ferramentas de APK (APK Studio / APK Builder / BYPASS) — posição pedida: logo depois das abas */}
        <div className="flex flex-col gap-2 w-full">
          <button
            type="button"
            onClick={() => navigate('/apk-studio')}
            title={t('sidebar.apk_studio')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-900/60 text-slate-300 border border-cyan-500/15 hover:text-cyan-200 hover:bg-cyan-500/20 hover:border-cyan-400/60 hover:shadow-[0_0_15px_rgba(0,240,255,0.25)] transition-all duration-200 group cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <Palette className="w-4 h-4 text-cyan-400 flex-shrink-0 group-hover:rotate-12 transition-transform duration-200" />
            <span className={`truncate ${collapsed ? 'hidden' : ''}`}>{t('sidebar.apk_studio')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/build-apk')}
            title={t('sidebar.apk_builder')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-900/60 text-slate-300 border border-cyan-500/15 hover:text-cyan-200 hover:bg-blue-500/20 hover:border-cyan-400/60 hover:shadow-[0_0_15px_rgba(0,240,255,0.25)] transition-all duration-200 group cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <Package className="w-4 h-4 text-cyan-400 flex-shrink-0 group-hover:scale-110 transition-transform duration-200" />
            <span className={`truncate ${collapsed ? 'hidden' : ''}`}>{t('sidebar.apk_builder')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/apk-bypass')}
            title={t('sidebar.bypass')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-black text-amber-300 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 shadow-[0_0_15px_rgba(245,158,11,0.3)] hover:shadow-[0_0_22px_rgba(245,158,11,0.6)] transition-all duration-300 uppercase tracking-wider cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <Zap className="w-4 h-4 animate-pulse text-amber-300 flex-shrink-0" />
            <span className={`truncate ${collapsed ? 'hidden' : ''}`}>{t('sidebar.bypass')}</span>
          </button>
        </div>
      </div>

      {/* Cartão de uso fixo no rodapé da sidebar (padrão BitBrowser: Criados/Total + contadores) */}
      <div className="w-full mt-auto pt-3.5 flex flex-col gap-2.5">
          {usage && !collapsed && (
          <div className="rounded-2xl border border-cyan-500/25 bg-[#081535]/70 backdrop-blur-md p-3.5">
            <div className="flex items-center justify-between text-[11px] font-mono font-bold text-slate-300">
              <span>Aparelhos Online/Total</span>
              <span className="text-cyan-300">{usage.online}/{usage.total}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
                style={{ width: `${usage.total ? Math.round((usage.online / usage.total) * 100) : 0}%` }}
              />
            </div>
            <div className="mt-2.5 space-y-1.5 text-[11px] font-mono">
              <div className="flex items-center justify-between text-slate-400">
                <span>APKs guardados</span>
                <span className="text-slate-200">{usage.apps}</span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Offline</span>
                <span className="text-slate-200">{usage.offline}</span>
              </div>
            </div>
          </div>
          )}
          {/* Chip do operador padronizado — abaixo do cartão de uso, no padrão dos itens da sidebar */}
          <div
            onClick={() => navigate('/dashboard')}
            title={`Perfil do Usuário: ${username}`}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 via-blue-600/15 to-transparent text-left cursor-pointer transition-all duration-300 group ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <div className="w-8 h-8 rounded-lg bg-cyan-500/25 border border-cyan-400/70 flex items-center justify-center shadow-[0_0_12px_rgba(0,240,255,0.5)] flex-shrink-0 relative">
              <User className="w-4 h-4 text-cyan-300 group-hover:scale-110 transition-transform" />
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-cyan-400 border border-slate-950 shadow-[0_0_6px_#00f0ff]" />
            </div>
            <div className={`min-w-0 ${collapsed ? 'hidden' : ''}`}>
              <h2 className="text-xs font-black tracking-wider uppercase text-cyan-300 font-mono truncate">{username}</h2>
              <span className="text-[9px] text-cyan-400 font-mono font-bold tracking-wider uppercase flex items-center gap-1">
                ● {t('sidebar.connected')}
              </span>
            </div>
          </div>
      </div>

      {/* Sair do painel — fixo no rodapé */}
      <div className="flex flex-col gap-2 w-full pt-3.5">
        <button
          type="button"
          disabled
          title={t('sidebar.soon')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 border-slate-800/40 bg-slate-950/40 cursor-not-allowed ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <ScrollText className="w-4 h-4 flex-shrink-0" />
          <span className={`truncate ${collapsed ? 'hidden' : ''}`}>{t('sidebar.logs')}</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          title={t('sidebar.logout')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 mt-1 rounded-xl text-xs font-bold bg-slate-900/60 text-red-400/90 border border-red-500/30 hover:text-red-300 hover:bg-red-500/20 hover:border-red-400 hover:shadow-[0_0_15px_rgba(239,68,68,0.3)] transition-all duration-200 font-mono cursor-pointer ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          <span className={`truncate ${collapsed ? 'hidden' : ''}`}>{t('sidebar.logout')}</span>
        </button>
      </div>
    </aside>
  );
}
