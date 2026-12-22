import { useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutGrid, User, Crosshair, Shield, Search, X } from 'lucide-react';

// Navegador superior em pill escura: Dashboard | User | Exposures | Threats + busca.
const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutGrid, path: '/dashboard', active: ['/dashboard', '/overview', '/device/'] },
  { key: 'user', label: 'User', icon: User, path: '/settings', active: ['/settings'] },
  { key: 'exposures', label: 'Exposures', icon: Crosshair, path: '/apk-bypass', active: ['/apk-bypass', '/apk-builder', '/build-apk', '/apk-studio'] },
  { key: 'threats', label: 'Threats', icon: Shield, path: '/win-builder', active: ['/win-builder', '/win-device/'] },
] as const;

// Busca rápida: Enter vai pra melhor correspondência entre as seções do painel.
const QUICK_LINKS: Array<{ label: string; path: string }> = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Visão Geral', path: '/overview' },
  { label: 'User', path: '/settings' },
  { label: 'Configurações', path: '/settings' },
  { label: 'Exposures', path: '/apk-bypass' },
  { label: 'APK Bypass', path: '/apk-bypass' },
  { label: 'Build APK', path: '/build-apk' },
  { label: 'APK Studio', path: '/apk-studio' },
  { label: 'Threats', path: '/win-builder' },
  { label: 'WinBuilder', path: '/win-builder' },
  { label: 'Telegram', path: '/telegram' },
];

export default function TopNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isActive = (active: readonly string[]) =>
    active.some((a) => (a.endsWith('/') ? pathname.startsWith(a) : pathname === a));

  const startSearch = () => {
    setSearching(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const stopSearch = () => {
    setSearching(false);
    setQuery('');
  };

  const submitSearch = () => {
    const q = query.trim().toLowerCase();
    if (!q) return stopSearch();
    const hit = QUICK_LINKS.find((l) => l.label.toLowerCase().includes(q));
    navigate(hit ? hit.path : '/dashboard');
    stopSearch();
  };

  const tabBtn =
    'h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-[13px] leading-5 font-medium transition-colors cursor-pointer whitespace-nowrap';

  return (
    <div className="flex items-center h-11 pl-1.5 pr-2 rounded-full bg-[#1c1c1e] border border-white/10 shadow-[0_2px_10px_rgba(0,0,0,0.35)] shrink-0">
      {searching ? (
        <div className="flex items-center gap-1.5 h-full">
          <Search className="w-4 h-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitSearch();
              if (e.key === 'Escape') stopSearch();
            }}
            placeholder="Buscar no painel…"
            className="h-full w-44 sm:w-56 bg-transparent outline-none text-[13px] leading-5 text-white placeholder-zinc-500"
          />
          <button type="button" onClick={stopSearch} aria-label="Fechar busca" className="size-8 shrink-0 inline-flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <nav className="flex items-center gap-0.5" aria-label="Navegação principal">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = isActive(tab.active);
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => navigate(tab.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`${tabBtn} ${active ? 'bg-[#3a3a3e] text-white' : 'text-zinc-400 hover:text-white hover:bg-white/5'}`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>
          <span aria-hidden className="mx-1.5 h-6 w-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={startSearch}
            aria-label="Buscar no painel"
            className="size-9 shrink-0 inline-flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}
