import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type {
  DiaFuncionamento,
  DiaSemanaCodigo,
  Estabelecimento,
} from '@/modules/establishment/model/establishment.types';
import type {
  IEstablishmentRepository,
  OnboardingPayload,
  SalvarFuncionamentoPayload,
} from '@/modules/establishment/service/establishment.repository';
import { AppError } from '@/shared/types/errors';

interface EstabelecimentoRow {
  id: string;
  owner_user_id: string;
  nome: string;
  moeda: 'BRL';
  fuso_horario: 'America/Fortaleza';
  cobertura_vendas_manuais_desde: string | null;
  criado_em: string;
  atualizado_em: string;
}

interface DiaFuncionamentoRow {
  id: string;
  estabelecimento_id: string;
  dia_semana: number;
  ativo: boolean;
  vigente_desde: string;
  vigente_ate: string | null;
  criado_em: string;
}

function mapEstabelecimento(row: EstabelecimentoRow): Estabelecimento {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    nome: row.nome,
    moeda: row.moeda,
    fusoHorario: row.fuso_horario,
    coberturaVendasManuaisDesde: row.cobertura_vendas_manuais_desde,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

function mapDiaFuncionamento(row: DiaFuncionamentoRow): DiaFuncionamento {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    diaSemana: row.dia_semana as DiaSemanaCodigo,
    ativo: row.ativo,
    vigenteDesde: row.vigente_desde,
    vigenteAte: row.vigente_ate,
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
    return new AppError('SCHEDULE_CONFLICT', error.message || fallbackMessage, error);
  }
  if (error.code === 'P0002') {
    return new AppError('ESTABLISHMENT_NOT_FOUND', 'Estabelecimento não encontrado.', error);
  }
  return new AppError('UNKNOWN_ERROR', error.message || fallbackMessage, error);
}

export class SupabaseEstablishmentRepository implements IEstablishmentRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async getAuthenticatedUserId(): Promise<string> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
    return data.user.id;
  }

  async getEstabelecimentoDoUsuario(): Promise<Estabelecimento | null> {
    const userId = await this.getAuthenticatedUserId();

    const { data, error } = await this.client
      .from('estabelecimento')
      .select('*')
      .eq('owner_user_id', userId)
      .maybeSingle<EstabelecimentoRow>();

    if (error) {
      throw mapPostgrestError(error, 'Falha ao consultar o estabelecimento.');
    }

    return data ? mapEstabelecimento(data) : null;
  }

  async getDiasFuncionamentoDoUsuario(): Promise<DiaFuncionamento[]> {
    const { data, error } = await this.client
      .from('dia_funcionamento')
      .select('*')
      .order('vigente_desde', { ascending: false })
      .order('dia_semana', { ascending: true })
      .returns<DiaFuncionamentoRow[]>();

    if (error) {
      throw mapPostgrestError(error, 'Falha ao consultar os dias de funcionamento.');
    }

    return (data ?? []).map(mapDiaFuncionamento);
  }

  async onboardingEstabelecimento(payload: OnboardingPayload): Promise<Estabelecimento> {
    await this.getAuthenticatedUserId();

    const { data, error } = await this.client
      .rpc('onboarding_estabelecimento', {
        p_nome: payload.nome,
        p_cobertura_vendas_manuais_desde: payload.coberturaVendasManuaisDesde,
        p_dias_ativos: payload.diasAtivos,
        p_vigente_desde: payload.vigenteDesde,
      })
      .single<EstabelecimentoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível concluir o cadastro do estabelecimento.')
        : new AppError('UNKNOWN_ERROR', 'Não foi possível concluir o cadastro do estabelecimento.');
    }

    return mapEstabelecimento(data);
  }

  async atualizarDadosBasicos(nome: string): Promise<Estabelecimento> {
    const userId = await this.getAuthenticatedUserId();

    const { data, error } = await this.client
      .from('estabelecimento')
      .update({ nome })
      .eq('owner_user_id', userId)
      .select('*')
      .single<EstabelecimentoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível atualizar os dados do estabelecimento.')
        : new AppError('ESTABLISHMENT_NOT_FOUND', 'Estabelecimento não encontrado.');
    }

    return mapEstabelecimento(data);
  }

  async atualizarCoberturaManual(
    coberturaVendasManuaisDesde: string | null,
  ): Promise<Estabelecimento> {
    const userId = await this.getAuthenticatedUserId();

    const { data, error } = await this.client
      .from('estabelecimento')
      .update({ cobertura_vendas_manuais_desde: coberturaVendasManuaisDesde })
      .eq('owner_user_id', userId)
      .select('*')
      .single<EstabelecimentoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível atualizar a data de cobertura manual.')
        : new AppError('ESTABLISHMENT_NOT_FOUND', 'Estabelecimento não encontrado.');
    }

    return mapEstabelecimento(data);
  }

  async salvarConfiguracaoFuncionamento(
    payload: SalvarFuncionamentoPayload,
  ): Promise<DiaFuncionamento[]> {
    await this.getAuthenticatedUserId();

    const { data, error } = await this.client.rpc('salvar_configuracao_funcionamento', {
      p_dias_ativos: payload.diasAtivos,
      p_vigente_desde: payload.vigenteDesde,
      p_atualizar_cobertura: payload.atualizarCobertura,
      p_cobertura_vendas_manuais_desde: payload.coberturaVendasManuaisDesde,
    });

    if (error) {
      throw mapPostgrestError(
        error,
        'Não foi possível salvar a programação de dias de funcionamento.',
      );
    }

    const rows = Array.isArray(data) ? (data as DiaFuncionamentoRow[]) : [];
    return rows.map(mapDiaFuncionamento);
  }
}
