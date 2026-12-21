import { useState, useEffect, type ReactNode } from 'react';
import { Eye, EyeOff, RefreshCw, User, Smartphone, Activity, Sun, Moon } from 'lucide-react';
import LanguageSelector from '../LanguageSelector';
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
  /** Esconde seletor de idioma e botão de tema (ex.: overview) */
  hidePrefs?: boolean;
}

export function PanelControls(p: PanelTopBarProps) {
  const { t } = useTranslation();
  const [light, setLight] = useState(() => localStorage.getItem('gangstar_theme') === 'light');

  useEffect(() => {
    document.documentElement.classList.toggle('theme-invert', light);
    localStorage.setItem('gangstar_theme', light ? 'light' : 'dark');
  }, [light]);

  return (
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

          {!p.hidePrefs && (
            <>
              <LanguageSelector />

              <button
                type="button"
                onClick={() => setLight((v) => !v)}
                className="p-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 transition-all cursor-pointer"
                title={light ? 'Tema escuro (preto)' : 'Tema claro (branco)'}
              >
                {light ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </>
          )}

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
      </div>
    </div>
  );
}

// Casca da faixa sticky: header #0a0a0a + gussets do join (covas de 18px nos
// cantos). Children = os controles (PanelControls) quando a página quer eles
// dentro da faixa; a página pode renderizar a casca vazia e pôr os controles
// no fluxo do conteúdo (LiveOverview: abaixo do MONITORAMENTO...).
// `thin` = tira fina de h-1 (4px) espelhando a do chão do rodapé: mesma
// largura (coluna flex-1 inteira), mesmos gussets de 18px ancorados no
// top-full (pendem pra baixo, como os do rodapé pendem pra cima via bottom-full).
export function PanelTopBarShell({ children, thin = false }: { children?: ReactNode; thin?: boolean }) {
  if (thin) {
    return (
      <div className="hidden md:block sticky top-0 z-30 h-1 flex-shrink-0 relative bg-[#0a0a0a]">
        <svg aria-hidden className="absolute left-0 top-full w-[18px] h-[18px] pointer-events-none" viewBox="0 0 18 18">
          <path d="M0 0 H18 A18 18 0 0 0 0 18 Z" fill="#0a0a0a" />
        </svg>
        <svg aria-hidden className="absolute right-0 top-full w-[18px] h-[18px] pointer-events-none" viewBox="0 0 18 18">
          <path d="M18 0 H0 A18 18 0 0 1 18 18 Z" fill="#0a0a0a" />
        </svg>
      </div>
    );
  }
  return (
    <header className="sticky top-0 z-30 bg-[#0a0a0a] px-4 sm:px-6 py-3.5 flex-shrink-0 relative min-h-[62px]">
      {/* min-h-[62px] = 28px de padding + 34px que os controles seguravam: a casca
          vazia (LiveOverview) fica com a mesma altura da cheia, só sem elementos */}
      {/* cova do join: SVG vetorial (mesma geometria do gusset anterior) = AA perfeita, sem serrilha e sem blur */}
      <svg aria-hidden className="absolute left-0 top-full w-[18px] h-[18px] pointer-events-none" viewBox="0 0 18 18">
        <path d="M0 0 H18 A18 18 0 0 0 0 18 Z" fill="#0a0a0a" />
      </svg>
      {/* espelho exato: path espelhado à mão da cova esquerda (sem flip - scale-x-100 que comia o svg), ancorado no top-full da navbar */}
      <svg aria-hidden className="absolute right-0 top-full w-[18px] h-[18px] pointer-events-none" viewBox="0 0 18 18">
        <path d="M18 0 H0 A18 18 0 0 1 18 18 Z" fill="#0a0a0a" />
      </svg>
      {children}
    </header>
  );
}

// Tira do CHÃO do rodapé: h-1 (4px) #0a0a0a espelhando a tira fina do topo
// (gussets de 18px ancorados no bottom-full, pendendo pra cima). Universal:
// Dashboard, Visão Geral e WinBuilder usam a mesma casca.
export function PanelFloorStrip() {
  return (
    <div className="hidden md:block sticky bottom-0 z-30 h-1 flex-shrink-0 relative bg-[#0a0a0a]">
      <svg aria-hidden className="absolute left-0 bottom-full w-[18px] h-[18px] pointer-events-none" viewBox="0 0 18 18">
        <path d="M0 0 V18 H18 A18 18 0 0 1 0 0 Z" fill="#0a0a0a" />
      </svg>
      <svg aria-hidden className="absolute right-0 bottom-full w-[18px] h-[18px] pointer-events-none" viewBox="0 0 18 18">
        <path d="M18 0 V18 H0 A18 18 0 0 0 18 0 Z" fill="#0a0a0a" />
      </svg>
    </div>
  );
}

// Faixa sticky (WinBuilder): casca + os mesmos controles dentro dela.
export default function PanelTopBar(p: PanelTopBarProps) {
  return (
    <PanelTopBarShell>
      <PanelControls {...p} />
    </PanelTopBarShell>
  );
}