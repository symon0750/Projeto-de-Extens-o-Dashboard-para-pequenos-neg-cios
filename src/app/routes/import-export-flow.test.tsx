import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { AppProviders } from '@/app/providers/AppProviders';
import type { AppServices } from '@/app/providers/ServiceContainerContext';
import { AppRouter } from '@/app/routes/AppRouter';
import type { IAnalyticsRepository } from '@/modules/analytics/service/analytics.repository';
import { AnalyticsService } from '@/modules/analytics/service/analytics.service';
import type { AuthSessionState, AuthUser, SignUpOutcome } from '@/modules/auth/model/auth.types';
import type {
  AuthStateChangeCallback,
  IAuthRepository,
} from '@/modules/auth/service/auth.repository';
import { AuthService } from '@/modules/auth/service/auth.service';
import type { IDashboardRepository } from '@/modules/dashboard/service/dashboard.repository';
import { DashboardService } from '@/modules/dashboard/service/dashboard.service';
import type {
  DiaFuncionamento,
  Estabelecimento,
} from '@/modules/establishment/model/establishment.types';
import type { IEstablishmentRepository } from '@/modules/establishment/service/establishment.repository';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';
import {
  MOD004_VERSAO_MODELO,
  type ExportacaoVendaEstruturadaRow,
  type LoteImportacao,
} from '@/modules/imports-exports/model/import-export.types';
import type { IImportExportRepository } from '@/modules/imports-exports/service/import-export.repository';
import { ImportExportService } from '@/modules/imports-exports/service/import-export.service';
import {
  classificarSituacaoEstoque,
  type MovimentacaoEstoque,
  type SaldoProdutoEstoque,
} from '@/modules/inventory/model/inventory.types';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import type { Categoria, Produto } from '@/modules/products/model/product.types';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import {
  calcularSubtotalItem,
  calcularTotalVenda,
  type ItemVenda,
  type Venda,
} from '@/modules/sales/model/sales.types';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';
import { AppError } from '@/shared/types/errors';
import { normalizarNomeCategoria } from '@/shared/utils/format';

function criarArquivoParaUpload(nome: string, conteudo: Uint8Array | string): File {
  const bytes =
    typeof conteudo === 'string' ? new TextEncoder().encode(conteudo) : new Uint8Array(conteudo);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy], nome, {
    type: nome.endsWith('.xlsx')
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv',
  });
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => copy.buffer,
  });
  return file;
}

function gerarXlsxBytes(abas: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [nome, rows] of Object.entries(abas)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), nome);
  }
  const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(arr);
}

class TransactionalImportExportHarness {
  public user: AuthUser = {
    id: 'user-1',
    email: 'comerciante@exemplo.com',
    emailConfirmedAt: '2026-01-01T00:00:00Z',
  };
  public estabelecimento: Estabelecimento = {
    id: 'est-1',
    ownerUserId: 'user-1',
    nome: 'Empório Central',
    moeda: 'BRL',
    fusoHorario: 'America/Fortaleza',
    coberturaVendasManuaisDesde: null,
    criadoEm: '2026-01-01T10:00:00Z',
    atualizadoEm: '2026-01-01T10:00:00Z',
  };
  public dias: DiaFuncionamento[] = [];
  public categories: Categoria[] = [
    {
      id: 'cat-1',
      estabelecimentoId: 'est-1',
      nome: 'Bebidas',
      nomeNormalizado: 'bebidas',
      ativa: true,
      produtosVinculados: 0,
      criadoEm: '2026-01-01T10:00:00Z',
      atualizadoEm: '2026-01-01T10:00:00Z',
    },
  ];
  public products: Produto[] = [];
  public movements: MovimentacaoEstoque[] = [];
  public sales: Venda[] = [];
  public saleItems: Record<string, ItemVenda[]> = {};
  public lotes: LoteImportacao[] = [];
  public forceConfirmFailure = false;
  private listeners = new Set<AuthStateChangeCallback>();

