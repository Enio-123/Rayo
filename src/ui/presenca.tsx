import { useState } from 'react';
import { limparPresenca, marcarPresenca } from '../lib/api';
import { mensagemErro } from '../lib/erros';
import type { Presenca, StatusPresenca } from '../lib/tipos';
import { Segmento } from './comum';
import { useToast } from './toast';

const OPCOES: { valor: StatusPresenca; texto: string }[] = [
  { valor: 'vou', texto: 'Vou' },
  { valor: 'atraso', texto: 'Atraso' },
  { valor: 'nao_vou', texto: 'Não vou' },
];

export function resumoPresenca(lista: Presenca[]): string {
  const vou = lista.filter((p) => p.status === 'vou').length;
  const atraso = lista.filter((p) => p.status === 'atraso').length;
  const nao = lista.filter((p) => p.status === 'nao_vou').length;
  const partes = [];
  if (vou) partes.push(`${vou} ${vou === 1 ? 'vai' : 'vão'}`);
  if (atraso) partes.push(`${atraso} ${atraso === 1 ? 'atrasa' : 'atrasam'}`);
  if (nao) partes.push(`${nao} não ${nao === 1 ? 'vai' : 'vão'}`);
  return partes.length ? partes.join(' · ') : 'Ninguém respondeu ainda';
}

/** Botões Vou / Atraso / Não vou. Tocar de novo na opção marcada desmarca. */
export function ControlePresenca({
  eventoId,
  membroId,
  atual,
  aoMudar,
}: {
  eventoId: string;
  membroId: string;
  atual: StatusPresenca | null;
  aoMudar: (novo: StatusPresenca | null) => void;
}) {
  const { avisar } = useToast();
  const [salvando, setSalvando] = useState(false);
  const escolher = async (v: StatusPresenca) => {
    if (salvando) return;
    const novo = v === atual ? null : v;
    setSalvando(true);
    aoMudar(novo);
    try {
      if (novo) await marcarPresenca(eventoId, membroId, novo);
      else await limparPresenca(eventoId, membroId);
    } catch (e) {
      aoMudar(atual);
      avisar(mensagemErro(e), true);
    } finally {
      setSalvando(false);
    }
  };
  return <Segmento opcoes={OPCOES} valor={atual} aoMudar={escolher} rotulo="Sua presença" largo vermelho />;
}
