import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useAuthController } from '@/modules/auth/controller/useAuthController';
import { type SignUpInput, signUpInputSchema } from '@/modules/auth/model/auth.types';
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

export function SignupPage() {
  const { signUp, resendConfirmationEmail, isSubmitting, errorMessage, clearError } =
    useAuthController();
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [resentMessage, setResentMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpInputSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: SignUpInput) => {
    setResentMessage(null);
    const outcome = await signUp(data);
    if (outcome?.requiresEmailConfirmation) {
      setConfirmationEmail(data.email.trim().toLowerCase());
    }
  };

  const handleResend = async () => {
    if (!confirmationEmail) return;
    const sent = await resendConfirmationEmail(confirmationEmail);
    if (sent) {
      setResentMessage('Novo e-mail de confirmação enviado.');
    }
  };

  if (confirmationEmail) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <MailCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <CardTitle className="text-xl">Confirme seu e-mail</CardTitle>
          </div>
          <CardDescription>
            Sua conta foi criada. Falta apenas confirmar o endereço para iniciar o cadastro do seu
            estabelecimento.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="text-foreground">
            Enviamos um link de confirmação para{' '}
            <span className="font-semibold">{confirmationEmail}</span>. Após confirmar, acesse a
            plataforma com seu e-mail e senha para concluir a configuração do estabelecimento.
          </p>

          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </Alert>
          )}

          {resentMessage && (
            <Alert variant="success">
              <p>{resentMessage}</p>
            </Alert>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="flex-1">
              <Link to="/entrar">Ir para entrada</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => void handleResend()}
            >
              Reenviar link
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Criar conta de comerciante</CardTitle>
        <CardDescription>
          Cada conta gerencia um único estabelecimento comercial. Após criar sua conta, você
          configurará o estabelecimento inicial.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </Alert>
          )}

          <div>
            <Label htmlFor="signup-email">E-mail</Label>
            <Input
              id="signup-email"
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
            <Label htmlFor="signup-password">Senha</Label>
            <Input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo de 8 caracteres"
              className="mt-1.5"
              {...register('password', {
                onChange: () => {
                  if (errorMessage) clearError();
                },
              })}
            />
            <FormFieldError message={errors.password?.message} />
          </div>

          <div>
            <Label htmlFor="signup-confirm-password">Confirmar senha</Label>
            <Input
              id="signup-confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Repita a senha informada"
              className="mt-1.5"
              {...register('confirmPassword', {
                onChange: () => {
                  if (errorMessage) clearError();
                },
              })}
            />
            <FormFieldError message={errors.confirmPassword?.message} />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Criando conta...' : 'Criar conta'}
          </Button>
        </form>

        <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
          Já possui conta?{' '}
          <Link to="/entrar" className="font-medium text-primary hover:underline">
            Entrar na plataforma
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
