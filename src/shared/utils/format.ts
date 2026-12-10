import { LOCALE_MVP, MOEDA_MVP } from '@/shared/utils/date';

const currencyFormatter = new Intl.NumberFormat(LOCALE_MVP, {
  style: 'currency',
  currency: MOEDA_MVP,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat(LOCALE_MVP, {
  maximumFractionDigits: 0,
});

const decimal3Formatter = new Intl.NumberFormat(LOCALE_MVP, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

export function formatarMoedaBRL(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) {
    return 'Não informado';
  }
  return currencyFormatter.format(valor);
}

export function formatarQuantidade(
  quantidade: number,
  unidade: 'un' | 'kg' | 'g' | 'L' | 'mL' | 'm',
): string {
  if (unidade === 'un') {
    return `${integerFormatter.format(Math.trunc(quantidade))} un`;
  }
  return `${decimal3Formatter.format(quantidade)} ${unidade}`;
}

export function formatarNumeroEntradaBR(valor: number | null | undefined, casasMax = 2): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) {
    return '';
  }
  return valor
    .toFixed(casasMax)
    .replace(/\.?0+$/, '')
    .replace('.', ',');
}

/**
 * Converte uma entrada decimal pt-BR ou padrão (ex.: "1.250,50", "12,5", "12.5")
 * para número com validação estrita de formato e máximo de casas decimais.
 */
export function parseDecimalEntrada(
  raw: string,
  maxCasasDecimais: number,
): { ok: true; value: number } | { ok: false; reason: 'FORMAT' | 'PRECISION' } {
  const limpo = raw.trim().replace(/\s+/g, '');
  if (!limpo) {
    return { ok: false, reason: 'FORMAT' };
  }

  let normalizado = limpo;
  if (limpo.includes(',') && limpo.includes('.')) {
    // Ex.: 1.250,50 -> remove separador de milhar e troca vírgula por ponto
    if (limpo.lastIndexOf(',') > limpo.lastIndexOf('.')) {
      normalizado = limpo.replace(/\./g, '').replace(',', '.');
    } else {
      normalizado = limpo.replace(/,/g, '');
    }
  } else if (limpo.includes(',')) {
    normalizado = limpo.replace(',', '.');
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalizado)) {
    return { ok: false, reason: 'FORMAT' };
  }

  const partes = normalizado.split('.');
  const fracao = partes[1] ?? '';
  if (fracao.length > maxCasasDecimais) {
    return { ok: false, reason: 'PRECISION' };
  }

  const num = Number(normalizado);
  if (!Number.isFinite(num)) {
    return { ok: false, reason: 'FORMAT' };
  }

  const fator = 10 ** maxCasasDecimais;
  return {
    ok: true,
    value: Math.round((num + Number.EPSILON) * fator) / fator,
  };
}

export function normalizarEspacos(texto: string): string {
  return texto.trim().replace(/\s+/g, ' ');
}

export function normalizarNomeCategoria(nome: string): string {
  return normalizarEspacos(nome).toLowerCase();
}
