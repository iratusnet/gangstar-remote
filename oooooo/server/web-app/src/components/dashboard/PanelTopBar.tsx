import type { ReactNode } from 'react';
import { Eye, EyeOff, RefreshCw, User, Smartphone } from 'lucide-react';
import { useTranslation } from '../../utils/i18n';
import SessionPill from './SessionPill';
import TopNav from './TopNav';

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
}

export function PanelControls(p: PanelTopBarProps) {
  const { t } = useTranslation();

  // Padrão único dos controles: pill h-9, borda slate-700, texto slate-200
  const pillBtn =
    'h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold transition-colors hover:border-cyan-500/50 hover:text-cyan-300 cursor-pointer';
  const iconBtn =
    'h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-full bg-slate-900 border border-slate-700 text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300 cursor-pointer';

  return (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <TopNav />
      <div className="flex items-center justify-end gap-4">
      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          {p.showMyApps && (
            <button type="button" onClick={p.onMyApps} className={`${pillBtn} hidden md:inline-flex uppercase tracking-wider`}>
              <Smartphone className="w-4 h-4" />
              {t('nav.my_apps')}
            </button>
          )}

          <button
            type="button"
            onClick={p.onToggleIps}
            className={`${pillBtn} ${
              p.hideIps ? 'bg-cyan-950/90 border-cyan-400/60 text-cyan-200 hover:border-cyan-400/60 hover:text-cyan-200' : ''
            }`}
            title={p.hideIps ? t('nav.show_ips') : t('nav.hide_ips')}
          >
            {p.hideIps ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span className="hidden sm:inline">{p.hideIps ? t('nav.hide_ips') : t('nav.show_ips')}</span>
          </button>

          <button type="button" onClick={p.onRefresh} className={iconBtn} title={t('nav.refresh')}>
            <RefreshCw className={`w-4 h-4 ${p.refreshing ? 'animate-spin text-cyan-400' : ''}`} />
          </button>

          {p.showProfile && (
            <button type="button" onClick={p.onProfile} className={iconBtn} title={t('nav.profile')}>
              <User className="w-4 h-4" />
            </button>
          )}

          <SessionPill />
      </div>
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