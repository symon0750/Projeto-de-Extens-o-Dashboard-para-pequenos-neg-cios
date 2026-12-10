import { BarChart3 } from 'lucide-react';
import { Outlet } from 'react-router';

export function AuthLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col lg:grid lg:grid-cols-12">
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between border-r border-border bg-card px-12 py-12">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-foreground">
            Comércio Analítico
          </span>
        </div>

        <div className="max-w-md space-y-5">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-foreground">
            Dados comerciais organizados para decisões do dia a dia
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground">
            Estruture as informações do seu estabelecimento, acompanhe seu calendário de
            funcionamento e prepare uma base confiável para indicadores de vendas e estoque.
          </p>
          <div className="border-t border-border pt-5 text-xs text-muted-foreground space-y-2">
            <p className="font-medium text-foreground">Padrões do ambiente no MVP</p>
            <p>Moeda em Real (BRL) · Fuso America/Fortaleza · Dados isolados por proprietário</p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Plataforma de Análise de Dados para Pequenos Negócios
        </p>
      </aside>

      <main className="flex flex-1 lg:col-span-7 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-foreground">
            Comércio Analítico
          </span>
        </div>

        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
