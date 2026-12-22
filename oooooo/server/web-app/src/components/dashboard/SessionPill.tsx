import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Settings, ChevronDown, LogOut, User } from 'lucide-react';
import { authAPI } from '../../services/api';

// Sessão do usuário no padrão da navbar superior universal: pill escura
// [sino] [engrenagem] | [avatar] Nome / @handle ⌄ — com dropdown de perfil/sair.
export default function SessionPill() {
  const navigate = useNavigate();
  const [username, setUsername] = useState<string>(() => localStorage.getItem('username') || '');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    authAPI.me().then((info) => {
      if (info && info.username) {
        setUsername(info.username);
        localStorage.setItem('username', info.username);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const handle = username || 'admin';
  const displayName = handle.charAt(0).toUpperCase() + handle.slice(1);
  const initials = handle.slice(0, 2).toUpperCase();

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('role');
    setOpen(false);
    navigate('/login');
  };

  const iconBtn =
    'size-8 shrink-0 inline-flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer';

  return (
    <div ref={wrapRef} className="relative z-50 shrink-0">
      <div className="flex items-center gap-1.5 h-11 pl-2 pr-2.5 rounded-full bg-[#232326] border border-white/10 shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
        <button type="button" title="Notificações" aria-label="Notificações" className={iconBtn}>
          <Bell className="w-[18px] h-[18px]" />
        </button>
        <button
          type="button"
          title="Configurações"
          aria-label="Configurações"
          className={iconBtn}
          onClick={() => navigate('/settings')}
        >
          <Settings className="w-[18px] h-[18px]" />
        </button>
        <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/15" />

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="flex items-center gap-2.5 rounded-full pl-1 pr-1 py-1 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <span className="size-8 shrink-0 rounded-full bg-gradient-to-br from-[#0052d4] to-[#00bfff] ring-2 ring-white/20 inline-flex items-center justify-center text-[12px] leading-4 font-bold text-white">
            {initials}
          </span>
          <span className="hidden md:block text-left leading-tight">
            <span className="block text-[13px] leading-4 font-semibold text-white whitespace-nowrap">{displayName}</span>
            <span className="block text-[12px] leading-4 text-zinc-400 whitespace-nowrap">{handle}</span>
          </span>
          <ChevronDown className={`w-4 h-4 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-52 rounded-[12px] border border-white/10 bg-[#232326] shadow-[0_12px_32px_rgba(0,0,0,0.45)] p-1.5 z-[100]">
          <button
            type="button"
            onClick={() => { setOpen(false); navigate('/settings'); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] leading-5 font-medium text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <User className="w-4 h-4 text-zinc-400" /> Perfil e configurações
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] leading-5 font-medium text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-zinc-400" /> Sair
          </button>
        </div>
      )}
    </div>
  );
}
