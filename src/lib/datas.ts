// Datas no fuso do aparelho (a org joga no horário do Brasil).
const diaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const diaMes = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

const limpa = (s: string) => s.replace('.', '');

export function fmtHora(iso: string): string {
  return hora.format(new Date(iso));
}

export function fmtDia(iso: string): string {
  const d = new Date(iso);
  return `${limpa(diaSemana.format(d))}, ${limpa(diaMes.format(d))}`;
}

export function fmtDiaLongo(iso: string): string {
  const s = dataLonga.format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fmtDataCurta(iso: string): string {
  // "2026-12-09" (date) ou ISO completo
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return dataCurta.format(d);
}

export function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "Hoje", "Amanhã", "Ontem" ou o dia da semana com data. */
export function rotuloDia(iso: string, agora = new Date()): string {
  const alvo = inicioDoDia(new Date(iso)).getTime();
  const hoje = inicioDoDia(agora).getTime();
  const dias = Math.round((alvo - hoje) / 86_400_000);
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  if (dias === -1) return 'Ontem';
  return fmtDia(iso);
}

export function chaveDia(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Junta os campos <input type=date> e <input type=time> numa data ISO (UTC). */
export function juntarDataHora(data: string, horaMin: string): string {
  const [a, m, d] = data.split('-').map(Number);
  const [h, mi] = horaMin.split(':').map(Number);
  return new Date(a, m - 1, d, h, mi).toISOString();
}

/** Separa uma data ISO nos valores dos campos date e time, no fuso do aparelho. */
export function separarDataHora(iso: string): { data: string; hora: string } {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return { data: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, hora: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

export function hojeISODate(agora = new Date()): string {
  return separarDataHora(agora.toISOString()).data;
}

export function emAndamento(inicio: string, fim: string | null, agora = new Date()): boolean {
  const i = new Date(inicio).getTime();
  const f = fim ? new Date(fim).getTime() : i + 3 * 3_600_000;
  const t = agora.getTime();
  return t >= i && t <= f;
}
