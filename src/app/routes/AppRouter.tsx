import { Navigate, Route, Routes } from 'react-router';
import {
  EstablishmentReadyRoute,
  OnboardingRoute,
  PublicOnlyRoute,
} from '@/app/routes/RouteGuards';
import { AnalyticsPage } from '@/modules/analytics/view/AnalyticsPage';
import { ForgotPasswordPage } from '@/modules/auth/view/ForgotPasswordPage';
import { LoginPage } from '@/modules/auth/view/LoginPage';
import { ResetPasswordPage } from '@/modules/auth/view/ResetPasswordPage';
import { SignupPage } from '@/modules/auth/view/SignupPage';
import { DashboardPage } from '@/modules/dashboard/view/DashboardPage';
import { EstablishmentOverviewPage } from '@/modules/establishment/view/EstablishmentOverviewPage';
import { EstablishmentSettingsPage } from '@/modules/establishment/view/EstablishmentSettingsPage';
import { OnboardingPage } from '@/modules/establishment/view/OnboardingPage';
import { ImportExportPage } from '@/modules/imports-exports/view/ImportExportPage';
import { InventoryPage } from '@/modules/inventory/view/InventoryPage';
import { CategoriesPage } from '@/modules/products/view/CategoriesPage';
import { ProductsPage } from '@/modules/products/view/ProductsPage';
import { SalesPage } from '@/modules/sales/view/SalesPage';
import { AppShellLayout } from '@/shared/layouts/AppShellLayout';
import { AuthLayout } from '@/shared/layouts/AuthLayout';

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/inicio" replace />} />

      <Route element={<PublicOnlyRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/entrar" element={<LoginPage />} />
          <Route path="/cadastro" element={<SignupPage />} />
          <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
        </Route>
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
      </Route>

      <Route element={<OnboardingRoute />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
      </Route>

      <Route element={<EstablishmentReadyRoute />}>
        <Route element={<AppShellLayout />}>
          <Route path="/inicio" element={<EstablishmentOverviewPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/analise-estatistica" element={<AnalyticsPage />} />
          <Route path="/produtos" element={<ProductsPage />} />
          <Route path="/categorias" element={<CategoriesPage />} />
          <Route path="/estoque" element={<InventoryPage />} />
          <Route path="/vendas" element={<SalesPage />} />
          <Route path="/importacao-exportacao" element={<ImportExportPage />} />
          <Route path="/configuracoes" element={<EstablishmentSettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/inicio" replace />} />
    </Routes>
  );
}
