import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  History,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useInventoryController } from '@/modules/inventory/controller/useInventoryController';
import {
  calcularDeltaMovimentacao,
  calcularPreviaSaldo,
  type FiltroMovimentacoesEstoque,
  type FiltroSaldosEstoque,
  movimentacaoManualFormSchema,
  type MovimentacaoManualFormValues,
  type SaldoProdutoEstoque,
  type SentidoAjuste,
  type SituacaoEstoque,
  TIPO_MOVIMENTACAO_META,
  type TipoMovimentacao,
  type TipoMovimentacaoManual,
  TIPOS_MOVIMENTACAO,
} from '@/modules/inventory/model/inventory.types';
import { useProductsController } from '@/modules/products/controller/useProductsController';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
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
import {
  converterLocalFortalezaParaISO,
  formatarDataHoraBR,
  obterDataHoraLocalFortalezaInput,
} from '@/shared/utils/date';
import { formatarQuantidade, parseDecimalEntrada } from '@/shared/utils/format';

type AbaEstoque = 'SALDOS' | 'HISTORICO';

function renderSituacaoText(situacao: SituacaoEstoque) {
  switch (situacao) {
    case 'SEM_ESTOQUE':
      return { dot: 'bg-red-600', text: 'text-red-700', label: 'Sem estoque' };
    case 'ESTOQUE_BAIXO':
      return { dot: 'bg-amber-500', text: 'text-amber-700', label: 'Estoque baixo' };
    case 'NORMAL':
      return { dot: 'bg-emerald-600', text: 'text-emerald-700', label: 'Normal' };
    case 'INATIVO':
    default:
      return { dot: 'bg-slate-400', text: 'text-muted-foreground', label: 'Inativo' };
  }
}

