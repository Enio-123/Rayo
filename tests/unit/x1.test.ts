import { describe, expect, it } from 'vitest';
import {
  deltaElo, desafioAberto, eloDe, esperado, kDe, nomeRodada, placarDe, prazoVencido, previaX1, rankingX1, revancheEm, tempoRestante,
} from '../../src/lib/x1';
import type { Membro, X1Config, X1Desafio, X1Elo, X1Partida } from '../../src/lib/tipos';

// Mesmos valores que a migração grava em public.x1_config.
const CFG: X1Config = {
  elo_inicial: 1000,
  k_calibracao: 40,
  k_normal: 20,
  jogos_calibracao: 10,
  prazo_horas: 48,
  intervalo_dias: 7,
  max_abertos: 2,
  pr_vitoria: 3,
  pr_derrota: 1,
  minimo_temporada: 3,
};

function membro(id: string, nick: string, status: Membro['status'] = 'ativo'): Membro {
  return { id, nick, status } as Membro;
}

function partida(vencedor: string, perdedor: string, lancado: Date, extra: Partial<X1Partida> = {}): X1Partida {
  return {
    id: `${vencedor}-${perdedor}-${lancado.getTime()}`, ordem: 1, desafio_id: null, torneio_jogo_id: null, temporada_id: 1,
    vencedor, perdedor, placar_vencedor: 7, placar_perdedor: 3, modo: 'box_fight', wo: false,
    elo_vencedor_antes: 1000, elo_perdedor_antes: 1000, delta_vencedor: 20, delta_perdedor: -20, pr_vencedor: 3, pr_perdedor: -1,
    lancado_em: lancado.toISOString(), estornado_em: null, motivo_estorno: null, ...extra,
  };
}

describe('conta do Elo (igual a public.x1_delta_elo)', () => {
  it('Elo igual: 50% de chance e metade do K', () => {
    expect(esperado(1000, 1000)).toBe(0.5);
    expect(deltaElo(1000, 1000, 1, 40)).toBe(20);
    expect(deltaElo(1000, 1000, 0, 40)).toBe(-20);
  });

  it('ganhar de quem tem menos Elo vale menos', () => {
    // 1020 x 1000 com K 40: chance de 52,9%, então +19 e −19 (os mesmos números do teste do banco).
    expect(deltaElo(1020, 1000, 1, 40)).toBe(19);
    expect(deltaElo(1000, 1020, 0, 40)).toBe(-19);
    expect(deltaElo(1000, 1400, 1, 20)).toBe(18);
    expect(deltaElo(1400, 1000, 0, 20)).toBe(-18);
  });

  it('K maior só enquanto calibra', () => {
    expect(kDe(0, CFG)).toBe(40);
    expect(kDe(9, CFG)).toBe(40);
    expect(kDe(10, CFG)).toBe(20);
  });

  it('prévia usa o K de cada um e o Elo nunca cai abaixo de 100', () => {
    const novato = { elo: 1000, jogos: 0, vitorias: 0, derrotas: 0 };
    const veterano = { elo: 1000, jogos: 30, vitorias: 15, derrotas: 15 };
    expect(previaX1(novato, veterano, CFG)).toEqual({ vencedor: 20, perdedor: -10 });
    const lanterna = { elo: 105, jogos: 40, vitorias: 0, derrotas: 40 };
    expect(previaX1({ ...lanterna, elo: 105 }, { ...lanterna, elo: 105 }, CFG)).toEqual({ vencedor: 10, perdedor: -5 });
  });

  it('quem nunca jogou começa no Elo inicial', () => {
    const elos = new Map<string, X1Elo>([['a', { membro_id: 'a', elo: 1039, jogos: 2, vitorias: 2, derrotas: 0 }]]);
    expect(eloDe('a', elos, CFG)).toEqual({ elo: 1039, jogos: 2, vitorias: 2, derrotas: 0 });
    expect(eloDe('b', elos, CFG)).toEqual({ elo: 1000, jogos: 0, vitorias: 0, derrotas: 0 });
  });
});

