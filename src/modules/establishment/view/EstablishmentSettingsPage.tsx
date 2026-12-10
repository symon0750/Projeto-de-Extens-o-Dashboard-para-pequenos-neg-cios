import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useEstablishmentController } from '@/modules/establishment/controller/useEstablishmentController';
import {
  type AtualizarEstabelecimentoInput,
  atualizarEstabelecimentoSchema,
  coberturaManualSchema,
  type ConfigurarFuncionamentoInput,
  configurarFuncionamentoSchema,
  DIAS_SEMANA,
  type DiaSemanaCodigo,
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
import { formatarDataBR, obterDataAtualFortalezaISO, somarDiasISO } from '@/shared/utils/date';

export function EstablishmentSettingsPage() {
  const {
    establishment,
    establishmentContext,
    updateBasicInfo,
    isUpdatingBasicInfo,
    basicInfoError,
    configureSchedule,
    isConfiguringSchedule,
    scheduleError,
    updateManualCoverage,
    isUpdatingCoverage,
    coverageError,
  } = useEstablishmentController();

  const hojeFortaleza = obterDataAtualFortalezaISO();
  const vigenciaAtual = establishmentContext?.vigenciaAtual ?? null;
  const historicoVigencias = establishmentContext?.historicoVigencias ?? [];

  const dataMinimaVigencia = useMemo(() => {
    if (!vigenciaAtual) {
      return undefined;
    }
    return somarDiasISO(vigenciaAtual.vigenteDesde, 1);
  }, [vigenciaAtual]);

  const dataSugeridaVigencia = useMemo(() => {
    if (!dataMinimaVigencia) {
      return hojeFortaleza;
    }
    return hojeFortaleza >= dataMinimaVigencia ? hojeFortaleza : dataMinimaVigencia;
  }, [dataMinimaVigencia, hojeFortaleza]);

  // Formulário 1: Dados básicos (UC-018)
  const basicForm = useForm<AtualizarEstabelecimentoInput>({
    resolver: zodResolver(atualizarEstabelecimentoSchema),
    defaultValues: {
      nome: establishment?.nome ?? '',
    },
  });

  useEffect(() => {
    if (establishment) {
      basicForm.reset({ nome: establishment.nome });
    }
  }, [establishment, basicForm]);

  // Formulário 2: Dias de funcionamento com vigência (UC-017 / F-000-08)
  const scheduleForm = useForm<ConfigurarFuncionamentoInput>({
    resolver: zodResolver(configurarFuncionamentoSchema),
    defaultValues: {
      diasAtivos: vigenciaAtual?.diasAtivos ?? [1, 2, 3, 4, 5, 6],
      vigenteDesde: dataSugeridaVigencia,
      atualizarCobertura: false,
      coberturaVendasManuaisDesde: establishment?.coberturaVendasManuaisDesde ?? '',
    },
  });

  useEffect(() => {
    scheduleForm.reset({
      diasAtivos: vigenciaAtual?.diasAtivos ?? [1, 2, 3, 4, 5, 6],
      vigenteDesde: dataSugeridaVigencia,
      atualizarCobertura: false,
      coberturaVendasManuaisDesde: establishment?.coberturaVendasManuaisDesde ?? '',
    });
  }, [
    vigenciaAtual,
    dataSugeridaVigencia,
    establishment?.coberturaVendasManuaisDesde,
    scheduleForm,
  ]);

  const diasSelecionados = scheduleForm.watch('diasAtivos');
  const [vigenciaClienteError, setVigenciaClienteError] = useState<string | null>(null);

  // Formulário 3: Declaração de cobertura manual de vendas (RF-062 / F-000-09)
  const [coberturaInput, setCoberturaInput] = useState(
    establishment?.coberturaVendasManuaisDesde ?? '',
  );
  const [coberturaClientError, setCoberturaClientError] = useState<string | null>(null);

  useEffect(() => {
    setCoberturaInput(establishment?.coberturaVendasManuaisDesde ?? '');
  }, [establishment?.coberturaVendasManuaisDesde]);

  const handleSaveBasicInfo = async (data: AtualizarEstabelecimentoInput) => {
    await updateBasicInfo(data);
  };

  const handleSaveSchedule = async (data: ConfigurarFuncionamentoInput) => {
    setVigenciaClienteError(null);

    if (dataMinimaVigencia && data.vigenteDesde < dataMinimaVigencia) {
      setVigenciaClienteError(
        `Para preservar o histórico, a nova vigência deve iniciar a partir de ${formatarDataBR(dataMinimaVigencia)}.`,
      );
      return;
    }

    await configureSchedule({
      ...data,
      atualizarCobertura: false,
    });
  };

  const handleSaveCoverage = async (e: React.FormEvent) => {
    e.preventDefault();
    setCoberturaClientError(null);
    const parsed = coberturaManualSchema.safeParse(coberturaInput);
    if (!parsed.success) {
      setCoberturaClientError(parsed.error.issues[0]?.message ?? 'Data inválida.');
      return;
    }
    await updateManualCoverage(parsed.data || null);
  };

  const handleClearCoverage = async () => {
    setCoberturaClientError(null);
    setCoberturaInput('');
    await updateManualCoverage(null);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
          Configurações do estabelecimento
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mantenha os dados cadastrais, a programação de funcionamento por vigência e a data de
          cobertura dos registros manuais.
        </p>
      </div>

      {/* Seção 1: Dados básicos do estabelecimento (UC-018) */}
      <Card>
        <CardHeader>
          <CardTitle>Dados básicos do estabelecimento</CardTitle>
          <CardDescription>
            Atualizar o nome ou os dados básicos não modifica vendas, produtos ou registros
            históricos futuros.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={basicForm.handleSubmit(handleSaveBasicInfo)}
            className="space-y-5"
            noValidate
          >
            {basicInfoError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <p>{basicInfoError}</p>
              </Alert>
            )}

            <div>
              <Label htmlFor="settings-nome">Nome do estabelecimento</Label>
              <Input
                id="settings-nome"
                type="text"
                className="mt-1.5 max-w-lg"
                {...basicForm.register('nome')}
              />
              <FormFieldError message={basicForm.formState.errors.nome?.message} />
            </div>

            <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2 max-w-lg">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Moeda (fixa no MVP)</p>
                <p className="mt-1 text-sm font-medium text-foreground font-mono">
                  {establishment?.moeda ?? 'BRL'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Fuso horário (fixo no MVP)
                </p>
                <p className="mt-1 text-sm font-medium text-foreground font-mono">
                  {establishment?.fusoHorario ?? 'America/Fortaleza'}
                </p>
              </div>
            </div>

            <div>
              <Button type="submit" disabled={isUpdatingBasicInfo}>
                {isUpdatingBasicInfo ? 'Salvando...' : 'Salvar dados básicos'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Seção 2: Dias habituais de funcionamento com vigência (UC-017) */}
      <Card>
        <CardHeader>
          <CardTitle>Dias habituais de funcionamento</CardTitle>
          <CardDescription>
            Cada alteração cria uma nova vigência sem apagar ou reescrever períodos anteriores.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <form
            onSubmit={scheduleForm.handleSubmit(handleSaveSchedule)}
            className="space-y-5"
            noValidate
          >
            {(scheduleError || vigenciaClienteError) && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <p>{vigenciaClienteError ?? scheduleError}</p>
              </Alert>
            )}

            <div className="space-y-3">
              <Label>Dias da semana em funcionamento</Label>
              <Controller
                control={scheduleForm.control}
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
                                : field.value.filter((d) => (d as DiaSemanaCodigo) !== dia.codigo);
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
                    Nenhum dia selecionado. Com nenhum dia ativo nesta vigência, não será possível
                    inferir dias sem venda com base na programação.
                  </p>
                </Alert>
              )}
            </div>

            <div className="max-w-xs">
              <Label htmlFor="settings-vigente-desde">Válido a partir de</Label>
              <Input
                id="settings-vigente-desde"
                type="date"
                min={dataMinimaVigencia}
                className="mt-1.5 font-mono tabular-nums"
                {...scheduleForm.register('vigenteDesde', {
                  onChange: () => setVigenciaClienteError(null),
                })}
              />
              {dataMinimaVigencia && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Vigência atual iniciou em{' '}
                  <span className="font-mono tabular-nums">
                    {formatarDataBR(vigenciaAtual?.vigenteDesde)}
                  </span>
                  . Nova vigência permitida a partir de{' '}
                  <span className="font-mono tabular-nums">
                    {formatarDataBR(dataMinimaVigencia)}
                  </span>
                  .
                </p>
              )}
              <FormFieldError message={scheduleForm.formState.errors.vigenteDesde?.message} />
            </div>

            <div>
              <Button type="submit" disabled={isConfiguringSchedule}>
                {isConfiguringSchedule
                  ? 'Salvando programação...'
                  : 'Registrar nova programação de funcionamento'}
              </Button>
            </div>
          </form>

          {/* Histórico preservado de vigências */}
          <div className="border-t border-border pt-5">
            <h3 className="text-sm font-semibold text-foreground">
              Histórico de programações registradas
            </h3>
            {historicoVigencias.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Nenhuma programação de funcionamento registrada até o momento.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-2 pr-4">Período de vigência</th>
                      <th className="py-2 pr-4">Situação</th>
                      <th className="py-2">Dias ativos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {historicoVigencias.map((vigencia) => {
                      const nomesDias =
                        vigencia.diasAtivos.length > 0
                          ? vigencia.diasAtivos
                              .map((c) => DIAS_SEMANA.find((d) => d.codigo === c)?.nomeCurto)
                              .filter(Boolean)
                              .join(', ')
                          : 'Nenhum dia ativo';

                      return (
                        <tr key={`${vigencia.vigenteDesde}-${vigencia.vigenteAte ?? 'atual'}`}>
                          <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-foreground whitespace-nowrap">
                            {formatarDataBR(vigencia.vigenteDesde)} até{' '}
                            {vigencia.vigenteAte
                              ? formatarDataBR(vigencia.vigenteAte)
                              : 'o momento'}
                          </td>
                          <td className="py-2.5 pr-4 text-xs whitespace-nowrap">
                            <span
                              className={
                                vigencia.atual
                                  ? 'font-medium text-emerald-700'
                                  : 'text-muted-foreground'
                              }
                            >
                              {vigencia.atual ? 'Vigente atualmente' : 'Encerrada'}
                            </span>
                          </td>
                          <td className="py-2.5 text-sm text-foreground">{nomesDias}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Seção 3: Cobertura de vendas manuais (RF-062 / F-000-09) */}
      <Card>
        <CardHeader>
          <CardTitle>Cobertura do registro manual de vendas</CardTitle>
          <CardDescription>
            Informe a data a partir da qual todas as vendas do estabelecimento passaram a ser
            registradas manualmente na plataforma. Essa informação evita confundir períodos sem
            registros com ausência real de vendas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSaveCoverage(e)} className="space-y-4" noValidate>
            {(coverageError || coberturaClientError) && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <p>{coberturaClientError ?? coverageError}</p>
              </Alert>
            )}

            <div className="max-w-xs">
              <Label htmlFor="settings-cobertura">Cobertura manual completa desde</Label>
              <Input
                id="settings-cobertura"
                type="date"
                max={hojeFortaleza}
                value={coberturaInput}
                onChange={(e) => {
                  setCoberturaClientError(null);
                  setCoberturaInput(e.target.value);
                }}
                className="mt-1.5 font-mono tabular-nums"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Opcional. Não pode ser uma data futura (limite:{' '}
                <span className="font-mono tabular-nums">{formatarDataBR(hojeFortaleza)}</span>).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={isUpdatingCoverage}>
                {isUpdatingCoverage ? 'Salvando...' : 'Salvar data de cobertura'}
              </Button>
              {establishment?.coberturaVendasManuaisDesde && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isUpdatingCoverage}
                  onClick={() => void handleClearCoverage()}
                >
                  Remover declaração de cobertura
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
