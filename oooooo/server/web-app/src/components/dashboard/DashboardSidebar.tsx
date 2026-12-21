import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  IconHome,
  IconView,
  IconContent,
  IconPlusCircle,
  IconChevronRight,
  IconLayoutSidebarLeft,
  IconCode,
  IconClockRevert,
  IconExit,
  IconSettings,
} from './navIcons';
import { useTranslation } from '../../utils/i18n';
import NotifBell from './NotifBell';
import GlobalSearch from './GlobalSearch';
import AddAppsModal, { type AppPick } from './AddAppsModal';
import InstallAppModal from './InstallAppModal';

interface DashboardSidebarProps {
  onLogout: () => void;
  isMobile?: boolean;
  usage?: { total: number; online: number; offline: number; apps: number };
}

type UsageData = NonNullable<DashboardSidebarProps['usage']>;

// Cartão de uso do pé da sidebar: caixa #262626 r12 p-3, linhas 11px subdued,
// valores em #e1e1e1, barra de progresso 6px sobre trilho #3f3f3f.
// Ordem fixa (a versão espelhada do topo saiu de todas as páginas): label de
// Aparelhos → progresso (mt-1.5) → stats (mt-2.5).
function UsageCard({ usage }: { usage: UsageData }) {
  const pct = usage.total ? Math.round((usage.online / usage.total) * 100) : 0;
  return (
    <div className="rounded-xl bg-[#262626] p-3">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#8a8a8a]">
        <span>Aparelhos Online/Total</span>
        <span className="text-[#e1e1e1]">{usage.online}/{usage.total}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-[#3f3f3f] overflow-hidden">
        <div className="h-full rounded-full bg-[#e1e1e1] transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2.5 text-[11px]">
        <div className="flex items-center justify-between text-[#8a8a8a]">
          <span>APKs guardados</span>
          <span className="text-[#e1e1e1]">{usage.apps}</span>
        </div>
      </div>
    </div>
  );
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

  const [accountOpen, setAccountOpen] = useState(false);
  const [addAppsOpen, setAddAppsOpen] = useState(false);
  const [installApp, setInstallApp] = useState<AppPick | null>(null);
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

  // Parede esquerda alinhada no x do avatar; CHÃO do popover alinhado no
  // chão do ÍCONE da Configurações (engrenagem, row acima da conta),
  // clamp em 8px.
  useEffect(() => {
    if (!accountOpen) return;
    const el = accountPopRef.current;
    const settingsBtn = accountRowRef.current?.parentElement?.previousElementSibling;
    const gear = settingsBtn?.firstElementChild?.getBoundingClientRect();
    const av = accountRowRef.current?.firstElementChild?.getBoundingClientRect();
    if (!el || !gear || !av) return;
    let top = gear.bottom - el.offsetHeight;
    if (top < 8) top = 8;
    setAccountPos({ left: av.left, top });
  }, [accountOpen]);

  // Minhas sessões: ícones da família do index (paths exatos dos s-internal-icon da ref),
  // 16px stroke 1.5 cor herdada + label 13px regular / medium no ativo.
  const navItems: { id: string; icon: any; label: string; path: string }[] = [
    { id: 'overview', icon: IconHome, label: t('sidebar.overview'), path: '/overview' },
    { id: 'devices', icon: IconView, label: t('sidebar.devices'), path: '/dashboard' },
    { id: 'windows', icon: IconContent, label: t('sidebar.windows'), path: '/win-builder' },
  ];

  if (isMobile) {
    return (
      <nav className="fixed bottom-0 left-0 right-0 bg-[#070d1e]/95 backdrop-blur-xl border-t border-cyan-500/30 safe-bottom z-50">
        <div className="grid grid-cols-5 h-2.5">
          {navItems.slice(0, 3).map((item) => {
            const Icon = item.icon;
            const active = item.path === location.pathname;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                className={`flex items-center justify-center font-bold transition-all ${
                  active ? 'text-cyan-300 font-black scale-105' : 'text-cyan-400/80 hover:text-cyan-200'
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
            <IconExit className="w-2.5 h-2.5" />
          </button>
        </div>
      </nav>
    );
  }

  return (
    <aside className={`${collapsed ? 'w-14 p-2' : 'w-[220px] p-2.5'} flex-shrink-0 h-full max-h-screen sticky top-0 bg-[#0a0a0a] flex flex-col z-30 overflow-y-auto hide-scrollbar`}>
      {/* LogoRow na geometria do shell: min-height 40, padding-inline 20/8; logo 21x24 a (20,17);
          collapse = TopBarButton 28px, opacity .7 no resto como no ref */}
      <div className={`w-full flex items-center justify-between gap-2 h-10 mb-2 ${collapsed ? 'justify-center' : 'px-2.5'}`}>
        {!collapsed && (
          <img
            src="/gangastar-logo.svg"
            alt="Gangstar"
            className="w-[21px] h-6 flex-shrink-0 select-none"
            draggable={false}
          />
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? 'Expandir sidebar' : 'Encolher sidebar'}
          aria-label={collapsed ? 'Expandir sidebar' : 'Encolher sidebar'}
          aria-keyshortcuts="Control+B Meta+B"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#e1e1e1] opacity-70 hover:opacity-100 hover:bg-white/5 transition-colors cursor-pointer flex-shrink-0"
        >
          <IconLayoutSidebarLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Buscar — veio da navbar de cima para a navbar lateral */}
      {!collapsed && (
        <div className="w-full mb-2">
          <GlobalSearch />
        </div>
      )}

      {/* Lista na geometria do shell: linhas de 30-32px CONTÍGUAS (gap 0), ícone 16px a 20px da
          borda (10 do aside + 10 do row), gap ícone-label 10, label 13px weight 450 / medium no ativo */}
      <div className="flex flex-col w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.path === location.pathname;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-[10px] px-2.5 h-8 rounded-lg text-left transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''} ${
                active ? 'bg-[#2e2e2e]' : 'hover:bg-white/5'
              }`}
            >
              <Icon className={`w-4 h-4 flex-shrink-0 opacity-90 text-[#e1e1e1]`} />
              <span className={`truncate text-[13px] text-[#e1e1e1] ${active ? 'font-medium' : 'font-[450]'} ${collapsed ? 'hidden' : ''}`}>
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Heading da ref: 12px medium subdued, padding 12/4-8, hover fill; caret 5x8 estático */}
        {!collapsed && (
          <div className="w-full pt-3">
            <button
              type="button"
              className="w-full flex items-center gap-2 px-2.5 py-1 text-[12px] font-medium text-[#8a8a8a] rounded-md hover:bg-white/5 hover:text-[#e1e1e1] transition-colors cursor-pointer"
            >
              <span className="truncate">Apps</span>
              <IconChevronRight className="w-2 h-2 flex-shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => setAddAppsOpen(true)}
              title="Adicionar app — ver os selecionados"
              className="w-full flex items-center gap-[10px] px-2.5 h-8 rounded-md text-left text-[#8a8a8a] hover:bg-white/5 hover:text-[#e1e1e1] transition-colors cursor-pointer"
            >
              <IconPlusCircle className="w-4 h-4 flex-shrink-0" />
              <span className="truncate text-[13px] font-medium">Add</span>
            </button>
          </div>
        )}
      </div>

      {/* Rodapé GRUDADO NO PÉ da sidebar (mt-auto): Configurações + conta +
          cartão de uso caem no chão da viewport, nunca colados no topo da
          lista — o espaço vazio fica entre o Add e a Configurações. */}
      <div className="mt-auto w-full flex flex-col gap-0">
          {/* Settings acima da conta — no index o _StickyBottomNav abre com a row de Settings
              antes do bloco da loja; mesma anatomia de row de nav (ícone 16 + label 13 w450).
              Clique cai no AdminPanel, a superfície de configuração do painel hoje. */}
          <button
            type="button"
            onClick={() => navigate('/admin')}
            title={t('sidebar.settings')}
            className={`w-full flex items-center gap-[10px] px-2.5 h-8 rounded-lg text-left transition-colors cursor-pointer hover:bg-white/5 ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <IconSettings className="w-4 h-4 flex-shrink-0 opacity-90 text-[#e1e1e1]" />
            <span className={`truncate text-[13px] font-[450] text-[#e1e1e1] ${collapsed ? 'hidden' : ''}`}>
              {t('sidebar.settings')}
            </span>
          </button>
          {/* Conta do operador + sino de notificações na mesma linha, em frente ao usuário */}
          <div className="relative flex items-center gap-1.5 w-full">
          <div
            ref={accountRowRef}
            onClick={(e) => {
              const row = e.currentTarget as HTMLElement;
              const av = row.firstElementChild?.getBoundingClientRect();
              const gear = row.parentElement?.previousElementSibling?.firstElementChild?.getBoundingClientRect();
              // Estimativa inicial (o useEffect recalcula com a altura real):
              // chão do popover já nasce no chão do ícone da Configurações.
              setAccountPos({ left: av ? av.left : row.getBoundingClientRect().left, top: gear ? gear.bottom - 230 : row.getBoundingClientRect().top });
              setAccountOpen((v) => !v);
            }}
            title={`Perfil do Usuário: ${username}`}
            className={`flex-1 min-w-0 flex items-center gap-[10px] px-2.5 h-8 rounded-lg hover:bg-white/5 text-left cursor-pointer transition-colors ${collapsed ? 'justify-center px-0' : ''}`}
          >
            {/* Avatar da linha de conta: quadrado arredondado colorido 20px (s-avatar small da ref),
                mesmo amarelo do header do popover */}
            <div className="w-5 h-5 rounded-md bg-[#ffc453] flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-[#1a1a1a]">
              {username.slice(0, 2).toUpperCase()}
            </div>
            <div className={`min-w-0 ${collapsed ? 'hidden' : ''}`}>
              <span className="block text-[13px] font-[450] text-[#e1e1e1] truncate">{username.charAt(0).toUpperCase() + username.slice(1)}</span>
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
                  <IconCode className="w-4 h-4 text-[#8a8a8a] flex-shrink-0" />
                </div>

                <ul className="p-1">
                  <li>
                    <button
                      onClick={() => { setAccountOpen(false); navigate('/build-apk'); }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#f4f6f8] text-[14px] text-[#303030] cursor-pointer"
                    >
                      <IconPlusCircle className="w-4 h-4 text-[#616161] flex-shrink-0" />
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
                      <IconClockRevert className="w-4 h-4 flex-shrink-0" />
                      <span>{t('sidebar.logs')} · {t('sidebar.soon')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => { setAccountOpen(false); onLogout(); }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#f4f6f8] text-[14px] text-[#303030] cursor-pointer"
                    >
                      <IconExit className="w-4 h-4 text-[#616161] flex-shrink-0" />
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
          {/* Cartão de uso no FIM sob hairline — ordem do rodapé da ref: linha de conta em cima,
              cartão de assinatura embaixo do divisor (antes vivia acima da conta).
              O reflexo vertical deste cartão mora no topo da sidebar (UsageCard mirrored). */}
          {usage && !collapsed && (
            <UsageCard usage={usage} />
          )}
      </div>
      <AddAppsModal
        open={addAppsOpen}
        onClose={() => setAddAppsOpen(false)}
        onPick={(app) => { setAddAppsOpen(false); setInstallApp(app); }}
      />
      <InstallAppModal
        app={installApp}
        onBack={() => { setInstallApp(null); setAddAppsOpen(true); }}
        onInstall={(app) => { setInstallApp(null); navigate(app.path); }}
      />
    </aside>
  );
}
