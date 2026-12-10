import type {
  DiaFuncionamento,
  DiaSemanaCodigo,
  Estabelecimento,
} from '@/modules/establishment/model/establishment.types';

export interface OnboardingPayload {
  nome: string;
  coberturaVendasManuaisDesde: string | null;
  diasAtivos: DiaSemanaCodigo[] | null;
  vigenteDesde: string | null;
}

export interface SalvarFuncionamentoPayload {
  diasAtivos: DiaSemanaCodigo[];
  vigenteDesde: string;
  atualizarCobertura: boolean;
  coberturaVendasManuaisDesde: string | null;
}

export interface IEstablishmentRepository {
  getEstabelecimentoDoUsuario(): Promise<Estabelecimento | null>;
  getDiasFuncionamentoDoUsuario(): Promise<DiaFuncionamento[]>;
  onboardingEstabelecimento(payload: OnboardingPayload): Promise<Estabelecimento>;
  atualizarDadosBasicos(nome: string): Promise<Estabelecimento>;
  atualizarCoberturaManual(coberturaVendasManuaisDesde: string | null): Promise<Estabelecimento>;
  salvarConfiguracaoFuncionamento(payload: SalvarFuncionamentoPayload): Promise<DiaFuncionamento[]>;
}
