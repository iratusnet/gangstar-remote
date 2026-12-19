import { useState, useEffect } from 'react';
import { Eye, EyeOff, RefreshCw, User, Smartphone, Activity, Sun, Moon } from 'lucide-react';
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

  useEffect(() => {
    document.documentElement.classList.toggle('theme-invert', light);
    localStorage.setItem('gangstar_theme', light ? 'light' : 'dark');
  }, [light]);
  return (
    <header className="sticky top-0 z-30 bg-[#030919]/70 border-b border-cyan-500/30 px-4 sm:px-6 py-3.5 flex-shrink-0 backdrop-blur-2xl relative shadow-[0_4px_25px_rgba(0,0,0,0.6)]">
      <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent"></div>
      <div className="flex items-center justify-between gap-4">
        {/* 💎 GANGSTAR REMOTE - BRANDING HEADER */}
        <div className="flex items-center gap-3 select-none">
          <div className="relative flex items-center justify-center flex-shrink-0">
            <div className="absolute -inset-1 bg-sky-500/35 rounded-full blur-md animate-pulse" />
            <div className="relative w-8 h-8 rounded-full p-[1.5px] bg-gradient-to-tr from-cyan-400 to-blue-600 shadow-[0_0_15px_rgba(0,240,255,0.55)] flex items-center justify-center">
              <div className="w-full h-full rounded-full bg-[#020919] flex items-center justify-center overflow-hidden">
                <img
                  src="/gangstar-logo.svg?v=2"
                  alt="Gangstar Logo"
                  className="w-5 h-5 object-contain"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(0, 240, 255, 0.95)) brightness(1.2)' }}
                />
              </div>
            </div>
          </div>
          <h1 className="text-base sm:text-lg font-black tracking-wider uppercase font-sans bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_0_12px_rgba(56,189,248,0.75)] leading-none">
            GANGSTAR REMOTE
          </h1>
        </div>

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

          <NotifBell />
        </div>
      </div>
    </header>
  );
}