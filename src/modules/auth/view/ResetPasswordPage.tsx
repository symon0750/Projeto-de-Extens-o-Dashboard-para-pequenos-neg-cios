import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useAuthController } from '@/modules/auth/controller/useAuthController';
import { type ResetPasswordInput, resetPasswordInputSchema } from '@/modules/auth/model/auth.types';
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

export function ResetPasswordPage() {
  const { status, updatePassword, isSubmitting, errorMessage, clearError } = useAuthController();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordInputSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: ResetPasswordInput) => {
    await updatePassword(data);
  };

  if (status === 'loading') {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Validando link de redefinição de senha...
        </CardContent>
      </Card>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Link inválido ou expirado</CardTitle>
          <CardDescription>
            Para redefinir sua senha, acesse o link recente enviado para o seu e-mail ou solicite
            uma nova recuperação.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1">
            <Link to="/recuperar-senha">Solicitar novo link</Link>
          </Button>
          <Button asChild variant="outline" className="flex-1">
            <Link to="/entrar">Ir para entrada</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Definir nova senha</CardTitle>
        <CardDescription>Escolha uma nova senha para retomar o acesso à sua conta.</CardDescription>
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
            <Label htmlFor="new-password">Nova senha</Label>
            <Input
              id="new-password"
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
            <Label htmlFor="confirm-new-password">Confirmar nova senha</Label>
            <Input
              id="confirm-new-password"
              type="password"
              autoComplete="new-password"
              placeholder="Repita a nova senha"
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
            {isSubmitting ? 'Salvando nova senha...' : 'Atualizar senha'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
