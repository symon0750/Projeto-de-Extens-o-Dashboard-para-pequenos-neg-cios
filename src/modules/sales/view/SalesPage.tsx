import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Ban,
  Eye,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useInventoryController } from '@/modules/inventory/controller/useInventoryController';
import { useSalesController } from '@/modules/sales/controller/useSalesController';
import {
  adicionarItemVendaFormSchema,
  type AdicionarItemVendaFormValues,
  calcularSubtotalItem,
  calcularTotalVenda,
  calcularValorBrutoItem,
  type CancelarVendaInput,
  converterDecimalParaInteiroEscala,
  type FiltroVendasHistorico,
  gerarChaveIdempotencia,
  ORIGEM_VENDA_META,
  type OrigemVenda,
  type RascunhoItemVenda,
  SITUACAO_VENDA_META,
  type SituacaoVenda,
  validarValoresMonetariosItem,
} from '@/modules/sales/model/sales.types';
import { CancelSaleModal } from '@/modules/sales/view/CancelSaleModal';
import { SaleDetailModal } from '@/modules/sales/view/SaleDetailModal';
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
import { formatarDataHoraBR } from '@/shared/utils/date';
import {
  formatarMoedaBRL,
  formatarNumeroEntradaBR,
  formatarQuantidade,
  parseDecimalEntrada,
} from '@/shared/utils/format';

type AbaVendas = 'HISTORICO' | 'NOVA_VENDA';

