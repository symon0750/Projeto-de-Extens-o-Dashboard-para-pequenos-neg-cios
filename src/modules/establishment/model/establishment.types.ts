import { z } from 'zod';
import { obterDataAtualFortalezaISO } from '@/shared/utils/date';

export type DiaSemanaCodigo = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DiaSemanaMeta {
  codigo: DiaSemanaCodigo;
  nomeCurto: string;
  nomeCompleto: string;
}

export const DIAS_SEMANA: readonly DiaSemanaMeta[] = [
  { codigo: 0, nomeCurto: 'Dom', nomeCompleto: 'Domingo' },
  { codigo: 1, nomeCurto: 'Seg', nomeCompleto: 'Segunda-feira' },
  { codigo: 2, nomeCurto: 'Ter', nomeCompleto: 'Terça-feira' },
  { codigo: 3, nomeCurto: 'Qua', nomeCompleto: 'Quarta-feira' },
  { codigo: 4, nomeCurto: 'Qui', nomeCompleto: 'Quinta-feira' },
  { codigo: 5, nomeCurto: 'Sex', nomeCompleto: 'Sexta-feira' },
  { codigo: 6, nomeCurto: 'Sáb', nomeCompleto: 'Sábado' },
] as const;

export interface Estabelecimento {
  id: string;
  ownerUserId: string;
  nome: string;
  moeda: 'BRL';
  fusoHorario: 'America/Fortaleza';
  coberturaVendasManuaisDesde: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface DiaFuncionamento {
  id: string;
  estabelecimentoId: string;
  diaSemana: DiaSemanaCodigo;
  ativo: boolean;
  vigenteDesde: string;
  vigenteAte: string | null;
  criadoEm: string;
}

export interface VigenciaFuncionamentoResumo {
  vigenteDesde: string;
  vigenteAte: string | null;
  diasAtivos: DiaSemanaCodigo[];
  atual: boolean;
}

export interface EstabelecimentoContexto {
  estabelecimento: Estabelecimento;
  vigenciaAtual: VigenciaFuncionamentoResumo | null;
  historicoVigencias: VigenciaFuncionamentoResumo[];
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const coberturaManualSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || isoDateRegex.test(val), {
    message: 'Informe uma data válida no formato AAAA-MM-DD.',
  })
  .refine(
    (val) => {
      if (val === '') return true;
      return val <= obterDataAtualFortalezaISO();
    },
    {
      message: 'A data de início da cobertura manual não pode estar no futuro.',
    },
  );

export const nomeEstabelecimentoSchema = z
  .string()
  .trim()
  .min(2, 'O nome do estabelecimento deve ter pelo menos 2 caracteres.')
  .max(120, 'O nome do estabelecimento deve ter no máximo 120 caracteres.');

export const onboardingEstabelecimentoSchema = z.object({
  nome: nomeEstabelecimentoSchema,
  coberturaVendasManuaisDesde: coberturaManualSchema,
  diasAtivos: z.array(z.number().int().min(0).max(6)),
  vigenteDesde: z
    .string()
    .trim()
    .refine((val) => val === '' || isoDateRegex.test(val), {
      message: 'Informe uma data de vigência válida.',
    }),
});

export const atualizarEstabelecimentoSchema = z.object({
  nome: nomeEstabelecimentoSchema,
});

export const configurarFuncionamentoSchema = z.object({
  diasAtivos: z.array(z.number().int().min(0).max(6)),
  vigenteDesde: z
    .string()
    .trim()
    .regex(isoDateRegex, 'Informe a data a partir da qual esta programação será válida.'),
  atualizarCobertura: z.boolean(),
  coberturaVendasManuaisDesde: coberturaManualSchema,
});

export type OnboardingEstabelecimentoInput = z.infer<typeof onboardingEstabelecimentoSchema>;
export type AtualizarEstabelecimentoInput = z.infer<typeof atualizarEstabelecimentoSchema>;
export type ConfigurarFuncionamentoInput = z.infer<typeof configurarFuncionamentoSchema>;

export function agruparVigenciasFuncionamento(
  registros: DiaFuncionamento[],
): VigenciaFuncionamentoResumo[] {
  const mapa = new Map<string, VigenciaFuncionamentoResumo>();

  for (const reg of registros) {
    const chave = `${reg.vigenteDesde}|${reg.vigenteAte ?? 'ATUAL'}`;
    let grupo = mapa.get(chave);
    if (!grupo) {
      grupo = {
        vigenteDesde: reg.vigenteDesde,
        vigenteAte: reg.vigenteAte,
        diasAtivos: [],
        atual: reg.vigenteAte === null,
      };
      mapa.set(chave, grupo);
    }
    if (reg.ativo) {
      grupo.diasAtivos.push(reg.diaSemana);
    }
  }

  return Array.from(mapa.values())
    .map((grupo) => ({
      ...grupo,
      diasAtivos: [...grupo.diasAtivos].sort((a, b) => a - b),
    }))
    .sort((a, b) => b.vigenteDesde.localeCompare(a.vigenteDesde));
}
