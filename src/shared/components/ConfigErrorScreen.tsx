import { AlertCircle } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';

export interface ConfigErrorScreenProps {
  errors: string[];
}

export function ConfigErrorScreen({ errors }: ConfigErrorScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center gap-2.5 text-destructive">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <CardTitle>Configuração do ambiente incompleta</CardTitle>
          </div>
          <CardDescription>
            A aplicação requer as variáveis públicas do Supabase para iniciar a autenticação e o
            acesso aos dados.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ul className="list-disc space-y-1.5 pl-5 text-foreground">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
          <div className="rounded-md border border-border bg-secondary/60 p-3.5 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Como configurar localmente:</p>
            <p className="mt-1">
              Crie um arquivo <code className="font-mono text-foreground">.env.local</code> a partir
              de <code className="font-mono text-foreground">.env.example</code> informando apenas{' '}
              <code className="font-mono text-foreground">VITE_SUPABASE_URL</code> e{' '}
              <code className="font-mono text-foreground">VITE_SUPABASE_ANON_KEY</code>.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
