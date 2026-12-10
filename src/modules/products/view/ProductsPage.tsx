import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Lock,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useProductsController } from '@/modules/products/controller/useProductsController';
import {
  converterProdutoFormParaCriarInput,
  converterProdutoFormParaEditarInput,
  type FiltroProdutos,
  type Produto,
  produtoFormSchema,
  type ProdutoFormValues,
  type ProdutoOrdenacao,
  UNIDADES_MEDIDA,
  UNIDADES_MEDIDA_META,
  type UnidadeMedida,
} from '@/modules/products/model/product.types';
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
  formatarMoedaBRL,
  formatarNumeroEntradaBR,
  formatarQuantidade,
} from '@/shared/utils/format';

export function ProductsPage() {
  const [busca, setBusca] = useState('');
  const [categoriaId, setCategoriaId] = useState<string>('TODAS');
  const [status, setStatus] = useState<FiltroProdutos['status']>('TODOS');
  const [unidade, setUnidade] = useState<UnidadeMedida | 'TODAS'>('TODAS');
  const [ordenacao, setOrdenacao] = useState<ProdutoOrdenacao>('nome_asc');

  const [dialogAberto, setDialogAberto] = useState(false);
  const [produtoEditando, setProdutoEditando] = useState<Produto | null>(null);
  const [codigoCopiadoId, setCodigoCopiadoId] = useState<string | null>(null);

  const {
    products,
    allCategories,
    activeCategories,
    isLoading,
    loadError,
    refetchProducts,
    createProduct,
    isCreating,
    createError,
    resetCreateError,
    updateProduct,
    isUpdating,
    updateError,
    resetUpdateError,
    toggleProductStatus,
    isTogglingStatus,
  } = useProductsController({
    busca,
    categoriaId,
    status,
    unidade,
    ordenacao,
  });

  const form = useForm<ProdutoFormValues>({
    resolver: zodResolver(produtoFormSchema),
    defaultValues: {
      nome: '',
      categoriaId: '',
      unidadeMedida: 'un',
      precoVendaAtual: '',
      custoUnitarioAtual: '',
      estoqueMinimo: '0',
      quantidadeInicial: '0',
      observacaoAbertura: '',
      ativo: true,
    },
  });

  const unidadeSelecionada = useWatch({
    control: form.control,
    name: 'unidadeMedida',
  });

  const ativoSelecionado = useWatch({
    control: form.control,
    name: 'ativo',
  });

  const abrirNovoProduto = () => {
    resetCreateError();
    resetUpdateError();
    setProdutoEditando(null);
    form.reset({
      nome: '',
      categoriaId: '',
      unidadeMedida: 'un',
      precoVendaAtual: '',
      custoUnitarioAtual: '',
      estoqueMinimo: '0',
      quantidadeInicial: '0',
      observacaoAbertura: '',
      ativo: true,
    });
    setDialogAberto(true);
  };

  const abrirEdicao = (produto: Produto) => {
    resetCreateError();
    resetUpdateError();
    setProdutoEditando(produto);
    form.reset({
      nome: produto.nome,
      categoriaId: produto.categoriaId ?? '',
      unidadeMedida: produto.unidadeMedida,
      precoVendaAtual: formatarNumeroEntradaBR(produto.precoVendaAtual, 2),
      custoUnitarioAtual:
        produto.custoUnitarioAtual !== null
          ? formatarNumeroEntradaBR(produto.custoUnitarioAtual, 2)
          : '',
      estoqueMinimo: formatarNumeroEntradaBR(
        produto.estoqueMinimo,
        produto.unidadeMedida === 'un' ? 0 : 3,
      ),
      quantidadeInicial: '0',
      observacaoAbertura: '',
      ativo: produto.ativo,
    });
    setDialogAberto(true);
  };

  const fecharDialog = () => {
    setDialogAberto(false);
    setProdutoEditando(null);
    resetCreateError();
    resetUpdateError();
  };

  const copiarCodigo = async (produto: Produto) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(produto.codigoReferencia);
      }
      setCodigoCopiadoId(produto.id);
      toast.success(`Código ${produto.codigoReferencia} copiado.`);
      setTimeout(() => {
        setCodigoCopiadoId((prev) => (prev === produto.id ? null : prev));
      }, 2000);
    } catch {
      toast.error('Não foi possível copiar o código automaticamente.');
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (produtoEditando) {
        const input = converterProdutoFormParaEditarInput(values);
        await updateProduct({ id: produtoEditando.id, input });
      } else {
        const input = converterProdutoFormParaCriarInput(values);
        await createProduct(input);
      }
      fecharDialog();
    } catch {
      // Erro exibido no modal e toast pelo controller
    }
  });

  const formError = produtoEditando ? updateError : createError;
  const isSubmitting = isCreating || isUpdating;
  const unidadeBloqueada = Boolean(produtoEditando?.temHistorico);

  // Categorias disponíveis no seletor: todas ativas + categoria atual caso já esteja inativa
  const categoriaAtualInativa =
    produtoEditando?.categoriaId &&
    produtoEditando.categoriaAtiva === false &&
    produtoEditando.categoriaNome
      ? {
          id: produtoEditando.categoriaId,
          nome: produtoEditando.categoriaNome,
        }
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Produtos
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie seu catálogo comercial, unidades de medida, preços atuais e saldo inicial de
            abertura.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/categorias">
              <span>Gerenciar categorias</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button type="button" onClick={abrirNovoProduto}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo produto</span>
          </Button>
        </div>
      </div>

      {/* Pesquisa, filtros e ordenação sobre dados persistidos */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
              <Label htmlFor="filtro-busca-produto">Pesquisar</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="filtro-busca-produto"
                  type="search"
                  placeholder="Nome, código (ex.: PRD-0001) ou categoria..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filtro-categoria-produto">Categoria</Label>
              <select
                id="filtro-categoria-produto"
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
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

            <div className="space-y-1.5">
              <Label htmlFor="filtro-status-produto">Situação e unidade</Label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  id="filtro-status-produto"
                  aria-label="Filtrar por situação do produto"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as FiltroProdutos['status'])}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="TODOS">Todos</option>
                  <option value="ATIVOS">Ativos</option>
                  <option value="INATIVOS">Inativos</option>
                </select>

                <select
                  id="filtro-unidade-produto"
                  aria-label="Filtrar por unidade de medida"
                  value={unidade}
                  onChange={(e) => setUnidade(e.target.value as UnidadeMedida | 'TODAS')}
                  className="flex h-10 w-full rounded-md border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="TODAS">Unid.</option>
                  {UNIDADES_MEDIDA.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ordenacao-produto">Ordenar por</Label>
              <select
                id="ordenacao-produto"
                value={ordenacao}
                onChange={(e) => setOrdenacao(e.target.value as ProdutoOrdenacao)}
                className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="nome_asc">Nome (A–Z)</option>
                <option value="nome_desc">Nome (Z–A)</option>
                <option value="codigo_asc">Código de referência</option>
                <option value="preco_asc">Menor preço</option>
                <option value="preco_desc">Maior preço</option>
                <option value="estoque_asc">Menor saldo</option>
                <option value="estoque_desc">Maior saldo</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de produtos */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle>Catálogo de produtos</CardTitle>
              <CardDescription>
                O saldo atual reflete exclusivamente a abertura inicial e futuras movimentações.
                Edições de preço ou custo não alteram vendas anteriores.
              </CardDescription>
            </div>
            <span className="text-xs font-mono tabular-nums text-muted-foreground">
              {products.length} {products.length === 1 ? 'produto' : 'produtos'}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          {loadError && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="flex-1 space-y-1">
                <AlertTitle>Erro ao consultar produtos</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>{loadError}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchProducts()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tentar novamente</span>
                  </Button>
                </AlertDescription>
              </div>
            </Alert>
          )}

          {isLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Carregando catálogo do estabelecimento...
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border py-12 px-4 text-center">
              <Package className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {busca || categoriaId !== 'TODAS' || status !== 'TODOS' || unidade !== 'TODAS'
                    ? 'Nenhum produto encontrado para os filtros aplicados.'
                    : 'Nenhum produto cadastrado ainda.'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {busca || categoriaId !== 'TODAS' || status !== 'TODOS' || unidade !== 'TODAS'
                    ? 'Ajuste ou limpe os filtros para visualizar outros itens do catálogo.'
                    : 'Cadastre o primeiro produto com código automático e saldo inicial opcional.'}
                </p>
              </div>
              {!busca && categoriaId === 'TODAS' && status === 'TODOS' && unidade === 'TODAS' && (
                <Button type="button" size="sm" onClick={abrirNovoProduto}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Cadastrar primeiro produto</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="py-3 pr-4">Código</th>
                    <th className="py-3 pr-4">Produto e categoria</th>
                    <th className="py-3 pr-4">Preço / Custo</th>
                    <th className="py-3 pr-4">Saldo / Mínimo</th>
                    <th className="py-3 pr-4">Situação</th>
                    <th className="py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {products.map((prod) => (
                    <tr key={prod.id} className="align-top">
                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                            {prod.codigoReferencia}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copiarCodigo(prod)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                            aria-label={`Copiar código ${prod.codigoReferencia}`}
                            title={`Copiar ${prod.codigoReferencia}`}
                          >
                            {codigoCopiadoId === prod.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-foreground">{prod.nome}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {prod.categoriaNome
                            ? prod.categoriaAtiva === false
                              ? `${prod.categoriaNome} (categoria inativa)`
                              : prod.categoriaNome
                            : 'Sem categoria'}
                        </p>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <p className="font-mono font-medium tabular-nums text-foreground">
                          {formatarMoedaBRL(prod.precoVendaAtual)}
                        </p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                          {prod.custoUnitarioAtual !== null
                            ? `Custo: ${formatarMoedaBRL(prod.custoUnitarioAtual)}`
                            : 'Custo não informado'}
                        </p>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <p className="font-mono font-medium tabular-nums text-foreground">
                          {formatarQuantidade(prod.estoqueAtual, prod.unidadeMedida)}
                        </p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                          Mín: {formatarQuantidade(prod.estoqueMinimo, prod.unidadeMedida)}
                        </p>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              prod.ativo ? 'bg-emerald-600' : 'bg-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`text-xs font-medium ${
                              prod.ativo ? 'text-emerald-700' : 'text-muted-foreground'
                            }`}
                          >
                            {prod.ativo ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                        {prod.temHistorico && (
                          <p className="mt-0.5 text-xs text-muted-foreground">Com histórico</p>
                        )}
                      </td>

                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => abrirEdicao(prod)}
                            aria-label={`Editar produto ${prod.nome}`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Editar</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isTogglingStatus}
                            onClick={() =>
                              void toggleProductStatus({ id: prod.id, ativo: !prod.ativo })
                            }
                            aria-label={`${prod.ativo ? 'Desativar' : 'Reativar'} produto ${prod.nome}`}
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{prod.ativo ? 'Desativar' : 'Reativar'}</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de cadastro / edição de produto */}
      {dialogAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-produto"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
        >
          <div className="my-8 w-full max-w-2xl rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 id="titulo-modal-produto" className="text-base font-semibold text-foreground">
                  {produtoEditando ? 'Editar produto' : 'Novo produto'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {produtoEditando
                    ? 'Edite os dados comerciais atuais. Vendas e movimentações históricas não são alteradas.'
                    : 'O código de referência será gerado automaticamente pelo sistema ao salvar.'}
                </p>
              </div>
              <button
                type="button"
                onClick={fecharDialog}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Fechar formulário de produto"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-5 p-6" noValidate>
              {formError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              {produtoEditando && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-secondary/50 px-4 py-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Código de referência</p>
                    <p className="font-mono font-semibold tabular-nums text-foreground">
                      {produtoEditando.codigoReferencia}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Saldo atual (somente leitura)</p>
                    <p className="font-mono font-semibold tabular-nums text-foreground">
                      {formatarQuantidade(
                        produtoEditando.estoqueAtual,
                        produtoEditando.unidadeMedida,
                      )}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="produto-nome">Nome do produto</Label>
                  <Input
                    id="produto-nome"
                    placeholder="Ex.: Café Torrado 500g, Água Mineral..."
                    autoFocus
                    {...form.register('nome')}
                  />
                  {form.formState.errors.nome && (
                    <p className="text-xs text-destructive">{form.formState.errors.nome.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="produto-categoria">Categoria (opcional)</Label>
                  <select
                    id="produto-categoria"
                    {...form.register('categoriaId')}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Sem categoria</option>
                    {categoriaAtualInativa && (
                      <option value={categoriaAtualInativa.id}>
                        {categoriaAtualInativa.nome} (inativa — vínculo atual)
                      </option>
                    )}
                    {activeCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="produto-unidade">Unidade de medida</Label>
                    {unidadeBloqueada && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Bloqueada</span>
                      </span>
                    )}
                  </div>
                  <select
                    id="produto-unidade"
                    disabled={unidadeBloqueada}
                    {...form.register('unidadeMedida')}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {UNIDADES_MEDIDA_META.map((u) => (
                      <option key={u.codigo} value={u.codigo}>
                        {u.rotulo}
                      </option>
                    ))}
                  </select>
                  {unidadeBloqueada ? (
                    <p className="text-xs text-muted-foreground">
                      Unidade bloqueada porque já existem movimentações ou vendas associadas. Para
                      alterar, desative este produto e cadastre outro.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {unidadeSelecionada === 'un'
                        ? 'Unidade inteira: quantidades devem ser números inteiros.'
                        : 'Unidade fracionável: aceita até três casas decimais.'}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="produto-preco">Preço de venda atual (R$)</Label>
                  <Input
                    id="produto-preco"
                    inputMode="decimal"
                    placeholder="Ex.: 14,90"
                    className="font-mono tabular-nums"
                    {...form.register('precoVendaAtual')}
                  />
                  {form.formState.errors.precoVendaAtual && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.precoVendaAtual.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="produto-custo">Custo unitário atual (R$, opcional)</Label>
                  <Input
                    id="produto-custo"
                    inputMode="decimal"
                    placeholder="Deixe vazio se desconhecido"
                    className="font-mono tabular-nums"
                    {...form.register('custoUnitarioAtual')}
                  />
                  {form.formState.errors.custoUnitarioAtual && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.custoUnitarioAtual.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="produto-estoque-minimo">
                    Estoque mínimo ({unidadeSelecionada})
                  </Label>
                  <Input
                    id="produto-estoque-minimo"
                    inputMode="decimal"
                    placeholder={unidadeSelecionada === 'un' ? '0' : '0,000'}
                    className="font-mono tabular-nums"
                    {...form.register('estoqueMinimo')}
                  />
                  {form.formState.errors.estoqueMinimo && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.estoqueMinimo.message}
                    </p>
                  )}
                </div>

                {!produtoEditando ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="produto-quantidade-inicial">
                        Quantidade inicial opcional ({unidadeSelecionada})
                      </Label>
                      <Input
                        id="produto-quantidade-inicial"
                        inputMode="decimal"
                        placeholder={unidadeSelecionada === 'un' ? '0' : '0,000'}
                        className="font-mono tabular-nums"
                        {...form.register('quantidadeInicial')}
                      />
                      {form.formState.errors.quantidadeInicial && (
                        <p className="text-xs text-destructive">
                          {form.formState.errors.quantidadeInicial.message}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Se maior que zero, cria uma movimentação de abertura (OPENING) e define o
                        saldo na mesma operação atômica.
                      </p>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="produto-observacao-abertura">
                        Observação da abertura inicial (opcional)
                      </Label>
                      <Input
                        id="produto-observacao-abertura"
                        placeholder="Ex.: Contagem inicial de prateleira"
                        {...form.register('observacaoAbertura')}
                      />
                      {form.formState.errors.observacaoAbertura && (
                        <p className="text-xs text-destructive">
                          {form.formState.errors.observacaoAbertura.message}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-3 pt-6">
                    <Checkbox
                      id="produto-ativo"
                      checked={ativoSelecionado}
                      onCheckedChange={(checked) => form.setValue('ativo', Boolean(checked))}
                    />
                    <Label htmlFor="produto-ativo" className="cursor-pointer">
                      Produto ativo para catálogo e futuras vendas
                    </Label>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={fecharDialog}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Salvando...'
                    : produtoEditando
                      ? 'Salvar alterações'
                      : 'Cadastrar produto'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
