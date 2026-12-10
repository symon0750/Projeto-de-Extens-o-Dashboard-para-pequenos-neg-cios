import { beforeEach, describe, expect, it } from 'vitest';
import {
  classificarSituacaoEstoque,
  type DisponibilidadeEstoqueResultado,
  type MovimentacaoEstoque,
  type SaldoProdutoEstoque,
  type TipoMovimentacao,
} from '@/modules/inventory/model/inventory.types';
import type {
  IInventoryRepository,
  ListarMovimentacoesRepositoryFilter,
  RegistrarMovimentacaoManualRepositoryPayload,
} from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import { isAppError } from '@/shared/types/errors';

class MemoryInventoryRepository implements IInventoryRepository {
  public saldos: SaldoProdutoEstoque[] = [];
  public movimentos: MovimentacaoEstoque[] = [];

  async listarSaldos(): Promise<SaldoProdutoEstoque[]> {
    return this.saldos.map((s) => ({
      ...s,
      situacaoEstoque: classificarSituacaoEstoque(s.ativo, s.estoqueAtual, s.estoqueMinimo),
    }));
  }

  async listarMovimentacoes(
    filtro: ListarMovimentacoesRepositoryFilter = {},
  ): Promise<MovimentacaoEstoque[]> {
    return this.movimentos.filter((m) => {
      if (filtro.produtoId && m.produtoId !== filtro.produtoId) return false;
      if (filtro.tipo && m.tipo !== filtro.tipo) return false;
      if (filtro.dataInicioISO && m.dataHora.slice(0, 10) < filtro.dataInicioISO) return false;
      if (filtro.dataFimISO && m.dataHora.slice(0, 10) > filtro.dataFimISO) return false;
      return true;
    });
  }

  async registrarMovimentacaoManual(
    payload: RegistrarMovimentacaoManualRepositoryPayload,
  ): Promise<MovimentacaoEstoque> {
    const prod = this.saldos.find((s) => s.produtoId === payload.produtoId);
    if (!prod) throw new Error('Produto não encontrado');

    prod.estoqueAtual = Math.round((prod.estoqueAtual + payload.quantidadeDelta) * 1000) / 1000;
    prod.somaMovimentacoes =
      Math.round((prod.somaMovimentacoes + payload.quantidadeDelta) * 1000) / 1000;
    prod.totalMovimentacoes += 1;
    prod.ultimaMovimentacaoEm = payload.dataHoraISO;

    const mov: MovimentacaoEstoque = {
      id: `mov-${this.movimentos.length + 1}`,
      estabelecimentoId: prod.estabelecimentoId,
      produtoId: prod.produtoId,
      produtoNome: prod.nome,
      produtoCodigoReferencia: prod.codigoReferencia,
      produtoUnidadeMedida: prod.unidadeMedida,
      produtoAtivo: prod.ativo,
      vendaId: null,
      loteImportacaoId: null,
      tipo: payload.tipo,
      quantidadeDelta: payload.quantidadeDelta,
      dataHora: payload.dataHoraISO,
      origem: 'MANUAL',
      observacao: payload.observacao,
      criadoEm: payload.dataHoraISO,
    };
    this.movimentos.unshift(mov);
    return mov;
  }

  async verificarDisponibilidadeParaVenda(
    produtoId: string,
    quantidadeSolicitada: number,
  ): Promise<DisponibilidadeEstoqueResultado> {
    const prod = this.saldos.find((s) => s.produtoId === produtoId);
    if (!prod) {
      return {
        disponivel: false,
        produtoId,
        ativo: false,
        unidadeMedida: 'un',
        estoqueAtual: 0,
        motivo: 'Produto não encontrado.',
      };
    }
    if (!prod.ativo) {
      return {
        disponivel: false,
        produtoId,
        ativo: false,
        unidadeMedida: prod.unidadeMedida,
        estoqueAtual: prod.estoqueAtual,
        motivo: 'Produto inativo.',
      };
    }
    return {
      disponivel: prod.estoqueAtual >= quantidadeSolicitada,
      produtoId,
      ativo: prod.ativo,
      unidadeMedida: prod.unidadeMedida,
      estoqueAtual: prod.estoqueAtual,
      motivo: prod.estoqueAtual >= quantidadeSolicitada ? undefined : 'Saldo insuficiente.',
    };
  }
}

