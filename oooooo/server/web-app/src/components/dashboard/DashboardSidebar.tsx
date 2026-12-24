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
import AddAppsModal, { APPS, type AppPick } from './AddAppsModal';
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
  const [accountPositioned, setAccountPositioned] = useState(false);
  const [addAppsOpen, setAddAppsOpen] = useState(false);
  const [installApp, setInstallApp] = useState<AppPick | null>(null);
  // Apps instalados via "Instalar": paths persistidos, ícones coloridos
  // renderizados abaixo do Add na seção Apps.
  const [installedApps, setInstalledApps] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gangstar_installed_apps');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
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

  // Sem deslocamento: o pop nasce oculto e o useEffect mede a altura real e
  // crava a posição de uma vez só (parede esquerda no x do avatar, chão no
  // chão do ícone da Configurações), clamp em 8px.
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
    setAccountPositioned(true);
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
    <aside
      onClick={(e) => {
        // Colapsada: qualquer espaço livre reabre a navbar (botões/links mantêm o próprio clique)
        if (collapsed && !(e.target as HTMLElement).closest('button, a, input, select, [data-sidebar-interactive]')) {
          setCollapsed(false);
        }
      }}
      title={collapsed ? 'Clique para expandir' : undefined}
      className={`${collapsed ? 'w-14 p-2 cursor-pointer' : 'w-[220px] p-2.5'} flex-shrink-0 h-full max-h-screen sticky top-0 bg-[#0b0b0a] flex flex-col z-30 overflow-y-auto hide-scrollbar`}>
      {/* LogoRow (ref): min-height 40px, padding-inline 20px 8px; logo 21x24.
          Colapsada: só a logo, centralizada — sem botão de expandir. */}
      <div className={`w-full flex items-center gap-2 h-10 mb-2 ${collapsed ? '!justify-center' : 'justify-between pl-5 pr-0'}`}>
        <button
          type="button"
          onClick={() => navigate('/overview')}
          title="Visão Geral"
          aria-label="Ir para Visão Geral"
          className="flex-shrink-0 cursor-pointer bg-transparent border-0 p-0"
        >
          <img
            src="/gangastar-logo.svg"
            alt="Gangstar"
            className="w-[21px] h-6 flex-shrink-0 select-none"
            draggable={false}
          />
        </button>
        {!collapsed && (
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Encolher sidebar"
          aria-label="Encolher sidebar"
          aria-keyshortcuts="Control+B Meta+B"
          className="w-4 h-4 rounded-lg flex items-center justify-end text-[#dcdcdc] opacity-70 hover:opacity-100 hover:bg-white/5 transition-colors cursor-pointer flex-shrink-0"
        >
          <IconLayoutSidebarLeft className="w-4 h-4" />
        </button>
        )}
      </div>

      {/* Buscar — veio da navbar de cima para a navbar lateral */}
      {!collapsed && (
        <div className="w-full mb-2">
          <GlobalSearch />
        </div>
      )}

      {/* Lista na geometria da ref: linha 34px (conteúdo 32 + padding-block 1px),
          texto 13px/20 com margin-block 8, ícone 16px com margem 8, gap 2,
          pill radius 13px, ativo bg #303030 texto/ícone #fff, inativo #e3e3e3 / ícone #b5b5b5 */}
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
              className={`w-full flex items-center gap-[10px] px-2.5 h-[34px] rounded-[12.35px] text-left transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''} ${
                active ? 'bg-[#262626]' : 'hover:bg-white/[0.06]'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0 text-[#dcdcdc]" />
              <span className={`truncate text-[13px] leading-5 ${active ? 'font-medium text-white' : 'font-[450] text-[#e3e3e3]'} ${collapsed ? 'hidden' : ''}`}>
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Heading da ref: 12px medium subdued, padding 0 12px, margin-bottom 2 */}
        {!collapsed && (
          <div className="w-full pt-3">
            <button
              type="button"
              className="w-full flex items-center gap-2 px-3 py-1 mb-0.5 text-[12px] font-medium text-[#8a8a8a] rounded-md hover:bg-white/[0.06] hover:text-[#e3e3e3] transition-colors cursor-pointer"
            >
              <span className="truncate">Apps</span>
              <IconChevronRight className="w-2 h-2 flex-shrink-0" />
            </button>
          </div>
        )}
        {/* Apps instalados: ícone colorido (tile do app) abaixo do Add;
            colapsada, só o ícone centralizado. */}
        {APPS.filter((a) => installedApps.includes(a.path)).map((app) => {
          const Icon = app.Icon;
          const active = app.path === location.pathname;
          return (
            <button
              key={app.path}
              type="button"
              onClick={() => navigate(app.path)}
              title={`${app.title} (instalado)`}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-[10px] px-3 h-[34px] rounded-[12.35px] text-left transition-colors cursor-pointer ${collapsed ? 'justify-center px-0' : ''} ${
                active ? 'bg-[#262626]' : 'hover:bg-white/[0.06]'
              }`}
            >
              <span className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 ${app.accent}`}>
                <Icon className="w-3.5 h-3.5" />
              </span>
              {!collapsed && (
                <span className={`truncate text-[13px] leading-5 ${active ? 'font-medium text-white' : 'font-[450] text-[#e3e3e3]'}`}>
                  {app.title}
                </span>
              )}
            </button>
          );
        })}
        {/* Add DE BAIXO dos apps instalados (expandida) */}
        {!collapsed && (
          <button
            type="button"
            onClick={() => setAddAppsOpen(true)}
            title="Adicionar app — ver os selecionados"
            className="w-full flex items-center gap-[10px] px-3 h-[34px] rounded-[12.35px] text-left text-[#8a8a8a] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <IconPlusCircle className="w-4 h-4 flex-shrink-0 text-current" />
            <span className="truncate text-[13px] font-medium">Add</span>
          </button>
        )}
      </div>

      {/* Rodapé GRUDADO NO PÉ da sidebar (mt-auto): Configurações + conta +
          cartão de uso caem no chão da viewport, nunca colados no topo da
          lista — o espaço vazio fica entre o Add e a Configurações. */}
      <div className="mt-auto w-full flex flex-col gap-0 pt-2">
          {/* Settings acima da conta — mesma anatomia de row de nav da ref
              (ícone 16 + label 13 w450, h 34, radius 13, hover white/6). */}
          <button
            type="button"
            onClick={() => navigate('/settings')}
            title={t('sidebar.settings')}
            className={`w-full flex items-center gap-[10px] px-2.5 h-[34px] rounded-[12.35px] text-left transition-colors cursor-pointer hover:bg-white/[0.06] ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <IconSettings className="w-4 h-4 flex-shrink-0 text-[#dcdcdc]" />
            <span className={`truncate text-[13px] leading-5 font-[450] text-[#e3e3e3] ${collapsed ? 'hidden' : ''}`}>
              {t('sidebar.settings')}
            </span>
          </button>
          {/* Conta do operador + sino de notificações na mesma linha, em frente ao usuário */}
          <div className="relative flex items-center gap-1.5 w-full">
          <div
            ref={accountRowRef}
            data-sidebar-interactive
            onClick={() => {
              // Posição provisória invisível: o useEffect mede e crava de uma vez
              setAccountPositioned(false);
              setAccountOpen((v) => !v);
            }}
            title={`Perfil do Usuário: ${username}`}
            className={`flex-1 min-w-0 flex items-center gap-[10px] px-2.5 h-[34px] rounded-[12.35px] hover:bg-white/[0.06] text-left cursor-pointer transition-colors ${collapsed ? 'justify-center px-0' : ''}`}
          >
            {/* Avatar da linha de conta: quadrado arredondado colorido 20px (s-avatar small da ref),
                mesmo amarelo do header do popover */}
            <div className="w-5 h-5 rounded-md bg-[#ffc453] flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-[#1a1a1a]">
              {username.slice(0, 2).toUpperCase()}
            </div>
            <div className={`min-w-0 ${collapsed ? 'hidden' : ''}`}>
              <span className="block text-[13px] leading-5 font-[450] text-[#e3e3e3] truncate">{username.charAt(0).toUpperCase() + username.slice(1)}</span>
            </div>
          </div>
          {accountOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setAccountOpen(false)} />
              <div
                ref={accountPopRef}
                className="fixed w-[300px] rounded-xl bg-white border border-black/10 shadow-[0_8px_28px_rgba(0,0,0,0.35)] z-50 overflow-hidden"
                style={{ left: accountPos.left, top: accountPos.top, visibility: accountPositioned ? 'visible' : 'hidden' }}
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
        onInstall={(app) => {
          // Grava direto do estado atual (não no updater): navegar logo em
          // seguida desmonta a sidebar antes do updater rodar e perderia o item.
          const next = installedApps.includes(app.path) ? installedApps : [...installedApps, app.path];
          localStorage.setItem('gangstar_installed_apps', JSON.stringify(next));
          setInstalledApps(next);
          setInstallApp(null);
          navigate(app.path);
        }}
      />
    </aside>
  );
}
