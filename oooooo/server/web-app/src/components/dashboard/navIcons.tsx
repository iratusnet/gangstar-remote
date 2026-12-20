// Ícones da família do index (admin salvo): paths EXATOS dos s-internal-icon da ref,
// extraídos do shadow DOM da página salva (type="home", "search", "plus-circle", ...).
// Render: viewBox 16x16, stroke 1.5 currentColor, caps round — o mesmo padrão das linhas de
// nav; os pontos/dots do index já vêm com fill="currentColor" inline no próprio path.
// O sino é o nested-svg exato da ref (shell stroke square + badalo), não um proxy.
import type { ReactNode } from 'react';

type IconProps = { className?: string };

function Stroke({ className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

/* ---------------------------------- nav ---------------------------------- */

// type="home"
export const IconHome = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M6.362 2.246a3 3 0 0 1 3.277 0l2.749 1.79a3 3 0 0 1 1.362 2.514v5.094c0 .96-.683 1.783-1.634 1.911-1.107.149-2.634.307-4.116.307s-3.008-.158-4.116-.307c-.951-.128-1.634-.95-1.634-1.91v-5.091a3 3 0 0 1 1.36-2.513z" />
    <path d="M5.276 10.319s1.67.312 2.748.312 2.752-.312 2.752-.312" />
  </Stroke>
);

// type="view" (olho — tela/VNC)
export const IconView = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M14.75 8c0 .875-2.332 5.25-6.75 5.25s-6.75-4.375-6.75-5.25 2.332-5.25 6.75-5.25 6.75 4.375 6.75 5.25" />
    <path d="M10.25 8a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0" />
  </Stroke>
);

// type="content" (janela com tela — desktop/EXE)
export const IconContent = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M2.75 14h5.5" />
    <path d="M10.747 14h2.503" />
    <path d="M4.75 11.249h6.5a3 3 0 0 0 3-3v-3.499a3 3 0 0 0-3-3h-6.5a3 3 0 0 0-3 3v3.498a3 3 0 0 0 3 3" />
    <path fill="currentColor" d="M5.125 6.25a1.125 1.125 0 1 0 0-2.25 1.125 1.125 0 0 0 0 2.25" />
    <path d="m3.5 11 5.296-4.074a2 2 0 0 1 2.42-.015l2.784 2.089" />
  </Stroke>
);

// type="edit" (lápis — estúdio)
export const IconEdit = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M1.75 14.25s3.599-.568 4.546-1.515l7.327-7.327a2.142 2.142 0 1 0-3.03-3.03l-7.327 7.327c-.947.947-1.515 4.546-1.515 4.546z" />
  </Stroke>
);

// type="product" (caixa — pacote/APK)
export const IconProduct = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="m11.946 2.616 1.596 3.451a1.5 1.5 0 0 1-.025 1.313l-3.074 6.008a1.5 1.5 0 0 1-2.022.65l-5.333-2.747a1.5 1.5 0 0 1-.647-2.018l3.075-5.995a1.5 1.5 0 0 1 1.052-.789l3.734-.717a1.5 1.5 0 0 1 1.644.844" />
    <circle cx="9.512" cy="5.5" r="1" fill="currentColor" />
  </Stroke>
);

// type="gauge" (velocímetro — bypass/performance)
export const IconGauge = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path fill="currentColor" d="M8 2.5c.835 0 1.636.147 2.379.415q-.072.09-.133.19l-.084.159-.467 1.004a5.5 5.5 0 0 0-6.521 7.872.75.75 0 0 1-1.316.72 7 7 0 0 1 6.142-10.36m5.266 2.39a6.97 6.97 0 0 1 1.734 4.61 7 7 0 0 1-.858 3.36.75.75 0 1 1-1.316-.72c.43-.783.674-1.682.674-2.64a5.47 5.47 0 0 0-.944-3.081z" />
    <path d="M9.25 12a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0" />
    <path fill="currentColor" d="M12.43 4.316a.75.75 0 0 0-1.36-.632l.68.316zm-3.93 6.684.68.316 3.25-7-.68-.316-.68-.316-3.25 7z" />
  </Stroke>
);

/* ------------------------------- controles ------------------------------- */

// type="search" (pill de busca)
export const IconSearch = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M10.71 10.71a5.247 5.247 0 0 1-8.96-3.71 5.25 5.25 0 1 1 10.5 0c0 1.45-.59 2.75-1.54 3.71m0 0 3.54 3.54" />
  </Stroke>
);

// type="plus-circle" (Add / Novo APK — o próprio index usa este no botão Add)
export const IconPlusCircle = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M14.25 8a6.25 6.25 0 1 1-12.5 0 6.25 6.25 0 0 1 12.5 0" />
    <path d="M5 8h6" />
    <path d="M8 5v6" />
  </Stroke>
);

// type="chevron-right" (caret do heading Apps)
export const IconChevronRight = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="m6.75 3.75 4.5 4.25-4.5 4.25" />
  </Stroke>
);

// type="layout-sidebar-left" (colapsar sidebar — o próprio glyph do collapse na ref)
export const IconLayoutSidebarLeft = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M4.75 4.747v6.503" />
    <rect width="12.5" height="12.5" x="1.75" y="1.75" rx="3" />
  </Stroke>
);

// type="filter" (filtro do popover de alertas)
export const IconFilter = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M13.25 3.75h-10.498" />
    <path d="M11.25 8h-6.5" />
    <path d="M9.25 12.25h-2.5" />
  </Stroke>
);

