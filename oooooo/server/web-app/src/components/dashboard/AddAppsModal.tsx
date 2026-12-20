import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, Import, X } from 'lucide-react';
import { IconEdit, IconProduct, IconBolt } from './navIcons';

// Modal "Selecionados para você" — mesma anatomia do Polaris-Modal-Dialog da ref:
// header (título + X) + body com grid de 3 colunas de cards destacados
// (heading + parágrafo subdued em cima, app card embaixo: ícone 40px, título,
// nota com estrela e botão icon-only de abrir). Os 3 apps do painel, no lugar
// dos apps da App Store da ref.
interface AppPick {
  title: string;
  heading: string;
  desc: string;
  path: string;
  Icon: any;
  tile: string;
  rating: string;
}

const APPS: AppPick[] = [
  {
    title: 'APK Studio',
    heading: 'Top app de montagem de APK',
    desc: 'Monte e edite seu APK do agente com visual, módulos e temas prontos.',
    path: '/apk-studio',
    Icon: IconEdit,
    tile: 'bg-[#efe9ff] text-[#6b4fd8]',
    rating: '4.9',
  },
  {
    title: 'APK Builder',
    heading: 'Top app de build de APK',
    desc: 'Gere o APK final do agente com as configurações do painel e suba pra produção.',
    path: '/build-apk',
    Icon: IconProduct,
    tile: 'bg-[#e6f4ff] text-[#006ad3]',
    rating: '4.8',
  },
  {
    title: 'BYPASS',
    heading: 'Top app de bypass',
    desc: 'Gere o bypass do APK e proteja seu app contra as detecções mais comuns.',
    path: '/apk-bypass',
    Icon: IconBolt,
    tile: 'bg-[#fff3d6] text-[#b26a00]',
    rating: '4.7',
  },
];

export default function AddAppsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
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

  const pick = (path: string) => {
    onClose();
    navigate(path);
  };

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
            className="w-8 h-8 rounded-full hover:bg-[#f0f0f0] flex items-center justify-center text-[#303030] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: grid de 3 colunas de cards destacados */}
        <div className="overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {APPS.map((app) => (
              <div key={app.title} className="border border-[#e3e3e3] rounded-xl bg-white overflow-hidden">
                {/* Heading + parágrafo subdued (padding da ref: pt-3 px-4) */}
                <div className="px-4 pt-3">
                  <h3 className="text-[15px] font-semibold text-[#303030]">{app.heading}</h3>
                  <p className="text-[13px] leading-snug text-[#616161] mt-0.5">{app.desc}</p>
                </div>
                {/* App card: superfície secundária, raio só embaixo, padding 16 */}
                <div className="mt-3 bg-[#f6f6f7] px-4 py-4 rounded-b-xl">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${app.tile}`}>
                      <app.Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => pick(app.path)}
                        aria-label={`Abrir ${app.title}`}
                        className="block max-w-full text-left text-[14px] font-medium text-[#303030] truncate cursor-pointer hover:underline"
                      >
                        {app.title}
                      </button>
                      <div className="flex items-center gap-1 text-[13px] text-[#616161]">
                        <span>{app.rating}</span>
                        <Star className="w-4 h-4 fill-current" />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => pick(app.path)}
                      aria-label={`Abrir ${app.title}`}
                      title={`Abrir ${app.title}`}
                      className="w-8 h-8 shrink-0 rounded-full bg-white border border-[#c9c9c9] hover:bg-[#f0f0f0] flex items-center justify-center text-[#303030] cursor-pointer"
                    >
                      <Import className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Rodapé da ref: "Descubra mais em ..." */}
          <p className="text-[13px] text-[#616161] mt-4">
            Descubra mais em{' '}
            <button
              type="button"
              onClick={() => pick('/dashboard')}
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
