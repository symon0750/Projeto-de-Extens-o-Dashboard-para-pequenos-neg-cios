import type {
  DisponibilidadeEstoqueResultado,
  MovimentacaoEstoque,
  SaldoProdutoEstoque,
  TipoMovimentacao,
  TipoMovimentacaoManual,
} from '@/modules/inventory/model/inventory.types';

export interface ListarMovimentacoesRepositoryFilter {
  produtoId?: string;
  tipo?: TipoMovimentacao;
  dataInicioISO?: string;
  dataFimISO?: string;
}

export interface RegistrarMovimentacaoManualRepositoryPayload {
  produtoId: string;
  tipo: TipoMovimentacaoManual;
  quantidadeDelta: number;
  dataHoraISO: string;
  observacao: string | null;
}

export interface IInventoryRepository {
  listarSaldos(): Promise<SaldoProdutoEstoque[]>;
  listarMovimentacoes(filtro?: ListarMovimentacoesRepositoryFilter): Promise<MovimentacaoEstoque[]>;
  registrarMovimentacaoManual(
    payload: RegistrarMovimentacaoManualRepositoryPayload,
  ): Promise<MovimentacaoEstoque>;
  verificarDisponibilidadeParaVenda(
    produtoId: string,
    quantidadeSolicitada: number,
  ): Promise<DisponibilidadeEstoqueResultado>;
}
