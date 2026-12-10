import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type {
  DisponibilidadeEstoqueResultado,
  MovimentacaoEstoque,
  SaldoProdutoEstoque,
  SituacaoEstoque,
  TipoMovimentacao,
} from '@/modules/inventory/model/inventory.types';
import type {
  IInventoryRepository,
  ListarMovimentacoesRepositoryFilter,
  RegistrarMovimentacaoManualRepositoryPayload,
} from '@/modules/inventory/service/inventory.repository';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { AppError } from '@/shared/types/errors';

interface SaldoProdutoEstoqueRow {
  produto_id: string;
  estabelecimento_id: string;
  categoria_id: string | null;
  categoria_nome: string | null;
  codigo_referencia: string;
  nome: string;
  unidade_medida: UnidadeMedida;
  preco_venda_atual: number | string;
  custo_unitario_atual: number | string | null;
  estoque_atual: number | string;
  estoque_minimo: number | string;
  ativo: boolean;
  situacao_estoque: SituacaoEstoque;
  total_movimentacoes: number | string;
  soma_movimentacoes: number | string;
  ultima_movimentacao_em: string | null;
}

interface MovimentacaoEstoqueRow {
  id: string;
  estabelecimento_id: string;
  produto_id: string;
  produto_nome: string;
  produto_codigo_referencia: string;
  produto_unidade_medida: UnidadeMedida;
  produto_ativo: boolean;
  venda_id: string | null;
  lote_importacao_id: string | null;
  tipo: TipoMovimentacao;
  quantidade_delta: number | string;
  data_hora: string;
  origem: string;
  observacao: string | null;
  criado_em: string;
}

interface DisponibilidadeRow {
  disponivel: boolean;
  produto_id: string;
  ativo: boolean;
  unidade_medida: UnidadeMedida;
  estoque_atual: number | string;
  motivo: string | null;
}

function mapSaldo(row: SaldoProdutoEstoqueRow): SaldoProdutoEstoque {
  return {
    produtoId: row.produto_id,
    estabelecimentoId: row.estabelecimento_id,
    categoriaId: row.categoria_id,
    categoriaNome: row.categoria_nome,
    codigoReferencia: row.codigo_referencia,
    nome: row.nome,
    unidadeMedida: row.unidade_medida,
    precoVendaAtual: Number(row.preco_venda_atual),
    custoUnitarioAtual:
      row.custo_unitario_atual === null || row.custo_unitario_atual === undefined
        ? null
        : Number(row.custo_unitario_atual),
    estoqueAtual: Number(row.estoque_atual),
    estoqueMinimo: Number(row.estoque_minimo),
    ativo: row.ativo,
    situacaoEstoque: row.situacao_estoque,
    totalMovimentacoes: Number(row.total_movimentacoes ?? 0),
    somaMovimentacoes: Number(row.soma_movimentacoes ?? 0),
    ultimaMovimentacaoEm: row.ultima_movimentacao_em,
  };
}

function mapMovimentacao(row: MovimentacaoEstoqueRow): MovimentacaoEstoque {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    produtoId: row.produto_id,
    produtoNome: row.produto_nome,
    produtoCodigoReferencia: row.produto_codigo_referencia,
    produtoUnidadeMedida: row.produto_unidade_medida,
    produtoAtivo: row.produto_ativo,
    vendaId: row.venda_id,
    loteImportacaoId: row.lote_importacao_id,
    tipo: row.tipo,
    quantidadeDelta: Number(row.quantidade_delta),
    dataHora: row.data_hora,
    origem: row.origem,
    observacao: row.observacao,
    criadoEm: row.criado_em,
  };
}

