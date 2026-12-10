import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import type {
  DestinoCancelamento,
  FiltroVendasHistorico,
  ItemVenda,
  OrigemVenda,
  SituacaoVenda,
  Venda,
  VendaDetalhada,
} from '@/modules/sales/model/sales.types';
import type {
  CancelarVendaRepositoryPayload,
  ISalesRepository,
  RegistrarVendaManualRepositoryPayload,
} from '@/modules/sales/service/sales.repository';
import { AppError } from '@/shared/types/errors';

interface VendaRow {
  id: string;
  estabelecimento_id: string;
  lote_importacao_id: string | null;
  codigo_externo: string | null;
  idempotency_key: string | null;
  data_hora: string;
  origem: OrigemVenda;
  situacao: SituacaoVenda;
  valor_total: number | string;
  cancelada_em: string | null;
  motivo_cancelamento: string | null;
  criado_em: string;
  atualizado_em: string;
  quantidade_itens?: number | string;
  produtos_resumo?: string | null;
  reaproveitada_idempotencia?: boolean;
}

interface ItemVendaRow {
  id: string;
  estabelecimento_id: string;
  venda_id: string;
  produto_id: string;
  produto_nome: string;
  produto_codigo_referencia: string;
  produto_unidade_medida: UnidadeMedida;
  produto_ativo: boolean;
  codigo_item_externo: string | null;
  quantidade: number | string;
  preco_unitario_praticado: number | string;
  desconto_total: number | string;
  custo_unitario_no_momento: number | string | null;
  subtotal: number | string;
  destino_cancelamento: DestinoCancelamento | null;
  criado_em: string;
}

function mapVenda(row: VendaRow): Venda {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    loteImportacaoId: row.lote_importacao_id,
    codigoExterno: row.codigo_externo,
    idempotencyKey: row.idempotency_key,
    dataHora: row.data_hora,
    origem: row.origem,
    situacao: row.situacao,
    valorTotal: Number(row.valor_total),
    canceladaEm: row.cancelada_em,
    motivoCancelamento: row.motivo_cancelamento,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
    quantidadeItens: Number(row.quantidade_itens ?? 0),
    produtosResumo: row.produtos_resumo ?? '',
    reaproveitadaIdempotencia: row.reaproveitada_idempotencia,
  };
}

function mapItemVenda(row: ItemVendaRow): ItemVenda {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    vendaId: row.venda_id,
    produtoId: row.produto_id,
    produtoNome: row.produto_nome,
    produtoCodigoReferencia: row.produto_codigo_referencia,
    produtoUnidadeMedida: row.produto_unidade_medida,
    produtoAtivo: row.produto_ativo,
    codigoItemExterno: row.codigo_item_externo,
    quantidade: Number(row.quantidade),
    precoUnitarioPraticado: Number(row.preco_unitario_praticado),
    descontoTotal: Number(row.desconto_total),
    custoUnitarioNoMomento:
      row.custo_unitario_no_momento === null || row.custo_unitario_no_momento === undefined
        ? null
        : Number(row.custo_unitario_no_momento),
    subtotal: Number(row.subtotal),
    destinoCancelamento: row.destino_cancelamento,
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
    if (msg.includes('já foi cancelada') || msg.includes('já cancelada')) {
      return new AppError('SALE_ALREADY_CANCELLED', error.message, error);
    }
    if (msg.includes('idempotência')) {
      return new AppError('IDEMPOTENCY_CONFLICT', error.message, error);
    }
    return new AppError('VALIDATION_ERROR', error.message || fallbackMessage, error);
  }
  if (error.code === 'P0002') {
    return new AppError('NOT_FOUND', error.message || 'Venda não encontrada.', error);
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

export class SupabaseSalesRepository implements ISalesRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async ensureAuthenticated(): Promise<void> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
  }

  async listarVendas(filtro: FiltroVendasHistorico = {}): Promise<Venda[]> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('listar_vendas_historico', {
      p_data_inicio: converterDataDiaFortalezaParaInicioISO(filtro.dataInicio),
      p_data_fim: converterDataDiaFortalezaParaFimISO(filtro.dataFim),
      p_produto_id: filtro.produtoId ?? null,
      p_situacao: filtro.situacao && filtro.situacao !== 'TODAS' ? filtro.situacao : null,
      p_origem: filtro.origem && filtro.origem !== 'TODAS' ? filtro.origem : null,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar o histórico de vendas.');
    }

    const rows = Array.isArray(data) ? (data as VendaRow[]) : [];
    return rows.map(mapVenda);
  }

  async listarItensVenda(vendaId: string): Promise<ItemVenda[]> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('listar_itens_venda', {
      p_venda_id: vendaId,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar os itens da venda.');
    }

    const rows = Array.isArray(data) ? (data as ItemVendaRow[]) : [];
    return rows.map(mapItemVenda);
  }

  async obterDetalheVenda(vendaId: string): Promise<VendaDetalhada | null> {
    await this.ensureAuthenticated();

    const vendas = await this.listarVendas();
    const venda = vendas.find((v) => v.id === vendaId);
    if (!venda) {
      return null;
    }

    const itens = await this.listarItensVenda(vendaId);
    return { venda, itens };
  }

  async registrarVendaManual(payload: RegistrarVendaManualRepositoryPayload): Promise<Venda> {
    await this.ensureAuthenticated();

    const itensJson = payload.itens.map((item) => ({
      produto_id: item.produtoId,
      quantidade: item.quantidade,
      preco_unitario_praticado: item.precoUnitarioPraticado,
      desconto_total: item.descontoTotal,
    }));

    const { data, error } = await this.client.rpc('registrar_venda_manual', {
      p_itens: itensJson,
      p_idempotency_key: payload.idempotencyKey,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível registrar a venda.');
    }

    const rows = Array.isArray(data) ? (data as VendaRow[]) : [];
    if (rows.length === 0) {
      throw new AppError('UNKNOWN_ERROR', 'Não foi possível confirmar a gravação da venda.');
    }

    const vendaCriada = mapVenda(rows[0]);
    vendaCriada.quantidadeItens = payload.itens.length;
    return vendaCriada;
  }

  async cancelarVenda(payload: CancelarVendaRepositoryPayload): Promise<Venda> {
    await this.ensureAuthenticated();

    const destinosJson = payload.destinos.map((d) => ({
      item_venda_id: d.itemVendaId,
      destino: d.destino,
    }));

    const { data, error } = await this.client.rpc('cancelar_venda', {
      p_venda_id: payload.vendaId,
      p_motivo: payload.motivo,
      p_destinos: destinosJson,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível cancelar a venda.');
    }

    const row = Array.isArray(data) ? (data[0] as VendaRow | undefined) : (data as VendaRow | null);
    if (!row) {
      throw new AppError('UNKNOWN_ERROR', 'Não foi possível confirmar o cancelamento da venda.');
    }

    return mapVenda(row);
  }
}
