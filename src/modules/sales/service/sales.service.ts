import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import {
  type CancelarVendaInput,
  type FiltroVendasHistorico,
  type ItemVendaInput,
  type RegistrarVendaManualInput,
  type ResumoVendasFiltradas,
  type Venda,
  type VendaDetalhada,
  calcularResumoVendasFiltradas,
  converterDecimalParaInteiroEscala,
  gerarChaveIdempotencia,
  validarValoresMonetariosItem,
} from '@/modules/sales/model/sales.types';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { AppError } from '@/shared/types/errors';
import { normalizarEspacos } from '@/shared/utils/format';

export class SalesService {
  constructor(
    private readonly salesRepository: ISalesRepository,
    private readonly inventoryRepository: IInventoryRepository,
  ) {}

  async listarVendas(filtro: FiltroVendasHistorico = {}): Promise<Venda[]> {
    if (filtro.dataInicio && filtro.dataFim && filtro.dataInicio > filtro.dataFim) {
      throw new AppError(
        'VALIDATION_ERROR',
        'A data inicial do filtro não pode ser posterior à data final.',
      );
    }

    const vendas = await this.salesRepository.listarVendas({
      dataInicio: filtro.dataInicio || undefined,
      dataFim: filtro.dataFim || undefined,
      produtoId: filtro.produtoId && filtro.produtoId !== 'TODOS' ? filtro.produtoId : undefined,
      situacao: filtro.situacao && filtro.situacao !== 'TODAS' ? filtro.situacao : undefined,
      origem: filtro.origem && filtro.origem !== 'TODAS' ? filtro.origem : undefined,
    });

    const busca = normalizarEspacos(filtro.busca ?? '').toLowerCase();
    if (!busca) {
      return vendas;
    }

    return vendas.filter(
      (v) =>
        v.id.toLowerCase().includes(busca) ||
        (v.codigoExterno ?? '').toLowerCase().includes(busca) ||
        v.produtosResumo.toLowerCase().includes(busca) ||
        (v.motivoCancelamento ?? '').toLowerCase().includes(busca),
    );
  }

  calcularResumo(vendas: ReadonlyArray<Venda>): ResumoVendasFiltradas {
    return calcularResumoVendasFiltradas(vendas);
  }

  async obterDetalheVenda(vendaId: string): Promise<VendaDetalhada> {
    if (!vendaId.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Identificador da venda é obrigatório.');
    }

    const detalhe = await this.salesRepository.obterDetalheVenda(vendaId);
    if (!detalhe) {
      throw new AppError('NOT_FOUND', 'Venda não encontrada no estabelecimento autenticado.');
    }

    return detalhe;
  }

  /**
   * Registra uma venda manual consolidando eventuais linhas duplicadas do mesmo produto,
   * validando unidades, valores monetários, disponibilidade em estoque via contrato do MOD-002
   * e persistindo venda + itens + baixas SALE_OUT + saldo em uma única transação PostgreSQL.
   */
  async registrarVendaManual(input: RegistrarVendaManualInput): Promise<Venda> {
    if (!input.itens || input.itens.length === 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Inclua pelo menos um produto para registrar a venda.',
      );
    }

    const consolidados = this.consolidarItensPorProduto(input.itens);
    const saldos = await this.inventoryRepository.listarSaldos();
    const saldoPorProduto = new Map(saldos.map((s) => [s.produtoId, s]));

    for (const item of consolidados) {
      const produto = saldoPorProduto.get(item.produtoId);
      if (!produto) {
        throw new AppError('NOT_FOUND', 'Produto selecionado não pertence ao estabelecimento.');
      }

      if (!produto.ativo) {
        throw new AppError(
          'INACTIVE_PRODUCT',
          `O produto "${produto.nome}" está inativo e não pode ser incluído em uma venda.`,
        );
      }

      const erroValores = validarValoresMonetariosItem(
        item.quantidade,
        produto.unidadeMedida,
        item.precoUnitarioPraticado,
        item.descontoTotal,
      );
      if (erroValores) {
        throw new AppError('VALIDATION_ERROR', `${produto.nome}: ${erroValores}`);
      }

      // Pré-validação utilizando o contrato oficial de disponibilidade do MOD-002;
      // a garantia final contra corrida permanece no lock transacional do PostgreSQL.
      const disponibilidade = await this.inventoryRepository.verificarDisponibilidadeParaVenda(
        item.produtoId,
        item.quantidade,
      );

      if (!disponibilidade.disponivel) {
        throw new AppError(
          'INSUFFICIENT_STOCK',
          disponibilidade.motivo ??
            `Saldo insuficiente para "${produto.nome}" (disponível: ${disponibilidade.estoqueAtual} ${disponibilidade.unidadeMedida}).`,
        );
      }
    }

