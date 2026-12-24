import { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCw, AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    this.setState({ error, errorInfo });
    // Chunk com hash velho (aba aberta antes de um rebuild): recarrega sozinho
    // uma vez — o reload limpa o index velho e puxa os hashes novos.
    const msg = error?.message || '';
    if (/dynamically imported|Loading chunk|Failed to fetch|text\/html|module script/i.test(msg)) {
      try {
        const last = Number(sessionStorage.getItem('gangstar_chunk_reload_at') || 0);
        if (Date.now() - last > 10000) {
          sessionStorage.setItem('gangstar_chunk_reload_at', String(Date.now()));
          window.location.reload();
        }
      } catch { /* sessionStorage indisponivel — fica no card */ }
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-[#151419] border border-white/10 rounded-[20px] text-center space-y-4 max-w-lg mx-auto my-8">
          <div className="flex justify-center text-[#e3e3e3]">
            <AlertTriangle className="w-8 h-8" strokeWidth={1.8} />
          </div>
          <h3 className="text-[#e3e3e3] font-semibold text-lg">
            {this.props.fallbackTitle || 'Ocorreu um erro no componente'}
          </h3>
          <p className="text-[#8a8a8a] text-[13px] leading-5 break-words">
            {this.state.error?.message || 'Erro desconhecido'}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1c1c22] border border-white/10 hover:bg-white/[0.08] text-[#e3e3e3] font-medium text-[13px] rounded-[12px] transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            Recarregar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
