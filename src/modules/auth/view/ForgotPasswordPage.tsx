import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useAuthController } from '@/modules/auth/controller/useAuthController';
import {
  type ForgotPasswordInput,
  forgotPasswordInputSchema,
} from '@/modules/auth/model/auth.types';
import { FormFieldError } from '@/shared/components/FormFieldError';
import { Alert } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function ForgotPasswordPage() {
  const { requestPasswordReset, isSubmitting, errorMessage, clearError } = useAuthController();
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordInputSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (data: ForgotPasswordInput) => {
    const ok = await requestPasswordReset(data);
    if (ok) {
      setSubmitted(true);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Recuperar senha</CardTitle>
        <CardDescription>
          Informe o e-mail da sua conta para receber um link seguro de redefinição de senha.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {submitted ? (
          <div className="space-y-4">
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p>
                Se o e-mail informado estiver cadastrado, enviaremos em instantes as instruções para
                redefinir sua senha.
              </p>
            </Alert>
            <Button asChild variant="outline" className="w-full">
              <Link to="/entrar">Voltar para a tela de entrada</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {errorMessage && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <p>{errorMessage}</p>
              </Alert>
            )}

            <div>
              <Label htmlFor="recovery-email">E-mail</Label>
              <Input
                id="recovery-email"
                type="email"
                autoComplete="email"
                placeholder="comerciante@exemplo.com"
                className="mt-1.5"
                {...register('email', {
                  onChange: () => {
                    if (errorMessage) clearError();
                  },
                })}
              />
              <FormFieldError message={errors.email?.message} />
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Enviando instruções...' : 'Enviar link de recuperação'}
            </Button>

            <div className="pt-2 text-center text-sm text-muted-foreground">
              Lembrou a senha?{' '}
              <Link to="/entrar" className="font-medium text-primary hover:underline">
                Voltar para entrada
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
