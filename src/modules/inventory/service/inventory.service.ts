import {
  calcularDeltaMovimentacao,
  type DisponibilidadeEstoqueResultado,
  type FiltroMovimentacoesEstoque,
  type FiltroSaldosEstoque,
  type MovimentacaoEstoque,
  type RegistrarMovimentacaoManualInput,
  type SaldoProdutoEstoque,
  TIPOS_MOVIMENTACAO_MANUAIS,
} from '@/modules/inventory/model/inventory.types';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import { validarQuantidadePorUnidade } from '@/modules/products/model/product.types';
import { AppError } from '@/shared/types/errors';
import { normalizarEspacos } from '@/shared/utils/format';

export interface ResumoSituacaoEstoque {
  totalAtivos: number;
  normais: number;
  estoqueBaixo: number;
  semEstoque: number;
  inativos: number;
  saldoSincronizado: boolean;
}

export class InventoryService {
  constructor(private readonly inventoryRepository: IInventoryRepository) {}

  async listarSaldos(filtro: FiltroSaldosEstoque = {}): Promise<SaldoProdutoEstoque[]> {
    const saldos = await this.inventoryRepository.listarSaldos();
    const busca = normalizarEspacos(filtro.busca ?? '').toLowerCase();
    const situacao = filtro.situacao ?? 'TODAS';
    const categoriaId = filtro.categoriaId ?? 'TODAS';
    const incluirInativos = filtro.incluirInativos ?? true;

    return saldos.filter((item) => {
      if (!incluirInativos && !item.ativo) return false;
      if (situacao !== 'TODAS' && item.situacaoEstoque !== situacao) return false;

      if (categoriaId === 'SEM_CATEGORIA' && item.categoriaId !== null) return false;
      if (
        categoriaId !== 'TODAS' &&
        categoriaId !== 'SEM_CATEGORIA' &&
        item.categoriaId !== categoriaId
      ) {
        return false;
      }

      if (busca) {
        const matchNome = item.nome.toLowerCase().includes(busca);
        const matchCodigo = item.codigoReferencia.toLowerCase().includes(busca);
        const matchCat = (item.categoriaNome ?? '').toLowerCase().includes(busca);
        if (!matchNome && !matchCodigo && !matchCat) return false;
      }

      return true;
    });
  }

  async obterResumoSituacao(): Promise<ResumoSituacaoEstoque> {
    const saldos = await this.inventoryRepository.listarSaldos();
    let totalAtivos = 0;
    let normais = 0;
    let estoqueBaixo = 0;
    let semEstoque = 0;
    let inativos = 0;
    let saldoSincronizado = true;

    for (const item of saldos) {
      if (Math.abs(item.estoqueAtual - item.somaMovimentacoes) > 1e-6) {
        saldoSincronizado = false;
      }
      if (!item.ativo) {
        inativos += 1;
        continue;
      }
      totalAtivos += 1;
      if (item.situacaoEstoque === 'SEM_ESTOQUE') {
        semEstoque += 1;
      } else if (item.situacaoEstoque === 'ESTOQUE_BAIXO') {
        estoqueBaixo += 1;
      } else {
        normais += 1;
      }
    }

    return {
      totalAtivos,
      normais,
      estoqueBaixo,
      semEstoque,
      inativos,
      saldoSincronizado,
    };
  }

  async listarMovimentacoes(
    filtro: FiltroMovimentacoesEstoque = {},
  ): Promise<MovimentacaoEstoque[]> {
    if (filtro.dataInicio && filtro.dataFim && filtro.dataInicio > filtro.dataFim) {
      throw new AppError(
        'VALIDATION_ERROR',
        'A data inicial do filtro não pode ser posterior à data final.',
      );
    }

    const movimentacoes = await this.inventoryRepository.listarMovimentacoes({
      produtoId: filtro.produtoId && filtro.produtoId !== 'TODOS' ? filtro.produtoId : undefined,
      tipo: filtro.tipo && filtro.tipo !== 'TODOS' ? filtro.tipo : undefined,
      dataInicioISO: filtro.dataInicio || undefined,
      dataFimISO: filtro.dataFim || undefined,
    });

    const busca = normalizarEspacos(filtro.busca ?? '').toLowerCase();
    if (!busca) {
      return movimentacoes;
    }

    return movimentacoes.filter(
      (m) =>
        m.produtoNome.toLowerCase().includes(busca) ||
        m.produtoCodigoReferencia.toLowerCase().includes(busca) ||
        (m.observacao ?? '').toLowerCase().includes(busca),
    );
  }

  async registrarMovimentacaoManual(
    input: RegistrarMovimentacaoManualInput,
  ): Promise<MovimentacaoEstoque> {
    if (!TIPOS_MOVIMENTACAO_MANUAIS.includes(input.tipo)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Operações manuais aceitam apenas entrada (ENTRY), ajuste (ADJUSTMENT) ou perda (LOSS).',
      );
    }

    const saldos = await this.inventoryRepository.listarSaldos();
    const produto = saldos.find((p) => p.produtoId === input.produtoId);
    if (!produto) {
      throw new AppError('NOT_FOUND', 'Produto não encontrado no estabelecimento autenticado.');
    }

    if (!produto.ativo) {
      throw new AppError(
        'INACTIVE_PRODUCT',
        'Produto inativo não pode receber movimentações manuais sem ser reativado.',
      );
    }

    const erroQtd = validarQuantidadePorUnidade(input.quantidade, produto.unidadeMedida, false);
    if (erroQtd) {
      throw new AppError('VALIDATION_ERROR', erroQtd);
    }

    const delta = calcularDeltaMovimentacao(
      input.tipo,
      input.quantidade,
      input.sentidoAjuste ?? 'POSITIVO',
    );

    const saldoResultante = Math.round((produto.estoqueAtual + delta) * 1000) / 1000;
    if (saldoResultante < 0) {
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `Saldo insuficiente (${produto.estoqueAtual} ${produto.unidadeMedida} disponível) para a variação solicitada.`,
      );
    }

    const dataHoraISO = input.dataHoraISO?.trim() || new Date().toISOString();
    const parsedTime = new Date(dataHoraISO);
    if (Number.isNaN(parsedTime.getTime())) {
      throw new AppError('VALIDATION_ERROR', 'Informe uma data e hora válidas.');
    }
    if (parsedTime.getTime() > Date.now() + 15 * 60 * 1000) {
      throw new AppError(
        'VALIDATION_ERROR',
        'A data e hora da movimentação não podem estar no futuro.',
      );
    }

    return this.inventoryRepository.registrarMovimentacaoManual({
      produtoId: produto.produtoId,
      tipo: input.tipo,
      quantidadeDelta: delta,
      dataHoraISO: parsedTime.toISOString(),
      observacao: input.observacao?.trim() || null,
    });
  }

  /**
   * Contrato disponibilizado ao MOD-003 para pré-validação de disponibilidade
   * antes da confirmação atômica da venda no PostgreSQL.
   */
  async verificarDisponibilidadeParaVenda(
    produtoId: string,
    quantidadeSolicitada: number,
  ): Promise<DisponibilidadeEstoqueResultado> {
    if (!produtoId.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Identificador do produto é obrigatório.');
    }
    return this.inventoryRepository.verificarDisponibilidadeParaVenda(
      produtoId,
      quantidadeSolicitada,
    );
  }
}
