import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface BoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, message: error?.message || String(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('NOVA SCREEN UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#06090C] p-6 text-[#F2F6F8]">
          <div className="w-full max-w-lg rounded-2xl border border-[#2A3844] bg-[#0F151A] p-6 shadow-2xl">
            <h1 className="text-lg font-semibold text-white">
              Error al iniciar NOVA SCREEN
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#9BAAB8]">
              {this.state.message || 'Ocurrió un error inesperado al cargar la interfaz.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-xl bg-[#22FF88] px-4 py-2 text-xs font-semibold text-[#04110B] hover:opacity-90"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