  createServices(): AppServices {
    const authRepo: IAuthRepository = {
      getSessionState: async (): Promise<AuthSessionState> => ({
        status: 'authenticated',
        user: this.user,
      }),
      onAuthStateChange: (cb) => {
        this.listeners.add(cb);
        return () => {
          this.listeners.delete(cb);
        };
      },
      signInWithPassword: async () => this.user,
      signUpWithPassword: async (): Promise<SignUpOutcome> => ({
        user: this.user,
        requiresEmailConfirmation: false,
      }),
      resendConfirmationEmail: async () => undefined,
      signOut: async () => undefined,
      requestPasswordReset: async () => undefined,
      updatePassword: async () => this.user,
    };

    const estRepo: IEstablishmentRepository = {
      getEstabelecimentoDoUsuario: async () => this.estabelecimento,
      getDiasFuncionamentoDoUsuario: async () => this.dias,
      onboardingEstabelecimento: async () => this.estabelecimento,
      atualizarDadosBasicos: async () => this.estabelecimento,
      atualizarCoberturaManual: async () => this.estabelecimento,
      salvarConfiguracaoFuncionamento: async () => this.dias,
    };

    const prodRepo: IProductRepository = {
      listarCategorias: async () =>
        this.categories.map((c) => ({
          ...c,
          produtosVinculados: this.products.filter((p) => p.categoriaId === c.id).length,
        })),
      criarCategoria: async () => {
        throw new Error('Not used');
      },
      atualizarCategoria: async () => {
        throw new Error('Not used');
      },
      alterarStatusCategoria: async () => {
        throw new Error('Not used');
      },
      listarProdutos: async () => [...this.products],
      obterProdutoPorId: async (id) => this.products.find((p) => p.id === id) ?? null,
      criarProdutoComAbertura: async () => {
        throw new Error('Not used');
      },
      atualizarProduto: async () => {
        throw new Error('Not used');
      },
      alterarStatusProduto: async () => {
        throw new Error('Not used');
      },
    };

    const invRepo: IInventoryRepository = {
      listarSaldos: async (): Promise<SaldoProdutoEstoque[]> =>
        this.products.map((p) => {
          const movs = this.movements.filter((m) => m.produtoId === p.id);
          return {
            produtoId: p.id,
            estabelecimentoId: p.estabelecimentoId,
            categoriaId: p.categoriaId,
            categoriaNome: p.categoriaNome,
            codigoReferencia: p.codigoReferencia,
            nome: p.nome,
            unidadeMedida: p.unidadeMedida,
            precoVendaAtual: p.precoVendaAtual,
            custoUnitarioAtual: p.custoUnitarioAtual,
            estoqueAtual: p.estoqueAtual,
            estoqueMinimo: p.estoqueMinimo,
            ativo: p.ativo,
            situacaoEstoque: classificarSituacaoEstoque(p.ativo, p.estoqueAtual, p.estoqueMinimo),
            totalMovimentacoes: movs.length,
            somaMovimentacoes: movs.reduce((a, m) => a + m.quantidadeDelta, 0),
            ultimaMovimentacaoEm: movs[0]?.dataHora ?? null,
          };
        }),
      listarMovimentacoes: async () => [...this.movements],
      registrarMovimentacaoManual: async () => {
        throw new Error('Not used');
      },
      verificarDisponibilidadeParaVenda: async () => {
        throw new Error('Not used');
      },
    };

    const salesRepo: ISalesRepository = {
      listarVendas: async () => [...this.sales],
      obterDetalheVenda: async () => null,
      listarItensVenda: async (id) => this.saleItems[id] ?? [],
      registrarVendaManual: async () => {
        throw new Error('Not used');
      },
      cancelarVenda: async () => {
        throw new Error('Not used');
      },
    };

    const importExportRepo: IImportExportRepository = {
      listarLotes: async () => [...this.lotes],
      exportarVendasEstruturadas: async (): Promise<ExportacaoVendaEstruturadaRow[]> => {
        const rows: ExportacaoVendaEstruturadaRow[] = [];
        for (const v of this.sales) {
          for (const iv of this.saleItems[v.id] ?? []) {
            rows.push({
              codigoVendaExterno: v.codigoExterno ?? v.id,
              dataHora: v.dataHora,
              situacao: v.situacao,
              canceladaEm: v.canceladaEm,
              motivoCancelamento: v.motivoCancelamento,
              codigoItemExterno: iv.codigoItemExterno ?? iv.id,
              produtoCodigoReferencia: iv.produtoCodigoReferencia,
              quantidade: iv.quantidade,
              precoUnitarioPraticado: iv.precoUnitarioPraticado,
              descontoTotal: iv.descontoTotal,
              custoUnitarioNoMomento: iv.custoUnitarioNoMomento,
            });
          }
        }
        return rows;
      },
      importarCatalogoLote: async (payload) => {
        const catsBackup = [...this.categories];
        const prodsBackup = [...this.products];
        const lotesBackup = [...this.lotes];
        try {
          if (this.forceConfirmFailure) {
            throw new AppError('UNKNOWN_ERROR', 'Falha transacional simulada ao gravar lote.');
          }

          let novas = 0;
          let dup = 0;
          for (const c of payload.categorias) {
            const norm = normalizarNomeCategoria(c.nome);
            if (!this.categories.some((x) => x.nomeNormalizado === norm)) {
              novas += 1;
              this.categories.push({
                id: `cat-${this.categories.length + 1}`,
                estabelecimentoId: 'est-1',
                nome: c.nome,
                nomeNormalizado: norm,
                ativa: c.ativa,
                produtosVinculados: 0,
                criadoEm: '2026-01-01T10:00:00Z',
                atualizadoEm: '2026-01-01T10:00:00Z',
              });
            } else {
              dup += 1;
            }
          }

          for (const p of payload.produtos) {
            const existente = this.products.find((x) => x.codigoReferencia === p.codigo_referencia);
            if (existente) {
              dup += 1;
              continue;
            }
            const cat = p.categoria_nome
              ? this.categories.find(
                  (c) => c.nomeNormalizado === normalizarNomeCategoria(p.categoria_nome!),
                )
              : null;
            novas += 1;
            this.products.push({
              id: `prod-${this.products.length + 1}`,
              estabelecimentoId: 'est-1',
              categoriaId: cat?.id ?? null,
              categoriaNome: cat?.nome ?? null,
              categoriaAtiva: cat?.ativa ?? null,
              codigoReferencia: p.codigo_referencia,
              nome: p.nome,
              unidadeMedida: p.unidade_medida,
              precoVendaAtual: p.preco_venda_atual,
              custoUnitarioAtual: p.custo_unitario_atual,
              estoqueAtual: 0,
              estoqueMinimo: p.estoque_minimo,
              ativo: p.ativo,
              temHistorico: false,
              criadoEm: '2026-01-01T10:00:00Z',
              atualizadoEm: '2026-01-01T10:00:00Z',
            });
          }

          const lote: LoteImportacao = {
            id: `lote-${this.lotes.length + 1}`,
            estabelecimentoId: 'est-1',
            tipoDados: 'CATALOGO',
            nomeArquivo: payload.nomeArquivo,
            versaoModelo: payload.versaoModelo,
            dataHora: '2026-02-01T12:00:00Z',
            situacao: 'CONFIRMED',
            quantidadeNova: novas,
            quantidadeDuplicada: dup,
            quantidadeRejeitada: 0,
            periodoCobertoInicio: null,
            periodoCobertoFim: null,
            historicoCompleto: null,
          };
          this.lotes.unshift(lote);
          return lote;
        } catch (err) {
          this.categories = catsBackup;
          this.products = prodsBackup;
          this.lotes = lotesBackup;
          throw err;
        }
      },
      importarVendasHistoricasLote: async (payload) => {
        const loteId = `lote-${this.lotes.length + 1}`;
        const porVenda = new Map<string, typeof payload.linhas>();
        for (const l of payload.linhas) {
          const arr = porVenda.get(l.codigo_venda_externo) ?? [];
          arr.push(l);
          porVenda.set(l.codigo_venda_externo, arr);
        }

        let novas = 0;
        let dup = 0;
        for (const [cod, rows] of porVenda.entries()) {
          if (this.sales.some((v) => v.codigoExterno === cod || v.id === cod)) {
            dup += 1;
            continue;
          }
          novas += 1;
          const vendaId = `venda-imp-${this.sales.length + 1}`;
          const itens: ItemVenda[] = rows.map((r, idx) => {
            const p = this.products.find(
              (pr) => pr.codigoReferencia === r.produto_codigo_referencia,
            )!;
            return {
              id: `iv-${vendaId}-${idx + 1}`,
              estabelecimentoId: 'est-1',
              vendaId,
              produtoId: p.id,
              produtoNome: p.nome,
              produtoCodigoReferencia: p.codigoReferencia,
              produtoUnidadeMedida: p.unidadeMedida,
              produtoAtivo: p.ativo,
              codigoItemExterno: r.codigo_item_externo,
              quantidade: r.quantidade,
              precoUnitarioPraticado: r.preco_unitario_praticado,
              descontoTotal: r.desconto_total,
              custoUnitarioNoMomento: r.custo_unitario_no_momento,
              subtotal: calcularSubtotalItem(
                r.quantidade,
                r.preco_unitario_praticado,
                r.desconto_total,
              ),
              destinoCancelamento: null,
              criadoEm: '2026-02-01T12:00:00Z',
            };
          });
          this.saleItems[vendaId] = itens;
          this.sales.unshift({
            id: vendaId,
            estabelecimentoId: 'est-1',
            loteImportacaoId: loteId,
            codigoExterno: cod,
            idempotencyKey: null,
            dataHora: rows[0].data_hora,
            origem: 'IMPORT',
            situacao: rows[0].situacao,
            valorTotal: calcularTotalVenda(itens),
            canceladaEm: rows[0].cancelada_em,
            motivoCancelamento: rows[0].motivo_cancelamento,
            criadoEm: '2026-02-01T12:00:00Z',
            atualizadoEm: '2026-02-01T12:00:00Z',
            quantidadeItens: itens.length,
            produtosResumo: itens.map((i) => i.produtoNome).join(', '),
          });
        }

        const lote: LoteImportacao = {
          id: loteId,
          estabelecimentoId: 'est-1',
          tipoDados: 'VENDAS_HISTORICAS',
          nomeArquivo: payload.nomeArquivo,
          versaoModelo: payload.versaoModelo,
          dataHora: '2026-02-01T12:05:00Z',
          situacao: 'CONFIRMED',
          quantidadeNova: novas,
          quantidadeDuplicada: dup,
          quantidadeRejeitada: 0,
          periodoCobertoInicio: payload.periodoInicio,
          periodoCobertoFim: payload.periodoFim,
          historicoCompleto: payload.historicoCompleto,
        };
        this.lotes.unshift(lote);
        return lote;
      },
      importarPosicaoEstoqueLote: async (payload) => {
        const loteId = `lote-${this.lotes.length + 1}`;
        let novas = 0;
        let dup = 0;
        for (const pos of payload.posicoes) {
          const p = this.products.find((pr) => pr.codigoReferencia === pos.codigo_referencia)!;
          const temMovs = this.movements.some((m) => m.produtoId === p.id);
          if (temMovs || pos.quantidade_atual === 0) {
            dup += 1;
            continue;
          }
          novas += 1;
          p.estoqueAtual = pos.quantidade_atual;
          this.movements.push({
            id: `mov-open-${this.movements.length + 1}`,
            estabelecimentoId: 'est-1',
            produtoId: p.id,
            produtoNome: p.nome,
            produtoCodigoReferencia: p.codigoReferencia,
            produtoUnidadeMedida: p.unidadeMedida,
            produtoAtivo: p.ativo,
            vendaId: null,
            loteImportacaoId: loteId,
            tipo: 'OPENING',
            quantidadeDelta: pos.quantidade_atual,
            dataHora: '2026-02-01T12:10:00Z',
            origem: 'IMPORTACAO_ESTOQUE',
            observacao: pos.observacao,
            criadoEm: '2026-02-01T12:10:00Z',
          });
        }
        const lote: LoteImportacao = {
          id: loteId,
          estabelecimentoId: 'est-1',
          tipoDados: 'POSICAO_ESTOQUE',
          nomeArquivo: payload.nomeArquivo,
          versaoModelo: payload.versaoModelo,
          dataHora: '2026-02-01T12:10:00Z',
          situacao: 'CONFIRMED',
          quantidadeNova: novas,
          quantidadeDuplicada: dup,
          quantidadeRejeitada: 0,
          periodoCobertoInicio: null,
          periodoCobertoFim: null,
          historicoCompleto: null,
        };
        this.lotes.unshift(lote);
        return lote;
      },
    };

    const dashboardRepo: IDashboardRepository = {
      obterResumoVendas: async () => {
        throw new Error('Not used');
      },
      obterSituacaoEstoqueAtual: async () => {
        throw new Error('Not used');
      },
    };

    const analyticsRepo: IAnalyticsRepository = {
      obterOpcoesFiltro: async () => ({ categorias: [], produtos: [] }),
      obterBaseAnalise: async () => {
        throw new Error('Not used');
      },
    };

    return {
      authService: new AuthService(authRepo),
      establishmentService: new EstablishmentService(estRepo),
      productService: new ProductService(prodRepo),
      inventoryService: new InventoryService(invRepo),
      salesService: new SalesService(salesRepo, invRepo),
      importExportService: new ImportExportService(importExportRepo, prodRepo, invRepo),
      dashboardService: new DashboardService(dashboardRepo),
      analyticsService: new AnalyticsService(analyticsRepo),
    };
  }
}