// type="exit" (sair/logout — e offline: o dispositivo saiu)
export const IconExit = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M9.75 1.747h1.503a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3h-1.503" />
    <path d="M9.25 8h-8.5m3.5-3.25-3.5 3.25 3.5 3.246" />
  </Stroke>
);

// type="clock-revert" (histórico/logs)
export const IconClockRevert = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="m10.394 10.146-2.394-2.394v-2.752" />
    <path d="M2.236 8.478a5.88 5.88 0 0 0 1.889 3.747 5.906 5.906 0 0 0 7.856.09 5.87 5.87 0 0 0 .974-7.776 5.91 5.91 0 0 0-7.636-1.842 5.9 5.9 0 0 0-2.756 3.167m-.563-3.29v3.29h3.295" />
  </Stroke>
);

// type="order" (recibo — eventos de banco/transação)
export const IconOrder = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M1.75 8.75v2.5a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2v-2.5l-1.785-5.004a1.5 1.5 0 0 0-1.413-.996h-6.09a1.5 1.5 0 0 0-1.412.993zm12.5 0h-3.25a.75.75 0 0 0-.75.75.75.75 0 0 1-.75.75h-3a.75.75 0 0 1-.75-.75.75.75 0 0 0-.75-.75h-3.25" />
  </Stroke>
);

// type="sidekick-voice" (barras de nível — bateria)
export const IconSidekickVoice = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M2.75 5.75v4.5" />
    <path d="M6.252 1.75v12.5" />
    <path d="M9.755 3.75v8.5" />
    <path d="M13.25 5.75v4.5" />
  </Stroke>
);

// type="code" (atalho dev no header do popover)
export const IconCode = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="m4.5 11.25-3.25-3.25 3.25-3.25" />
    <path d="m11.5 4.75 3.25 3.25-3.25 3.25" />
    <path d="m9.5 2.75-3 10.5" />
  </Stroke>
);

// type="settings" (a engrenagem da ref — row de Settings acima da conta no footer)
export const IconSettings = ({ className }: IconProps) => (
  <Stroke className={className}>
    <path d="M8 10.25c1.25 0 2.25-1 2.25-2.25s-1-2.25-2.25-2.25-2.25 1-2.25 2.25 1 2.25 2.25 2.25" />
    <path d="m13.32 6.5-.82-.29c-.06-.21-.17-.46-.29-.67a4.4 4.4 0 0 0-.42-.61l.21-.84c.06-.59-.21-1.18-.72-1.47l-.28-.18c-.54-.3-1.18-.24-1.62.15l-.63.55q-.75-.105-1.5 0l-.63-.55a1.4 1.4 0 0 0-1.62-.15l-.28.18c-.51.29-.78.88-.72 1.47l.21.84c-.32.39-.56.82-.74 1.28l-.8.29c-.55.2-.92.75-.92 1.32v.36c0 .57.37 1.12.92 1.32l.8.29c.09.21.19.46.32.67.12.21.27.42.42.61l-.21.84c-.06.59.21 1.18.72 1.47l.28.18c.53.3 1.17.24 1.62-.15l.63-.55q.75.105 1.5 0l.62.55c.45.39 1.09.45 1.63.15l.28-.18c.51-.29.72-.88.72-1.47l-.21-.84c.31-.39.56-.82.74-1.28l.79-.29c.56-.2.93-.75.93-1.32v-.36c0-.57-.37-1.12-.93-1.32" />
  </Stroke>
);

// O raio original do BYPASS — o que a nav sempre teve. A família do index não tem
// bolt, então esta é a exceção declarada: o path exato do zap, na linguagem visual
// da família (viewBox 24 com stroke 2.25 = 1.5 visual a 16px, caps round, currentColor).
export const IconBolt = ({ className }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={2.25}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
  </svg>
);

/* --------------------------------- sino ---------------------------------- */

// Sino exato da ref: nested svg (shell stroke square cap + badalo em <g>), 16x16.
export const IconBell = ({ className }: IconProps) => (
  <svg
    viewBox="0 0 16 16"
    className={className}
    aria-hidden="true"
    focusable="false"
    xmlns="http://www.w3.org/2000/svg"
  >
    <svg fill="none" height="12" overflow="visible" viewBox="0 0 14 12" width="14" x="1.0752" y="0.5">
      <path
        d="M6.9248 0.75C8.99587 0.75 10.6748 2.42893 10.6748 4.5V5.00977C10.6748 6.29017 11.3489 7.47646 12.4482 8.13281L12.5127 8.1709C13.4997 8.76015 13.1761 10.266 12.0342 10.3975L9.51367 10.6865L8.06641 10.75H5.69531L4.23926 10.6758L1.81641 10.3975C0.674456 10.2661 0.350866 8.76017 1.33789 8.1709L1.40234 8.13281C2.50173 7.47646 3.17478 6.29017 3.1748 5.00977V4.5C3.1748 2.42908 4.85394 0.750245 6.9248 0.75Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="square"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
    <g transform="translate(5.31836 10.75)">
      <path
        d="M4.48926 0.75C4.50624 0.83121 4.52166 0.919096 4.53613 1.01074C4.58832 1.34113 4.61426 1.67011 4.61426 1.84961C4.61423 2.85179 3.77009 3.70215 2.68164 3.70215C1.59342 3.7019 0.750024 2.85165 0.75 1.84961C0.75 1.67011 0.775937 1.34113 0.828125 1.01074C0.842603 0.919093 0.858015 0.831212 0.875 0.75H4.48926Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </g>
  </svg>
);