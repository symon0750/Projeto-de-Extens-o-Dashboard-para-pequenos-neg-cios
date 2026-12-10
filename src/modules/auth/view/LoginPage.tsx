import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useAuthController } from '@/modules/auth/controller/useAuthController';
import { type LoginInput, loginInputSchema } from '@/modules/auth/model/auth.types';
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

export function LoginPage() {
  const { signIn, resendConfirmationEmail, isSubmitting, errorMessage, errorCode, clearError } =
    useAuthController();
  const [resentSuccess, setResentSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginInputSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginInput) => {
    setResentSuccess(false);
    await signIn(data);
  };

  const handleResend = async () => {
    const email = getValues('email');
    if (!email) return;
    const sent = await resendConfirmationEmail(email);
    if (sent) {
      setResentSuccess(true);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Entrar na plataforma</CardTitle>
        <CardDescription>
          Acesse sua conta de comerciante para consultar e configurar seu estabelecimento.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-2">
                <p>{errorMessage}</p>
                {errorCode === 'EMAIL_NOT_CONFIRMED' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => void handleResend()}
                  >
                    Reenviar e-mail de confirmação
                  </Button>
                )}
              </div>
            </Alert>
          )}

          {resentSuccess && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p>
                Enviamos um novo link de confirmação para o seu e-mail. Verifique sua caixa de
                entrada antes de tentar entrar novamente.
              </p>
            </Alert>
          )}

          <div>
            <Label htmlFor="login-email">E-mail</Label>
            <Input
              id="login-email"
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

          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password">Senha</Label>
              <Link
                to="/recuperar-senha"
                className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
              >
                Esqueci minha senha
              </Link>
            </div>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Digite sua senha"
              className="mt-1.5"
              {...register('password', {
                onChange: () => {
                  if (errorMessage) clearError();
                },
              })}
            />
            <FormFieldError message={errors.password?.message} />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>

        <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          Ainda não tem conta?{' '}
          <Link to="/cadastro" className="font-medium text-primary hover:underline">
            Criar conta de comerciante
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
