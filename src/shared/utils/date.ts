export const FUSO_HORARIO_MVP = 'America/Fortaleza';
export const MOEDA_MVP = 'BRL';
export const LOCALE_MVP = 'pt-BR';

/**
 * Retorna a data atual no fuso America/Fortaleza no formato ISO YYYY-MM-DD.
 */
export function obterDataAtualFortalezaISO(agora: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_HORARIO_MVP,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(agora);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Soma N dias a uma data YYYY-MM-DD em calendário civil (sem deslocamento de fuso).
 */
export function somarDiasISO(dataISO: string, dias: number): string {
  const [y, m, d] = dataISO.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d + dias));
  return utcDate.toISOString().slice(0, 10);
}

/**
 * Formata uma data YYYY-MM-DD para apresentação brasileira DD/MM/AAAA.
 */
export function formatarDataBR(dataISO: string | null | undefined): string {
  if (!dataISO) {
    return 'Não informada';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataISO);
  if (!match) {
    return dataISO;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Formata um timestamp ISO para apresentação pt-BR no fuso America/Fortaleza.
 */
export function formatarDataHoraBR(timestampISO: string | null | undefined): string {
  if (!timestampISO) {
    return 'Não informada';
  }
  const date = new Date(timestampISO);
  if (Number.isNaN(date.getTime())) {
    return timestampISO;
  }
  return new Intl.DateTimeFormat(LOCALE_MVP, {
    timeZone: FUSO_HORARIO_MVP,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

/**
 * Retorna data/hora atual no fuso America/Fortaleza para uso em <input type="datetime-local"> (YYYY-MM-DDTHH:mm).
 */
export function obterDataHoraLocalFortalezaInput(agora: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_HORARIO_MVP,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(agora);

  const get = (type: string, fallback: string) =>
    parts.find((p) => p.type === type)?.value ?? fallback;
  const hour = get('hour', '00') === '24' ? '00' : get('hour', '00');
  return `${get('year', '1970')}-${get('month', '01')}-${get('day', '01')}T${hour}:${get('minute', '00')}`;
}

/**
 * Converte valor de <input type="datetime-local"> assumindo fuso America/Fortaleza (-03:00).
 */
export function converterLocalFortalezaParaISO(localDateTime: string): string {
  const trimmed = localDateTime.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    return `${withSeconds}-03:00`;
  }
  return trimmed;
}
