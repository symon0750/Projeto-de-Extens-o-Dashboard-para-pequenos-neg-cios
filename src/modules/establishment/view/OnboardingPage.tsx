import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, BarChart3, LogOut } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useAuthController } from '@/modules/auth/controller/useAuthController';
import { useEstablishmentController } from '@/modules/establishment/controller/useEstablishmentController';
import {
  DIAS_SEMANA,
  type DiaSemanaCodigo,
  type OnboardingEstabelecimentoInput,
  onboardingEstabelecimentoSchema,
} from '@/modules/establishment/model/establishment.types';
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
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { cn } from '@/shared/utils/cn';
import { obterDataAtualFortalezaISO } from '@/shared/utils/date';

export function OnboardingPage() {
  const { user, signOut, isSubmitting: isSigningOut } = useAuthController();
  const { completeOnboarding, isOnboardingPending, onboardingError } = useEstablishmentController();

  const hojeFortaleza = obterDataAtualFortalezaISO();

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<OnboardingEstabelecimentoInput>({
    resolver: zodResolver(onboardingEstabelecimentoSchema),
    defaultValues: {
      nome: '',
      diasAtivos: [1, 2, 3, 4, 5, 6],
      vigenteDesde: hojeFortaleza,
      coberturaVendasManuaisDesde: '',
    },
  });

  const diasSelecionados = watch('diasAtivos');

  const onSubmit = async (data: OnboardingEstabelecimentoInput) => {
    await completeOnboarding(data);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-foreground">
              Comércio Analítico
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-muted-foreground">{user?.email}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSigningOut || isOnboardingPending}
              onClick={() => void signOut()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sair</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-medium text-primary">Configuração inicial</p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Cadastre o seu estabelecimento
          </h1>
          <p className="text-sm text-muted-foreground">
            Conclua esta etapa para vincular seu estabelecimento à conta autenticada e acessar o
            ambiente protegido. Cada conta gerencia um único estabelecimento no MVP.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Dados iniciais do estabelecimento</CardTitle>
            <CardDescription>
              As preferências regionais seguem o padrão brasileiro (BRL e fuso America/Fortaleza).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
              {onboardingError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <p>{onboardingError}</p>
                </Alert>
              )}

              <div>
                <Label htmlFor="onboarding-nome">Nome do estabelecimento</Label>
                <Input
                  id="onboarding-nome"
                  type="text"
                  placeholder="Ex.: Mercearia Bom Preço"
                  className="mt-1.5"
                  {...register('nome')}
                />
                <FormFieldError message={errors.nome?.message} />
              </div>

              <div className="grid gap-4 border-y border-border py-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Moeda padrão</p>
                  <p className="mt-1 text-sm font-medium text-foreground font-mono">
                    BRL (Real brasileiro)
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Fuso horário</p>
                  <p className="mt-1 text-sm font-medium text-foreground font-mono">
                    America/Fortaleza
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <Label>Dias habituais de funcionamento</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Esses dias ajudarão as futuras análises temporais a distinguir dias fechados de
                    dias de funcionamento sem vendas.
                  </p>
                </div>

                <Controller
                  control={control}
                  name="diasAtivos"
                  render={({ field }) => (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
                      {DIAS_SEMANA.map((dia) => {
                        const checked = field.value.includes(dia.codigo);
                        return (
                          <label
                            key={dia.codigo}
                            className={cn(
                              'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                              checked
                                ? 'border-primary bg-accent text-accent-foreground font-medium'
                                : 'border-border bg-card text-muted-foreground hover:bg-secondary/60',
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(isChecked) => {
                                const next = isChecked
                                  ? [...field.value, dia.codigo]
                                  : field.value.filter(
                                      (d) => (d as DiaSemanaCodigo) !== dia.codigo,
                                    );
                                field.onChange(next);
                              }}
                            />
                            <span>{dia.nomeCurto}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                />

                {diasSelecionados.length === 0 && (
                  <Alert variant="warning">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <p>
                      Nenhum dia selecionado. Sem dias habituais configurados, análises futuras não
                      inferirão automaticamente dias sem venda como zero.
                    </p>
                  </Alert>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="onboarding-vigente-desde">Vigência dos dias a partir de</Label>
                  <Input
                    id="onboarding-vigente-desde"
                    type="date"
                    className="mt-1.5 font-mono tabular-nums"
                    {...register('vigenteDesde')}
                  />
                  <FormFieldError message={errors.vigenteDesde?.message} />
                </div>

                <div>
                  <Label htmlFor="onboarding-cobertura">
                    Início do registro manual completo (opcional)
                  </Label>
                  <Input
                    id="onboarding-cobertura"
                    type="date"
                    max={hojeFortaleza}
                    className="mt-1.5 font-mono tabular-nums"
                    {...register('coberturaVendasManuaisDesde')}
                  />
                  <FormFieldError message={errors.coberturaVendasManuaisDesde?.message} />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={isOnboardingPending}>
                  {isOnboardingPending ? 'Concluindo cadastro...' : 'Concluir configuração inicial'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
