import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, Download, X } from 'lucide-react';
import { IconEdit, IconProduct, IconBolt } from './navIcons';

// Modal "Selecionados para você" — mesma anatomia do Polaris-Modal-Dialog da ref:
// header (título + X) + body com grid de 3 colunas de cards destacados
// (heading + parágrafo subdued em cima, app card embaixo: ícone 40px, título,
// nota com estrela e botão icon-only de abrir). Os 3 apps do painel, no lugar
// dos apps da App Store da ref.
export interface AppPick {
  title: string;
  heading: string;
  desc: string;
  path: string;
  Icon: any;
  tile: string;
  accent: string;
  rating: string;
}

export const APPS: AppPick[] = [
  {
    title: 'APK Studio',
    heading: 'Top app de montagem de APK',
    desc: 'Monte e edite seu APK do agente com visual, módulos e temas prontos.',
    path: '/apk-studio',
    Icon: IconEdit,
    tile: 'bg-white border border-[#e3e3e3] text-[#303030]',
    accent: 'bg-[#ffc453] text-[#1a1a1a]',
    rating: '4.9',
  },
  {
    title: 'APK Builder',
    heading: 'Top app de build de APK',
    desc: 'Gere o APK final do agente com as configurações do painel e suba pra produção.',
    path: '/build-apk',
    Icon: IconProduct,
    tile: 'bg-white border border-[#e3e3e3] text-[#303030]',
    accent: 'bg-[#4f8cff] text-white',
    rating: '4.8',
  },
  {
    title: 'BYPASS',
    heading: 'Top app de bypass',
    desc: 'Gere o bypass do APK e proteja seu app contra as detecções mais comuns.',
    path: '/apk-bypass',
    Icon: IconBolt,
    tile: 'bg-white border border-[#e3e3e3] text-[#303030]',
    accent: 'bg-[#c62b7e] text-white',
    rating: '4.7',
  },
];

export default function AddAppsModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (app: AppPick) => void }) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Baixar (e o título) abrem a tela "Instalar app" da ref — a sidebar troca
  // este modal pelo InstallAppModal; só o rodapé "Meus Apps" navega direto.
  const pick = (app: AppPick) => onPick(app);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Selecionados para você"
        className="bg-white rounded-2xl w-full max-w-[1000px] max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: padding da ref (inline-start 20 / inline-end 16 / block 16) */}
        <div className="flex items-center justify-between pl-5 pr-4 py-4 shrink-0">
          <h2 className="text-base font-semibold text-[#303030]">Selecionados para você</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-lg hover:bg-[#f6f6f7] flex items-center justify-center text-[#303030] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body: grid de 3 colunas de cards destacados */}
        <div className="overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {APPS.map((app) => (
              <div key={app.title} className="border border-[#d2d2d3] rounded-xl bg-white overflow-hidden">
                {/* Heading + parágrafo subdued: heading 16px semibold, parágrafo
                    15px subdued, gap space-100 (4px); header padding pt-3 (space-300) px-4 */}
                <div className="px-4 pt-3">
                  <h3 className="text-base font-semibold text-[#303030]">{app.heading}</h3>
                  <p className="text-[15px] leading-[20px] text-[#616161] mt-1">{app.desc}</p>
                </div>
                {/* App card: superfície secundária #f6f6f7, raio só embaixo
                    (border-end 300), padding 16px; gap de 16px do header acima */}
                <div className="mt-4 bg-[#f6f6f7] px-4 py-4 rounded-b-xl">
                  <div className="flex items-center">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${app.tile}`}>
                        <app.Icon className="w-6 h-6" />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => pick(app)}
                          aria-label={`Abrir ${app.title}`}
                          className="block max-w-full text-left text-[15px] font-medium text-[#303030] truncate cursor-pointer hover:underline"
                        >
                          {app.title}
                        </button>
                        <div className="flex items-center gap-0.5 text-[15px] tabular-nums text-[#616161]">
                          <span>{app.rating}</span>
                          <Star className="w-4 h-4 fill-current" />
                        </div>
                      </div>
                    </div>
                    {/* _ActionContainer: margin-left space-100 (4px) do InlineStack */}
                    <button
                      type="button"
                      onClick={() => pick(app)}
                      aria-label={`Baixar ${app.title}`}
                      title={`Abrir ${app.title}`}
                      className="w-8 h-8 ml-1 shrink-0 rounded-lg bg-white border border-[#d2d2d3] hover:bg-[#f6f6f7] flex items-center justify-center text-[#303030] cursor-pointer"
                    >
                      <Download className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Rodapé da ref: "Descubra mais em ..." */}
          <p className="text-[15px] leading-[20px] text-[#616161] mt-4">
            Descubra mais em{' '}
            <button
              type="button"
              onClick={() => { onClose(); navigate('/dashboard'); }}
              className="underline text-[#303030] cursor-pointer"
            >
              Meus Apps
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
