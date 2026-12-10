import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowRight,
  FolderOpen,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { useCategoriesController } from '@/modules/products/controller/useCategoriesController';
import {
  type Categoria,
  categoriaFormSchema,
  type CategoriaFormValues,
  type FiltroCategorias,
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
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function CategoriesPage() {
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState<FiltroCategorias['status']>('TODAS');
  const [dialogAberto, setDialogAberto] = useState(false);
  const [categoriaEditando, setCategoriaEditando] = useState<Categoria | null>(null);

  const {
    categories,
    isLoading,
    loadError,
    refetchCategories,
    createCategory,
    isCreating,
    createError,
    resetCreateError,
    updateCategory,
    isUpdating,
    updateError,
    resetUpdateError,
    toggleCategoryStatus,
    isTogglingStatus,
  } = useCategoriesController({ busca, status });

  const form = useForm<CategoriaFormValues>({
    resolver: zodResolver(categoriaFormSchema),
    defaultValues: {
      nome: '',
    },
  });

  const abrirNovaCategoria = () => {
    resetCreateError();
    resetUpdateError();
    setCategoriaEditando(null);
    form.reset({ nome: '' });
    setDialogAberto(true);
  };

  const abrirEdicao = (categoria: Categoria) => {
    resetCreateError();
    resetUpdateError();
    setCategoriaEditando(categoria);
    form.reset({ nome: categoria.nome });
    setDialogAberto(true);
  };

  const fecharDialog = () => {
    setDialogAberto(false);
    setCategoriaEditando(null);
    resetCreateError();
    resetUpdateError();
  };

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (categoriaEditando) {
        await updateCategory({
          id: categoriaEditando.id,
          nome: values.nome,
          ativa: categoriaEditando.ativa,
        });
      } else {
        await createCategory(values.nome);
      }
      fecharDialog();
    } catch {
      // Erro exibido no formulário e via toast pelo controller
    }
  });

  const formError = categoriaEditando ? updateError : createError;
  const isSubmitting = isCreating || isUpdating;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Categorias
          </h1>
          <p className="text-sm text-muted-foreground">
            Organize seu catálogo em grupos claros. Categorias com produtos vinculados são
            desativadas em vez de excluídas para preservar o histórico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/produtos">
              <span>Ir para produtos</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button type="button" onClick={abrirNovaCategoria}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nova categoria</span>
          </Button>
        </div>
      </div>

      {/* Filtros sobre dados persistidos */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <div className="space-y-1.5">
              <Label htmlFor="filtro-busca-categoria">Pesquisar categorias</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="filtro-busca-categoria"
                  type="search"
                  placeholder="Digite o nome da categoria..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filtro-status-categoria">Situação</Label>
              <select
                id="filtro-status-categoria"
                value={status}
                onChange={(e) => setStatus(e.target.value as FiltroCategorias['status'])}
                className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="TODAS">Todas</option>
                <option value="ATIVAS">Somente ativas</option>
                <option value="INATIVAS">Somente inativas</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lista de categorias */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle>Categorias cadastradas</CardTitle>
              <CardDescription>
                Duplicidades por diferença de maiúsculas, minúsculas ou espaços excedentes são
                bloqueadas automaticamente.
              </CardDescription>
            </div>
            <span className="text-xs font-mono tabular-nums text-muted-foreground">
              {categories.length} {categories.length === 1 ? 'registro' : 'registros'}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          {loadError && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="flex-1 space-y-1">
                <AlertTitle>Erro ao consultar categorias</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>{loadError}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void refetchCategories()}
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
              Carregando categorias do estabelecimento...
            </div>
          ) : categories.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border py-12 px-4 text-center">
              <FolderOpen className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {busca || status !== 'TODAS'
                    ? 'Nenhuma categoria encontrada para os filtros aplicados.'
                    : 'Nenhuma categoria cadastrada ainda.'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {busca || status !== 'TODAS'
                    ? 'Ajuste a pesquisa ou limpe os filtros para visualizar outras categorias.'
                    : 'Categorias são opcionais nos produtos, mas facilitam filtros e análises futuras.'}
                </p>
              </div>
              {!busca && status === 'TODAS' && (
                <Button type="button" size="sm" onClick={abrirNovaCategoria}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Cadastrar primeira categoria</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-border border-t border-border">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          cat.ativa ? 'bg-emerald-600' : 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-semibold text-foreground">
                        {cat.nome}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          cat.ativa ? 'text-emerald-700' : 'text-muted-foreground'
                        }`}
                      >
                        {cat.ativa ? 'Ativa' : 'Inativa'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono tabular-nums pl-4.5">
                      {cat.produtosVinculados === 0
                        ? 'Sem produtos vinculados'
                        : `${cat.produtosVinculados} ${
                            cat.produtosVinculados === 1
                              ? 'produto vinculado (exclusão física bloqueada)'
                              : 'produtos vinculados (exclusão física bloqueada)'
                          }`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => abrirEdicao(cat)}
                      aria-label={`Editar categoria ${cat.nome}`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isTogglingStatus}
                      onClick={() => void toggleCategoryStatus({ id: cat.id, ativa: !cat.ativa })}
                      aria-label={`${cat.ativa ? 'Desativar' : 'Reativar'} categoria ${cat.nome}`}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{cat.ativa ? 'Desativar' : 'Reativar'}</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de criação / edição de categoria */}
      {dialogAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-categoria"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 id="titulo-modal-categoria" className="text-base font-semibold text-foreground">
                {categoriaEditando ? 'Editar categoria' : 'Nova categoria'}
              </h2>
              <button
                type="button"
                onClick={fecharDialog}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Fechar formulário de categoria"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-4 p-6" noValidate>
              {formError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="nome-categoria-input">Nome da categoria</Label>
                <Input
                  id="nome-categoria-input"
                  placeholder="Ex.: Bebidas, Laticínios, Padaria"
                  autoFocus
                  {...form.register('nome')}
                />
                {form.formState.errors.nome && (
                  <p className="text-xs text-destructive">{form.formState.errors.nome.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Espaços extras são normalizados automaticamente e nomes iguais (mesmo em
                  maiúsculas/minúsculas) não podem ser repetidos.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={fecharDialog}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Salvando...'
                    : categoriaEditando
                      ? 'Salvar alterações'
                      : 'Cadastrar categoria'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
