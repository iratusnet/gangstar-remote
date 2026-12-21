import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';

// Banner de abertura no padrão do Autopilot da ref (Polaris):
// card branco com heading large-300 + texto subdued + botões primary/secondary
// à esquerda, ilustração com máscara de fade à direita e dismiss no canto.
export default function AutopilotBanner() {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem('gangstar_autopilot_dismissed') === '1',
  );

  if (dismissed) return null;

  const dismiss = () => {
    localStorage.setItem('gangstar_autopilot_dismissed', '1');
    setDismissed(true);
  };

  const getStarted = () => {
    const card = document.querySelector('main .overview-card-shadow');
    card?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="relative -mx-4 -mt-4 sm:-mx-6 sm:-mt-6 w-auto border-b border-[#e3e3e3] bg-white overflow-hidden text-[#202223]">
      <div className="flex flex-col md:flex-row md:items-center gap-4 px-4 sm:px-6 py-5">
        <div className="flex-1 min-w-0 pr-8">
          <h2 className="text-[20px] leading-6 font-semibold text-[#202223]">
            Monitore seus dispositivos no automático
          </h2>
          <p className="mt-1.5 max-w-[560px] text-[14px] leading-5 text-[#616161]">
            Acompanhe seus dispositivos Android em tempo real, receba alertas bancários e mantenha seus apps guardados — enquanto você fica no controle.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={getStarted}
              className="h-8 px-3 rounded-[8px] bg-[#1a1a1a] text-white text-[13px] leading-5 font-semibold hover:bg-[#303030] transition-colors cursor-pointer"
            >
              Começar
            </button>
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="h-8 px-3 rounded-[8px] bg-white border border-[#e3e3e3] text-[#303030] text-[13px] leading-5 font-semibold hover:bg-[#f7f7f7] transition-colors cursor-pointer"
            >
              Saiba mais
            </button>
          </div>
        </div>

        {/* Ilustração à direita com fade na base (mask-image, igual à ref) */}
        <div
          className="hidden md:flex justify-end shrink-0 w-[300px] max-h-[150px] overflow-hidden pointer-events-none select-none"
          style={{
            maskImage: 'linear-gradient(black 70%, transparent)',
            WebkitMaskImage: 'linear-gradient(black 70%, transparent)',
          }}
        >
          <svg width="300" height="150" viewBox="0 0 300 150" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="232" cy="62" r="70" fill="#E6F4FE" />
            <circle cx="152" cy="122" r="46" fill="#EAF7EE" />

            {/* Celular com mini painel */}
            <g transform="rotate(8 210 80)">
              <rect x="168" y="16" width="76" height="136" rx="14" fill="#ffffff" stroke="#202223" strokeWidth="2.5" />
              <rect x="174" y="27" width="64" height="118" rx="9" fill="#F6F6F7" />
              <rect x="196" y="21" width="20" height="4" rx="2" fill="#202223" />
              <rect x="182" y="40" width="30" height="6" rx="3" fill="#C9CCCF" />
              <rect x="182" y="52" width="48" height="28" rx="6" fill="#DDF3FE" />
              <path d="M188 71 L198 63 L206 67 L218 55 L226 59" stroke="#0B8BD6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="182" y="88" width="48" height="10" rx="4" fill="#E3E5E8" />
              <rect x="182" y="104" width="34" height="10" rx="4" fill="#E3E5E8" />
              <rect x="182" y="120" width="42" height="10" rx="4" fill="#E3E5E8" />
            </g>

            {/* Card escuro flutuante com status */}
            <g transform="rotate(-6 110 78)">
              <rect x="42" y="42" width="116" height="72" rx="10" fill="#1A1A1A" />
              <rect x="52" y="52" width="46" height="6" rx="3" fill="#8A8A8A" />
              <rect x="52" y="64" width="36" height="10" rx="4" fill="#ffffff" />
              <rect x="52" y="82" width="68" height="4" rx="2" fill="#3A3A3A" />
              <rect x="52" y="90" width="52" height="4" rx="2" fill="#2E2E2E" />
              <rect x="52" y="98" width="60" height="4" rx="2" fill="#2E2E2E" />
              <circle cx="138" cy="58" r="7" fill="#2CC26B" />
              <path d="M135 58 L137 60 L140.5 56" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
        </div>
      </div>

      <button
        type="button"
        onClick={dismiss}
        aria-label="Fechar"
        className="absolute top-3 right-4 sm:right-6 size-8 rounded-[8px] inline-flex items-center justify-center text-[#4a4a4a] hover:bg-[#f1f2f2] transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
