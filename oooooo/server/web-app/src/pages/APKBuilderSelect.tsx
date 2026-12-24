import { useNavigate } from 'react-router-dom';
import {
  Palette,
  Smartphone,
  ArrowRight,
  ArrowLeft,
  Layers,
  Type,
  MousePointer,
  Shield,
  Building2,
  Zap,
  Copy
} from 'lucide-react';
import { PanelFloorStrip } from '../components/dashboard/PanelTopBar';

const iconBtnCls =
  'size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] text-[#303030] hover:bg-[#e9ebec] transition-colors cursor-pointer';

export default function APKBuilderSelect() {
  const navigate = useNavigate();

  const modes = [
    {
      path: '/build-apk/quick',
      badge: 'Recomendado',
      icon: Zap,
      title: 'Modo Rápido',
      description: 'Compilação rápida utilizando templates nativos pré-configurados (WhatsApp, Itaú, Bradesco, Nubank, Santander) prontos para deploy.',
      items: [
        { icon: Zap, label: 'Geração nativa em 1 clique' },
        { icon: Shield, label: 'Injeção automática de servidor e token' },
        { icon: Smartphone, label: 'Configurações pré-otimizadas' },
        { icon: Building2, label: 'Modelos prontos de bancos e operadoras' },
      ],
      cta: 'Abrir Modo Rápido',
    },
    {
      path: '/build-apk/visual',
      badge: 'Avançado',
      icon: Palette,
      title: 'APK Visual',
      description: 'Editor completo com arrastar e soltar. Desenhe telas customizadas de autenticação de operadoras, bancos, validações e captures específicos.',
      items: [
        { icon: MousePointer, label: 'Arrastar e soltar intuitivo' },
        { icon: Layers, label: 'Múltiplas telas vinculadas' },
        { icon: Type, label: 'Campos de PIN e formulários customizados' },
        { icon: Building2, label: 'Modelos de marcas e bancos nacionais' },
      ],
      cta: 'Abrir Editor Visual',
    },
    {
      path: '/dashboard',
      badge: 'Pasta Segura',
      icon: Copy,
      title: 'Duplicador de Apps',
      description: 'Duplique qualquer aplicativo instalado no aparelho alvo em um perfil isolado de Pasta Segura, criando um novo container 100% zerado e independente.',
      items: [
        { icon: Shield, label: 'Clonagem silenciosa em 1 clique' },
        { icon: Smartphone, label: 'Perfil isolado (User 10 / Pasta Segura)' },
        { icon: Zap, label: 'Atalho com selo personalizado' },
        { icon: Building2, label: 'Compatível com Caixa, Itaú, WhatsApp' },
      ],
      cta: 'Abrir Duplicador',
    },
  ];

  const templates = [
    { name: 'Itaú', description: 'Laranja clássico' },
    { name: 'Bradesco', description: 'Vermelho corporativo' },
    { name: 'Nubank', description: 'Roxo minimalista' },
    { name: 'Custom', description: 'Grade em branco' },
  ];

  return (
    <>
      <main className="flex-1 overflow-auto bg-white p-4 sm:p-6 space-y-6">
        {/* Header no padrão do front (WinBuilder): voltar + ícone quadrado + título 20px */}
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={() => navigate('/dashboard')} title="Voltar ao Painel" className={iconBtnCls}>
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3]">
            <Smartphone className="w-4 h-4 text-[#303030]" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[20px] leading-6 font-semibold text-[#202223]">APK Builder</h1>
            <p className="text-[14px] leading-5 text-[#616161]">Selecione como você deseja compilar ou duplicar o seu aplicativo.</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 md:grid-cols-2 gap-6">
          {modes.map((mode) => {
            const Icon = mode.icon;
            return (
              <div
                key={mode.title}
                onClick={() => navigate(mode.path)}
                className="group relative rounded-[18px] border border-[#e3e3e3] bg-white p-6 hover:border-[#d4d4d4] transition-colors cursor-pointer flex flex-col"
              >
                <div className="absolute top-4 right-4">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f1f2f2] border border-[#e3e3e3] text-[12px] leading-4 font-semibold text-[#616161]">
                    {mode.badge}
                  </span>
                </div>

                <span className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] mb-4">
                  <Icon className="w-4 h-4 text-[#303030]" />
                </span>

                <h3 className="text-[16px] leading-6 font-semibold text-[#202223] mb-2">
                  {mode.title}
                </h3>

                <p className="text-[14px] leading-5 text-[#616161] mb-5 flex-1">
                  {mode.description}
                </p>

                <ul className="space-y-3 mb-6 text-[14px] leading-5">
                  {mode.items.map((item) => {
                    const ItemIcon = item.icon;
                    return (
                      <li key={item.label} className="flex items-center gap-2.5 text-[#303030]">
                        <span className="size-6 shrink-0 inline-flex items-center justify-center rounded-full bg-[#f1f2f2] border border-[#e3e3e3]">
                          <ItemIcon className="w-3 h-3 text-[#616161]" />
                        </span>
                        {item.label}
                      </li>
                    );
                  })}
                </ul>

                <div className="flex items-center gap-2 text-[14px] leading-5 font-medium text-[#202223] group-hover:gap-3.5 transition-all">
                  <span>{mode.cta}</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Templates Preview */}
        <div className="space-y-4">
          <h3 className="text-[16px] leading-6 font-semibold text-[#202223]">Modelos prontos no Editor Visual</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {templates.map((tpl) => (
              <div key={tpl.name} className="rounded-[12px] border border-[#e3e3e3] bg-white p-4 text-center">
                <span className="size-9 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] mx-auto mb-3">
                  <Building2 className="w-4 h-4 text-[#303030]" />
                </span>
                <span className="block text-[14px] leading-5 font-medium text-[#202223]">{tpl.name}</span>
                <p className="text-[13px] leading-5 text-[#616161] mt-0.5">{tpl.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Info Box */}
        <div className="rounded-[18px] border border-[#e3e3e3] bg-white p-6">
          <div className="flex items-start gap-3">
            <span className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3]">
              <Shield className="w-4 h-4 text-[#303030]" />
            </span>
            <div>
              <h4 className="text-[14px] leading-5 font-medium text-[#202223] mb-1">Instruções de Input do Keylogger</h4>
              <p className="text-[14px] leading-5 text-[#616161]">
                Campos marcados no Editor Visual com nomes especiais (como <span className="font-medium text-[#202223]">SENHA_PIN</span> ou <span className="font-medium text-[#202223]">SENHA_TRANSACAO</span>)
                são automaticamente linkados ao motor de captura do aplicativo Android. Inputs marcados como PIN
                forçam a exibição do teclado numérico nativo, registrando os dígitos imediatamente no feed.
              </p>
            </div>
          </div>
        </div>
      </main>
      <PanelFloorStrip />
    </>
  );
}
