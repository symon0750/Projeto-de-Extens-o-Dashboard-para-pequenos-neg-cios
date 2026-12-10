import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { SupabaseAnalyticsRepository } from '@/infrastructure/repositories/supabase-analytics.repository';
import { SupabaseAuthRepository } from '@/infrastructure/repositories/supabase-auth.repository';
import { SupabaseDashboardRepository } from '@/infrastructure/repositories/supabase-dashboard.repository';
import { SupabaseEstablishmentRepository } from '@/infrastructure/repositories/supabase-establishment.repository';
import { SupabaseImportExportRepository } from '@/infrastructure/repositories/supabase-import-export.repository';
import { SupabaseInventoryRepository } from '@/infrastructure/repositories/supabase-inventory.repository';
import { SupabaseProductRepository } from '@/infrastructure/repositories/supabase-product.repository';
import { SupabaseSalesRepository } from '@/infrastructure/repositories/supabase-sales.repository';
import { getSupabaseClient } from '@/infrastructure/supabase/client';
import { AnalyticsService } from '@/modules/analytics/service/analytics.service';
import { AuthService } from '@/modules/auth/service/auth.service';
import { DashboardService } from '@/modules/dashboard/service/dashboard.service';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';
import { ImportExportService } from '@/modules/imports-exports/service/import-export.service';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import { ProductService } from '@/modules/products/service/product.service';
import { SalesService } from '@/modules/sales/service/sales.service';

export interface AppServices {
  authService: AuthService;
  establishmentService: EstablishmentService;
  productService: ProductService;
  inventoryService: InventoryService;
  salesService: SalesService;
  importExportService: ImportExportService;
  dashboardService: DashboardService;
  analyticsService: AnalyticsService;
}

const ServiceContainerContext = createContext<AppServices | null>(null);

export interface ServiceContainerProviderProps {
  children: ReactNode;
  services?: AppServices;
}

export function ServiceContainerProvider({ children, services }: ServiceContainerProviderProps) {
  const value = useMemo<AppServices>(() => {
    if (services) {
      return services;
    }

    const supabase = getSupabaseClient();
    const authRepository = new SupabaseAuthRepository(supabase);
    const establishmentRepository = new SupabaseEstablishmentRepository(supabase);
    const productRepository = new SupabaseProductRepository(supabase);
    const inventoryRepository = new SupabaseInventoryRepository(supabase);
    const salesRepository = new SupabaseSalesRepository(supabase);
    const importExportRepository = new SupabaseImportExportRepository(supabase);
    const dashboardRepository = new SupabaseDashboardRepository(supabase);
    const analyticsRepository = new SupabaseAnalyticsRepository(supabase);

    return {
      authService: new AuthService(authRepository),
      establishmentService: new EstablishmentService(establishmentRepository),
      productService: new ProductService(productRepository),
      inventoryService: new InventoryService(inventoryRepository),
      salesService: new SalesService(salesRepository, inventoryRepository),
      importExportService: new ImportExportService(
        importExportRepository,
        productRepository,
        inventoryRepository,
      ),
      dashboardService: new DashboardService(dashboardRepository),
      analyticsService: new AnalyticsService(analyticsRepository),
    };
  }, [services]);

  return (
    <ServiceContainerContext.Provider value={value}>{children}</ServiceContainerContext.Provider>
  );
}

export function useAppServices(): AppServices {
  const ctx = useContext(ServiceContainerContext);
  if (!ctx) {
    throw new Error('useAppServices deve ser utilizado dentro de ServiceContainerProvider.');
  }
  return ctx;
}
