import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apkAPI, getApiBaseUrl } from '../services/api';
import { ArrowLeft, Package, Download, Loader, CheckCircle, EyeOff, AlertCircle, Image as ImageIcon } from 'lucide-react';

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
    <div className="min-h-screen bg-black text-[#e3e3e3] flex flex-col">
      {/* Header — padrão do front */}
      <header className="bg-[#151419] border-b border-white/10 px-6 py-4 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/build-apk')}
              className="p-2 hover:bg-white/[0.06] border border-white/10 rounded-[12px] transition-colors text-[#e3e3e3]"
              title="Voltar para a seleção"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-[20px] leading-6 font-semibold text-[#e3e3e3]">
                APK <span className="text-[#e3e3e3]">Rápido</span>
              </h1>
              <p className="text-[13px] leading-5 text-[#8a8a8a]">Construtor automatizado</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/dashboard')}
            className="text-[#8a8a8a] hover:text-[#e3e3e3] transition-colors text-[13px] leading-5 font-medium"
          >
            Painel
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-6 py-12 flex-1 w-full flex flex-col justify-center">
        <div className="space-y-6 relative">

          {/* Form — padrão do front (#151419, neutro, Inter, raio 20/12) */}
          <div className="bg-[#151419] border border-white/10 rounded-[20px] p-6 relative overflow-hidden">
            <h2 className="text-[20px] leading-6 font-semibold text-[#e3e3e3] mb-6 flex items-center gap-2">
              <Package className="w-5 h-5 text-[#dcdcdc]" strokeWidth={1.8} />
              Configuração do aplicativo
            </h2>

            <div className="space-y-5">
              <div>
                <label className="block text-[13px] leading-5 font-medium text-[#8a8a8a] mb-2">
                  Nome exibido do app
                </label>
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#1c1c22] border border-white/10 rounded-[12px] text-[#e3e3e3] placeholder-[#6b6b74] focus:outline-none focus:border-white/25 text-[13px] leading-5 transition-colors"
                  placeholder="Ex: Google Play Services"
                />
                <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">Nome que aparecerá abaixo do ícone no celular alvo</p>
              </div>

              <div>
                <label className="block text-[13px] leading-5 font-medium text-[#8a8a8a] mb-2">
                  Idioma do aplicativo (assistente e permissões)
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as any)}
                  className="w-full px-3 py-2 bg-[#1c1c22] border border-white/10 rounded-[12px] text-[#e3e3e3] focus:outline-none focus:border-white/25 text-[13px] leading-5 transition-colors cursor-pointer"
                >
                  <option value="pt">Português (Brasil) 🇧🇷</option>
                  <option value="en">English (United States) 🇺🇸</option>
                  <option value="es">Español (España / LATAM) 🇪🇸</option>
                </select>
                <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">Define a língua das telas de aviso, permissões e assistente do aplicativo gerado</p>
              </div>

              <div>
                <label className="block text-[13px] leading-5 font-medium text-[#8a8a8a] mb-2">
                  Redirecionamento WebView (opcional)
                </label>
                <input
                  type="text"
                  value={webviewUrl}
                  onChange={(e) => setWebviewUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-[#1c1c22] border border-white/10 rounded-[12px] text-[#e3e3e3] placeholder-[#6b6b74] focus:outline-none focus:border-white/25 text-[13px] leading-5 transition-colors"
                  placeholder="Ex: https://www.meusite.com"
                />
                <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">Se configurado, o aplicativo abrirá este site em tela cheia após conceder as permissões</p>
              </div>

              <div>
                <label className="block text-[13px] leading-5 font-medium text-[#8a8a8a] mb-2">
                  Ícone customizado
                </label>
                <div className="flex items-center space-x-4">
                  {iconPreview ? (
                    <img src={iconPreview} alt="Preview" className="w-14 h-14 rounded-[12px] border border-white/10 object-cover" />
                  ) : (
                    <div className="w-14 h-14 bg-[#1c1c22] border border-dashed border-white/20 rounded-[12px] flex items-center justify-center text-[#8a8a8a]">
                      <ImageIcon className="w-6 h-6" strokeWidth={1.8} />
                    </div>
                  )}
                  <label className="flex-1 px-4 py-2.5 bg-[#1c1c22] border border-white/10 hover:bg-white/[0.08] text-[#e3e3e3] rounded-[12px] cursor-pointer transition-colors text-center font-medium text-[13px] leading-5">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      onChange={handleIconChange}
                      className="hidden"
                    />
                    {iconFile ? iconFile.name : 'Selecionar imagem (PNG/JPG)'}
                  </label>
                </div>
                <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">Imagens de qualquer proporção serão redimensionadas e otimizadas para o APK</p>
              </div>

              <div className="flex items-center justify-between gap-4 bg-[#1c1c22] border border-white/10 rounded-[12px] px-4 py-3">
                <div className="flex items-start gap-3 min-w-0">
                  <EyeOff className="w-4 h-4 text-[#8a8a8a] shrink-0 mt-0.5" strokeWidth={1.8} />
                  <div className="min-w-0">
                    <p className="text-[13px] leading-5 font-medium text-[#e3e3e3]">Esconder ícone <span className="text-[#8a8a8a] font-normal">(Hide Icon)</span></p>
                    <p className="text-[13px] leading-5 text-[#8a8a8a] mt-0.5">O app não aparece na gaveta de aplicativos após instalar</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hideFromLauncher}
                  onClick={() => setHideFromLauncher(!hideFromLauncher)}
                  className={`relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200 cursor-pointer ${hideFromLauncher ? 'bg-[#e3e3e3]' : 'bg-[#3a3a44]'}`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 rounded-full shadow transition-all duration-200 ${hideFromLauncher ? 'left-[22px] bg-[#151419]' : 'left-0.5 bg-white'}`} />
                </button>
              </div>



              {/* Barra de progresso durante build */}
              {building && (
                <div className="mt-6 p-4 bg-[#1c1c22] border border-white/10 rounded-[12px]">
                  <div className="flex justify-between text-[13px] leading-5 text-[#8a8a8a] mb-2">
                    <span className="truncate max-w-[80%] text-[#e3e3e3]">{buildMessage}</span>
                    <span className="font-medium text-[#e3e3e3]">{buildProgress}%</span>
                  </div>
                  <div className="w-full bg-[#3a3a44] rounded-full h-2">
                    <div
                      className="bg-[#e3e3e3] h-2 rounded-full transition-all duration-300"
                      style={{ width: `${buildProgress}%` }}
                    />
                  </div>
                  <p className="text-[13px] leading-5 text-[#8a8a8a] mt-2">
                    Processando manifestos e empacotando assets. Isso roda em background, você pode navegar livremente.
                  </p>
                </div>
              )}

              <button
                onClick={handleBuild}
                disabled={building || !appName.trim()}
                className="w-full py-2.5 bg-[#1c1c22] border border-white/10 hover:bg-white/[0.08] disabled:opacity-50 text-[#e3e3e3] font-medium rounded-[12px] transition-colors flex items-center justify-center space-x-2 text-[13px] leading-5 cursor-pointer disabled:cursor-not-allowed"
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
                <div className="bg-[#1c1c22] border border-white/10 text-[#e3e3e3] px-4 py-3 rounded-[12px] text-[13px] leading-5 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                  {error}
                </div>
              )}

              {buildSuccess && (
                <div className="bg-[#1c1c22] border border-white/10 rounded-[12px] p-4 mt-6">
                  <div className="flex items-center text-[#e3e3e3] font-medium mb-3 text-[13px] leading-5">
                    <CheckCircle className="w-4 h-4 mr-2" strokeWidth={1.8} />
                    Compilação concluída com sucesso!
                  </div>
                  <a
                    href={`${getApiBaseUrl()}${downloadUrl}`}
                    download
                    className="w-full flex items-center justify-center space-x-2 py-2.5 bg-[#1c1c22] border border-white/10 hover:bg-white/[0.08] text-[#e3e3e3] rounded-[12px] transition-colors font-medium text-[13px] leading-5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar aplicativo</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