function renderImportExport(harness: TransactionalImportExportHarness) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={['/importacao-exportacao']}>
      <AppProviders services={harness.createServices()} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos integrados de Importação e Exportação (MOD-004)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('baixa modelo oficial, rejeita CSV, cancela prévia sem gravar, reverte em erro de confirmação, importa catálogo + vendas históricas + estoque e exporta XLSX', async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => 'blob:mock-xlsx');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const harness = new TransactionalImportExportHarness();
    renderImportExport(harness);

    expect(
      await screen.findByRole('heading', { name: 'Importação e exportação' }),
    ).toBeInTheDocument();

    // 1. Download de modelo oficial
    fireEvent.click(screen.getByRole('button', { name: 'Baixar modelo oficial' }));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);

    // 2. Rejeição de .csv
    const csvFile = criarArquivoParaUpload('catalogo.csv', 'nome;ativa\nBebidas;SIM');
    fireEvent.change(screen.getByLabelText('Arquivo da planilha (.xlsx)'), {
      target: { files: [csvFile] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validar e gerar prévia' }));
    expect(await screen.findByText('Confirmação bloqueada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar importação atômica' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar prévia' }));
    expect(harness.products).toHaveLength(0);
    expect(harness.lotes).toHaveLength(0);

    // 3. Prévia válida de catálogo + simulação de rollback na confirmação + confirmação atômica
    const catBytes = gerarXlsxBytes({
      INSTRUCOES: [
        ['tipo_modelo', 'CATALOGO'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      CATEGORIAS: [
        ['nome', 'ativa'],
        ['bebidas', 'SIM'], // reutiliza 'Bebidas' existente
        ['Padaria', 'SIM'],
      ],
      PRODUTOS: [
        [
          'codigo_referencia',
          'nome',
          'categoria_nome',
          'unidade_medida',
          'preco_venda_atual',
          'custo_unitario_atual',
          'estoque_minimo',
          'ativo',
        ],
        ['REF-10', 'Pão Francês', 'Padaria', 'kg', 16.0, 8.0, 2, 'SIM'],
        ['REF-20', 'Água Mineral 500ml', 'Bebidas', 'un', 3.5, 1.2, 6, 'SIM'],
      ],
    });
    fireEvent.change(screen.getByLabelText('Arquivo da planilha (.xlsx)'), {
      target: { files: [criarArquivoParaUpload('catalogo_valido.xlsx', catBytes)] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validar e gerar prévia' }));
    expect(await screen.findByText('Validação aprovada para gravação atômica')).toBeInTheDocument();

    // Testa falha transacional na confirmação -> mantém base intacta
    harness.forceConfirmFailure = true;
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar importação atômica' }));
    expect(
      await screen.findByText('Falha transacional simulada ao gravar lote.'),
    ).toBeInTheDocument();
    expect(harness.products).toHaveLength(0);
    expect(harness.lotes).toHaveLength(0);

    // Libera confirmação -> grava e redireciona para aba Histórico de lotes
    harness.forceConfirmFailure = false;
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar importação atômica' }));
    expect(
      await screen.findByRole('heading', { name: 'Histórico de lotes confirmados' }),
    ).toBeInTheDocument();
    expect(screen.getByText('catalogo_valido.xlsx')).toBeInTheDocument();
    expect(harness.products).toHaveLength(2);
    expect(harness.products.every((p) => p.estoqueAtual === 0)).toBe(true);

    // 4. Importação de vendas históricas com cobertura declarada e sem alterar estoque
    fireEvent.click(screen.getByRole('tab', { name: 'Importar planilha' }));
    fireEvent.click(screen.getByRole('button', { name: /Vendas históricas/i }));

    fireEvent.change(screen.getByLabelText('Início do período coberto'), {
      target: { value: '2025-12-01' },
    });
    fireEvent.change(screen.getByLabelText('Fim do período coberto'), {
      target: { value: '2025-12-31' },
    });

    const vendasBytes = gerarXlsxBytes({
      INSTRUCOES: [
        ['tipo_modelo', 'VENDAS_HISTORICAS'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      VENDAS: [
        [
          'codigo_venda_externo',
          'data_hora',
          'situacao',
          'cancelada_em',
          'motivo_cancelamento',
          'codigo_item_externo',
          'produto_codigo_referencia',
          'quantidade',
          'preco_unitario_praticado',
          'desconto_total',
          'custo_unitario_no_momento',
        ],
        ['EXT-V1', '2025-12-10 15:00:00', 'COMPLETED', '', '', 'IT-1', 'REF-20', 2, 3.5, 0, 1.2],
        ['EXT-V1', '2025-12-10 15:00:00', 'COMPLETED', '', '', 'IT-2', 'REF-10', 0.5, 16, 0, 8],
        [
          'EXT-V2',
          '2025-12-11 09:00:00',
          'CANCELLED',
          '2025-12-11 09:05:00',
          'Cancelada no caixa antigo',
          'IT-1',
          'REF-20',
          1,
          3.5,
          0,
          1.2,
        ],
      ],
    });
    fireEvent.change(screen.getByLabelText('Arquivo da planilha (.xlsx)'), {
      target: { files: [criarArquivoParaUpload('vendas_dez.xlsx', vendasBytes)] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validar e gerar prévia' }));
    expect(await screen.findByText('Validação aprovada para gravação atômica')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar importação atômica' }));

    expect(await screen.findByText('vendas_dez.xlsx')).toBeInTheDocument();
    expect(screen.getByText(/01\/12\/2025 a 31\/12\/2025 · Completo/)).toBeInTheDocument();
    expect(harness.sales).toHaveLength(2);
    expect(harness.movements).toHaveLength(0);

    // 5. Exportação estruturada de vendas na aba Exportar dados
    fireEvent.click(screen.getByRole('tab', { name: 'Exportar dados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exportar Vendas históricas em .xlsx' }));
    await waitFor(() => {
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(2);
    });

    // Verifica que a aba Histórico mantém os 2 lotes confirmados
    fireEvent.click(screen.getByRole('tab', { name: /Histórico de lotes \(2\)/i }));
    const tbody = screen.getByRole('table').querySelector('tbody')!;
    expect(within(tbody).getByText('catalogo_valido.xlsx')).toBeInTheDocument();
    expect(within(tbody).getByText('vendas_dez.xlsx')).toBeInTheDocument();
  });
});
