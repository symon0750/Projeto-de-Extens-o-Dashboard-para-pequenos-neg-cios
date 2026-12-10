import { AlertCircle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Erro inesperado na renderização da interface.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro não tratado na interface:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
          <Card className="w-full max-w-lg">
            <CardHeader>
              <div className="flex items-center gap-2.5 text-destructive">
                <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <CardTitle>Não foi possível exibir esta tela</CardTitle>
              </div>
              <CardDescription>
                Ocorreu uma falha inesperada ao carregar a interface da aplicação.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {this.state.errorMessage && (
                <p className="rounded-md border border-border bg-secondary/50 p-3 font-mono text-xs text-foreground">
                  {this.state.errorMessage}
                </p>
              )}
              <Button type="button" onClick={this.handleReload} className="w-full sm:w-auto">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Recarregar aplicação</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
