import { describe, expect, it } from 'vitest';
import {
  aplicarPartidas,
  contaCorte,
  deltaPartida,
  divisaoAlcancada,
  formatarDelta,
  nomeDe,
  novaDivisao,
  pontosColocacao,
  progressoDivisao,
  ranking,
} from '../../src/lib/pr';
import type { Membro, PrConfig } from '../../src/lib/tipos';

// Mesmas regras que a migração grava em public.pr_config.
const CFG: PrConfig = {
  colocacao: [
    { ate: 1, pontos: 25 },
    { ate: 3, pontos: 18 },
    { ate: 5, pontos: 14 },
    { ate: 10, pontos: 10 },
    { ate: 15, pontos: 6 },
    { ate: 25, pontos: 3 },
  ],
  pontos_elim: 4,
  peso_oficial: 1.5,
  peso_comunidade: 1,
  margem_queda: 50,
  divisoes: [
    { nome: 'Faísca', min: 0, taxa: 2 },
    { nome: 'Descarga', min: 250, taxa: 5 },
    { nome: 'Trovão', min: 600, taxa: 8 },
    { nome: 'Tempestade', min: 1000, taxa: 12 },
    { nome: 'Relâmpago', min: 1500, taxa: 16 },
  ],
};

describe('pontos por colocação', () => {
  it('usa a primeira faixa que cobre a colocação', () => {
    expect(pontosColocacao(1, CFG.colocacao)).toBe(25);
    expect(pontosColocacao(2, CFG.colocacao)).toBe(18);
    expect(pontosColocacao(3, CFG.colocacao)).toBe(18);
    expect(pontosColocacao(8, CFG.colocacao)).toBe(10);
    expect(pontosColocacao(25, CFG.colocacao)).toBe(3);
  });
  it('fora da última faixa vale 0', () => {
    expect(pontosColocacao(26, CFG.colocacao)).toBe(0);
    expect(pontosColocacao(90, CFG.colocacao)).toBe(0);
  });
  it('não depende da ordem da tabela', () => {
    expect(pontosColocacao(4, [...CFG.colocacao].reverse())).toBe(14);
  });
});

describe('partida', () => {
  it('soma colocação e kills e desconta a taxa da divisão', () => {
    expect(deltaPartida(3, 2, 1, 0, CFG)).toBe(18 + 8 - 2);
    expect(deltaPartida(40, 0, 1, 0, CFG)).toBe(-2);
    expect(deltaPartida(40, 0, 1, 1, CFG)).toBe(-5);
  });
  it('cup oficial multiplica os ganhos, não a taxa', () => {
    expect(deltaPartida(2, 2, 1.5, 0, CFG)).toBe(39 - 2);
  });
  it('arredonda o meio pra longe do zero, igual ao Postgres', () => {
    expect(deltaPartida(1, 0, 1.5, 0, { ...CFG, colocacao: [{ ate: 1, pontos: 25 }] })).toBe(38 - 2); // 37,5 vira 38
  });
});

describe('sequência de partidas (mesmos números do teste do banco)', () => {
  it('trio na cup da comunidade', () => {
    const quedas = (k: number[]) => [
      { colocacao: 1, elims: k[0] },
      { colocacao: 8, elims: k[1] },
      { colocacao: 40, elims: 0 },
    ];
    expect(aplicarPartidas(0, 0, quedas([3, 2]), 1, CFG).pr).toBe(49);
    expect(aplicarPartidas(0, 0, quedas([1, 0]), 1, CFG).pr).toBe(33);
    expect(aplicarPartidas(0, 0, quedas([0, 0]), 1, CFG).pr).toBe(29);
  });
  it('duo na cup oficial depois disso', () => {
    expect(aplicarPartidas(49, 0, [{ colocacao: 2, elims: 2 }], 1.5, CFG).pr).toBe(86);
    expect(aplicarPartidas(33, 0, [{ colocacao: 2, elims: 0 }], 1.5, CFG).pr).toBe(58);
  });
  it('sobe de divisão na hora e passa a pagar a taxa nova', () => {
    const r = aplicarPartidas(240, 0, [{ colocacao: 1, elims: 0 }, { colocacao: 50, elims: 0 }], 1, CFG);
    expect(r.deltas).toEqual([23, -5]);
    expect(r.divisao).toBe(1);
  });
  it('só cai quando passa da margem abaixo do piso', () => {
    const r = aplicarPartidas(205, 1, [{ colocacao: 50, elims: 0 }, { colocacao: 50, elims: 0 }, { colocacao: 50, elims: 0 }], 1, CFG);
    expect(r.deltas).toEqual([-5, -5, -2]);
    expect(r.pr).toBe(193);
    expect(r.divisao).toBe(0);
  });
  it('o PR nunca fica negativo', () => {
    const r = aplicarPartidas(1, 0, [{ colocacao: 90, elims: 0 }, { colocacao: 90, elims: 0 }], 1, CFG);
    expect(r.pr).toBe(0);
    expect(r.deltas).toEqual([-1, 0]);
  });
});

