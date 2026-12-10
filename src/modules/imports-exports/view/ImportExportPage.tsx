import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { useImportExportController } from '@/modules/imports-exports/controller/useImportExportController';
import {
  CONTRATO_MODELOS_XLSX,
  MOD004_VERSAO_MODELO,
  TIPOS_DADOS_IMPORTACAO,
  TIPO_DADOS_META,
  type PreviaImportacao,
  type StatusItemPrevia,
  type TipoDadosImportacao,
} from '@/modules/imports-exports/model/import-export.types';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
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
import { isAppError } from '@/shared/types/errors';
import {
  formatarDataBR,
  formatarDataHoraBR,
  obterDataAtualFortalezaISO,
} from '@/shared/utils/date';
import { cn } from '@/shared/utils/cn';

type AbaModulo = 'IMPORTAR' | 'EXPORTAR' | 'HISTORICO';

function rotuloStatusPrevia(status: StatusItemPrevia): { texto: string; classe: string } {
  switch (status) {
    case 'NEW':
      return { texto: 'Novo registro', classe: 'text-emerald-700' };
    case 'DUPLICATE_IDENTICAL':
      return { texto: 'Duplicidade idêntica (ignorado)', classe: 'text-muted-foreground' };
    case 'NOOP_ZERO':
      return { texto: 'Saldo zero sem movimentação', classe: 'text-muted-foreground' };
    case 'WARNING':
      return { texto: 'Aviso', classe: 'text-amber-700' };
    case 'ERROR':
      return { texto: 'Erro / Conflito', classe: 'text-destructive' };
  }
}

