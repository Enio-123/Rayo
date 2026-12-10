import type { Divisao, FaixaColocacao, Membro, PrConfig, TipoEvento } from './tipos';

// Espelho das regras do banco (public.pr_pontos_colocacao / pr_divisao / _pr_calcular),
// usado só para mostrar prévias na tela. Quem grava o PR é sempre o banco.

export function pontosColocacao(colocacao: number, tabela: FaixaColocacao[]): number {
  const faixa = [...tabela].sort((a, b) => a.ate - b.ate).find((f) => colocacao <= f.ate);
  return faixa ? faixa.pontos : 0;
}

/** Divisão que o PR alcança, sem margem (usada para mostrar o alvo). */
export function divisaoAlcancada(pr: number, divisoes: Divisao[]): number {
  let alvo = 0;
  divisoes.forEach((d, i) => {
    if (pr >= d.min) alvo = i;
  });
  return alvo;
}

/** Sobe na hora; só cai quando fica mais de `margem` abaixo do piso da divisão atual. */
export function novaDivisao(pr: number, atual: number, divisoes: Divisao[], margem: number): number {
  if (divisoes.length === 0) return 0;
  const a = Math.min(Math.max(atual, 0), divisoes.length - 1);
  const alvo = divisaoAlcancada(pr, divisoes);
  if (alvo >= a) return alvo;
  if (pr < divisoes[a].min - margem) return alvo;
  return a;
}

export function pesoDoTipo(tipo: TipoEvento, cfg: PrConfig): number {
  return tipo === 'cup_oficial' ? Number(cfg.peso_oficial) : Number(cfg.peso_comunidade);
}

/** Variação de PR de uma partida para um jogador. */
export function deltaPartida(
  colocacao: number,
  elims: number,
  peso: number,
  divisaoAtual: number,
  cfg: PrConfig,
): number {
  const base = pontosColocacao(colocacao, cfg.colocacao) + Number(cfg.pontos_elim) * elims;
  const taxa = cfg.divisoes[Math.min(Math.max(divisaoAtual, 0), cfg.divisoes.length - 1)]?.taxa ?? 0;
  return roundHalfAway(base * peso) - taxa;
}

/** Aplica uma sequência de partidas a partir de um PR e divisão iniciais. */
export function aplicarPartidas(
  pr: number,
  divisao: number,
  partidas: { colocacao: number; elims: number }[],
  peso: number,
  cfg: PrConfig,
): { pr: number; divisao: number; deltas: number[] } {
  let p = pr;
  let d = divisao;
  const deltas: number[] = [];
  for (const partida of partidas) {
    const calc = deltaPartida(partida.colocacao, partida.elims, peso, d, cfg);
    const novo = Math.max(0, p + calc);
    deltas.push(novo - p);
    p = novo;
    d = novaDivisao(p, d, cfg.divisoes, Number(cfg.margem_queda));
  }
  return { pr: p, divisao: d, deltas };
}

export function roundHalfAway(x: number): number {
  // Igual ao round() do Postgres para numeric (meio arredonda para longe do zero).
  const r = Math.round(Math.abs(x) + 1e-9);
  return x < 0 ? -r : r;
}

export interface ProgressoDivisao {
  atual: Divisao | null;
  proxima: Divisao | null;
  faltam: number;
  porcentagem: number;
}

export function progressoDivisao(pr: number, divisao: number, divisoes: Divisao[]): ProgressoDivisao {
  if (divisoes.length === 0) return { atual: null, proxima: null, faltam: 0, porcentagem: 0 };
  const i = Math.min(Math.max(divisao, 0), divisoes.length - 1);
  const atual = divisoes[i];
  const proxima = divisoes[i + 1] ?? null;
  if (!proxima) return { atual, proxima: null, faltam: 0, porcentagem: 100 };
  const faixa = proxima.min - atual.min;
  const feito = Math.min(Math.max(pr - atual.min, 0), faixa);
  return {
    atual,
    proxima,
    faltam: Math.max(proxima.min - pr, 0),
    porcentagem: faixa > 0 ? Math.round((feito / faixa) * 100) : 0,
  };
}

export interface ContaCorte {
  total: number;
  jogadas: number;
  restantes: number | null;
  faltam: number | null;
  porQueda: number | null;
  media: number;
}

/** Quanto falta para o corte que a equipe digitou. */
export function contaCorte(pontos: number[], corte: number | null | undefined, quedasDaCup: number | null): ContaCorte {
  const total = pontos.reduce((s, p) => s + p, 0);
  const jogadas = pontos.length;
  const restantes = quedasDaCup ? Math.max(quedasDaCup - jogadas, 0) : null;
  const faltam = corte != null ? Math.max(corte - total, 0) : null;
  const porQueda = faltam != null && restantes ? Math.ceil(faltam / restantes) : null;
  return { total, jogadas, restantes, faltam, porQueda, media: jogadas ? Math.round((total / jogadas) * 10) / 10 : 0 };
}

export function formatarDelta(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `−${Math.abs(n)}`;
  return '0';
}

export function nomeDe(m: Pick<Membro, 'nick'> & { discord_nome?: string | null } | null | undefined): string {
  if (!m) return 'Sem nick';
  return m.nick || m.discord_nome || 'Sem nick';
}

export function ranking(membros: Membro[]): Membro[] {
  return membros
    .filter((m) => m.status === 'ativo')
    .sort((a, b) => b.pr - a.pr || nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));
}
