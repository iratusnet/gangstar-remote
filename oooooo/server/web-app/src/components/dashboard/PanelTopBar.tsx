import { useState, useEffect } from 'react';
import { Eye, EyeOff, RefreshCw, User, Smartphone, Activity, Sun, Moon, ChevronUp, ChevronDown } from 'lucide-react';
import LanguageSelector from '../LanguageSelector';
import NotifBell from './NotifBell';
import { useTranslation } from '../../utils/i18n';

// Barra superior compartilhada do painel: mesmo chrome e mesmos controles
// em todas as páginas (Dashboard, Visão Geral etc.).
interface PanelTopBarProps {
  online: number;
  offline: number;
  total?: number;
  onRefresh: () => void;
  refreshing?: boolean;
  hideIps: boolean;
  onToggleIps: () => void;
  showMyApps?: boolean;
  onMyApps?: () => void;
  showProfile?: boolean;
  onProfile?: () => void;
  showRadar?: boolean;
  radarOpen?: boolean;
  onToggleRadar?: () => void;
}

export default function PanelTopBar(p: PanelTopBarProps) {
  const { t } = useTranslation();
  const [light, setLight] = useState(() => localStorage.getItem('gangstar_theme') === 'light');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('gangstar_topbar_collapsed') === '1');

  useEffect(() => {
    localStorage.setItem('gangstar_topbar_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  useEffect(() => {
    document.documentElement.classList.toggle('theme-invert', light);
    localStorage.setItem('gangstar_theme', light ? 'light' : 'dark');
  }, [light]);
  return (
    <header className={`sticky top-0 z-30 bg-[#030919]/70 px-4 sm:px-6 flex-shrink-0 backdrop-blur-2xl relative ${collapsed ? 'py-1' : 'py-3.5'}`}>
      {/* ombro curvo no join: cova côncava virada pra dentro — arco cava o canto em vez de empurrar Bunda pra fora */}
      <span aria-hidden className="absolute left-0 top-full w-[18px] h-[18px] bg-[#030919]/70 backdrop-blur-2xl [mask-image:radial-gradient(circle_at_100%_100%,transparent_17px,black_18px)]" />
      {collapsed ? (
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="Expandir navbar"
            className="flex items-center gap-1.5 px-3 py-0.5 rounded-lg border border-cyan-500/20 text-[10px] font-mono font-bold text-slate-400 hover:text-cyan-300 hover:border-cyan-400/40 transition-all cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            EXPANDIR NAVBAR
          </button>
        </div>
      ) : (
      <div className="flex items-center justify-end gap-4">
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          <div className="flex items-center gap-2 text-xs font-mono">
            {typeof p.total === 'number' && (
              <span className="px-3 py-1 bg-slate-900/90 border border-slate-700/60 rounded-full text-slate-300 shadow-inner">
                {t('nav.total')}: <span className="text-cyan-300 font-bold">{p.total}</span>
              </span>
            )}
            <span className="px-3 py-1 bg-cyan-500/15 border border-cyan-500/40 rounded-full text-cyan-400 font-bold flex items-center gap-2 shadow-[0_0_12px_rgba(6,182,212,0.2)]">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_rgba(0,240,255,0.8)]"></span>
              {p.online} {t('nav.online')}
            </span>
            <span className="px-3 py-1 bg-slate-900/90 border border-slate-800 rounded-full text-slate-500 hidden sm:inline">
              ● {p.offline} {t('nav.offline')}
            </span>
          </div>

          {p.showMyApps && (
            <button
              type="button"
              onClick={p.onMyApps}
              className="hidden md:flex items-center gap-2 px-3.5 py-2 bg-slate-900/90 border border-cyan-500/40 hover:bg-cyan-500/15 text-cyan-300 rounded-xl text-xs font-bold uppercase tracking-wider shadow-[0_0_12px_rgba(0,240,255,0.15)] transition-all hover:scale-105"
            >
              <Smartphone className="w-4 h-4 text-cyan-400" />
              {t('nav.my_apps')}
            </button>
          )}

          <button
            type="button"
            onClick={p.onToggleIps}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
              p.hideIps
                ? 'bg-cyan-950/90 border-cyan-400/60 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                : 'bg-slate-900/90 border-cyan-500/20 text-slate-300 hover:text-cyan-300 hover:bg-slate-800'
            }`}
            title={p.hideIps ? t('nav.show_ips') : t('nav.hide_ips')}
          >
            {p.hideIps ? <EyeOff className="w-4 h-4 text-cyan-300" /> : <Eye className="w-4 h-4 text-cyan-400" />}
            <span className="hidden sm:inline">{p.hideIps ? t('nav.hide_ips') : t('nav.show_ips')}</span>
          </button>

          <LanguageSelector />

          <button
            type="button"
            onClick={() => setLight((v) => !v)}
            className="p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 transition-all cursor-pointer"
            title={light ? 'Tema escuro (preto)' : 'Tema claro (branco)'}
          >
            {light ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={p.onRefresh}
            className="p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 transition-all cursor-pointer"
            title={t('nav.refresh')}
          >
            <RefreshCw className={`w-4 h-4 ${p.refreshing ? 'animate-spin text-cyan-400' : ''}`} />
          </button>

          {p.showProfile && (
            <button
              type="button"
              onClick={p.onProfile}
              className="p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 transition-all cursor-pointer"
              title={t('nav.profile')}
            >
              <User className="w-4 h-4" />
            </button>
          )}

          {p.showRadar && (
            <button
              type="button"
              onClick={p.onToggleRadar}
              className={`p-2 rounded-full border transition-all cursor-pointer ${
                p.radarOpen
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.3)]'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40'
              }`}
              title={t('nav.radar')}
            >
              <Activity className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Encolher navbar"
            className="p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 transition-all cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" />
          </button>

          <NotifBell />
        </div>
      </div>
      )}
    </header>
  );
}