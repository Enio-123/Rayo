import { describe, expect, it } from 'vitest';
import { chaveDia, emAndamento, juntarDataHora, rotuloDia, separarDataHora } from '../../src/lib/datas';

// Os testes rodam com TZ=America/Sao_Paulo (veja o script "test").
describe('datas no fuso do aparelho', () => {
  it('junta e separa data e hora dos campos do formulário', () => {
    const iso = juntarDataHora('2026-12-09', '20:30');
    expect(iso).toBe('2026-12-09T23:30:00.000Z');
    expect(separarDataHora(iso)).toEqual({ data: '2026-12-09', hora: '20:30' });
  });
  it('chave do dia segue o dia local, não o UTC', () => {
    expect(chaveDia('2026-12-10T01:00:00.000Z')).toBe('2026-12-09');
  });
  it('rótulos Hoje, Amanhã e Ontem', () => {
    const agora = new Date('2026-12-09T15:00:00.000Z');
    expect(rotuloDia('2026-12-09T23:30:00.000Z', agora)).toBe('Hoje');
    expect(rotuloDia('2026-12-10T23:30:00.000Z', agora)).toBe('Amanhã');
    expect(rotuloDia('2026-12-08T12:00:00.000Z', agora)).toBe('Ontem');
    expect(rotuloDia('2026-12-12T23:00:00.000Z', agora)).toMatch(/^sáb, 12 de dez/);
  });
  it('em andamento: até o fim, ou 3 horas sem fim marcado', () => {
    const inicio = '2026-12-09T23:00:00.000Z';
    expect(emAndamento(inicio, null, new Date('2026-12-10T01:59:00.000Z'))).toBe(true);
    expect(emAndamento(inicio, null, new Date('2026-12-10T02:01:00.000Z'))).toBe(false);
    expect(emAndamento(inicio, '2026-12-10T00:00:00.000Z', new Date('2026-12-10T00:30:00.000Z'))).toBe(false);
    expect(emAndamento(inicio, null, new Date('2026-12-09T22:59:00.000Z'))).toBe(false);
  });
});