function mapPostgrestError(error: PostgrestError, fallbackMessage: string): AppError {
  if (error.code === '42501') {
    return new AppError(
      'UNAUTHENTICATED',
      'Sua sessão não possui permissão para realizar esta operação.',
      error,
    );
  }
  if (error.code === '22023') {
    const msg = error.message.toLowerCase();
    if (msg.includes('saldo insuficiente') || msg.includes('conflito')) {
      return new AppError('INSUFFICIENT_STOCK', error.message, error);
    }
    if (msg.includes('inativo')) {
      return new AppError('INACTIVE_PRODUCT', error.message, error);
    }
    return new AppError('VALIDATION_ERROR', error.message || fallbackMessage, error);
  }
  if (error.code === 'P0002') {
    return new AppError('NOT_FOUND', error.message || 'Registro não encontrado.', error);
  }
  return new AppError('UNKNOWN_ERROR', error.message || fallbackMessage, error);
}

function converterDataDiaFortalezaParaInicioISO(dataDia?: string): string | null {
  if (!dataDia) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dataDia)) {
    return `${dataDia}T00:00:00-03:00`;
  }
  return dataDia;
}

function converterDataDiaFortalezaParaFimISO(dataDia?: string): string | null {
  if (!dataDia) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dataDia)) {
    return `${dataDia}T23:59:59.999-03:00`;
  }
  return dataDia;
}

export class SupabaseInventoryRepository implements IInventoryRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async ensureAuthenticated(): Promise<void> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
  }

  async listarSaldos(): Promise<SaldoProdutoEstoque[]> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('listar_saldos_estoque');
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar os saldos do estoque.');
    }

    const rows = Array.isArray(data) ? (data as SaldoProdutoEstoqueRow[]) : [];
    return rows.map(mapSaldo);
  }

  async listarMovimentacoes(
    filtro: ListarMovimentacoesRepositoryFilter = {},
  ): Promise<MovimentacaoEstoque[]> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('listar_movimentacoes_estoque', {
      p_produto_id: filtro.produtoId ?? null,
      p_tipo: filtro.tipo ?? null,
      p_data_inicio: converterDataDiaFortalezaParaInicioISO(filtro.dataInicioISO),
      p_data_fim: converterDataDiaFortalezaParaFimISO(filtro.dataFimISO),
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar o histórico de movimentações.');
    }

    const rows = Array.isArray(data) ? (data as MovimentacaoEstoqueRow[]) : [];
    return rows.map(mapMovimentacao);
  }

  async registrarMovimentacaoManual(
    payload: RegistrarMovimentacaoManualRepositoryPayload,
  ): Promise<MovimentacaoEstoque> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('registrar_movimentacao_estoque_manual', {
      p_produto_id: payload.produtoId,
      p_tipo: payload.tipo,
      p_quantidade_delta: payload.quantidadeDelta,
      p_data_hora: payload.dataHoraISO,
      p_observacao: payload.observacao,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível registrar a movimentação de estoque.');
    }

    const rows = Array.isArray(data) ? (data as MovimentacaoEstoqueRow[]) : [];
    if (rows.length === 0) {
      throw new AppError('UNKNOWN_ERROR', 'Não foi possível confirmar a movimentação de estoque.');
    }

    return mapMovimentacao(rows[0]);
  }

  async verificarDisponibilidadeParaVenda(
    produtoId: string,
    quantidadeSolicitada: number,
  ): Promise<DisponibilidadeEstoqueResultado> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('fn_estoque_verificar_disponibilidade', {
      p_produto_id: produtoId,
      p_quantidade_solicitada: quantidadeSolicitada,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível verificar a disponibilidade em estoque.');
    }

    const rows = Array.isArray(data) ? (data as DisponibilidadeRow[]) : [];
    if (rows.length === 0) {
      return {
        disponivel: false,
        produtoId,
        ativo: false,
        unidadeMedida: 'un',
        estoqueAtual: 0,
        motivo: 'Produto não encontrado.',
      };
    }

    const row = rows[0];
    return {
      disponivel: row.disponivel,
      produtoId: row.produto_id,
      ativo: row.ativo,
      unidadeMedida: row.unidade_medida,
      estoqueAtual: Number(row.estoque_atual),
      motivo: row.motivo ?? undefined,
    };
  }
}
