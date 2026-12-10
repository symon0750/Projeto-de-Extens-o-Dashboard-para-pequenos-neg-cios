import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type {
  ExportacaoVendaEstruturadaRow,
  LoteImportacao,
  TipoDadosImportacao,
} from '@/modules/imports-exports/model/import-export.types';
import type {
  IImportExportRepository,
  ImportarCatalogoRepositoryPayload,
  ImportarPosicaoEstoqueRepositoryPayload,
  ImportarVendasHistoricasRepositoryPayload,
} from '@/modules/imports-exports/service/import-export.repository';
import type { SituacaoVenda } from '@/modules/sales/model/sales.types';
import { AppError } from '@/shared/types/errors';

interface LoteImportacaoRow {
  id: string;
  estabelecimento_id: string;
  tipo_dados: TipoDadosImportacao;
  nome_arquivo: string;
  versao_modelo: string;
  data_hora: string;
  situacao: 'CONFIRMED';
  quantidade_nova: number | string;
  quantidade_duplicada: number | string;
  quantidade_rejeitada: number | string;
  periodo_coberto_inicio: string | null;
  periodo_coberto_fim: string | null;
  historico_completo: boolean | null;
}

interface ExportacaoVendaRow {
  codigo_venda_externo: string;
  data_hora: string;
  situacao: SituacaoVenda;
  cancelada_em: string | null;
  motivo_cancelamento: string | null;
  codigo_item_externo: string;
  produto_codigo_referencia: string;
  quantidade: number | string;
  preco_unitario_praticado: number | string;
  desconto_total: number | string;
  custo_unitario_no_momento: number | string | null;
}

function mapLote(row: LoteImportacaoRow): LoteImportacao {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    tipoDados: row.tipo_dados,
    nomeArquivo: row.nome_arquivo,
    versaoModelo: row.versao_modelo,
    dataHora: row.data_hora,
    situacao: row.situacao,
    quantidadeNova: Number(row.quantidade_nova),
    quantidadeDuplicada: Number(row.quantidade_duplicada),
    quantidadeRejeitada: Number(row.quantidade_rejeitada),
    periodoCobertoInicio: row.periodo_coberto_inicio,
    periodoCobertoFim: row.periodo_coberto_fim,
    historicoCompleto: row.historico_completo,
  };
}

function mapExportVendaRow(row: ExportacaoVendaRow): ExportacaoVendaEstruturadaRow {
  return {
    codigoVendaExterno: row.codigo_venda_externo,
    dataHora: row.data_hora,
    situacao: row.situacao,
    canceladaEm: row.cancelada_em,
    motivoCancelamento: row.motivo_cancelamento,
    codigoItemExterno: row.codigo_item_externo,
    produtoCodigoReferencia: row.produto_codigo_referencia,
    quantidade: Number(row.quantidade),
    precoUnitarioPraticado: Number(row.preco_unitario_praticado),
    descontoTotal: Number(row.desconto_total),
    custoUnitarioNoMomento:
      row.custo_unitario_no_momento === null || row.custo_unitario_no_momento === undefined
        ? null
        : Number(row.custo_unitario_no_momento),
  };
}

function mapPostgrestError(error: PostgrestError, fallback: string): AppError {
  if (error.code === '42501') {
    return new AppError(
      'UNAUTHENTICATED',
      'Sua sessão não possui permissão para realizar esta operação.',
      error,
    );
  }
  if (error.code === '22023') {
    const lower = error.message.toLowerCase();
    if (lower.includes('conflito') || lower.includes('já existe') || lower.includes('histórico')) {
      return new AppError('IMPORT_CONFLICT', error.message, error);
    }
    return new AppError('VALIDATION_ERROR', error.message || fallback, error);
  }
  if (error.code === 'P0002') {
    return new AppError('NOT_FOUND', error.message || 'Registro não encontrado.', error);
  }
  return new AppError('UNKNOWN_ERROR', error.message || fallback, error);
}

export class SupabaseImportExportRepository implements IImportExportRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async ensureAuthenticated(): Promise<void> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
  }

  async listarLotes(): Promise<LoteImportacao[]> {
    await this.ensureAuthenticated();
    const { data, error } = await this.client.rpc('listar_lotes_importacao');
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar o histórico de lotes.');
    }
    const rows = Array.isArray(data) ? (data as LoteImportacaoRow[]) : [];
    return rows.map(mapLote);
  }

  async exportarVendasEstruturadas(): Promise<ExportacaoVendaEstruturadaRow[]> {
    await this.ensureAuthenticated();
    const { data, error } = await this.client.rpc('exportar_vendas_estruturadas');
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível carregar as vendas para exportação.');
    }
    const rows = Array.isArray(data) ? (data as ExportacaoVendaRow[]) : [];
    return rows.map(mapExportVendaRow);
  }

  async importarCatalogoLote(payload: ImportarCatalogoRepositoryPayload): Promise<LoteImportacao> {
    await this.ensureAuthenticated();
    const { data, error } = await this.client.rpc('importar_catalogo_lote', {
      p_nome_arquivo: payload.nomeArquivo,
      p_versao_modelo: payload.versaoModelo,
      p_metadados_arquivo: payload.metadadosArquivo,
      p_categorias: payload.categorias,
      p_produtos: payload.produtos,
    });
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível concluir a importação do catálogo.');
    }
    const row = Array.isArray(data)
      ? (data[0] as LoteImportacaoRow | undefined)
      : (data as LoteImportacaoRow | null);
    if (!row) {
      throw new AppError('UNKNOWN_ERROR', 'Resposta inválida ao confirmar lote de catálogo.');
    }
    return mapLote(row);
  }

  async importarVendasHistoricasLote(
    payload: ImportarVendasHistoricasRepositoryPayload,
  ): Promise<LoteImportacao> {
    await this.ensureAuthenticated();
    const { data, error } = await this.client.rpc('importar_vendas_historicas_lote', {
      p_nome_arquivo: payload.nomeArquivo,
      p_versao_modelo: payload.versaoModelo,
      p_metadados_arquivo: payload.metadadosArquivo,
      p_periodo_inicio: payload.periodoInicio,
      p_periodo_fim: payload.periodoFim,
      p_historico_completo: payload.historicoCompleto,
      p_linhas: payload.linhas,
    });
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível concluir a importação das vendas.');
    }
    const row = Array.isArray(data)
      ? (data[0] as LoteImportacaoRow | undefined)
      : (data as LoteImportacaoRow | null);
    if (!row) {
      throw new AppError('UNKNOWN_ERROR', 'Resposta inválida ao confirmar lote de vendas.');
    }
    return mapLote(row);
  }

  async importarPosicaoEstoqueLote(
    payload: ImportarPosicaoEstoqueRepositoryPayload,
  ): Promise<LoteImportacao> {
    await this.ensureAuthenticated();
    const { data, error } = await this.client.rpc('importar_posicao_estoque_lote', {
      p_nome_arquivo: payload.nomeArquivo,
      p_versao_modelo: payload.versaoModelo,
      p_metadados_arquivo: payload.metadadosArquivo,
      p_posicoes: payload.posicoes,
    });
    if (error) {
      throw mapPostgrestError(
        error,
        'Não foi possível concluir a importação da posição de estoque.',
      );
    }
    const row = Array.isArray(data)
      ? (data[0] as LoteImportacaoRow | undefined)
      : (data as LoteImportacaoRow | null);
    if (!row) {
      throw new AppError('UNKNOWN_ERROR', 'Resposta inválida ao confirmar lote de estoque.');
    }
    return mapLote(row);
  }
}
