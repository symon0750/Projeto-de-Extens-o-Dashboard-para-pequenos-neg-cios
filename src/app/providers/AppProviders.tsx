import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AuthProvider } from '@/app/providers/AuthContext';
import {
  type AppServices,
  ServiceContainerProvider,
} from '@/app/providers/ServiceContainerContext';
import { Toaster } from '@/shared/components/ui/sonner';

export interface AppProvidersProps {
  children: ReactNode;
  services?: AppServices;
  queryClient?: QueryClient;
}

export function AppProviders({ children, services, queryClient }: AppProvidersProps) {
  const [defaultQueryClient] = useState(
    () =>
      queryClient ??
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={defaultQueryClient}>
      <ServiceContainerProvider services={services}>
        <AuthProvider>
          {children}
          <Toaster position="top-right" richColors closeButton />
        </AuthProvider>
      </ServiceContainerProvider>
    </QueryClientProvider>
  );
}