describe('ranking x1', () => {
  it('só membros ativos que já jogaram, por Elo, vitórias e nome', () => {
    const membros = new Map([
      ['a', membro('a', 'Ana')],
      ['b', membro('b', 'Bia')],
      ['c', membro('c', 'Caio')],
      ['d', membro('d', 'Duda', 'inativo')],
      ['e', membro('e', 'Edu')],
    ]);
    const elos: X1Elo[] = [
      { membro_id: 'c', elo: 981, jogos: 1, vitorias: 0, derrotas: 1 },
      { membro_id: 'a', elo: 1039, jogos: 2, vitorias: 2, derrotas: 0 },
      { membro_id: 'b', elo: 981, jogos: 2, vitorias: 1, derrotas: 1 },
      { membro_id: 'd', elo: 1500, jogos: 9, vitorias: 9, derrotas: 0 },
      { membro_id: 'e', elo: 1000, jogos: 0, vitorias: 0, derrotas: 0 },
    ];
    expect(rankingX1(elos, membros).map((l) => l.membro.nick)).toEqual(['Ana', 'Bia', 'Caio']);
  });
});

describe('desafios', () => {
  const agora = new Date('2026-12-10T21:00:00Z').getTime();

  it('tempo restante e prazo', () => {
    expect(tempoRestante(new Date(agora + 41.5 * 3_600_000).toISOString(), agora)).toBe('faltam 41 h');
    expect(tempoRestante(new Date(agora + 35 * 60_000).toISOString(), agora)).toBe('faltam 35 min');
    expect(tempoRestante(new Date(agora + 10_000).toISOString(), agora)).toBe('faltam 1 min');
    expect(tempoRestante(new Date(agora - 3.2 * 3_600_000).toISOString(), agora)).toBe('prazo acabou há 3 h');
    expect(prazoVencido(new Date(agora - 1000).toISOString(), agora)).toBe(true);
    expect(prazoVencido(new Date(agora + 1000).toISOString(), agora)).toBe(false);
  });

  it('aberto é pendente ou aceito', () => {
    const d = (status: X1Desafio['status']) => ({ status }) as X1Desafio;
    expect(['pendente', 'aceito', 'concluido', 'wo', 'cancelado'].map((s) => desafioAberto(d(s as X1Desafio['status'])))).toEqual([true, true, false, false, false]);
  });

  it('revanche só depois do intervalo, ignorando x1 estornado', () => {
    const doisDias = new Date(agora - 2 * 86_400_000);
    const libera = revancheEm('a', 'b', [partida('b', 'a', doisDias)], CFG, agora);
    expect(libera?.toISOString()).toBe(new Date(doisDias.getTime() + 7 * 86_400_000).toISOString());
    expect(revancheEm('a', 'b', [partida('a', 'b', new Date(agora - 8 * 86_400_000))], CFG, agora)).toBeNull();
    expect(revancheEm('a', 'b', [partida('a', 'b', doisDias, { estornado_em: doisDias.toISOString() })], CFG, agora)).toBeNull();
    expect(revancheEm('a', 'c', [partida('a', 'b', doisDias)], CFG, agora)).toBeNull();
    expect(revancheEm('a', 'b', [partida('a', 'b', doisDias)], { ...CFG, intervalo_dias: 0 }, agora)).toBeNull();
  });

  it('placar e nome das rodadas da chave', () => {
    expect(placarDe(partida('a', 'b', new Date(agora)))).toBe('7 x 3');
    expect(placarDe(partida('a', 'b', new Date(agora), { wo: true, placar_vencedor: null, placar_perdedor: null }))).toBe('W.O.');
    expect([1, 2, 3].map((r) => nomeRodada(r, 3))).toEqual(['Quartas', 'Semifinal', 'Final']);
    expect(nomeRodada(1, 4)).toBe('Oitavas');
    expect(nomeRodada(1, 5)).toBe('Rodada 1');
    expect(nomeRodada(1, 1)).toBe('Final');
  });
});
