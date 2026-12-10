import { nomeDe, roundHalfAway } from './pr';
import type { Membro, ModoX1, StatusDesafio, StatusTorneio, X1Config, X1Desafio, X1Elo, X1Partida } from './tipos';

// Espelho da conta do Elo do banco (public.x1_delta_elo e public._x1_elo_aplicar),
// usado só pra mostrar prévias. Quem grava o Elo é sempre o banco.

export const MODOS_X1: Record<ModoX1, string> = {
  build_fight: 'Build fight',
  box_fight: 'Box fight',
  realistic: 'Realistic',
  zone_wars: 'Zone wars',
};

export const LISTA_MODOS: ModoX1[] = ['build_fight', 'box_fight', 'realistic', 'zone_wars'];

export const STATUS_DESAFIO: Record<StatusDesafio, string> = {
  pendente: 'Esperando aceite',
  aceito: 'Aceito',
  concluido: 'Jogado',
  wo: 'W.O.',
  cancelado: 'Cancelado',
};

export const STATUS_TORNEIO: Record<StatusTorneio, string> = {
  inscricoes: 'Inscrições abertas',
  andamento: 'Em andamento',
  encerrado: 'Encerrado',
};

/** Chance de vitória que o Elo dá: 1 / (1 + 10^((adversário − eu) / 400)). */
export function esperado(elo: number, eloAdv: number): number {
  return 1 / (1 + Math.pow(10, (eloAdv - elo) / 400));
}

/** Pontos de Elo de um x1: K × (resultado − esperado). */
export function deltaElo(elo: number, eloAdv: number, resultado: 0 | 1, k: number): number {
  return roundHalfAway(k * (resultado - esperado(elo, eloAdv)));
}

/** K maior enquanto o jogador calibra (primeiros x1). */
export function kDe(jogos: number, cfg: X1Config): number {
  return jogos < cfg.jogos_calibracao ? cfg.k_calibracao : cfg.k_normal;
}

export interface EloAtual {
  elo: number;
  jogos: number;
  vitorias: number;
  derrotas: number;
}

export function eloDe(id: string, elos: Map<string, X1Elo>, cfg: X1Config): EloAtual {
  const e = elos.get(id);
  return e ? { elo: e.elo, jogos: e.jogos, vitorias: e.vitorias, derrotas: e.derrotas } : { elo: cfg.elo_inicial, jogos: 0, vitorias: 0, derrotas: 0 };
}

/** Quanto cada um ganha ou perde de Elo se esse resultado for lançado (o Elo nunca fica abaixo de 100). */
export function previaX1(vencedor: EloAtual, perdedor: EloAtual, cfg: X1Config): { vencedor: number; perdedor: number } {
  const nv = Math.max(100, vencedor.elo + deltaElo(vencedor.elo, perdedor.elo, 1, kDe(vencedor.jogos, cfg)));
  const np = Math.max(100, perdedor.elo + deltaElo(perdedor.elo, vencedor.elo, 0, kDe(perdedor.jogos, cfg)));
  return { vencedor: nv - vencedor.elo, perdedor: np - perdedor.elo };
}

export type LinhaRankingX1 = X1Elo & { membro: Membro };

/** Ranking dos membros ativos que já jogaram x1: Elo, depois vitórias, depois nome. */
export function rankingX1(elos: X1Elo[], membroPorId: Map<string, Membro>): LinhaRankingX1[] {
  return elos
    .filter((e) => e.jogos > 0)
    .map((e) => ({ ...e, membro: membroPorId.get(e.membro_id)! }))
    .filter((e) => e.membro && e.membro.status === 'ativo')
    .sort((a, b) => b.elo - a.elo || b.vitorias - a.vitorias || nomeDe(a.membro).localeCompare(nomeDe(b.membro), 'pt-BR'));
}

export const desafioAberto = (d: X1Desafio) => d.status === 'pendente' || d.status === 'aceito';

/** "faltam 41 h", "faltam 35 min" ou "prazo acabou há 3 h". */
export function tempoRestante(prazoIso: string, agora = Date.now()): string {
  const ms = new Date(prazoIso).getTime() - agora;
  const abs = Math.abs(ms);
  const texto = abs >= 3_600_000 ? `${Math.floor(abs / 3_600_000)} h` : `${Math.max(1, Math.floor(abs / 60_000))} min`;
  return ms >= 0 ? `faltam ${texto}` : `prazo acabou há ${texto}`;
}

export function prazoVencido(prazoIso: string, agora = Date.now()): boolean {
  return new Date(prazoIso).getTime() < agora;
}

/** Nome da rodada contando a partir da final. */
export function nomeRodada(rodada: number, total: number): string {
  const faltam = total - rodada;
  if (faltam === 0) return 'Final';
  if (faltam === 1) return 'Semifinal';
  if (faltam === 2) return 'Quartas';
  if (faltam === 3) return 'Oitavas';
  return `Rodada ${rodada}`;
}

/** Data em que a dupla pode se enfrentar de novo, se o último x1 entre eles ainda está no intervalo. */
export function revancheEm(eu: string, outro: string, partidas: X1Partida[], cfg: X1Config, agora = Date.now()): Date | null {
  if (cfg.intervalo_dias <= 0) return null;
  const ultima = partidas
    .filter((p) => !p.estornado_em && ((p.vencedor === eu && p.perdedor === outro) || (p.vencedor === outro && p.perdedor === eu)))
    .map((p) => new Date(p.lancado_em).getTime())
    .sort((a, b) => b - a)[0];
  if (ultima == null) return null;
  const libera = ultima + cfg.intervalo_dias * 86_400_000;
  return libera > agora ? new Date(libera) : null;
}

/** Placar curto de uma partida, do ponto de vista de quem venceu. */
export function placarDe(p: X1Partida): string {
  return p.wo ? 'W.O.' : `${p.placar_vencedor} x ${p.placar_perdedor}`;
}
