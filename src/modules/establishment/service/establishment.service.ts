import {
  agruparVigenciasFuncionamento,
  type AtualizarEstabelecimentoInput,
  atualizarEstabelecimentoSchema,
  type ConfigurarFuncionamentoInput,
  configurarFuncionamentoSchema,
  type DiaSemanaCodigo,
  type Estabelecimento,
  type EstabelecimentoContexto,
  type OnboardingEstabelecimentoInput,
  onboardingEstabelecimentoSchema,
} from '@/modules/establishment/model/establishment.types';
import type { IEstablishmentRepository } from '@/modules/establishment/service/establishment.repository';
import { AppError } from '@/shared/types/errors';
import { obterDataAtualFortalezaISO } from '@/shared/utils/date';

export class EstablishmentService {
  constructor(private readonly establishmentRepository: IEstablishmentRepository) {}

  /**
   * Contrato central para obtenção do estabelecimento do usuário autenticado.
   * Nunca aceita identificador arbitrário vindo da View.
   */
  async obterEstabelecimentoAutenticado(): Promise<Estabelecimento | null> {
    return this.establishmentRepository.getEstabelecimentoDoUsuario();
  }

  async obterContextoCompleto(): Promise<EstabelecimentoContexto | null> {
    const estabelecimento = await this.establishmentRepository.getEstabelecimentoDoUsuario();
    if (!estabelecimento) {
      return null;
    }

    const dias = await this.establishmentRepository.getDiasFuncionamentoDoUsuario();
    const historicoVigencias = agruparVigenciasFuncionamento(dias);
    const vigenciaAtual = historicoVigencias.find((v) => v.atual) ?? null;

    return {
      estabelecimento,
      vigenciaAtual,
      historicoVigencias,
    };
  }

  /**
   * Garante o estabelecimento no onboarding de forma idempotente e retomável.
   */
  async concluirOnboarding(input: OnboardingEstabelecimentoInput): Promise<Estabelecimento> {
    const parsed = onboardingEstabelecimentoSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dados inválidos para o estabelecimento.',
      );
    }

    const cobertura = parsed.data.coberturaVendasManuaisDesde?.trim() || null;
    const diasAtivos = Array.from(new Set(parsed.data.diasAtivos)).sort(
      (a, b) => a - b,
    ) as DiaSemanaCodigo[];
    const vigenteDesde = parsed.data.vigenteDesde?.trim() || obterDataAtualFortalezaISO();

    return this.establishmentRepository.onboardingEstabelecimento({
      nome: parsed.data.nome.trim(),
      coberturaVendasManuaisDesde: cobertura,
      diasAtivos,
      vigenteDesde,
    });
  }

  async atualizarDadosBasicos(input: AtualizarEstabelecimentoInput): Promise<Estabelecimento> {
    const parsed = atualizarEstabelecimentoSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dados inválidos para atualização.',
      );
    }

    return this.establishmentRepository.atualizarDadosBasicos(parsed.data.nome.trim());
  }

  async configurarFuncionamento(
    input: ConfigurarFuncionamentoInput,
  ): Promise<EstabelecimentoContexto> {
    const parsed = configurarFuncionamentoSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Configuração de funcionamento inválida.',
      );
    }

    const diasUnicos = Array.from(new Set(parsed.data.diasAtivos)).sort(
      (a, b) => a - b,
    ) as DiaSemanaCodigo[];

    const cobertura = parsed.data.coberturaVendasManuaisDesde?.trim() || null;

    await this.establishmentRepository.salvarConfiguracaoFuncionamento({
      diasAtivos: diasUnicos,
      vigenteDesde: parsed.data.vigenteDesde,
      atualizarCobertura: parsed.data.atualizarCobertura,
      coberturaVendasManuaisDesde: cobertura,
    });

    const contextoAtualizado = await this.obterContextoCompleto();
    if (!contextoAtualizado) {
      throw new AppError(
        'ESTABLISHMENT_NOT_FOUND',
        'Estabelecimento não encontrado após atualização.',
      );
    }

    return contextoAtualizado;
  }

  async atualizarCoberturaManual(coberturaISO: string | null): Promise<Estabelecimento> {
    const valorNormalizado = coberturaISO?.trim() || null;
    if (valorNormalizado !== null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(valorNormalizado)) {
        throw new AppError('VALIDATION_ERROR', 'Informe uma data válida no formato AAAA-MM-DD.');
      }
      if (valorNormalizado > obterDataAtualFortalezaISO()) {
        throw new AppError(
          'VALIDATION_ERROR',
          'A data de início da cobertura manual não pode estar no futuro.',
        );
      }
    }

    return this.establishmentRepository.atualizarCoberturaManual(valorNormalizado);
  }
}