    const idempotencyKey = input.idempotencyKey?.trim() || gerarChaveIdempotencia();

    return this.salesRepository.registrarVendaManual({
      itens: consolidados,
      idempotencyKey,
    });
  }

  /**
   * Cancela integralmente uma venda concluída (MANUAL ou IMPORT), registrando motivo e
   * destino por item em uma única transação no banco.
   */
  async cancelarVenda(input: CancelarVendaInput): Promise<Venda> {
    if (!input.vendaId.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Identificador da venda é obrigatório.');
    }

    const motivo = normalizarEspacos(input.motivo);
    if (motivo.length < 3) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Informe o motivo do cancelamento com pelo menos 3 caracteres.',
      );
    }

    const detalhe = await this.salesRepository.obterDetalheVenda(input.vendaId);
    if (!detalhe) {
      throw new AppError('NOT_FOUND', 'Venda não encontrada no estabelecimento autenticado.');
    }

    if (detalhe.venda.situacao === 'CANCELLED') {
      throw new AppError(
        'SALE_ALREADY_CANCELLED',
        'Esta venda já foi cancelada anteriormente e não pode ser cancelada novamente.',
      );
    }

    const destinosPorItem = new Map<string, CancelarVendaInput['destinos'][number]>();
    for (const dest of input.destinos) {
      if (destinosPorItem.has(dest.itemVendaId)) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Não é permitido informar destinos duplicados para o mesmo item.',
        );
      }
      destinosPorItem.set(dest.itemVendaId, dest);
    }

    if (destinosPorItem.size !== detalhe.itens.length) {
      throw new AppError(
        'VALIDATION_ERROR',
        'O cancelamento é integral: defina o destino de todos os itens da venda.',
      );
    }

    for (const item of detalhe.itens) {
      if (!destinosPorItem.has(item.id)) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Todos os itens da venda devem possuir destino definido no cancelamento.',
        );
      }
    }

    return this.salesRepository.cancelarVenda({
      vendaId: input.vendaId,
      motivo,
      destinos: input.destinos,
    });
  }

  private consolidarItensPorProduto(itens: ReadonlyArray<ItemVendaInput>): ItemVendaInput[] {
    const mapa = new Map<string, ItemVendaInput>();

    for (const item of itens) {
      if (!item.produtoId.trim()) {
        throw new AppError('VALIDATION_ERROR', 'Todos os itens devem informar um produto válido.');
      }

      const existente = mapa.get(item.produtoId);
      if (!existente) {
        mapa.set(item.produtoId, {
          produtoId: item.produtoId,
          quantidade: item.quantidade,
          precoUnitarioPraticado: item.precoUnitarioPraticado,
          descontoTotal: item.descontoTotal,
        });
        continue;
      }

      // Consolida quantidades e descontos em escala inteira exata quando o mesmo produto aparece repetido
      const qtdTotal =
        Number(
          converterDecimalParaInteiroEscala(existente.quantidade, 3) +
            converterDecimalParaInteiroEscala(item.quantidade, 3),
        ) / 1000;
      const descontoSomado =
        Number(
          converterDecimalParaInteiroEscala(existente.descontoTotal, 2) +
            converterDecimalParaInteiroEscala(item.descontoTotal, 2),
        ) / 100;

      mapa.set(item.produtoId, {
        produtoId: item.produtoId,
        quantidade: qtdTotal,
        precoUnitarioPraticado: item.precoUnitarioPraticado,
        descontoTotal: descontoSomado,
      });
    }

    return Array.from(mapa.values());
  }
}