export function InventoryPage() {
  const [abaAtiva, setAbaAtiva] = useState<AbaEstoque>('SALDOS');

  // Filtros de saldos
  const [buscaSaldo, setBuscaSaldo] = useState('');
  const [situacaoSaldo, setSituacaoSaldo] = useState<FiltroSaldosEstoque['situacao']>('TODAS');
  const [categoriaSaldo, setCategoriaSaldo] = useState('TODAS');
  const [incluirInativos, setIncluirInativos] = useState(true);

  // Filtros de histórico
  const [buscaMov, setBuscaMov] = useState('');
  const [produtoMovId, setProdutoMovId] = useState('TODOS');
  const [tipoMovFiltro, setTipoMovFiltro] = useState<FiltroMovimentacoesEstoque['tipo']>('TODOS');
  const [dataInicioMov, setDataInicioMov] = useState('');
  const [dataFimMov, setDataFimMov] = useState('');

  // Modal de movimentação manual
  const [modalAberto, setModalAberto] = useState(false);

  const { allCategories } = useProductsController();

  const {
    balances,
    allBalances,
    activeProducts,
    summary,
    movements,
    isLoadingBalances,
    isLoadingMovements,
    balancesError,
    movementsError,
    refetchBalances,
    refetchMovements,
    registerMovement,
    isRegistering,
    registerError,
    resetRegisterError,
  } = useInventoryController(
    {
      busca: buscaSaldo,
      situacao: situacaoSaldo,
      categoriaId: categoriaSaldo,
      incluirInativos,
    },
    {
      busca: buscaMov,
      produtoId: produtoMovId,
      tipo: tipoMovFiltro,
      dataInicio: dataInicioMov,
      dataFim: dataFimMov,
    },
  );

  const form = useForm<MovimentacaoManualFormValues>({
    resolver: zodResolver(movimentacaoManualFormSchema),
    defaultValues: {
      produtoId: '',
      tipo: 'ENTRY',
      sentidoAjuste: 'POSITIVO',
      quantidade: '',
      dataHoraLocal: obterDataHoraLocalFortalezaInput(),
      observacao: '',
    },
  });

  const produtoSelecionadoId = useWatch({ control: form.control, name: 'produtoId' });
  const tipoSelecionado = useWatch({ control: form.control, name: 'tipo' });
  const sentidoSelecionado = useWatch({ control: form.control, name: 'sentidoAjuste' });
  const quantidadeTexto = useWatch({ control: form.control, name: 'quantidade' });

  const produtoSelecionado: SaldoProdutoEstoque | null = useMemo(
    () => activeProducts.find((p) => p.produtoId === produtoSelecionadoId) ?? null,
    [activeProducts, produtoSelecionadoId],
  );

  const previaSaldo = useMemo(() => {
    if (!produtoSelecionado) {
      return null;
    }
    const maxCasas = produtoSelecionado.unidadeMedida === 'un' ? 0 : 3;
    const parsed = parseDecimalEntrada(quantidadeTexto, maxCasas);
    if (!parsed.ok) {
      if (quantidadeTexto.trim() === '') {
        return null;
      }
      return {
        delta: 0,
        saldoResultante: produtoSelecionado.estoqueAtual,
        valido: false,
        erro:
          produtoSelecionado.unidadeMedida === 'un' && parsed.reason === 'PRECISION'
            ? 'Produtos com unidade "un" exigem quantidade inteira.'
            : parsed.reason === 'PRECISION'
              ? 'A quantidade aceita no máximo três casas decimais.'
              : 'Informe uma quantidade numérica válida.',
      };
    }

    if (parsed.value <= 0) {
      return {
        delta: 0,
        saldoResultante: produtoSelecionado.estoqueAtual,
        valido: false,
        erro: 'A quantidade deve ser maior que zero.',
      };
    }

    const delta = calcularDeltaMovimentacao(
      tipoSelecionado,
      parsed.value,
      sentidoSelecionado as SentidoAjuste,
    );
    const calc = calcularPreviaSaldo(
      produtoSelecionado.estoqueAtual,
      delta,
      produtoSelecionado.unidadeMedida,
    );
    return {
      delta,
      ...calc,
    };
  }, [produtoSelecionado, quantidadeTexto, tipoSelecionado, sentidoSelecionado]);

  const abrirModalMovimentacao = (produtoIdInicial?: string) => {
    resetRegisterError();
    const defaultId = produtoIdInicial || activeProducts[0]?.produtoId || '';
    form.reset({
      produtoId: defaultId,
      tipo: 'ENTRY',
      sentidoAjuste: 'POSITIVO',
      quantidade: '',
      dataHoraLocal: obterDataHoraLocalFortalezaInput(),
      observacao: '',
    });
    setModalAberto(true);
  };

  const fecharModal = () => {
    setModalAberto(false);
    resetRegisterError();
  };

  const abrirHistoricoDoProduto = (produtoId: string) => {
    setProdutoMovId(produtoId);
    setTipoMovFiltro('TODOS');
    setBuscaMov('');
    setAbaAtiva('HISTORICO');
  };

  const limparFiltrosMovimentacoes = () => {
    setBuscaMov('');
    setProdutoMovId('TODOS');
    setTipoMovFiltro('TODOS');
    setDataInicioMov('');
    setDataFimMov('');
  };

  const onSubmit = form.handleSubmit(async (values) => {
    const prod = activeProducts.find((p) => p.produtoId === values.produtoId);
    if (!prod) return;

    const parsed = parseDecimalEntrada(values.quantidade, 3);
    if (!parsed.ok) return;

    try {
      await registerMovement({
        produtoId: values.produtoId,
        tipo: values.tipo as TipoMovimentacaoManual,
        sentidoAjuste: values.sentidoAjuste as SentidoAjuste,
        quantidade: parsed.value,
        dataHoraISO: converterLocalFortalezaParaISO(values.dataHoraLocal),
        observacao: values.observacao,
      });
      fecharModal();
    } catch {
      // Erro tratado pelo controller e exibido no modal
    }
  });

  const temPreviaBloqueante = Boolean(previaSaldo && !previaSaldo.valido);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Estoque
          </h1>
          <p className="text-sm text-muted-foreground">
            Consulte saldos disponíveis, alertas de reposição e o livro imutável de movimentações.
          </p>
        </div>

        <Button
          type="button"
          disabled={activeProducts.length === 0}
          onClick={() => abrirModalMovimentacao()}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Registrar movimentação</span>
        </Button>
      </div>

      {/* Resumo de situação atual (máx. 4 métricas, sem dependência de período) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Produtos ativos</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums">{summary.totalAtivos}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary.inativos > 0
              ? `${summary.inativos} inativo(s) com histórico consultável`
              : 'Catálogo ativo monitorado'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Estoque baixo</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums text-amber-700">
              {summary.estoqueBaixo}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Ativos com 0 &lt; saldo ≤ mínimo
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sem estoque</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums text-red-700">
              {summary.semEstoque}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Ativos com saldo igual a zero
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sincronia do livro</CardDescription>
            <CardTitle
              className={`text-base font-semibold ${
                summary.saldoSincronizado ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {summary.saldoSincronizado ? 'Íntegro com histórico' : 'Divergência detectada'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Projeção conferida com soma das movimentações
          </CardContent>
        </Card>
      </div>

      {/* Alternância entre Saldos Atuais e Histórico de Movimentações */}
      <div
        role="tablist"
        aria-label="Visualizações do módulo de estoque"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={abaAtiva === 'SALDOS'}
          variant={abaAtiva === 'SALDOS' ? 'default' : 'outline'}
          onClick={() => setAbaAtiva('SALDOS')}
        >
          <Boxes className="h-4 w-4" aria-hidden="true" />
          <span>Saldos atuais</span>
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={abaAtiva === 'HISTORICO'}
          variant={abaAtiva === 'HISTORICO' ? 'default' : 'outline'}
          onClick={() => setAbaAtiva('HISTORICO')}
        >
          <History className="h-4 w-4" aria-hidden="true" />
          <span>Histórico de movimentações</span>
        </Button>
      </div>

      {abaAtiva === 'SALDOS' ? (
        <div className="space-y-4">
          {/* Filtros de saldo */}
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="filtro-busca-saldo">Pesquisar produto</Label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="filtro-busca-saldo"
                      type="search"
                      placeholder="Nome, código (ex.: PRD-0001) ou categoria..."
                      value={buscaSaldo}
                      onChange={(e) => setBuscaSaldo(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-situacao-saldo">Situação do estoque</Label>
                  <select
                    id="filtro-situacao-saldo"
                    value={situacaoSaldo}
                    onChange={(e) =>
                      setSituacaoSaldo(e.target.value as FiltroSaldosEstoque['situacao'])
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODAS">Todas as situações</option>
                    <option value="SEM_ESTOQUE">Sem estoque (zerado)</option>
                    <option value="ESTOQUE_BAIXO">Estoque baixo</option>
                    <option value="NORMAL">Normal</option>
                    <option value="INATIVO">Inativos</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-categoria-saldo">Categoria</Label>
                  <select
                    id="filtro-categoria-saldo"
                    value={categoriaSaldo}
                    onChange={(e) => setCategoriaSaldo(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODAS">Todas</option>
                    <option value="SEM_CATEGORIA">Sem categoria</option>
                    {allCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.ativa ? cat.nome : `${cat.nome} (inativa)`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <Checkbox
                  id="exibir-inativos-saldo"
                  checked={incluirInativos}
                  onCheckedChange={(checked) => setIncluirInativos(Boolean(checked))}
                />
                <Label htmlFor="exibir-inativos-saldo" className="cursor-pointer text-xs">
                  Exibir produtos inativos para consulta de histórico
                </Label>
              </div>
            </CardContent>
          </Card>

          {/* Tabela de saldos */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>Posição atual do estoque</CardTitle>
                  <CardDescription>
                    Produtos ativos sem estoque ou abaixo do mínimo aparecem primeiro para facilitar
                    a reposição.
                  </CardDescription>
                </div>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  {balances.length} {balances.length === 1 ? 'produto' : 'produtos'}
                </span>
              </div>
            </CardHeader>

            <CardContent>
              {balancesError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-1">
                    <AlertTitle>Erro ao consultar saldos</AlertTitle>
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>{balancesError}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void refetchBalances()}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tentar novamente</span>
                      </Button>
                    </AlertDescription>
                  </div>
                </Alert>
              )}

              {isLoadingBalances ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Carregando saldos do estoque...
                </div>
              ) : balances.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-12 px-4 text-center">
                  <Boxes className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    Nenhum produto encontrado para os filtros aplicados.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Cadastre produtos ou ajuste os filtros de situação e pesquisa.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                        <th className="py-3 pr-4">Código</th>
                        <th className="py-3 pr-4">Produto</th>
                        <th className="py-3 pr-4">Saldo atual</th>
                        <th className="py-3 pr-4">Estoque mínimo</th>
                        <th className="py-3 pr-4">Situação</th>
                        <th className="py-3 pr-4">Última movimentação</th>
                        <th className="py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {balances.map((item) => {
                        const sit = renderSituacaoText(item.situacaoEstoque);
                        return (
                          <tr key={item.produtoId} className="align-top">
                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-foreground">
                              {item.codigoReferencia}
                            </td>

                            <td className="py-3.5 pr-4">
                              <p className="font-medium text-foreground">{item.nome}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {item.categoriaNome ?? 'Sem categoria'}
                              </p>
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono font-semibold tabular-nums text-foreground">
                              {formatarQuantidade(item.estoqueAtual, item.unidadeMedida)}
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                              {item.estoqueMinimo === 0
                                ? `0 ${item.unidadeMedida} (sem alerta)`
                                : formatarQuantidade(item.estoqueMinimo, item.unidadeMedida)}
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full ${sit.dot}`}
                                  aria-hidden="true"
                                />
                                <span className={`text-xs font-medium ${sit.text}`}>
                                  {sit.label}
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                              {item.ultimaMovimentacaoEm
                                ? formatarDataHoraBR(item.ultimaMovimentacaoEm)
                                : 'Sem movimentações'}
                            </td>

                            <td className="py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={!item.ativo}
                                  title={
                                    item.ativo
                                      ? `Movimentar ${item.nome}`
                                      : 'Produto inativo não aceita movimentações manuais'
                                  }
                                  onClick={() => abrirModalMovimentacao(item.produtoId)}
                                  aria-label={`Movimentar ${item.nome}`}
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Movimentar</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => abrirHistoricoDoProduto(item.produtoId)}
                                  aria-label={`Ver histórico de ${item.nome}`}
                                >
                                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Histórico</span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filtros do histórico */}
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor="filtro-busca-mov">Pesquisar</Label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="filtro-busca-mov"
                      type="search"
                      placeholder="Produto, código ou obs..."
                      value={buscaMov}
                      onChange={(e) => setBuscaMov(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-produto-mov">Produto</Label>
                  <select
                    id="filtro-produto-mov"
                    value={produtoMovId}
                    onChange={(e) => setProdutoMovId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODOS">Todos os produtos</option>
                    {allBalances.map((p) => (
                      <option key={p.produtoId} value={p.produtoId}>
                        {p.codigoReferencia} · {p.nome}
                        {!p.ativo ? ' (inativo)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-tipo-mov">Tipo de operação</Label>
                  <select
                    id="filtro-tipo-mov"
                    value={tipoMovFiltro}
                    onChange={(e) =>
                      setTipoMovFiltro(e.target.value as FiltroMovimentacoesEstoque['tipo'])
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODOS">Todos os tipos</option>
                    {TIPOS_MOVIMENTACAO.map((t: TipoMovimentacao) => (
                      <option key={t} value={t}>
                        {TIPO_MOVIMENTACAO_META[t].rotulo} ({t})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-data-inicio-mov">Data inicial</Label>
                  <Input
                    id="filtro-data-inicio-mov"
                    type="date"
                    value={dataInicioMov}
                    onChange={(e) => setDataInicioMov(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-data-fim-mov">Data final</Label>
                  <Input
                    id="filtro-data-fim-mov"
                    type="date"
                    value={dataFimMov}
                    onChange={(e) => setDataFimMov(e.target.value)}
                  />
                </div>
              </div>

              {(buscaMov ||
                produtoMovId !== 'TODOS' ||
                tipoMovFiltro !== 'TODOS' ||
                dataInicioMov ||
                dataFimMov) && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={limparFiltrosMovimentacoes}
                  >
                    Limpar filtros do histórico
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tabela do histórico imutável */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>Livro de movimentações</CardTitle>
                  <CardDescription>
                    Registros são imutáveis para preservar auditoria. Correções devem ser feitas por
                    uma nova movimentação compensatória.
                  </CardDescription>
                </div>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  {movements.length} {movements.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>
            </CardHeader>

            <CardContent>
              {movementsError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-1">
                    <AlertTitle>Erro ao consultar movimentações</AlertTitle>
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>{movementsError}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void refetchMovements()}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tentar novamente</span>
                      </Button>
                    </AlertDescription>
                  </div>
                </Alert>
              )}

              {isLoadingMovements ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Carregando histórico de movimentações...
                </div>
              ) : movements.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-12 px-4 text-center">
                  <History className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    Nenhuma movimentação encontrada para os filtros aplicados.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Aberturas iniciais (MOD-001), entradas, ajustes e perdas aparecem aqui em ordem
                    cronológica.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                        <th className="py-3 pr-4">Data / Hora</th>
                        <th className="py-3 pr-4">Produto</th>
                        <th className="py-3 pr-4">Tipo</th>
                        <th className="py-3 pr-4">Variação</th>
                        <th className="py-3">Origem e observação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {movements.map((mov) => {
                        const meta = TIPO_MOVIMENTACAO_META[mov.tipo];
                        const positiva = mov.quantidadeDelta > 0;
                        const sinal = positiva ? '+' : '-';
                        const qtdFmt = formatarQuantidade(
                          Math.abs(mov.quantidadeDelta),
                          mov.produtoUnidadeMedida,
                        );

                        return (
                          <tr key={mov.id} className="align-top">
                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs tabular-nums text-foreground">
                              {formatarDataHoraBR(mov.dataHora)}
                            </td>

                            <td className="py-3.5 pr-4">
                              <p className="font-medium text-foreground">
                                {mov.produtoNome}
                                {!mov.produtoAtivo && (
                                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                    (inativo)
                                  </span>
                                )}
                              </p>
                              <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                                {mov.produtoCodigoReferencia}
                              </p>
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap">
                              <p className="text-xs font-semibold text-foreground">{meta.rotulo}</p>
                              <p className="font-mono text-xs text-muted-foreground">{mov.tipo}</p>
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                                  positiva ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {positiva ? (
                                  <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ArrowDownCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>
                                  {sinal}
                                  {qtdFmt}
                                </span>
                              </span>
                            </td>

                            <td className="py-3.5 text-xs text-muted-foreground">
                              <span className="font-mono text-foreground">{mov.origem}</span>
                              {mov.observacao ? ` — ${mov.observacao}` : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal de registro manual de movimentação (ENTRY, ADJUSTMENT, LOSS) */}
      {modalAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-movimentacao"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
        >
          <div className="my-8 w-full max-w-xl rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2
                  id="titulo-modal-movimentacao"
                  className="text-base font-semibold text-foreground"
                >
                  Registrar movimentação de estoque
                </h2>
                <p className="text-xs text-muted-foreground">
                  Operações manuais aceitas: entrada, ajuste positivo/negativo ou perda. Saídas de
                  venda ocorrem automaticamente no módulo de vendas.
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModal}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Fechar formulário de movimentação"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-4 p-6" noValidate>
              {registerError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <AlertDescription>{registerError}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="mov-produto">Produto ativo</Label>
                <select
                  id="mov-produto"
                  {...form.register('produtoId')}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {activeProducts.map((p) => (
                    <option key={p.produtoId} value={p.produtoId}>
                      {p.codigoReferencia} · {p.nome} (saldo:{' '}
                      {formatarQuantidade(p.estoqueAtual, p.unidadeMedida)})
                    </option>
                  ))}
                </select>
                {form.formState.errors.produtoId && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.produtoId.message}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="mov-tipo">Tipo de operação</Label>
                  <select
                    id="mov-tipo"
                    {...form.register('tipo')}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="ENTRY">Entrada manual (+)</option>
                    <option value="ADJUSTMENT">Ajuste de saldo (+/-)</option>
                    <option value="LOSS">Perda / avaria (-)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mov-quantidade">
                    Quantidade ({produtoSelecionado?.unidadeMedida ?? 'un'})
                  </Label>
                  <Input
                    id="mov-quantidade"
                    inputMode="decimal"
                    placeholder={
                      produtoSelecionado?.unidadeMedida === 'un' ? 'Ex.: 10' : 'Ex.: 2,500'
                    }
                    className="font-mono tabular-nums"
                    {...form.register('quantidade')}
                  />
                  {form.formState.errors.quantidade && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.quantidade.message}
                    </p>
                  )}
                </div>
              </div>

              {tipoSelecionado === 'ADJUSTMENT' && (
                <div className="space-y-1.5">
                  <Label>Sentido do ajuste (explícito antes de confirmar)</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={sentidoSelecionado === 'POSITIVO' ? 'default' : 'outline'}
                      onClick={() => form.setValue('sentidoAjuste', 'POSITIVO')}
                    >
                      Aumentar saldo (+)
                    </Button>
                    <Button
                      type="button"
                      variant={sentidoSelecionado === 'NEGATIVO' ? 'destructive' : 'outline'}
                      onClick={() => form.setValue('sentidoAjuste', 'NEGATIVO')}
                    >
                      Reduzir saldo (-)
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="mov-data-hora">Data e hora da ocorrência (America/Fortaleza)</Label>
                <Input
                  id="mov-data-hora"
                  type="datetime-local"
                  className="font-mono tabular-nums"
                  {...form.register('dataHoraLocal')}
                />
                {form.formState.errors.dataHoraLocal && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.dataHoraLocal.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mov-observacao">Observação (opcional)</Label>
                <Input
                  id="mov-observacao"
                  placeholder="Ex.: Reposição semanal, contagem física, embalagem danificada..."
                  {...form.register('observacao')}
                />
                {form.formState.errors.observacao && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.observacao.message}
                  </p>
                )}
              </div>

              {/* Prévia do efeito no saldo antes da confirmação */}
              {produtoSelecionado && (
                <div
                  aria-live="polite"
                  className="rounded-md border border-border bg-secondary/50 p-4 space-y-2 text-sm"
                >
                  <p className="text-xs font-medium text-muted-foreground">
                    Prévia do efeito no saldo
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                    <span>
                      Atual:{' '}
                      <strong>
                        {formatarQuantidade(
                          produtoSelecionado.estoqueAtual,
                          produtoSelecionado.unidadeMedida,
                        )}
                      </strong>
                    </span>
                    {previaSaldo && previaSaldo.delta !== 0 && (
                      <span
                        className={
                          previaSaldo.delta > 0
                            ? 'text-emerald-700 font-semibold'
                            : 'text-red-700 font-semibold'
                        }
                      >
                        Variação: {previaSaldo.delta > 0 ? '+' : '-'}
                        {formatarQuantidade(
                          Math.abs(previaSaldo.delta),
                          produtoSelecionado.unidadeMedida,
                        )}
                      </span>
                    )}
                    <span>
                      Resultante:{' '}
                      <strong
                        className={
                          previaSaldo && !previaSaldo.valido ? 'text-red-700' : 'text-foreground'
                        }
                      >
                        {previaSaldo
                          ? formatarQuantidade(
                              previaSaldo.saldoResultante,
                              produtoSelecionado.unidadeMedida,
                            )
                          : formatarQuantidade(
                              produtoSelecionado.estoqueAtual,
                              produtoSelecionado.unidadeMedida,
                            )}
                      </strong>
                    </span>
                  </div>
                  {previaSaldo?.erro && (
                    <p className="text-xs font-medium text-destructive">{previaSaldo.erro}</p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={fecharModal}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isRegistering || temPreviaBloqueante}>
                  {isRegistering ? 'Confirmando...' : 'Confirmar movimentação'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
