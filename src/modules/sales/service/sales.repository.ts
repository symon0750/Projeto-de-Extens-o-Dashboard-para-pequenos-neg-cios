import type {
  DestinoCancelamentoItemInput,
  FiltroVendasHistorico,
  ItemVenda,
  ItemVendaInput,
  Venda,
  VendaDetalhada,
} from '@/modules/sales/model/sales.types';

export interface RegistrarVendaManualRepositoryPayload {
  itens: ItemVendaInput[];
  idempotencyKey: string;
}

export interface CancelarVendaRepositoryPayload {
  vendaId: string;
  motivo: string;
  destinos: DestinoCancelamentoItemInput[];
}

export interface ISalesRepository {
  listarVendas(filtro?: FiltroVendasHistorico): Promise<Venda[]>;
  obterDetalheVenda(vendaId: string): Promise<VendaDetalhada | null>;
  listarItensVenda(vendaId: string): Promise<ItemVenda[]>;
  registrarVendaManual(payload: RegistrarVendaManualRepositoryPayload): Promise<Venda>;
  cancelarVenda(payload: CancelarVendaRepositoryPayload): Promise<Venda>;
}