describe('InventoryService (MOD-002)', () => {
  let repo: MemoryInventoryRepository;
  let service: InventoryService;

  beforeEach(() => {
    repo = new MemoryInventoryRepository();
    repo.saldos = [
      {
        produtoId: 'prod-un',
        estabelecimentoId: 'est-1',
        categoriaId: null,
        categoriaNome: null,
        codigoReferencia: 'PRD-0001',
        nome: 'Água 500ml',
        unidadeMedida: 'un',
        precoVendaAtual: 3,
        custoUnitarioAtual: 1.2,
        estoqueAtual: 5,
        estoqueMinimo: 10,
        ativo: true,
        situacaoEstoque: 'ESTOQUE_BAIXO',
        totalMovimentacoes: 1,
        somaMovimentacoes: 5,
        ultimaMovimentacaoEm: '2026-11-01T10:00:00Z',
      },
      {
        produtoId: 'prod-inativo',
        estabelecimentoId: 'est-1',
        categoriaId: null,
        categoriaNome: null,
        codigoReferencia: 'PRD-0002',
        nome: 'Item Inativo',
        unidadeMedida: 'un',
        precoVendaAtual: 10,
        custoUnitarioAtual: null,
        estoqueAtual: 0,
        estoqueMinimo: 2,
        ativo: false,
        situacaoEstoque: 'INATIVO',
        totalMovimentacoes: 0,
        somaMovimentacoes: 0,
        ultimaMovimentacaoEm: null,
      },
    ];
    service = new InventoryService(repo);
  });

  it('rejeita tipos SALE_OUT, SALE_RETURN e OPENING como operação manual e bloqueia produto inativo', async () => {
    await expect(
      service.registrarMovimentacaoManual({
        produtoId: 'prod-un',
        tipo: 'SALE_OUT' as unknown as 'ENTRY',
        quantidade: 1,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      service.registrarMovimentacaoManual({
        produtoId: 'prod-inativo',
        tipo: 'ENTRY',
        quantidade: 5,
      }),
    ).rejects.toMatchObject({ code: 'INACTIVE_PRODUCT' });
  });

  it('impede saldo negativo, valida quantidade inteira para un e atualiza saldo ao registrar ENTRY/LOSS/ADJUSTMENT', async () => {
    let erroInsuf: unknown;
    try {
      await service.registrarMovimentacaoManual({
        produtoId: 'prod-un',
        tipo: 'LOSS',
        quantidade: 8,
      });
    } catch (e) {
      erroInsuf = e;
    }
    expect(isAppError(erroInsuf) && erroInsuf.code).toBe('INSUFFICIENT_STOCK');

    await expect(
      service.registrarMovimentacaoManual({
        produtoId: 'prod-un',
        tipo: 'ENTRY',
        quantidade: 1.5,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await service.registrarMovimentacaoManual({
      produtoId: 'prod-un',
      tipo: 'ENTRY',
      quantidade: 10,
      observacao: 'Reposição fornecedor',
    });

    const resumo = await service.obterResumoSituacao();
    expect(resumo.totalAtivos).toBe(1);
    expect(resumo.normais).toBe(1);
    expect(resumo.estoqueBaixo).toBe(0);
    expect(resumo.semEstoque).toBe(0);
    expect(resumo.inativos).toBe(1);
    expect(resumo.saldoSincronizado).toBe(true);
  });

  it('valida intervalo de datas no histórico e expõe verificação de disponibilidade para MOD-003', async () => {
    await expect(
      service.listarMovimentacoes({
        dataInicio: '2026-11-10',
        dataFim: '2026-11-01',
        tipo: 'TODOS' as TipoMovimentacao | 'TODOS',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const disp = await service.verificarDisponibilidadeParaVenda('prod-un', 3);
    expect(disp.disponivel).toBe(true);
    expect(disp.estoqueAtual).toBe(5);
  });
});