describe('divisões', () => {
  it('alcançada é a maior com mínimo atingido', () => {
    expect(divisaoAlcancada(0, CFG.divisoes)).toBe(0);
    expect(divisaoAlcancada(249, CFG.divisoes)).toBe(0);
    expect(divisaoAlcancada(250, CFG.divisoes)).toBe(1);
    expect(divisaoAlcancada(5000, CFG.divisoes)).toBe(4);
  });
  it('margem pra cair', () => {
    expect(novaDivisao(200, 1, CFG.divisoes, 50)).toBe(1);
    expect(novaDivisao(199, 1, CFG.divisoes, 50)).toBe(0);
    expect(novaDivisao(560, 2, CFG.divisoes, 50)).toBe(2);
    expect(novaDivisao(549, 2, CFG.divisoes, 50)).toBe(1);
    expect(novaDivisao(700, 0, CFG.divisoes, 50)).toBe(2);
  });
  it('progresso até a próxima', () => {
    expect(progressoDivisao(32, 0, CFG.divisoes)).toMatchObject({ faltam: 218, porcentagem: 13 });
    expect(progressoDivisao(1600, 4, CFG.divisoes)).toMatchObject({ proxima: null, porcentagem: 100 });
    // Abaixo do piso (dentro da margem) a barra fica vazia, não negativa.
    expect(progressoDivisao(230, 1, CFG.divisoes)).toMatchObject({ faltam: 370, porcentagem: 0 });
  });
});

describe('corte do dia de cup', () => {
  it('conta o que falta e quanto por queda', () => {
    expect(contaCorte([48, 20], 150, 6)).toEqual({ total: 68, jogadas: 2, restantes: 4, faltam: 82, porQueda: 21, media: 34 });
  });
  it('sem corte ou sem número de quedas', () => {
    expect(contaCorte([10], null, 6)).toMatchObject({ faltam: null, porQueda: null });
    expect(contaCorte([10], 50, null)).toMatchObject({ faltam: 40, restantes: null, porQueda: null });
    expect(contaCorte([], 50, 4)).toMatchObject({ total: 0, media: 0, porQueda: 13 });
  });
  it('corte batido', () => {
    expect(contaCorte([100, 60], 150, 6)).toMatchObject({ faltam: 0, porQueda: 0 });
  });
});

describe('textos', () => {
  it('formata a variação com sinal de menos de verdade', () => {
    expect(formatarDelta(24)).toBe('+24');
    expect(formatarDelta(-5)).toBe('−5');
    expect(formatarDelta(0)).toBe('0');
  });
  it('nome mostra o nick, senão o Discord', () => {
    expect(nomeDe({ nick: 'Ana', discord_nome: 'ana_teste' })).toBe('Ana');
    expect(nomeDe({ nick: null, discord_nome: 'ana_teste' })).toBe('ana_teste');
    expect(nomeDe(null)).toBe('Sem nick');
  });
});

describe('ranking', () => {
  const m = (nick: string, pr: number, status: Membro['status'] = 'ativo') => ({ id: nick, nick, pr, status }) as Membro;
  it('só ativos, maior PR primeiro, empate pelo nome', () => {
    const r = ranking([m('Caio', 20), m('Novato', 99, 'pendente'), m('Bia', 24), m('Ana', 24), m('Zé', 0, 'inativo')]);
    expect(r.map((x) => x.nick)).toEqual(['Ana', 'Bia', 'Caio']);
  });
});
