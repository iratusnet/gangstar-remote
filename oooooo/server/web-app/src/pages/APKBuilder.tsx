import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apkAPI, getApiBaseUrl } from '../services/api';
import { ArrowLeft, Package, Download, Loader, CheckCircle, EyeOff, AlertCircle, Image as ImageIcon } from 'lucide-react';

const inputCls =
  'w-full h-10 rounded-[8px] border border-[#d4d4d4] bg-white px-3 text-[14px] leading-5 text-[#202223] placeholder-[#9aa0a6] focus:outline-none focus:border-[#303030] focus:ring-1 focus:ring-[#303030]/20 transition-colors';
const labelCls = 'block text-[13px] leading-5 font-medium text-[#303030] mb-1.5';
const iconBtnCls =
  'size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] text-[#303030] hover:bg-[#e9ebec] transition-colors cursor-pointer';

interface APKBuilderProps {
  onLogout: () => void;
}

export default function APKBuilder({ onLogout: _onLogout }: APKBuilderProps) {
  const navigate = useNavigate();
  const [appName, setAppName] = useState('Lanterna Potente');
  const [webviewUrl, setWebviewUrl] = useState('');
  const [language, setLanguage] = useState<'pt' | 'en' | 'es'>('pt');
  const [hideFromLauncher, setHideFromLauncher] = useState(true);
  // Nativo do GPS 1.2.5: anti-kill ligado, sem perguntar.

  // Câmera nativa do GPS 1.2.5: nasce ligada, sem opção no front.

  const [iconFile, setIconFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState<string>('');
  const [building, setBuilding] = useState(false);
  const [buildSuccess, setBuildSuccess] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState('');
  const [error, setError] = useState('');
  const [buildProgress, setBuildProgress] = useState(0);
  const [buildMessage, setBuildMessage] = useState('');
  const [buildId, setBuildId] = useState<string | null>(null);

  const handleIconChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIconFile(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        setIconPreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Polling do status do build — adaptativo: 2s normal, 8s com servidor fora do ar.
  // Sem isso, uma reciclagem/rollout do contêiner enchia o console de 503 (2s x servidor morto).
  useEffect(() => {
    if (!buildId || !building) return;

    let notFoundStreak = 0; // 404s seguidos = build perdido (restart do servidor)
    let downStreak = 0;     // 5xx/rede quebrada seguidos = servidor fora do ar
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const stop = () => { stopped = true; clearTimeout(timer); };

    const tick = async () => {
      if (stopped) return;
      let delay = 2000;
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${getApiBaseUrl()}/api/build-status/${buildId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.status === 404) {
          // O servidor não conhece mais este build (reiniciou e o estado efêmero morreu).
          notFoundStreak += 1;
          downStreak = 0;
          if (notFoundStreak >= 3) {
            setBuilding(false);
            setError('Build não encontrado no servidor (ele reiniciou durante a compilação). Clique em "Construir APK" novamente.');
            stop();
            return;
          }
        } else if (response.status >= 500) {
          // Servidor fora do ar (reciclagem/rollout do contêiner): espera mais entre
          // tentativas e desiste depois de ~1min parado, com mensagem própria.
          downStreak += 1;
          notFoundStreak = 0;
          delay = 8000;
          if (downStreak >= 8) {
            setBuilding(false);
            setError('Servidor indisponível durante a compilação (contêiner reiniciando). Clique em "Construir APK" novamente.');
            stop();
            return;
          }
        } else {
          notFoundStreak = 0;
          downStreak = 0;
          if (response.ok) {
            const data = await response.json();
            setBuildProgress(data.progress || 0);
            setBuildMessage(data.message || '');

            if (data.status === 'success' || data.status === 'done') {
              setBuilding(false);
              setBuildSuccess(true);
              setDownloadUrl(data.download_url || (data.result && data.result.download_url) || '');
              stop();
              return;
            } else if (data.status === 'error') {
              setBuilding(false);
              setError(data.message || 'Erro no build');
              stop();
              return;
            }
          }
        }
      } catch (err) {
        // rede quebrada conta como servidor fora do ar
        downStreak += 1;
        notFoundStreak = 0;
        delay = 8000;
        if (downStreak >= 8) {
          setBuilding(false);
          setError('Servidor indisponível durante a compilação. Clique em "Construir APK" novamente.');
          stop();
          return;
        }
      }
      timer = setTimeout(tick, delay);
    };

    timer = setTimeout(tick, 2000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [buildId, building]);

  const handleBuild = async () => {
    if (!iconFile) {
      setError('Ícone é obrigatório');
      return;
    }

    setBuilding(true);
    setError('');
    setBuildSuccess(false);
    setBuildProgress(0);
    setBuildMessage('Iniciando build...');

    try {
      const formData = new FormData();
      formData.append('app_name', appName);
      formData.append('icon', iconFile);
      formData.append('language', language);
      if (webviewUrl.trim()) {
        formData.append('webview_url', webviewUrl.trim());
      }
      // Nativo do GPS: anti-kill ligado, fixo. Esconder ícone vem do toggle.
      formData.append('hide_from_launcher', String(hideFromLauncher));
      formData.append('enable_anti_kill', 'true');
      // Câmera nativa do GPS: sempre ligada, sem perguntar.
      formData.append('enable_camera', 'true');
      // Perfil GPS 1.2.5: contas/contatos e SMS não existem no GPS — fixos desligados.
      formData.append('enable_contacts', 'false');
      formData.append('enable_send_sms', 'false');
      formData.append('enable_read_sms', 'false');

      const response = await apkAPI.build(formData);

      // Build assíncrono - salva o build_id para polling
      if (response.status === 'building' && response.build_id) {
        setBuildId(response.build_id);
        setBuildMessage('Build iniciado em background...');
      } else if (response.status === 'success') {
        // Build síncrono (fallback)
        setBuildSuccess(true);
        setDownloadUrl(response.download_url);
        setBuilding(false);
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Erro ao construir APK');
      setBuilding(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#202223] flex flex-col">
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full">
        {/* Header no padrão do front: voltar + ícone quadrado + título 20px */}
        <div className="flex items-center gap-3 flex-wrap mb-6">
          <button type="button" onClick={() => navigate('/build-apk')} title="Voltar para a seleção" className={iconBtnCls}>
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="size-9 shrink-0 inline-flex items-center justify-center rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3]">
            <Package className="w-4 h-4 text-[#303030]" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[20px] leading-6 font-semibold text-[#202223]">APK Rápido</h1>
            <p className="text-[14px] leading-5 text-[#616161]">Construtor automatizado</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="ml-auto h-9 px-3.5 rounded-[8px] bg-[#f1f2f2] border border-[#e3e3e3] text-[#303030] hover:bg-[#e9ebec] text-[13px] leading-5 font-medium transition-colors cursor-pointer"
          >
            Painel
          </button>
        </div>

        {/* Form — padrão do front (WinBuilder): card claro, inputs h-10, toggle verde */}
        <div className="rounded-[18px] border border-[#e3e3e3] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-[#ececec] pb-4">
            <Package className="w-4 h-4 text-[#616161]" />
            <h2 className="text-[16px] leading-6 font-semibold text-[#202223]">Configuração do aplicativo</h2>
          </div>

          <div className="space-y-5">
            <div>
              <label className={labelCls}>Nome exibido do app</label>
              <input
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className={inputCls}
                placeholder="Ex: Google Play Services"
              />
              <p className="text-[13px] leading-5 text-[#616161] mt-1">Nome que aparecerá abaixo do ícone no celular alvo</p>
            </div>

            <div>
              <label className={labelCls}>Idioma do aplicativo (assistente e permissões)</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as any)}
                className={inputCls + ' cursor-pointer'}
              >
                <option value="pt">Português (Brasil) 🇧🇷</option>
                <option value="en">English (United States) 🇺🇸</option>
                <option value="es">Español (España / LATAM) 🇪🇸</option>
              </select>
              <p className="text-[13px] leading-5 text-[#616161] mt-1">Define a língua das telas de aviso, permissões e assistente do aplicativo gerado</p>
            </div>

            <div>
              <label className={labelCls}>Redirecionamento WebView (opcional)</label>
              <input
                type="text"
                value={webviewUrl}
                onChange={(e) => setWebviewUrl(e.target.value)}
                className={inputCls}
                placeholder="Ex: https://www.meusite.com"
              />
              <p className="text-[13px] leading-5 text-[#616161] mt-1">Se configurado, o aplicativo abrirá este site em tela cheia após conceder as permissões</p>
            </div>

            <div>
              <label className={labelCls}>Ícone customizado</label>
              <div className="flex items-center gap-3">
                {iconPreview ? (
                  <img src={iconPreview} alt="Preview" className="w-14 h-14 rounded-[8px] border border-[#e3e3e3] object-cover shrink-0" />
                ) : (
                  <div className="w-14 h-14 shrink-0 bg-[#f1f2f2] border border-dashed border-[#d4d4d4] rounded-[8px] flex items-center justify-center text-[#616161]">
                    <ImageIcon className="w-6 h-6" strokeWidth={1.5} />
                  </div>
                )}
                <label className="flex-1 min-w-0 px-4 py-2.5 bg-[#f1f2f2] border border-[#e3e3e3] hover:bg-[#e9ebec] text-[#303030] rounded-[8px] cursor-pointer transition-colors text-center font-medium text-[13px] leading-5 truncate">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    onChange={handleIconChange}
                    className="hidden"
                  />
                  {iconFile ? iconFile.name : 'Selecionar imagem (PNG/JPG)'}
                </label>
              </div>
              <p className="text-[13px] leading-5 text-[#616161] mt-1">Imagens de qualquer proporção serão redimensionadas e otimizadas para o APK</p>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-[12px] border border-[#e3e3e3]">
              <div className="flex items-center gap-2.5 min-w-0">
                <EyeOff className="w-4 h-4 text-[#616161] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[14px] leading-5 font-medium text-[#202223] block">Esconder ícone <span className="text-[#616161] font-normal">(Hide Icon)</span></span>
                  <span className="text-[13px] leading-5 text-[#616161]">O app não aparece na gaveta de aplicativos após instalar</span>
                </div>
              </div>
              <button
                type="button"
                aria-pressed={hideFromLauncher}
                onClick={() => setHideFromLauncher(!hideFromLauncher)}
                className={`w-11 h-6 shrink-0 rounded-full p-0.5 inline-flex items-center cursor-pointer transition-colors ${hideFromLauncher ? 'justify-end bg-[#008060]' : 'justify-start bg-[#c9cccf]'}`}
              >
                <span className="size-5 rounded-full bg-white shadow transition-transform" />
              </button>
            </div>

            {/* Barra de progresso durante build */}
            {building && (
              <div className="p-4 rounded-[12px] border border-[#e3e3e3] space-y-2">
                <div className="flex justify-between gap-3 text-[13px] leading-5 text-[#616161]">
                  <span className="truncate max-w-[80%] text-[#202223]">{buildMessage}</span>
                  <span className="font-medium text-[#202223]">{buildProgress}%</span>
                </div>
                <div className="w-full bg-[#ececec] rounded-full h-2">
                  <div
                    className="bg-[#1a1a1a] h-2 rounded-full transition-all duration-300"
                    style={{ width: `${buildProgress}%` }}
                  />
                </div>
                <p className="text-[13px] leading-5 text-[#616161]">
                  Processando manifestos e empacotando assets. Isso roda em background, você pode navegar livremente.
                </p>
              </div>
            )}

            <button
              onClick={handleBuild}
              disabled={building || !appName.trim()}
              className="w-full h-11 rounded-[8px] bg-[#1a1a1a] hover:bg-[#303030] disabled:opacity-50 text-white text-[14px] leading-5 font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
            >
              {building ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  <span>Compilando... ({buildProgress}%)</span>
                </>
              ) : (
                <>
                  <Package className="w-4 h-4" />
                  <span>Construir APK</span>
                </>
              )}
            </button>

            {error && (
              <div className="p-4 rounded-[12px] border bg-[#fce8e6] border-[#f2b8b5] text-[#a50e0e]">
                <div className="flex items-center gap-2 text-[14px] leading-5 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              </div>
            )}

            {buildSuccess && (
              <div className="p-4 rounded-[12px] border bg-[#e6f4ea] border-[#a3d9b1] text-[#137333] space-y-2.5">
                <div className="flex items-center gap-2 text-[14px] leading-5 font-medium">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>Compilação concluída com sucesso!</span>
                </div>
                <a
                  href={`${getApiBaseUrl()}${downloadUrl}`}
                  download
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-[8px] bg-[#1a1a1a] hover:bg-[#303030] text-white text-[13px] leading-5 font-semibold transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar aplicativo</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