export function ImportExportPage() {
  const {
    lotes,
    isLoadingLotes,
    lotesError,
    baixarModeloOficial,
    previsualizarArquivo,
    isPreviewing,
    confirmarImportacao,
    isConfirming,
    exportarDadosEstruturados,
    isExporting,
  } = useImportExportController();

  const [abaAtiva, setAbaAtiva] = useState<AbaModulo>('IMPORTAR');
  const [tipoSelecionado, setTipoSelecionado] = useState<TipoDadosImportacao>('CATALOGO');
  const [arquivoSelecionado, setArquivoSelecionado] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);

  // Cobertura de vendas históricas (RF-057)
  const [periodoInicio, setPeriodoInicio] = useState('');
  const [periodoFim, setPeriodoFim] = useState('');
  const [historicoCompleto, setHistoricoCompleto] = useState<boolean>(true);

  const [previa, setPrevia] = useState<PreviaImportacao | null>(null);
  const [erroOperacao, setErroOperacao] = useState<string | null>(null);

  const contratoAtual = CONTRATO_MODELOS_XLSX[tipoSelecionado];
  const metaAtual = TIPO_DADOS_META[tipoSelecionado];
  const hojeISO = obterDataAtualFortalezaISO();

  const limparPrevia = () => {
    setPrevia(null);
    setArquivoSelecionado(null);
    setErroOperacao(null);
    setInputKey((k) => k + 1);
  };

  const handleTrocarTipo = (novoTipo: TipoDadosImportacao) => {
    setTipoSelecionado(novoTipo);
    limparPrevia();
  };

  const handleSelecionarArquivo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setArquivoSelecionado(file);
    setPrevia(null);
    setErroOperacao(null);
  };

  const handleBaixarModelo = (tipo: TipoDadosImportacao) => {
    setErroOperacao(null);
    const nome = baixarModeloOficial(tipo);
    toast.success(`Modelo oficial "${nome}" gerado para download.`);
  };

  const handleGerarPrevia = async () => {
    if (!arquivoSelecionado) {
      setErroOperacao('Selecione um arquivo .xlsx oficial antes de gerar a prévia.');
      return;
    }
    setErroOperacao(null);

    try {
      const resultado = await previsualizarArquivo({
        arquivo: arquivoSelecionado,
        tipoEsperado: tipoSelecionado,
        periodoVendas:
          tipoSelecionado === 'VENDAS_HISTORICAS'
            ? {
                periodoInicio,
                periodoFim,
                historicoCompleto,
              }
            : undefined,
      });
      setPrevia(resultado);
    } catch (err) {
      const msg = isAppError(err) ? err.message : 'Não foi possível analisar a planilha.';
      setErroOperacao(msg);
    }
  };

  const handleConfirmar = async () => {
    if (!previa || !previa.podeConfirmar) return;
    setErroOperacao(null);

    try {
      const lote = await confirmarImportacao(previa);
      toast.success(
        `Lote confirmado (${lote.quantidadeNova} novo(s), ${lote.quantidadeDuplicada} duplicado(s)/sem alteração).`,
      );
      limparPrevia();
      setAbaAtiva('HISTORICO');
    } catch (err) {
      const msg = isAppError(err)
        ? err.message
        : 'Não foi possível concluir a gravação atômica do lote.';
      setErroOperacao(msg);
    }
  };

  const handleExportar = async (tipo: TipoDadosImportacao) => {
    setErroOperacao(null);
    try {
      const res = await exportarDadosEstruturados(tipo);
      toast.success(
        `Exportação concluída: ${res.nomeArquivo} (${res.totalRegistros} registro(s)).`,
      );
    } catch (err) {
      const msg = isAppError(err) ? err.message : 'Não foi possível gerar o arquivo de exportação.';
      setErroOperacao(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Importação e exportação
          </h1>
          <p className="text-sm text-muted-foreground">
            Carga em lote por modelos oficiais XLSX (v{MOD004_VERSAO_MODELO}) com prévia, validação
            no servidor, gravação atômica e exportação estruturada reimportável.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Seções de importação e exportação"
          className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/50 p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'IMPORTAR'}
            onClick={() => setAbaAtiva('IMPORTAR')}
            className={cn(
              'rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              abaAtiva === 'IMPORTAR'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Importar planilha
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'EXPORTAR'}
            onClick={() => setAbaAtiva('EXPORTAR')}
            className={cn(
              'rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              abaAtiva === 'EXPORTAR'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Exportar dados
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'HISTORICO'}
            onClick={() => setAbaAtiva('HISTORICO')}
            className={cn(
              'rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              abaAtiva === 'HISTORICO'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Histórico de lotes ({lotes.length})
          </button>
        </div>
      </div>

      {erroOperacao && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex-1 space-y-1">
            <AlertTitle>Atenção na operação</AlertTitle>
            <AlertDescription>{erroOperacao}</AlertDescription>
          </div>
        </Alert>
      )}

      {abaAtiva === 'IMPORTAR' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Selecionar modelo oficial e enviar arquivo XLSX</CardTitle>
              <CardDescription>
                Apenas planilhas no formato oficial <span className="font-mono">.xlsx</span> versão{' '}
                <span className="font-mono">{MOD004_VERSAO_MODELO}</span> são aceitas. Nenhum dado é
                gravado antes da sua confirmação após a prévia.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 md:grid-cols-3">
                {TIPOS_DADOS_IMPORTACAO.map((tipo) => {
                  const info = TIPO_DADOS_META[tipo];
                  const ativo = tipoSelecionado === tipo;
                  return (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => handleTrocarTipo(tipo)}
                      aria-pressed={ativo}
                      className={cn(
                        'flex flex-col items-start gap-1.5 rounded-md border p-4 text-left transition-colors',
                        ativo
                          ? 'border-primary bg-accent/40 text-foreground'
                          : 'border-border bg-card text-muted-foreground hover:bg-secondary/40 hover:text-foreground',
                      )}
                    >
                      <span className="text-sm font-semibold text-foreground">{info.titulo}</span>
                      <span className="text-xs leading-relaxed">{info.descricao}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 rounded-md border border-border bg-secondary/20 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">
                    Estrutura do modelo: {metaAtual.titulo} (v{contratoAtual.versao})
                  </p>
                  <p>
                    Abas obrigatórias:{' '}
                    <span className="font-mono text-foreground">
                      {contratoAtual.abasObrigatorias.join(', ')}
                    </span>
                  </p>
                  {Object.entries(contratoAtual.cabecalhosPorAba).map(([aba, cols]) => (
                    <p key={aba}>
                      Cabeçalhos {aba}:{' '}
                      <span className="font-mono text-foreground">{cols.join(', ')}</span>
                    </p>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleBaixarModelo(tipoSelecionado)}
                  className="shrink-0 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Baixar modelo oficial</span>
                </Button>
              </div>

              {tipoSelecionado === 'VENDAS_HISTORICAS' && (
                <div className="space-y-4 rounded-md border border-border p-4">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      Cobertura do histórico de vendas
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Informe o intervalo coberto pela planilha e declare se todas as vendas desse
                      período estão incluídas. Todas as datas das vendas devem pertencer ao
                      intervalo.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="import-periodo-inicio">Início do período coberto</Label>
                      <Input
                        id="import-periodo-inicio"
                        type="date"
                        max={hojeISO}
                        value={periodoInicio}
                        onChange={(e) => {
                          setPeriodoInicio(e.target.value);
                          setPrevia(null);
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="import-periodo-fim">Fim do período coberto</Label>
                      <Input
                        id="import-periodo-fim"
                        type="date"
                        max={hojeISO}
                        value={periodoFim}
                        onChange={(e) => {
                          setPeriodoFim(e.target.value);
                          setPrevia(null);
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Declaração de completude neste período</Label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHistoricoCompleto(true);
                          setPrevia(null);
                        }}
                        aria-pressed={historicoCompleto}
                        className={cn(
                          'rounded-md border px-3 py-2 text-left text-xs transition-colors',
                          historicoCompleto
                            ? 'border-primary bg-accent/40 font-medium text-foreground'
                            : 'border-border text-muted-foreground hover:text-foreground',
                        )}
                      >
                        Histórico completo — todas as vendas do período estão no arquivo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHistoricoCompleto(false);
                          setPrevia(null);
                        }}
                        aria-pressed={!historicoCompleto}
                        className={cn(
                          'rounded-md border px-3 py-2 text-left text-xs transition-colors',
                          !historicoCompleto
                            ? 'border-primary bg-accent/40 font-medium text-foreground'
                            : 'border-border text-muted-foreground hover:text-foreground',
                        )}
                      >
                        Histórico parcial — contém apenas parte das vendas do período
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="arquivo-xlsx-input">Arquivo da planilha (.xlsx)</Label>
                  <Input
                    key={inputKey}
                    id="arquivo-xlsx-input"
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={handleSelecionarArquivo}
                  />
                </div>

                <Button
                  type="button"
                  onClick={() => void handleGerarPrevia()}
                  disabled={isPreviewing || !arquivoSelecionado}
                  className="whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{isPreviewing ? 'Validando planilha...' : 'Validar e gerar prévia'}</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {previa && (
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>2. Prévia da validação — {previa.nomeArquivo}</CardTitle>
                    <CardDescription>
                      Modelo {TIPO_DADOS_META[previa.tipoDados].titulo} · Versão{' '}
                      <span className="font-mono">{previa.versaoModelo || 'não identificada'}</span>
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={limparPrevia}
                      disabled={isConfirming}
                    >
                      Cancelar prévia
                    </Button>
                    <Button
                      type="button"
                      onClick={() => void handleConfirmar()}
                      disabled={!previa.podeConfirmar || isConfirming}
                    >
                      {isConfirming ? 'Gravando lote...' : 'Confirmar importação atômica'}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 border-b border-border pb-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Novos registros</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
                      {previa.totais.novos}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Duplicidades idênticas</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-foreground">
                      {previa.totais.duplicados}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Saldo zero s/ mov.</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-foreground">
                      {previa.totais.semMovimentoZero}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Avisos</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-amber-700">
                      {previa.totais.avisos}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Erros impeditivos</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-destructive">
                      {previa.totais.erros}
                    </p>
                  </div>
                </div>

                {previa.podeConfirmar ? (
                  <Alert>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <AlertTitle>Validação aprovada para gravação atômica</AlertTitle>
                      <AlertDescription>
                        Nenhum erro impeditivo foi encontrado. Ao confirmar, o sistema revalidará as
                        regras no PostgreSQL e gravará o lote em uma única transação.
                      </AlertDescription>
                    </div>
                  </Alert>
                ) : (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <AlertTitle>Confirmação bloqueada</AlertTitle>
                      <AlertDescription>
                        Corrija os erros ou conflitos indicados abaixo na planilha e envie
                        novamente. Nenhuma alteração parcial foi ou será realizada.
                      </AlertDescription>
                    </div>
                  </Alert>
                )}

                {previa.ocorrencias.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Ocorrências de validação ({previa.ocorrencias.length})
                    </h3>
                    <div className="divide-y divide-border rounded-md border border-border">
                      {previa.ocorrencias.map((oc, idx) => (
                        <div
                          key={`${oc.codigo}-${oc.linha ?? 'h'}-${idx}`}
                          className="flex items-start gap-2.5 px-3.5 py-2.5 text-xs"
                        >
                          {oc.severidade === 'ERROR' ? (
                            <AlertCircle
                              className="h-4 w-4 shrink-0 text-destructive mt-0.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <AlertTriangle
                              className="h-4 w-4 shrink-0 text-amber-600 mt-0.5"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="font-mono text-muted-foreground">
                              Aba {oc.aba}
                              {oc.linha !== null ? ` · Linha ${oc.linha}` : ''}
                              {oc.coluna ? ` · Coluna ${oc.coluna}` : ''}
                            </p>
                            <p className="text-foreground">{oc.mensagem}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {previa.itens.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Prévia dos registros analisados ({previa.itens.length})
                    </h3>
                    <div className="overflow-x-auto rounded-md border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 font-medium">Aba / Linha</th>
                            <th className="px-3 py-2 font-medium">Registro</th>
                            <th className="px-3 py-2 font-medium">Resultado</th>
                            <th className="px-3 py-2 font-medium">Detalhes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {previa.itens.slice(0, 150).map((item) => {
                            const st = rotuloStatusPrevia(item.status);
                            return (
                              <tr key={item.chave} className="hover:bg-secondary/20">
                                <td className="px-3 py-2 font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                                  {item.aba} · L{item.linha}
                                </td>
                                <td className="px-3 py-2 font-medium text-foreground">
                                  {item.identificador}
                                </td>
                                <td
                                  className={cn(
                                    'px-3 py-2 font-medium whitespace-nowrap',
                                    st.classe,
                                  )}
                                >
                                  {st.texto}
                                </td>
                                <td className="px-3 py-2 text-muted-foreground">{item.detalhe}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {abaAtiva === 'EXPORTAR' && (
        <Card>
          <CardHeader>
            <CardTitle>Exportação estruturada reimportável (.xlsx)</CardTitle>
            <CardDescription>
              Gera arquivos compatíveis com os modelos oficiais versão {MOD004_VERSAO_MODELO},
              preservando códigos de referência e identificadores externos (ou UUIDs estáveis para
              vendas manuais). Relatórios gerenciais agregados pertencem ao módulo futuro de
              Relatórios.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border border-t border-border">
              {TIPOS_DADOS_IMPORTACAO.map((tipo) => {
                const info = TIPO_DADOS_META[tipo];
                return (
                  <div
                    key={tipo}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet
                          className="h-4 w-4 text-primary shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-semibold text-foreground">{info.titulo}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{info.descricao}</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isExporting}
                      aria-label={`Exportar ${info.titulo} em .xlsx`}
                      onClick={() => void handleExportar(tipo)}
                      className="whitespace-nowrap shrink-0"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Exportar .xlsx</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {abaAtiva === 'HISTORICO' && (
        <Card>
          <CardHeader>
            <CardTitle>Histórico de lotes confirmados</CardTitle>
            <CardDescription>
              Registro imutável de auditoria das importações concluídas para este estabelecimento.
              Prévias canceladas ou rejeitadas não geram lote.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {lotesError && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <AlertDescription>
                  {isAppError(lotesError)
                    ? lotesError.message
                    : 'Não foi possível carregar o histórico de lotes.'}
                </AlertDescription>
              </Alert>
            )}

            {isLoadingLotes ? (
              <div className="space-y-2 py-4">
                <div className="h-10 rounded bg-secondary/50 animate-pulse" />
                <div className="h-10 rounded bg-secondary/50 animate-pulse" />
              </div>
            ) : lotes.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <History className="h-6 w-6 mx-auto text-muted-foreground" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">
                  Nenhum lote confirmado até o momento
                </p>
                <p className="text-xs text-muted-foreground">
                  Envie e confirme uma planilha oficial na aba Importar planilha para registrar o
                  primeiro lote.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Data / Hora</th>
                      <th className="px-3 py-2 font-medium">Tipo</th>
                      <th className="px-3 py-2 font-medium">Arquivo</th>
                      <th className="px-3 py-2 font-medium">Versão</th>
                      <th className="px-3 py-2 font-medium text-right">Novos</th>
                      <th className="px-3 py-2 font-medium text-right">Duplicados</th>
                      <th className="px-3 py-2 font-medium text-right">Rejeitados</th>
                      <th className="px-3 py-2 font-medium">Cobertura declarada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {lotes.map((lote) => (
                      <tr key={lote.id} className="hover:bg-secondary/20">
                        <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                          {formatarDataHoraBR(lote.dataHora)}
                        </td>
                        <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">
                          {TIPO_DADOS_META[lote.tipoDados].titulo}
                        </td>
                        <td className="px-3 py-2 font-mono text-foreground">{lote.nomeArquivo}</td>
                        <td className="px-3 py-2 font-mono tabular-nums text-muted-foreground">
                          v{lote.versaoModelo}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right text-emerald-700 font-medium">
                          {lote.quantidadeNova}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right text-foreground">
                          {lote.quantidadeDuplicada}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right text-muted-foreground">
                          {lote.quantidadeRejeitada}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {lote.tipoDados === 'VENDAS_HISTORICAS' &&
                          lote.periodoCobertoInicio &&
                          lote.periodoCobertoFim ? (
                            <span className="font-mono tabular-nums">
                              {formatarDataBR(lote.periodoCobertoInicio)} a{' '}
                              {formatarDataBR(lote.periodoCobertoFim)} ·{' '}
                              {lote.historicoCompleto ? 'Completo' : 'Parcial'}
                            </span>
                          ) : (
                            'Não aplicável'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
