import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, X } from 'lucide-react';
import type { AppPick } from './AddAppsModal';

// Tela "Instalar app" — a que aparece ao baixar um app no "Selecionados para
// você": header (título + X) + banner amarelo de acesso + identidade do app
// (tile 40px, título, subtítulo) + "This app needs access to:" com acordeão
// de 3 linhas (título, descrição subdued, chevron) + nota de privacy policy
// + rodapé Cancel/Install. Conteúdo adaptado aos 3 apps do painel.
interface Perm {
  title: string;
  desc: string;
  detail: string;
}

const PERMS: Record<string, Perm[]> = {
  '/apk-studio': [
    { title: 'Ver dados do dispositivo', desc: 'Dados sensíveis, dispositivo e atividade', detail: 'Modelo, versão do Android, identificadores do aparelho e atividade do agente durante o uso do estúdio.' },
    { title: 'Ver e editar dados do app', desc: 'Visual, módulos e temas do APK', detail: 'Edição de tela, módulos instalados e temas do agente montado no estúdio.' },
    { title: 'Ver e editar apps salvos', desc: 'APKs guardados, builds e modelos', detail: 'Listagem, edição e exclusão dos APKs guardados e dos modelos de build do painel.' },
  ],
  '/build-apk': [
    { title: 'Ver dados do dispositivo', desc: 'Dados sensíveis, dispositivo e atividade', detail: 'Modelo, versão do Android e identificadores usados na assinatura e no alvo do build.' },
    { title: 'Ver e editar dados do app', desc: 'Configurações e certificado do build', detail: 'Edição de pacote, chave de assinatura, ícones e configurações do APK gerado.' },
    { title: 'Ver e editar apps salvos', desc: 'APKs gerados e histórico de builds', detail: 'Download, reaproveitamento e exclusão dos APKs gerados no histórico do painel.' },
  ],
  '/apk-bypass': [
    { title: 'Ver dados do dispositivo', desc: 'Dados sensíveis, dispositivo e atividade', detail: 'Modelo e versão do Android usados para escolher o perfil de bypass correto.' },
    { title: 'Ver e editar dados do app', desc: 'Perfil de bypass e proteções', detail: 'Escolha do perfil, proteções aplicadas e ajustes do bypass sobre o APK.' },
    { title: 'Ver e editar apps salvos', desc: 'APKs protegidos e builds com bypass', detail: 'Aplicação do bypass nos APKs guardados e reuso do resultado no painel.' },
  ],
};

const SUBTITLE: Record<string, string> = {
  '/apk-studio': 'APK Studio | Montagem visual de APK do agente',
  '/build-apk': 'APK Builder | Build e assinatura do APK',
  '/apk-bypass': 'BYPASS | Proteção e bypass do APK',
};

export default function InstallAppModal({
  app,
  onBack,
  onInstall,
}: {
  app: AppPick | null;
  onBack: () => void;
  onInstall: (app: AppPick) => void;
}) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [installing, setInstalling] = useState(false);
  const installTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOpenRow(null);
    setInstalling(false);
  }, [app?.path]);

  useEffect(() => () => {
    if (installTimer.current) clearTimeout(installTimer.current);
  }, []);

  // Instalar: trava o rodapé num loading "Instalando..." e só entrega o app
  // ao pai (que grava como instalado e navega) depois do giro.
  const handleInstall = () => {
    if (installing || !app) return;
    setInstalling(true);
    installTimer.current = setTimeout(() => onInstall(app), 1400);
  };

  useEffect(() => {
    if (!app) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, onBack]);

  if (!app) return null;
  const perms = PERMS[app.path] ?? PERMS['/apk-studio'];

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onBack} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Instalar app"
        className="bg-white rounded-2xl w-full max-w-[640px] max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: título + X circular */}
        <div className="flex items-center justify-between px-6 py-4">
          <h2 className="text-base font-semibold text-[#303030]">Instalar app</h2>
          <button
            type="button"
            onClick={onBack}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full border border-[#e3e3e3] hover:bg-[#f6f6f7] flex items-center justify-center text-[#303030] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-6 pb-6 flex flex-col gap-4">
          {/* Banner amarelo: título bold + descrição + pill à direita */}
          <div className="bg-[#fef3c7] rounded-xl px-4 py-3 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-[#b26a00]" />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] leading-[20px] font-semibold text-[#303030]">Acesso necessário</p>
              <p className="text-[15px] leading-[20px] text-[#616161]">Para instalar este app, você precisa conceder as permissões abaixo.</p>
            </div>
            <button
              type="button"
              onClick={() => setOpenRow(0)}
              className="shrink-0 h-8 px-3 rounded-full bg-[#fde68a] hover:bg-[#fcd34d] text-[#303030] text-[13px] font-medium cursor-pointer"
            >
              Ver permissões
            </button>
          </div>

          {/* Identidade do app: tile + título + subtítulo */}
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${app.tile}`}>
              <app.Icon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] leading-[20px] font-medium text-[#303030] truncate">{app.title}</p>
              <p className="text-[13px] leading-[18px] text-[#616161] truncate">{SUBTITLE[app.path] ?? app.heading}</p>
            </div>
          </div>

          {/* Acordeão de permissões */}
          <div>
            <p className="text-[15px] leading-[20px] font-medium text-[#303030] mb-2">Este app precisa de acesso a:</p>
            <div className="border border-[#e3e3e3] rounded-xl overflow-hidden divide-y divide-[#e3e3e3]">
              {perms.map((perm, i) => (
                <div key={perm.title}>
                  <button
                    type="button"
                    onClick={() => setOpenRow(openRow === i ? null : i)}
                    aria-expanded={openRow === i}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#f6f6f7] cursor-pointer"
                  >
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] leading-[20px] font-medium text-[#303030]">{perm.title}</span>
                      <span className="block text-[13px] leading-[18px] text-[#616161]">{perm.desc}</span>
                    </span>
                    <ChevronDown className={`w-4 h-4 shrink-0 text-[#616161] transition-transform ${openRow === i ? 'rotate-180' : ''}`} />
                  </button>
                  {openRow === i && (
                    <p className="px-4 pb-3 text-[13px] leading-[18px] text-[#616161]">{perm.detail}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <p className="text-[13px] leading-[18px] text-[#616161]">
            Por que os apps precisam de acesso aos dados? Confira a{' '}
            <button type="button" onClick={handleInstall} className="underline text-[#303030] cursor-pointer">
              política de privacidade
            </button>{' '}
            do desenvolvedor.
          </p>

          {/* Rodapé: Cancel / Install à direita */}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onBack}
              disabled={installing}
              className="h-8 px-4 rounded-full bg-white border border-[#d2d2d3] hover:bg-[#f6f6f7] text-[14px] font-medium text-[#303030] cursor-pointer disabled:opacity-50 disabled:cursor-default"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleInstall}
              disabled={installing}
              className="h-8 px-4 rounded-full bg-[#e8e8e8] hover:bg-[#dcdcdc] text-[14px] font-medium text-[#303030] cursor-pointer disabled:opacity-80 disabled:cursor-default inline-flex items-center gap-2"
            >
              {installing && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />}
              {installing ? 'Instalando...' : 'Instalar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
