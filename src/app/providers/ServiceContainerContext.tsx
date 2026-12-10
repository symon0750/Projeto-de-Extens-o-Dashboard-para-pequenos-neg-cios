import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { SupabaseAuthRepository } from '@/infrastructure/repositories/supabase-auth.repository';
import { SupabaseEstablishmentRepository } from '@/infrastructure/repositories/supabase-establishment.repository';
import { SupabaseInventoryRepository } from '@/infrastructure/repositories/supabase-inventory.repository';
import { SupabaseProductRepository } from '@/infrastructure/repositories/supabase-product.repository';
import { getSupabaseClient } from '@/infrastructure/supabase/client';
import { AuthService } from '@/modules/auth/service/auth.service';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import { ProductService } from '@/modules/products/service/product.service';

export interface AppServices {
  authService: AuthService;
  establishmentService: EstablishmentService;
  productService: ProductService;
  inventoryService: InventoryService;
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

    return {
      authService: new AuthService(authRepository),
      establishmentService: new EstablishmentService(establishmentRepository),
      productService: new ProductService(productRepository),
      inventoryService: new InventoryService(inventoryRepository),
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
