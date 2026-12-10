import {
  BarChart3,
  Boxes,
  Building2,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  Tags,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuthController } from '@/modules/auth/controller/useAuthController';
import { useEstablishmentController } from '@/modules/establishment/controller/useEstablishmentController';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/cn';

const NAV_ITEMS = [
  { to: '/inicio', label: 'Visão geral', icon: Home },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/analise-estatistica', label: 'Análise estatística', icon: LineChart },
  { to: '/produtos', label: 'Produtos', icon: Package },
  { to: '/categorias', label: 'Categorias', icon: Tags },
  { to: '/estoque', label: 'Estoque', icon: Boxes },
  { to: '/vendas', label: 'Vendas', icon: ReceiptText },
  { to: '/importacao-exportacao', label: 'Importar / Exportar', icon: FileSpreadsheet },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
] as const;

export function AppShellLayout() {
  const { user, signOut, isSubmitting } = useAuthController();
  const { establishment } = useEstablishmentController();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col lg:flex-row">
      {/* Barra lateral desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-border bg-card">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-foreground whitespace-nowrap">
            Comércio Analítico
          </span>
        </div>

        <div className="border-b border-border px-5 py-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Estabelecimento ativo</span>
          </div>
          <p
            className="mt-1 truncate text-sm font-semibold text-foreground"
            title={establishment?.nome}
          >
            {establishment?.nome ?? 'Estabelecimento'}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground font-mono tabular-nums">
            {establishment?.moeda ?? 'BRL'} · {establishment?.fusoHorario ?? 'America/Fortaleza'}
          </p>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border p-4 space-y-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Conta conectada</p>
            <p className="truncate text-xs font-medium text-foreground" title={user?.email}>
              {user?.email}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start"
            disabled={isSubmitting}
            onClick={() => void signOut()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sair da conta</span>
          </Button>
        </div>
      </aside>

      {/* Cabeçalho mobile + área principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground hover:bg-secondary lg:hidden"
              aria-label={mobileNavOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {establishment?.nome ?? 'Estabelecimento'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-muted-foreground truncate max-w-[220px]">
              {user?.email}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="lg:hidden"
              disabled={isSubmitting}
              onClick={() => void signOut()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sair</span>
            </Button>
          </div>
        </header>

        {mobileNavOpen && (
          <nav
            aria-label="Navegação móvel"
            className="border-b border-border bg-card px-4 py-3 space-y-1 lg:hidden"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        )}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