export function SalesPage() {
  const [abaAtiva, setAbaAtiva] = useState<AbaVendas>('HISTORICO');

  // Filtros do histórico (UC-006)
  const [busca, setBusca] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [produtoFiltroId, setProdutoFiltroId] = useState('TODOS');
  const [situacaoFiltro, setSituacaoFiltro] = useState<SituacaoVenda | 'TODAS'>('TODAS');
  const [origemFiltro, setOrigemFiltro] = useState<OrigemVenda | 'TODAS'>('TODAS');

  // Modais de detalhe e cancelamento integral
  const [detalheVendaId, setDetalheVendaId] = useState<string | null>(null);
  const [cancelarVendaId, setCancelarVendaId] = useState<string | null>(null);

  // Rascunho da nova venda (UC-005)
  const [itensRascunho, setItensRascunho] = useState<RascunhoItemVenda[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => gerarChaveIdempotencia());
  const [erroItemRascunho, setErroItemRascunho] = useState<string | null>(null);

  const filtroAtivo: FiltroVendasHistorico = {
    busca,
    dataInicio,
    dataFim,
    produtoId: produtoFiltroId,
    situacao: situacaoFiltro,
    origem: origemFiltro,
  };

  const { allBalances, activeProducts } = useInventoryController();
  const activeModalSaleId = cancelarVendaId ?? detalheVendaId;

  const {
    sales,
    summary,
    saleDetail,
    isLoadingSales,
    isLoadingSaleDetail,
    salesError,
    saleDetailError,
    refetchSales,
    registerSale,
    isRegisteringSale,
    registerSaleError,
    resetRegisterSaleError,
    cancelSale,
    isCancellingSale,
    cancelSaleError,
    resetCancelSaleError,
  } = useSalesController(filtroAtivo, activeModalSaleId);

  const itemForm = useForm<AdicionarItemVendaFormValues>({
    resolver: zodResolver(adicionarItemVendaFormSchema),
    defaultValues: {
      produtoId: '',
      quantidade: '1',
      precoUnitario: '',
      descontoTotal: '0',
    },
  });

  const produtoSelecionadoId = useWatch({ control: itemForm.control, name: 'produtoId' });
  const quantidadeTexto = useWatch({ control: itemForm.control, name: 'quantidade' });
  const precoTexto = useWatch({ control: itemForm.control, name: 'precoUnitario' });
  const descontoTexto = useWatch({ control: itemForm.control, name: 'descontoTotal' });

  const produtoSelecionado = useMemo(
    () => activeProducts.find((p) => p.produtoId === produtoSelecionadoId) ?? null,
    [activeProducts, produtoSelecionadoId],
  );

  // Inicializa o produto selecionado quando o catálogo carrega pela primeira vez
  useEffect(() => {
    if (!produtoSelecionadoId && activeProducts.length > 0) {
      const primeiro = activeProducts[0];
      itemForm.setValue('produtoId', primeiro.produtoId);
      itemForm.setValue('precoUnitario', formatarNumeroEntradaBR(primeiro.precoVendaAtual, 2));
      itemForm.setValue('descontoTotal', '0');
    }
  }, [activeProducts, produtoSelecionadoId, itemForm]);

  const selecionarProdutoParaItem = (novoProdutoId: string) => {
    setErroItemRascunho(null);
    itemForm.setValue('produtoId', novoProdutoId);
    const prod = activeProducts.find((p) => p.produtoId === novoProdutoId);
    if (prod) {
      itemForm.setValue('precoUnitario', formatarNumeroEntradaBR(prod.precoVendaAtual, 2));
      itemForm.setValue('descontoTotal', '0');
    }
  };

  // Prévia em tempo real do item sendo montado antes de adicionar ao carrinho
  const previaItem = useMemo(() => {
    if (!produtoSelecionado) return null;
    const maxCasasQtd = produtoSelecionado.unidadeMedida === 'un' ? 0 : 3;
    const qtdParsed = parseDecimalEntrada(quantidadeTexto, maxCasasQtd);
    if (!qtdParsed.ok || qtdParsed.value <= 0) {
      return {
        valido: false,
        bruto: 0,
        subtotal: 0,
        erro:
          !qtdParsed.ok &&
          produtoSelecionado.unidadeMedida === 'un' &&
          qtdParsed.reason === 'PRECISION'
            ? 'Produtos em unidade (un) exigem quantidade inteira.'
            : !qtdParsed.ok && qtdParsed.reason === 'PRECISION'
              ? 'Quantidade aceita no máximo três casas decimais.'
              : 'Informe uma quantidade maior que zero.',
      };
    }

    const precoParsed = parseDecimalEntrada(precoTexto, 2);
    if (!precoParsed.ok || precoParsed.value < 0) {
      return {
        valido: false,
        bruto: 0,
        subtotal: 0,
        erro: 'Informe um preço unitário válido com até duas casas decimais.',
      };
    }

    const descTextoLimpo = descontoTexto.trim();
    const descParsed =
      descTextoLimpo === ''
        ? { ok: true as const, value: 0 }
        : parseDecimalEntrada(descTextoLimpo, 2);
    if (!descParsed.ok || descParsed.value < 0) {
      return {
        valido: false,
        bruto: 0,
        subtotal: 0,
        erro: 'Informe um desconto válido com até duas casas decimais.',
      };
    }

    const erroMonetario = validarValoresMonetariosItem(
      qtdParsed.value,
      produtoSelecionado.unidadeMedida,
      precoParsed.value,
      descParsed.value,
    );
    const bruto = calcularValorBrutoItem(qtdParsed.value, precoParsed.value);
    const subtotal = calcularSubtotalItem(qtdParsed.value, precoParsed.value, descParsed.value);

    if (erroMonetario) {
      return { valido: false, bruto, subtotal, erro: erroMonetario };
    }

    const jaNoCarrinho = itensRascunho.find((i) => i.produtoId === produtoSelecionado.produtoId);
    const qtdAcumulada = jaNoCarrinho
      ? Number(
          converterDecimalParaInteiroEscala(jaNoCarrinho.quantidade, 3) +
            converterDecimalParaInteiroEscala(qtdParsed.value, 3),
        ) / 1000
      : qtdParsed.value;

    if (qtdAcumulada > produtoSelecionado.estoqueAtual) {
      return {
        valido: false,
        bruto,
        subtotal,
        erro: `Saldo insuficiente: disponível ${formatarQuantidade(
          produtoSelecionado.estoqueAtual,
          produtoSelecionado.unidadeMedida,
        )}${jaNoCarrinho ? ` (total no carrinho ficaria em ${formatarQuantidade(qtdAcumulada, produtoSelecionado.unidadeMedida)})` : ''}.`,
      };
    }

    return {
      valido: true,
      bruto,
      subtotal,
      erro: null as string | null,
    };
  }, [produtoSelecionado, quantidadeTexto, precoTexto, descontoTexto, itensRascunho]);

  const adicionarItemAoRascunho = itemForm.handleSubmit((values) => {
    setErroItemRascunho(null);
    resetRegisterSaleError();

    const prod = activeProducts.find((p) => p.produtoId === values.produtoId);
    if (!prod) {
      setErroItemRascunho('Selecione um produto ativo válido.');
      return;
    }

    const qtdParsed = parseDecimalEntrada(values.quantidade, prod.unidadeMedida === 'un' ? 0 : 3);
    const precoParsed = parseDecimalEntrada(values.precoUnitario, 2);
    const descParsed =
      values.descontoTotal.trim() === ''
        ? { ok: true as const, value: 0 }
        : parseDecimalEntrada(values.descontoTotal, 2);

    if (!qtdParsed.ok || !precoParsed.ok || !descParsed.ok) {
      setErroItemRascunho('Revise os valores numéricos informados para o item.');
      return;
    }

    const existente = itensRascunho.find((i) => i.produtoId === prod.produtoId);
    const novaQtd = existente
      ? Number(
          converterDecimalParaInteiroEscala(existente.quantidade, 3) +
            converterDecimalParaInteiroEscala(qtdParsed.value, 3),
        ) / 1000
      : qtdParsed.value;
    const novoDesconto = existente
      ? Number(
          converterDecimalParaInteiroEscala(existente.descontoTotal, 2) +
            converterDecimalParaInteiroEscala(descParsed.value, 2),
        ) / 100
      : descParsed.value;

    const erro = validarValoresMonetariosItem(
      novaQtd,
      prod.unidadeMedida,
      precoParsed.value,
      novoDesconto,
    );
    if (erro) {
      setErroItemRascunho(erro);
      return;
    }

    if (novaQtd > prod.estoqueAtual) {
      setErroItemRascunho(
        `Saldo insuficiente para "${prod.nome}": disponível ${formatarQuantidade(prod.estoqueAtual, prod.unidadeMedida)}.`,
      );
      return;
    }

    const subtotal = calcularSubtotalItem(novaQtd, precoParsed.value, novoDesconto);
    const itemAtualizado: RascunhoItemVenda = {
      produtoId: prod.produtoId,
      produtoNome: prod.nome,
      codigoReferencia: prod.codigoReferencia,
      unidadeMedida: prod.unidadeMedida,
      estoqueDisponivel: prod.estoqueAtual,
      precoCatalogo: prod.precoVendaAtual,
      custoCatalogo: prod.custoUnitarioAtual,
      quantidade: novaQtd,
      precoUnitarioPraticado: precoParsed.value,
      descontoTotal: novoDesconto,
      subtotal,
    };

    setItensRascunho((prev) => {
      const idx = prev.findIndex((i) => i.produtoId === prod.produtoId);
      if (idx >= 0) {
        const clone = [...prev];
        clone[idx] = itemAtualizado;
        return clone;
      }
      return [...prev, itemAtualizado];
    });
    // Nova composição de carrinho recebe nova chave de idempotência
    setIdempotencyKey(gerarChaveIdempotencia());
    itemForm.setValue('quantidade', '1');
    itemForm.setValue('descontoTotal', '0');
  });

  const removerItemDoRascunho = (produtoId: string) => {
    resetRegisterSaleError();
    setItensRascunho((prev) => prev.filter((item) => item.produtoId !== produtoId));
    setIdempotencyKey(gerarChaveIdempotencia());
  };

  const limparRascunho = () => {
    resetRegisterSaleError();
    setErroItemRascunho(null);
    setItensRascunho([]);
    setIdempotencyKey(gerarChaveIdempotencia());
  };

  // Mantém a visualização de estoque disponível atualizada em cada item do rascunho
  const itensRascunhoSincronizados = useMemo(() => {
    const mapaSaldos = new Map(activeProducts.map((p) => [p.produtoId, p]));
    return itensRascunho.map((item) => {
      const saldoAtual = mapaSaldos.get(item.produtoId);
      return saldoAtual
        ? { ...item, estoqueDisponivel: saldoAtual.estoqueAtual }
        : { ...item, estoqueDisponivel: 0 };
    });
  }, [itensRascunho, activeProducts]);

  const totalVendaRascunho = useMemo(
    () => calcularTotalVenda(itensRascunhoSincronizados),
    [itensRascunhoSincronizados],
  );

  const possuiEstoqueInsuficienteNoRascunho = itensRascunhoSincronizados.some(
    (item) => item.quantidade > item.estoqueDisponivel,
  );

  const confirmarVenda = async () => {
    if (itensRascunhoSincronizados.length === 0 || isRegisteringSale) return;

    try {
      await registerSale({
        idempotencyKey,
        itens: itensRascunhoSincronizados.map((item) => ({
          produtoId: item.produtoId,
          quantidade: item.quantidade,
          precoUnitarioPraticado: item.precoUnitarioPraticado,
          descontoTotal: item.descontoTotal,
        })),
      });
      setItensRascunho([]);
      setErroItemRascunho(null);
      setIdempotencyKey(gerarChaveIdempotencia());
      setAbaAtiva('HISTORICO');
    } catch {
      // Erro exibido no formulário; mantém o mesmo idempotencyKey para retentativa segura
    }
  };

  const limparFiltrosHistorico = () => {
    setBusca('');
    setDataInicio('');
    setDataFim('');
    setProdutoFiltroId('TODOS');
    setSituacaoFiltro('TODAS');
    setOrigemFiltro('TODAS');
  };

  const abrirDetalhes = (vendaId: string) => {
    setCancelarVendaId(null);
    setDetalheVendaId(vendaId);
  };

  const abrirCancelamento = (vendaId: string) => {
    resetCancelSaleError();
    setDetalheVendaId(null);
    setCancelarVendaId(vendaId);
  };

  const confirmarCancelamento = async (input: CancelarVendaInput) => {
    try {
      await cancelSale(input);
      setCancelarVendaId(null);
    } catch {
      // Erro tratado pelo controller e exibido no modal
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">Vendas</h1>
          <p className="text-sm text-muted-foreground">
            Registre vendas com baixa atômica no estoque, consulte snapshots e realize cancelamentos
            integrais.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            resetRegisterSaleError();
            setAbaAtiva('NOVA_VENDA');
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova venda</span>
        </Button>
      </div>

      {/* Resumo de vendas válidas no filtro (vendas canceladas excluídas dos KPIs) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Vendas válidas</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums">
              {summary.totalVendasValidas}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Concluídas no filtro atual
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Faturamento válido</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums text-emerald-700">
              {formatarMoedaBRL(summary.faturamentoValido)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Exclui vendas canceladas
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Ticket médio válido</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums">
              {summary.ticketMedioValido !== null
                ? formatarMoedaBRL(summary.ticketMedioValido)
                : 'Indisponível'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary.totalVendasValidas > 0
              ? 'Média sobre vendas concluídas'
              : 'Sem vendas válidas no filtro'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Vendas canceladas</CardDescription>
            <CardTitle className="font-mono text-2xl tabular-nums text-red-700">
              {summary.totalVendasCanceladas}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Preservadas apenas para auditoria
          </CardContent>
        </Card>
      </div>

      {/* Abas de navegação do módulo */}
      <div
        role="tablist"
        aria-label="Visualizações do módulo de vendas"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={abaAtiva === 'HISTORICO'}
          variant={abaAtiva === 'HISTORICO' ? 'default' : 'outline'}
          onClick={() => setAbaAtiva('HISTORICO')}
        >
          <ReceiptText className="h-4 w-4" aria-hidden="true" />
          <span>Histórico de vendas</span>
        </Button>

        <Button
          type="button"
          role="tab"
          aria-selected={abaAtiva === 'NOVA_VENDA'}
          variant={abaAtiva === 'NOVA_VENDA' ? 'default' : 'outline'}
          onClick={() => setAbaAtiva('NOVA_VENDA')}
        >
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          <span>Registrar venda</span>
        </Button>
      </div>

      {abaAtiva === 'NOVA_VENDA' ? (
        <div className="space-y-4">
          {registerSaleError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="flex-1 space-y-1">
                <AlertTitle>Não foi possível concluir a venda</AlertTitle>
                <AlertDescription>{registerSaleError}</AlertDescription>
              </div>
            </Alert>
          )}

          {/* Seleção e composição de item */}
          <Card>
            <CardHeader>
              <CardTitle>Adicionar item à venda</CardTitle>
              <CardDescription>
                Selecione produtos ativos. Ajustes de preço praticado nesta transação não alteram o
                cadastro atual do produto.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeProducts.length === 0 ? (
                <Alert>
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <AlertDescription>
                    Nenhum produto ativo cadastrado no momento. Cadastre ou reative um produto antes
                    de iniciar uma venda.
                  </AlertDescription>
                </Alert>
              ) : (
                <form onSubmit={adicionarItemAoRascunho} className="space-y-4" noValidate>
                  {erroItemRascunho && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <AlertDescription>{erroItemRascunho}</AlertDescription>
                    </Alert>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="venda-produto">Produto ativo</Label>
                      <select
                        id="venda-produto"
                        value={produtoSelecionadoId}
                        onChange={(e) => selecionarProdutoParaItem(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {activeProducts.map((prod) => (
                          <option key={prod.produtoId} value={prod.produtoId}>
                            {prod.codigoReferencia} · {prod.nome} (disp.:{' '}
                            {formatarQuantidade(prod.estoqueAtual, prod.unidadeMedida)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="venda-quantidade">
                        Quantidade ({produtoSelecionado?.unidadeMedida ?? 'un'})
                      </Label>
                      <Input
                        id="venda-quantidade"
                        inputMode="decimal"
                        className="font-mono tabular-nums"
                        {...itemForm.register('quantidade')}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="venda-preco">Preço praticado (BRL)</Label>
                      <Input
                        id="venda-preco"
                        inputMode="decimal"
                        className="font-mono tabular-nums"
                        {...itemForm.register('precoUnitario')}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
                    <div className="space-y-1.5">
                      <Label htmlFor="venda-desconto">Desconto total do item (BRL)</Label>
                      <Input
                        id="venda-desconto"
                        inputMode="decimal"
                        className="font-mono tabular-nums"
                        {...itemForm.register('descontoTotal')}
                      />
                    </div>

                    <div className="sm:col-span-1 lg:col-span-2 rounded-md border border-border bg-secondary/50 px-4 py-2.5 text-xs">
                      {produtoSelecionado && (
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                          <span>
                            Disponível:{' '}
                            <strong>
                              {formatarQuantidade(
                                produtoSelecionado.estoqueAtual,
                                produtoSelecionado.unidadeMedida,
                              )}
                            </strong>
                          </span>
                          <span>
                            Subtotal do item:{' '}
                            <strong>
                              {previaItem ? formatarMoedaBRL(previaItem.subtotal) : 'R$ 0,00'}
                            </strong>
                          </span>
                        </div>
                      )}
                      {previaItem?.erro && (
                        <p className="mt-1 text-xs font-medium text-destructive">
                          {previaItem.erro}
                        </p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      disabled={!previaItem || !previaItem.valido}
                      className="w-full"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {itensRascunho.some((i) => i.produtoId === produtoSelecionadoId)
                          ? 'Consolidar item'
                          : 'Adicionar item'}
                      </span>
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Carrinho da venda atual */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>Itens da venda</CardTitle>
                  <CardDescription>
                    Subtotal = ROUND(quantidade × preço praticado − desconto total, 2).
                  </CardDescription>
                </div>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  {itensRascunhoSincronizados.length}{' '}
                  {itensRascunhoSincronizados.length === 1 ? 'item' : 'itens'}
                </span>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {itensRascunhoSincronizados.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-10 px-4 text-center">
                  <ShoppingCart className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">
                    Nenhum item adicionado à venda ainda.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Adicione um ou mais produtos ativos acima para visualizar subtotais e confirmar.
                  </p>
                </div>
              ) : (
                <>
                  {possuiEstoqueInsuficienteNoRascunho && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <AlertDescription>
                        Um ou mais itens excedem o estoque disponível atual. Remova ou ajuste antes
                        de confirmar.
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="overflow-x-auto border-t border-border">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                          <th className="py-3 pr-4">Produto</th>
                          <th className="py-3 pr-4 text-right">Disponível</th>
                          <th className="py-3 pr-4 text-right">Qtd</th>
                          <th className="py-3 pr-4 text-right">Preço praticado</th>
                          <th className="py-3 pr-4 text-right">Desconto</th>
                          <th className="py-3 pr-4 text-right">Subtotal</th>
                          <th className="py-3 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {itensRascunhoSincronizados.map((item) => {
                          const excedeSaldo = item.quantidade > item.estoqueDisponivel;
                          return (
                            <tr key={item.produtoId} className="align-top">
                              <td className="py-3 pr-4">
                                <p className="font-medium text-foreground">{item.produtoNome}</p>
                                <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                                  {item.codigoReferencia}
                                </p>
                              </td>
                              <td
                                className={`py-3 pr-4 text-right whitespace-nowrap font-mono text-xs tabular-nums ${
                                  excedeSaldo
                                    ? 'font-semibold text-red-700'
                                    : 'text-muted-foreground'
                                }`}
                              >
                                {formatarQuantidade(item.estoqueDisponivel, item.unidadeMedida)}
                              </td>
                              <td className="py-3 pr-4 text-right whitespace-nowrap font-mono tabular-nums text-foreground">
                                {formatarQuantidade(item.quantidade, item.unidadeMedida)}
                              </td>
                              <td className="py-3 pr-4 text-right whitespace-nowrap font-mono tabular-nums text-foreground">
                                {formatarMoedaBRL(item.precoUnitarioPraticado)}
                              </td>
                              <td className="py-3 pr-4 text-right whitespace-nowrap font-mono tabular-nums text-muted-foreground">
                                {formatarMoedaBRL(item.descontoTotal)}
                              </td>
                              <td className="py-3 pr-4 text-right whitespace-nowrap font-mono font-semibold tabular-nums text-foreground">
                                {formatarMoedaBRL(item.subtotal)}
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => removerItemDoRascunho(item.produtoId)}
                                  aria-label={`Remover ${item.produtoNome}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Remover</span>
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col gap-4 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5">
                      <p className="text-xs text-muted-foreground">
                        Data/hora atribuída na confirmação · Origem: Manual · Baixa automática no
                        estoque
                      </p>
                      <p className="text-lg font-semibold text-foreground">
                        Total da venda:{' '}
                        <span className="font-mono tabular-nums">
                          {formatarMoedaBRL(totalVendaRascunho)}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isRegisteringSale}
                        onClick={limparRascunho}
                      >
                        Limpar itens
                      </Button>
                      <Button
                        type="button"
                        disabled={isRegisteringSale || possuiEstoqueInsuficienteNoRascunho}
                        onClick={() => void confirmarVenda()}
                      >
                        {isRegisteringSale ? 'Confirmando venda...' : 'Confirmar venda'}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filtros do histórico (UC-006) */}
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="filtro-busca-vendas">Pesquisar</Label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="filtro-busca-vendas"
                      type="search"
                      placeholder="ID, produto, código externo ou motivo..."
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-produto-vendas">Produto</Label>
                  <select
                    id="filtro-produto-vendas"
                    value={produtoFiltroId}
                    onChange={(e) => setProdutoFiltroId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODOS">Todos os produtos</option>
                    {allBalances.map((p) => (
                      <option key={p.produtoId} value={p.produtoId}>
                        {p.codigoReferencia} · {p.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-situacao-vendas">Situação</Label>
                  <select
                    id="filtro-situacao-vendas"
                    value={situacaoFiltro}
                    onChange={(e) => setSituacaoFiltro(e.target.value as SituacaoVenda | 'TODAS')}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODAS">Todas</option>
                    <option value="COMPLETED">Concluídas</option>
                    <option value="CANCELLED">Canceladas</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-data-inicio-vendas">Data inicial</Label>
                  <Input
                    id="filtro-data-inicio-vendas"
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="filtro-data-fim-vendas">Data final</Label>
                  <Input
                    id="filtro-data-fim-vendas"
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Label htmlFor="filtro-origem-vendas" className="text-xs text-muted-foreground">
                    Origem:
                  </Label>
                  <select
                    id="filtro-origem-vendas"
                    value={origemFiltro}
                    onChange={(e) => setOrigemFiltro(e.target.value as OrigemVenda | 'TODAS')}
                    className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="TODAS">Todas as origens</option>
                    <option value="MANUAL">Manual</option>
                    <option value="IMPORT">Importada</option>
                  </select>
                </div>

                {(busca ||
                  dataInicio ||
                  dataFim ||
                  produtoFiltroId !== 'TODOS' ||
                  situacaoFiltro !== 'TODAS' ||
                  origemFiltro !== 'TODAS') && (
                  <Button type="button" variant="ghost" size="sm" onClick={limparFiltrosHistorico}>
                    Limpar filtros
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tabela de histórico de vendas */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>Histórico de transações</CardTitle>
                  <CardDescription>
                    Vendas concluídas são imutáveis. Correções exigem cancelamento integral e novo
                    registro.
                  </CardDescription>
                </div>
                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                  {sales.length} {sales.length === 1 ? 'venda' : 'vendas'}
                </span>
              </div>
            </CardHeader>

            <CardContent>
              {salesError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-1">
                    <AlertTitle>Erro ao consultar vendas</AlertTitle>
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                      <span>{salesError}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void refetchSales()}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tentar novamente</span>
                      </Button>
                    </AlertDescription>
                  </div>
                </Alert>
              )}

              {isLoadingSales ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Carregando histórico de vendas...
                </div>
              ) : sales.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border py-12 px-4 text-center">
                  <ReceiptText className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">
                      Nenhuma venda encontrada para os filtros aplicados.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Registre a primeira venda ou ajuste os filtros de período e produto.
                    </p>
                  </div>
                  <Button type="button" variant="outline" onClick={() => setAbaAtiva('NOVA_VENDA')}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Registrar primeira venda</span>
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                        <th className="py-3 pr-4">Data / Hora</th>
                        <th className="py-3 pr-4">Venda e origem</th>
                        <th className="py-3 pr-4">Itens</th>
                        <th className="py-3 pr-4">Situação</th>
                        <th className="py-3 pr-4 text-right">Valor total</th>
                        <th className="py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {sales.map((venda) => {
                        const cancelada = venda.situacao === 'CANCELLED';
                        return (
                          <tr key={venda.id} className="align-top">
                            <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs tabular-nums text-foreground">
                              {formatarDataHoraBR(venda.dataHora)}
                            </td>

                            <td className="py-3.5 pr-4">
                              <p className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                #{venda.id.slice(0, 8)}
                                {venda.codigoExterno ? ` · ${venda.codigoExterno}` : ''}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {ORIGEM_VENDA_META[venda.origem].rotulo}
                              </p>
                            </td>

                            <td className="py-3.5 pr-4 max-w-xs">
                              <p className="text-xs font-mono tabular-nums text-foreground">
                                {venda.quantidadeItens}{' '}
                                {venda.quantidadeItens === 1 ? 'item' : 'itens'}
                              </p>
                              {venda.produtosResumo && (
                                <p
                                  className="mt-0.5 truncate text-xs text-muted-foreground"
                                  title={venda.produtosResumo}
                                >
                                  {venda.produtosResumo}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 pr-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    cancelada ? 'bg-red-600' : 'bg-emerald-600'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span
                                  className={`text-xs font-medium ${
                                    cancelada ? 'text-red-700' : 'text-emerald-700'
                                  }`}
                                >
                                  {SITUACAO_VENDA_META[venda.situacao].rotulo}
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 pr-4 text-right whitespace-nowrap font-mono font-semibold tabular-nums text-foreground">
                              <span
                                className={cancelada ? 'line-through text-muted-foreground' : ''}
                              >
                                {formatarMoedaBRL(venda.valorTotal)}
                              </span>
                            </td>

                            <td className="py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => abrirDetalhes(venda.id)}
                                  aria-label={`Ver detalhes da venda #${venda.id.slice(0, 8)}`}
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Detalhes</span>
                                </Button>

                                {!cancelada && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => abrirCancelamento(venda.id)}
                                    aria-label={`Cancelar venda #${venda.id.slice(0, 8)}`}
                                  >
                                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Cancelar</span>
                                  </Button>
                                )}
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
      )}

      <SaleDetailModal
        aberto={Boolean(detalheVendaId)}
        detalhe={detalheVendaId ? saleDetail : null}
        carregando={isLoadingSaleDetail}
        erro={saleDetailError}
        onFechar={() => setDetalheVendaId(null)}
        onSolicitarCancelamento={(id) => abrirCancelamento(id)}
      />

      <CancelSaleModal
        aberto={Boolean(cancelarVendaId)}
        detalhe={cancelarVendaId ? saleDetail : null}
        carregando={isLoadingSaleDetail}
        enviando={isCancellingSale}
        erro={cancelSaleError ?? saleDetailError}
        onFechar={() => {
          setCancelarVendaId(null);
          resetCancelSaleError();
        }}
        onConfirmar={confirmarCancelamento}
      />
    </div>
  );
}
