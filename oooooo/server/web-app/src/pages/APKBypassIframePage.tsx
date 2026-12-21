import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { ArrowLeft, RefreshCw, ExternalLink, Zap } from 'lucide-react';
import { authAPI } from '../services/api';

export default function APKBypassIframePage() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<string>(() => localStorage.getItem('username') || '');
  const [currentUserRole, setCurrentUserRole] = useState<string>(() => localStorage.getItem('role') || 'operator');

  useEffect(() => {
    authAPI.me().then(info => {
      if (info && info.username) {
        const role = info.is_admin ? 'admin' : 'operator';
        setCurrentUser(info.username);
        setCurrentUserRole(role);
        localStorage.setItem('username', info.username);
        localStorage.setItem('role', role);
      }
    }).catch(() => {});
  }, []);

  const declared = (window as any).__GANGSTAR_CONFIG__?.bypass_url as string | undefined;
  // Runtime config injetada pelo main.py/_serve_local.js (BYPASS_URL); sem ela,
  // fallback no bypass de produção — :8088 só existe com o Flask subido à parte
  const iframeBase =
    declared || 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';
  const effectiveUser = currentUser || localStorage.getItem('username') || 'admin';
  const effectiveRole = currentUserRole || localStorage.getItem('role') || 'operator';
  const iframeSrc = `${iframeBase}/painel?user=${encodeURIComponent(effectiveUser)}&role=${encodeURIComponent(effectiveRole)}`;

  return (
    <div className="min-h-screen bg-white text-[#202223] font-sans flex flex-col">
      {/* Header no padrão do front (claro, 20px, bordas #e3e3e3) */}
      <div className="bg-white border-b border-[#e3e3e3] px-4 sm:px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            title="Voltar ao Dashboard"
            className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] text-[#303030] hover:bg-[#e9ebec] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3]">
            <Zap className="w-4 h-4 text-[#303030]" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[20px] leading-6 font-semibold text-[#202223]">Gerador de APK Bypass &amp; Dropper</h1>
            <p className="text-[14px] leading-5 text-[#616161]">
              Sessão Conectada: <span className="font-medium text-[#202223]">{effectiveUser}</span> ({effectiveRole.toUpperCase()})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 text-[14px] leading-5 text-[#616161]">
            <span className="size-2 rounded-full bg-[#008060]" />
            Sincronizado: <span className="font-medium text-[#202223]">{effectiveUser}</span>
          </span>

          <button
            type="button"
            onClick={() => {
              const iframe = document.getElementById('bypass-frame') as HTMLIFrameElement;
              if (iframe) iframe.src = iframeSrc;
            }}
            title="Recarregar Gerador"
            className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] text-[#303030] hover:bg-[#e9ebec] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <a
            href={iframeSrc}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir em Nova Aba"
            className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] text-[#303030] hover:bg-[#e9ebec] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Frame Principal incorporando o projeto de bypass */}
      <div className="flex-1 w-full h-full relative bg-white">
        <iframe
          id="bypass-frame"
          src={iframeSrc}
          className="w-full h-full border-0 absolute inset-0"
          title="Bypass APK Generator"
        />
      </div>
    </div>
  );
}

