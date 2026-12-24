import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ChevronRight,
  User,
  Mail,
  Lock,
  Globe,
  Palette,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
} from 'lucide-react';
import { authAPI, devicesAPI, apkStudioAPI } from '../services/api';
import { LANGUAGES, getCurrentLanguage, setPanelLanguage, type Language } from '../utils/i18n';
import DashboardSidebar from '../components/dashboard/DashboardSidebar';
import { PanelTopBarShell } from '../components/dashboard/PanelTopBar';

interface SettingsPageProps {
  onLogout?: () => void;
}

type RowKey = 'username' | 'email' | 'password' | null;

export default function SettingsPage({ onLogout }: SettingsPageProps) {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  // Card de uso do pé da sidebar (mesmos dados de Dashboard/Visão Geral)
  const [sidebarUsage, setSidebarUsage] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('gangstar_sidebar_usage') || 'null');
      if (cached && typeof cached.total === 'number') return cached;
    } catch { /* sem cache: usa zeros até a busca voltar */ }
    return { total: 0, online: 0, offline: 0, apps: 0 };
  });

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    Promise.allSettled([devicesAPI.getAll(), apkStudioAPI.getBuilds()])
      .then(([devRes, buildRes]) => {
        const devices = devRes.status === 'fulfilled' && Array.isArray(devRes.value) ? devRes.value : [];
        const online = devices.filter((d) => d.is_online).length;
        const usage = {
          total: devices.length,
          online,
          offline: devices.length - online,
          apps: buildRes.status === 'fulfilled' && Array.isArray(buildRes.value) ? buildRes.value.length : 0,
        };
        setSidebarUsage(usage);
        try { localStorage.setItem('gangstar_sidebar_usage', JSON.stringify(usage)); } catch { /* ignora */ }
      })
      .catch(() => {});
  }, []);

  const [isLight, setIsLight] = useState(() => localStorage.getItem('gangstar_theme') === 'light');
  const [lang, setLang] = useState<Language>(getCurrentLanguage());

  const [username, setUsername] = useState(localStorage.getItem('username') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [openRow, setOpenRow] = useState<RowKey>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  // Perfil ainda não voltou do servidor: esconde o estado vazio falso
  // ("1 passo… / Nenhum e-mail") e mostra skeleton em vez de info errada.
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('theme-invert', isLight);
    localStorage.setItem('gangstar_theme', isLight ? 'light' : 'dark');
  }, [isLight]);

  useEffect(() => {
    authAPI.me()
      .then((data) => {
        setUsername(data.username || '');
        setEmail(data.email || '');
      })
      .catch(() => {})
      .finally(() => setProfileLoading(false));
  }, []);

  // Página de Configurações é sempre branca (referência), qualquer que seja o tema do painel.
  const c = {
    bg: '#ffffff', card: '#ffffff', border: '#e3e3e3', divider: '#ececec',
    text: '#1f1f1f', sub: '#616161', muted: '#8a8a8a', pill: '#f1f1f2',
    input: '#ffffff', inputBorder: '#d4d4d4', brand: '#f6c945', brandText: '#1a1a1a',
  };

  const initials = (username || 'GS').trim().slice(0, 2).toUpperCase();

  const flash = (msg: string) => {
    setSuccess(msg);
    setError('');
    window.setTimeout(() => setSuccess(''), 3500);
  };

  const toggleRow = (row: Exclude<RowKey, null>) => {
    setError('');
    setSuccess('');
    setOpenRow((prev) => (prev === row ? null : row));
    setPassword('');
    setConfirmPassword('');
  };

  const saveUsername = async () => {
    if (!username.trim()) {
      setError('Nome de usuário não pode ficar vazio.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await authAPI.updateProfile({ username: username.trim() });
      localStorage.setItem('username', username.trim());
      window.dispatchEvent(new CustomEvent('profile_updated'));
      flash('Nome de usuário atualizado.');
      setOpenRow(null);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Erro ao atualizar nome de usuário.');
    } finally {
      setSaving(false);
    }
  };

  const saveEmail = async () => {
    setSaving(true);
    setError('');
    try {
      await authAPI.updateProfile({ email: email.trim() });
      flash('E-mail atualizado.');
      setOpenRow(null);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Erro ao atualizar e-mail.');
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async () => {
    if (!password) {
      setError('Digite a nova senha.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await authAPI.updateProfile({ password });
      setPassword('');
      setConfirmPassword('');
      flash('Senha atualizada.');
      setOpenRow(null);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Erro ao atualizar senha.');
    } finally {
      setSaving(false);
    }
  };

  const inputStyle: CSSProperties = {
    background: c.input,
    border: `1px solid ${c.inputBorder}`,
    color: c.text,
  };

  const Row = ({
    icon,
    title,
    subtitle,
    right,
    onClick,
    expanded,
  }: {
    icon: ReactNode;
    title: string;
    subtitle?: string;
    right?: ReactNode;
    onClick?: () => void;
    expanded?: boolean;
  }) => (
    <div>
      <button
        type="button"
        onClick={onClick}
        disabled={!onClick}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors hover:brightness-95 disabled:cursor-default"
        style={{ color: c.text }}
      >
        <span className="w-6 flex items-center justify-center flex-shrink-0" style={{ color: c.sub }}>
          {icon}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-medium truncate">{title}</span>
          {subtitle && (
            <span className="block text-[13px] truncate mt-0.5" style={{ color: c.sub }}>
              {subtitle}
            </span>
          )}
        </span>
        {right}
        {onClick && (
          <ChevronRight
            className="w-4 h-4 flex-shrink-0 transition-transform"
            style={{ color: c.muted, transform: expanded ? 'rotate(90deg)' : undefined }}
          />
        )}
      </button>
    </div>
  );

  const EditorShell = ({ children }: { children: ReactNode }) => (
    <div
      className="px-4 pb-4 pt-1 flex flex-col gap-2.5"
      style={{ borderTop: `1px solid ${c.divider}` }}
    >
      {children}
    </div>
  );

  const SaveButton = ({ onClick }: { onClick: () => void }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      className="self-start px-4 h-9 rounded-full text-[13px] font-semibold text-white transition-all disabled:opacity-50"
      style={{ background: 'linear-gradient(90deg,#2563eb,#06b6d4)' }}
    >
      {saving ? 'Salvando...' : 'Salvar alterações'}
    </button>
  );

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0b0b0a] text-slate-100 flex font-sans antialiased relative z-10">
      <DashboardSidebar onLogout={() => onLogout?.()} isMobile={isMobile} usage={sidebarUsage} />
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-transparent relative z-10">
        <PanelTopBarShell thin />
        <main className="settings-page flex-1 overflow-auto font-sans bg-white" style={{ background: c.bg, color: c.text }}>
          <div className="max-w-[760px] mx-auto px-5 sm:px-8 py-8">

        {/* Header no estilo da referência: badge quadrado + título + pílula de status */}
        <div className="flex items-start justify-between gap-4 mb-7">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-[10px] flex items-center justify-center text-[14px] font-bold flex-shrink-0"
              style={{ background: c.brand, color: c.brandText }}
            >
              {initials}
            </div>
            <div>
              <h1 className="text-[28px] leading-tight font-semibold tracking-tight">Configurações</h1>
              <p className="text-[13px]" style={{ color: c.sub }}>
                Configurações do Meu Perfil, idioma e aparência do painel
              </p>
            </div>
          </div>
          <div
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[13px] whitespace-nowrap"
            style={{ background: c.card, borderColor: c.border, color: c.sub }}
          >
            <span className="w-2 h-2 rounded-full bg-[#9aa0a6]" />
            Conta ativa
          </div>
        </div>

        {(error || success) && (
          <div
            className="mb-5 flex items-center gap-2 px-4 py-3 rounded-2xl border text-[13px]"
            style={{
              background: error ? 'rgba(239,68,68,0.08)' : 'rgba(16,185,129,0.08)',
              borderColor: error ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)',
              color: error ? '#b91c1c' : '#047857',
            }}
          >
            {error ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{error || success}</span>
          </div>
        )}

        {/* Card superior (status / atalhos) — skeleton enquanto o perfil carrega,
            para não piscar "1 passo / Nenhum e-mail" antes do me() voltar */}
        {profileLoading ? (
          <div
            className="rounded-[18px] border overflow-hidden mb-8 animate-pulse"
            style={{ background: c.card, borderColor: c.border }}
            aria-hidden="true"
          >
            <div className="px-4 py-3.5" style={{ borderBottom: `1px solid ${c.divider}` }}>
              <div className="h-4 w-64 rounded bg-[#ececec]" />
            </div>
            <div className="px-4 py-3.5" style={{ borderBottom: `1px solid ${c.divider}` }}>
              <div className="h-4 w-56 rounded bg-[#ececec]" />
            </div>
            <div className="px-4 py-3.5">
              <div className="h-4 w-52 rounded bg-[#ececec]" />
            </div>
          </div>
        ) : (
        <div
          className="rounded-[18px] border overflow-hidden mb-8"
          style={{ background: c.card, borderColor: c.border }}
        >
          <div
            className="flex items-center justify-between gap-3 px-4 py-3.5"
            style={{ borderBottom: `1px solid ${c.divider}` }}
          >
            <div className="flex items-center gap-2.5 text-[14px] font-medium">
              <ShieldCheck className="w-4 h-4" style={{ color: c.sub }} />
              {email ? 'Perfil completo e protegido' : '1 passo para completar seu perfil'}
            </div>
            <span className="text-[13px] font-medium" style={{ color: c.sub }}>
              {email ? 'Tudo certo' : 'Defina seu e-mail'}
            </span>
          </div>
          <div style={{ borderBottom: `1px solid ${c.divider}` }}>
            <Row
              icon={<Mail className="w-4 h-4" />}
              title="Adicionar e-mail de contato"
              right={
                email ? (
                  <span className="flex items-center gap-1 text-[12px]" style={{ color: '#059669' }}>
                    <CheckCircle2 className="w-4 h-4" /> Concluído
                  </span>
                ) : undefined
              }
              onClick={() => {
                setOpenRow('email');
                document.getElementById('settings-row-email')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
            />
          </div>
          <div>
            <Row
              icon={<Lock className="w-4 h-4" />}
              title="Proteger conta com senha"
              onClick={() => {
                setOpenRow('password');
                document.getElementById('settings-row-password')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
            />
          </div>
        </div>
        )}

        {/* ===== PERFIL ===== */}
        <section className="mb-8">
          <h2 className="text-[18px] font-semibold mb-1">Configurações do Meu Perfil</h2>
          <p className="text-[14px] mb-3" style={{ color: c.sub }}>
            Dados de acesso usados para entrar no painel
          </p>
          <div
            className="rounded-[18px] border overflow-hidden"
            style={{ background: c.card, borderColor: c.border }}
          >
            <Row
              icon={<User className="w-4 h-4" />}
              title="Nome de usuário"
              subtitle={username || 'Não definido'}
              onClick={() => toggleRow('username')}
              expanded={openRow === 'username'}
            />
            {openRow === 'username' && (
              <EditorShell>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nome de usuário"
                  className="w-full h-10 rounded-xl px-3 text-[14px] outline-none"
                  style={inputStyle}
                />
                <SaveButton onClick={saveUsername} />
              </EditorShell>
            )}

            <div id="settings-row-email" style={{ borderTop: `1px solid ${c.divider}` }}>
              <Row
                icon={<Mail className="w-4 h-4" />}
                title="E-mail"
                subtitle={profileLoading ? 'Carregando...' : email || 'Nenhum e-mail cadastrado'}
                onClick={() => toggleRow('email')}
                expanded={openRow === 'email'}
              />
              {openRow === 'email' && (
                <EditorShell>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full h-10 rounded-xl px-3 text-[14px] outline-none"
                    style={inputStyle}
                  />
                  <SaveButton onClick={saveEmail} />
                </EditorShell>
              )}
            </div>

            <div id="settings-row-password" style={{ borderTop: `1px solid ${c.divider}` }}>
              <Row
                icon={<Lock className="w-4 h-4" />}
                title="Alterar senha"
                subtitle="Deixe em branco para manter a senha atual"
                onClick={() => toggleRow('password')}
                expanded={openRow === 'password'}
              />
              {openRow === 'password' && (
                <EditorShell>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nova senha"
                    className="w-full h-10 rounded-xl px-3 text-[14px] outline-none"
                    style={inputStyle}
                  />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmar nova senha"
                    className="w-full h-10 rounded-xl px-3 text-[14px] outline-none"
                    style={inputStyle}
                  />
                  <SaveButton onClick={savePassword} />
                </EditorShell>
              )}
            </div>
          </div>
        </section>

        {/* ===== APARÊNCIA E IDIOMA ===== */}
        <section className="mb-8">
          <h2 className="text-[18px] font-semibold mb-1">Aparência e idioma</h2>
          <p className="text-[14px] mb-3" style={{ color: c.sub }}>
            Preferências visuais e de linguagem usadas neste painel
          </p>
          <div
            className="rounded-[18px] border overflow-hidden"
            style={{ background: c.card, borderColor: c.border }}
          >
            <Row
              icon={<Globe className="w-4 h-4" />}
              title="Idioma do painel"
              subtitle="Idioma usado em toda a interface"
              right={
                <select
                  value={lang}
                  onChange={(e) => {
                    const next = e.target.value as Language;
                    setPanelLanguage(next);
                    setLang(next);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="h-8 rounded-full px-3 text-[13px] outline-none cursor-pointer"
                  style={{ background: c.pill, border: `1px solid ${c.border}`, color: c.text }}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.flag} {l.name}
                    </option>
                  ))}
                </select>
              }
            />

            <div style={{ borderTop: `1px solid ${c.divider}` }}>
              <Row
                icon={<Palette className="w-4 h-4" />}
                title="Cor do sistema"
                subtitle="Tema escuro ou claro do painel"
                right={
                  <div
                    className="flex items-center p-0.5 rounded-full text-[12px] font-medium"
                    style={{ background: c.pill, border: `1px solid ${c.border}` }}
                  >
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setIsLight(false); }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors"
                      style={{
                        background: !isLight ? c.card : 'transparent',
                        color: !isLight ? c.text : c.muted,
                        boxShadow: !isLight ? '0 1px 2px rgba(0,0,0,0.12)' : undefined,
                      }}
                    >
                      <Moon className="w-3 h-3" /> Escuro
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setIsLight(true); }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors"
                      style={{
                        background: isLight ? c.card : 'transparent',
                        color: isLight ? c.text : c.muted,
                        boxShadow: isLight ? '0 1px 2px rgba(0,0,0,0.12)' : undefined,
                      }}
                    >
                      <Sun className="w-3 h-3" /> Claro
                    </button>
                  </div>
                }
              />
            </div>
          </div>
        </section>

        {/* ===== CONTA ===== */}
        <section className="mb-10">
          <h2 className="text-[18px] font-semibold mb-1">Conta</h2>
          <p className="text-[14px] mb-3" style={{ color: c.sub }}>
            Sessão atual neste dispositivo
          </p>
          <div
            className="rounded-[18px] border overflow-hidden"
            style={{ background: c.card, borderColor: c.border }}
          >
            <Row
              icon={<LogOut className="w-4 h-4" />}
              title="Sair da conta"
              subtitle="Encerrar a sessão neste dispositivo"
              onClick={() => onLogout?.()}
            />
          </div>
        </section>

        <p className="text-[12px] text-center" style={{ color: c.muted }}>
          GANGSTAR REMOTE · Configurações
        </p>
          </div>
        </main>
      </div>
    </div>
  );
}
