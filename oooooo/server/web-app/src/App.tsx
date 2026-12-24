import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect, lazy, Suspense, type ReactNode } from 'react';
import ErrorBoundary from './components/ErrorBoundary';
import { authAPI, devicesAPI, apkStudioAPI } from './services/api';
import DashboardSidebar from './components/dashboard/DashboardSidebar';
import { PanelTopBarShell } from './components/dashboard/PanelTopBar';

// ---- Code splitting por rota ----
// Cada página vira chunk próprio (o mesmo padrão que o RobotAssistant já usa
// dentro de Dashboard/DeviceControl). O chrome — auth, router, loading — fica
// no bundle principal; cada rota só baixa o que precisa.
const LoginPage = lazy(() => import('./pages/LoginPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DeviceControl = lazy(() => import('./pages/DeviceControl'));
const APKBuilder = lazy(() => import('./pages/APKBuilder'));
const APKBuilderSelect = lazy(() => import('./pages/APKBuilderSelect'));
const APKBuilderVisual = lazy(() => import('./pages/APKBuilderVisual'));
const APKStudio = lazy(() => import('./pages/APKStudio'));
const APKBypassIframePage = lazy(() => import('./pages/APKBypassIframePage'));
const TelegramConfig = lazy(() => import('./pages/TelegramConfig'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const WinBuilder = lazy(() => import('./pages/WinBuilder'));
const WinDeviceControl = lazy(() => import('./pages/WinDeviceControl'));
const LiveOverview = lazy(() => import('./pages/LiveOverview'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

// Spinner do loading global — o MESMO JSX do estado de loading vira o fallback
// das rotas lazy: zero mudança visual no que já roda.
function PageLoader() {
  return (
    <div className="min-h-screen bg-[#0b1329] flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
    </div>
  );
}

// Shell ÚNICO das páginas do painel: sidebar + tira fina montam UMA vez
// aqui fora das rotas — trocar de página só troca o <main> central,
// a navbar nunca remonta nem pisca. O front NÃO muda: shell e coluna de
// conteúdo ficam transparentes (o branco do body aparece, como no root
// antigo do Dashboard); cada página segue com o seu <main> e o seu
// PanelFloorStrip. Dados do UsageCard são buscados no shell e
// atualizados a cada 15s.
function ShellLayout({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  const [isMobile, setIsMobile] = useState<boolean>(() => window.innerWidth < 640);
  const [usage, setUsage] = useState({ total: 0, online: 0, offline: 0, apps: 0 });

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        const [devices, builds] = await Promise.all([
          devicesAPI.getAll().catch(() => [] as any[]),
          apkStudioAPI.getBuilds().catch(() => [] as any[]),
        ]);
        setUsage({
          total: devices.length,
          online: devices.filter((d: any) => d.is_online).length,
          offline: devices.filter((d: any) => !d.is_online).length,
          apps: builds.length,
        });
      } catch { /* usage card fica em 0 */ }
    };
    load();
    const iv = setInterval(load, 15000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden text-slate-100 flex safe-top safe-bottom relative">
      <DashboardSidebar onLogout={onLogout} isMobile={isMobile} usage={usage} />
      <div className="flex-1 flex flex-col h-full min-w-0 relative z-10 overflow-hidden">
        <PanelTopBarShell thin />
        {children}
      </div>
    </div>
  );
}

interface UserInfo {
  id: number;
  username: string;
  is_admin: boolean;
}

function App() {
  // Estado para usuários normais
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  
  // Estado separado para admin
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [adminInfo, setAdminInfo] = useState<UserInfo | null>(null);

  // Login de usuário normal
  const handleLogin = async (token: string) => {
    localStorage.setItem('token', token);
    try {
      const info = await authAPI.me();
      localStorage.setItem('username', info.username);
      localStorage.setItem('role', info.is_admin ? 'admin' : 'operator');
    } catch (err) {
      console.error('Erro ao buscar info do user após login', err);
    }
    setIsAuthenticated(true);
  };

  // Login de admin (separado)
  const handleAdminLogin = async (token: string) => {
    localStorage.setItem('admin_token', token);
    localStorage.setItem('token', token); // Também salva no token normal para API funcionar
    try {
      const info = await authAPI.me();
      setAdminInfo(info);
      localStorage.setItem('username', info.username);
      localStorage.setItem('role', 'admin');
    } catch (err) {
      console.error('Erro ao buscar info do admin', err);
    }
    setIsAdminAuthenticated(true);
  };

  // Logout de usuário normal
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('role');
    setIsAuthenticated(false);
  };

  // Logout de admin
  const handleAdminLogout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('role');
    setIsAdminAuthenticated(false);
    setAdminInfo(null);
  };


  // Verifica autenticação ao carregar
  useEffect(() => {
    const checkAuth = async () => {
      // Verifica token de admin
      const adminToken = localStorage.getItem('admin_token');
      if (adminToken) {
        localStorage.setItem('token', adminToken);
        
        // Primeiro tenta refresh para garantir token válido
        try {
          const refreshResponse = await authAPI.refresh();
          if (refreshResponse.access_token) {
            localStorage.setItem('admin_token', refreshResponse.access_token);
            localStorage.setItem('token', refreshResponse.access_token);
          }
        } catch {
          // Se refresh falhar, continua com token antigo
          console.log('Refresh falhou, tentando com token existente...');
        }
        
        // Agora verifica se é admin
        try {
          const info = await authAPI.me();
          if (info.is_admin) {
            localStorage.setItem('username', info.username);
            localStorage.setItem('role', 'admin');
            setAdminInfo(info);
            setIsAdminAuthenticated(true);
            setIsAuthenticated(true); // admin também é usuário: rota de usuário não pode jogá-lo no /login
          }
        } catch (err: any) {
          // Se falhar mesmo após refresh, remove tokens
          if (err?.response?.status === 401 || err?.response?.status === 403) {
            localStorage.removeItem('admin_token');
            localStorage.removeItem('token');
          } else {
            // Erro de rede - mantém autenticado
            setIsAdminAuthenticated(true);
            setIsAuthenticated(true);
          }
        }
        
        setLoading(false);
        return;
      }
      
      // Verifica token de usuário normal
      const token = localStorage.getItem('token');
      if (token) {
        // Primeiro tenta refresh para garantir token válido
        try {
          const refreshResponse = await authAPI.refresh();
          if (refreshResponse.access_token) {
            localStorage.setItem('token', refreshResponse.access_token);
          }
        } catch {
          // Se refresh falhar, continua com token antigo
          console.log('Refresh falhou, tentando com token existente...');
        }
        
        // Agora verifica autenticação
        try {
          const info = await authAPI.me();
          localStorage.setItem('username', info.username);
          localStorage.setItem('role', info.is_admin ? 'admin' : 'operator');
          setIsAuthenticated(true);
        } catch (err: any) {
          if (err?.response?.status === 401 || err?.response?.status === 403) {
            localStorage.removeItem('token');
            setIsAuthenticated(false);
          } else {
            // Erro de rede - mantém autenticado
            setIsAuthenticated(true);
          }
        }
      }
      
      setLoading(false);
    };
    
    checkAuth();
  }, []);

  // Pre-warm: assim que o auth resolve, o redirect já sabe o destino — aquecer
  // o chunk provável em idle deixa a primeira navegação sem suspense visível
  // (mesmo padrão do pre-warm do RobotAssistant).
  useEffect(() => {
    if (loading) return;
    const warm = () => { void import(isAuthenticated ? './pages/Dashboard' : './pages/LoginPage'); };
    if (window.requestIdleCallback) window.requestIdleCallback(warm);
    else window.setTimeout(warm, 300);
  }, [loading, isAuthenticated]);

  // Refresh token para usuário normal
  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    const refreshToken = async () => {
      try {
        const response = await authAPI.refresh();
        if (!cancelled && response.access_token) {
          localStorage.setItem('token', response.access_token);
        }
      } catch (error: any) {
        if (!cancelled) {
          // Só desloga se for erro 401 (token inválido/expirado)
          if (error?.response?.status === 401) {
            console.error('Token expirado - fazendo logout');
            localStorage.removeItem('token');
            setIsAuthenticated(false);
          } else {
            // Erro de rede - NÃO desloga, tenta novamente depois
            console.warn('Erro de rede ao renovar token, tentando novamente...');
          }
        }
      }
    };

    // Refresh inicial após 1 segundo (dá tempo de carregar)
    const initialTimeout = window.setTimeout(refreshToken, 1000);
    // Refresh periódico a cada 10 minutos
    const interval = window.setInterval(refreshToken, 1000 * 60 * 10);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimeout);
      window.clearInterval(interval);
    };
  }, [isAuthenticated]);

  // Refresh token para admin
  useEffect(() => {
    if (!isAdminAuthenticated) return;

    let cancelled = false;

    const refreshToken = async () => {
      try {
        const response = await authAPI.refresh();
        if (!cancelled && response.access_token) {
          localStorage.setItem('admin_token', response.access_token);
          localStorage.setItem('token', response.access_token);
        }
      } catch (error: any) {
        if (!cancelled) {
          // Só desloga se for erro 401 (token inválido/expirado)
          if (error?.response?.status === 401) {
            console.error('Token admin expirado - fazendo logout');
            localStorage.removeItem('admin_token');
            localStorage.removeItem('token');
            setIsAdminAuthenticated(false);
            setAdminInfo(null);
          } else {
            // Erro de rede - NÃO desloga, tenta novamente depois
            console.warn('Erro de rede ao renovar token admin, tentando novamente...');
          }
        }
      }
    };

    // Refresh inicial após 1 segundo
    const initialTimeout = window.setTimeout(refreshToken, 1000);
    // Refresh periódico a cada 10 minutos
    const interval = window.setInterval(refreshToken, 1000 * 60 * 10);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimeout);
      window.clearInterval(interval);
    };
  }, [isAdminAuthenticated]);

  if (loading) {
    return <PageLoader />;
  }

  return (
    <Router>
      {/* ErrorBoundary no nível do tree: chunk que falha ao baixar (rede ruim)
          cai num card com botão de recarregar, não em tela branca */}
      <ErrorBoundary fallbackTitle="Erro ao carregar o painel">
      <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* ==================== ROTAS DE USUÁRIO NORMAL ==================== */}
        <Route 
          path="/login" 
          element={
            isAuthenticated ? 
            <Navigate to="/dashboard" /> : 
            <LoginPage onLogin={handleLogin} />
          } 
        />
        <Route 
          path="/dashboard" 
          element={
            isAuthenticated ? 
            <ShellLayout onLogout={handleLogout}><Dashboard /></ShellLayout> : 
            <Navigate to="/login" />
          } 
        />
        <Route 
          path="/overview" 
          element={
            isAuthenticated ? 
            <ShellLayout onLogout={handleLogout}><LiveOverview /></ShellLayout> : 
            <Navigate to="/login" />
          } 
        />
        <Route 
          path="/settings" 
          element={
            isAuthenticated ? 
            <ShellLayout onLogout={handleLogout}><SettingsPage onLogout={handleLogout} /></ShellLayout> : 
            <Navigate to="/login" />
          } 
        />
        <Route 
          path="/device/:deviceId" 
          element={
            isAuthenticated ? 
            <ErrorBoundary fallbackTitle="Erro ao carregar o Painel do Dispositivo">
              <DeviceControl onLogout={handleLogout} />
            </ErrorBoundary> : 
            <Navigate to="/login" />
          } 
        />
        <Route 
          path="/apk-builder" 
          element={
            isAuthenticated ?
            <ShellLayout onLogout={handleLogout}><APKBuilder /></ShellLayout> :
            <Navigate to="/login" />
          }
        />

        {/* Rotas do novo APK Builder Visual */}
        <Route
          path="/build-apk"
          element={
            isAuthenticated ?
            <ShellLayout onLogout={handleLogout}><APKBuilderSelect /></ShellLayout> :
            <Navigate to="/login" />
          }
        />
        <Route
          path="/build-apk/quick"
          element={
            isAuthenticated ?
            <ShellLayout onLogout={handleLogout}><APKBuilder /></ShellLayout> :
            <Navigate to="/login" />
          }
        />
        <Route 
          path="/build-apk/visual" 
          element={
            isAuthenticated ? 
            <APKBuilderVisual /> : 
            <Navigate to="/login" />
          } 
        />
        
        {/* APK Studio - Sistema completo de criação de APK */}
        <Route 
          path="/apk-studio" 
          element={
            isAuthenticated ? 
            <APKStudio /> : 
            <Navigate to="/login" />
          } 
        />
        <Route 
          path="/apk-bypass" 
          element={
            isAuthenticated ? 
            <APKBypassIframePage /> : 
            <Navigate to="/login" />
          } 
        />

        {/* Crypter Telegram - wizard MTProto (era pagina orfa sem rota) */}
        <Route 
          path="/telegram" 
          element={
            isAuthenticated ? 
            <TelegramConfig /> : 
            <Navigate to="/login" />
          } 
        />
        
        {/* Windows Control & EXE Builder */}
        <Route 
          path="/win-builder" 
          element={
            isAuthenticated ? 
            <ShellLayout onLogout={handleLogout}><WinBuilder /></ShellLayout> : 
            <Navigate to="/login" />
          } 
        />
        <Route 
          path="/win-device/:deviceId" 
          element={
            isAuthenticated ? 
            <WinDeviceControl /> : 
            <Navigate to="/login" />
          } 
        />
        

        {/* ==================== ROTAS DE ADMIN (SEPARADAS) ==================== */}
        <Route 
          path="/admin" 
          element={
            isAdminAuthenticated && adminInfo?.is_admin ? 
            <AdminPanel onLogout={handleAdminLogout} /> : 
            <AdminLogin onLogin={handleAdminLogin} />
          } 
        />
        
        {/* ==================== ROTA PADRÃO ==================== */}
        <Route 
          path="/" 
          element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} 
        />
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </Router>
  );
}

export default App;
