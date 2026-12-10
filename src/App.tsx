import { BrowserRouter } from 'react-router';
import { validatePublicEnv } from '@/app/config/env';
import { AppProviders } from '@/app/providers/AppProviders';
import { AppRouter } from '@/app/routes/AppRouter';
import { AppErrorBoundary } from '@/shared/components/AppErrorBoundary';
import { ConfigErrorScreen } from '@/shared/components/ConfigErrorScreen';

export default function App() {
  const envCheck = validatePublicEnv();

  if (!envCheck.ok) {
    return <ConfigErrorScreen errors={envCheck.errors} />;
  }

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AppProviders>
          <AppRouter />
        </AppProviders>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
