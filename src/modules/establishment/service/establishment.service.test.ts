import { describe, expect, it, vi } from 'vitest';
import {
  agruparVigenciasFuncionamento,
  type DiaFuncionamento,
  type Estabelecimento,
} from '@/modules/establishment/model/establishment.types';
import type { IEstablishmentRepository } from '@/modules/establishment/service/establishment.repository';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';

const ESTABELECIMENTO_BASE: Estabelecimento = {
  id: 'est-1',
  ownerUserId: 'user-1',
  nome: 'Armazém Central',
  moeda: 'BRL',
  fusoHorario: 'America/Fortaleza',
  coberturaVendasManuaisDesde: null,
  criadoEm: '2026-01-01T10:00:00Z',
  atualizadoEm: '2026-01-01T10:00:00Z',
};

function createMockRepo(
  overrides: Partial<IEstablishmentRepository> = {},
): IEstablishmentRepository {
  return {
    getEstabelecimentoDoUsuario: vi.fn().mockResolvedValue(ESTABELECIMENTO_BASE),
    getDiasFuncionamentoDoUsuario: vi.fn().mockResolvedValue([]),
    onboardingEstabelecimento: vi.fn().mockResolvedValue(ESTABELECIMENTO_BASE),
    atualizarDadosBasicos: vi.fn().mockResolvedValue(ESTABELECIMENTO_BASE),
    atualizarCoberturaManual: vi.fn().mockResolvedValue(ESTABELECIMENTO_BASE),
    salvarConfiguracaoFuncionamento: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

describe('EstablishmentService & Model', () => {
  it('agrupa histórico de vigências mantendo períodos encerrados e atual separados', () => {
    const rows: DiaFuncionamento[] = [
      {
        id: '1',
        estabelecimentoId: 'est-1',
        diaSemana: 1,
        ativo: true,
        vigenteDesde: '2025-01-01',
        vigenteAte: '2025-05-31',
        criadoEm: '2025-01-01T00:00:00Z',
      },
      {
        id: '2',
        estabelecimentoId: 'est-1',
        diaSemana: 0,
        ativo: false,
        vigenteDesde: '2025-01-01',
        vigenteAte: '2025-05-31',
        criadoEm: '2025-01-01T00:00:00Z',
      },
      {
        id: '3',
        estabelecimentoId: 'est-1',
        diaSemana: 1,
        ativo: true,
        vigenteDesde: '2025-06-01',
        vigenteAte: null,
        criadoEm: '2025-06-01T00:00:00Z',
      },
      {
        id: '4',
        estabelecimentoId: 'est-1',
        diaSemana: 6,
        ativo: true,
        vigenteDesde: '2025-06-01',
        vigenteAte: null,
        criadoEm: '2025-06-01T00:00:00Z',
      },
    ];

    const vigencias = agruparVigenciasFuncionamento(rows);
    expect(vigencias).toHaveLength(2);
    expect(vigencias[0]).toEqual({
      vigenteDesde: '2025-06-01',
      vigenteAte: null,
      diasAtivos: [1, 6],
      atual: true,
    });
    expect(vigencias[1]).toEqual({
      vigenteDesde: '2025-01-01',
      vigenteAte: '2025-05-31',
      diasAtivos: [1],
      atual: false,
    });
  });

  it('rejeita data de cobertura manual no futuro', async () => {
    const repo = createMockRepo();
    const service = new EstablishmentService(repo);

    await expect(service.atualizarCoberturaManual('2099-12-31')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(repo.atualizarCoberturaManual).not.toHaveBeenCalled();
  });

  it('normaliza e deduplica dias selecionados no onboarding', async () => {
    const repo = createMockRepo();
    const service = new EstablishmentService(repo);

    await service.concluirOnboarding({
      nome: '  Quitanda do Bairro  ',
      diasAtivos: [5, 1, 5, 3],
      vigenteDesde: '2026-01-10',
      coberturaVendasManuaisDesde: '',
    });

    expect(repo.onboardingEstabelecimento).toHaveBeenCalledWith({
      nome: 'Quitanda do Bairro',
      diasAtivos: [1, 3, 5],
      vigenteDesde: '2026-01-10',
      coberturaVendasManuaisDesde: null,
    });
  });
});
