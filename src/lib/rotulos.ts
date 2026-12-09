import type { Cargo, Formato, Funcao, StatusEquipe, StatusMembro, StatusPresenca, TipoEvento } from './tipos';

export const TIPOS_EVENTO: Record<TipoEvento, string> = {
  treino: 'Treino',
  cup_oficial: 'Cup oficial',
  cup_comunidade: 'Cup da comunidade',
  evento_interno: 'Evento interno',
  outro: 'Outro',
};

/** Versão curta pros selos das listas, onde o espaço é pouco. */
export const TIPOS_EVENTO_CURTO: Record<TipoEvento, string> = {
  treino: 'Treino',
  cup_oficial: 'Oficial',
  cup_comunidade: 'Comunidade',
  evento_interno: 'Interno',
  outro: 'Outro',
};

export const FUNCOES: Record<Funcao, string> = {
  igl: 'IGL',
  fragger: 'Fragger',
  suporte: 'Suporte',
  flex: 'Flex',
};

export const CARGOS: Record<Cargo, string> = {
  dono: 'Dono',
  staff: 'Staff',
  coach: 'Coach',
  capitao: 'Capitão',
  jogador: 'Jogador',
};

export const STATUS_MEMBRO: Record<StatusMembro, string> = {
  pendente: 'Aguardando liberação',
  ativo: 'Ativo',
  inativo: 'Inativo',
};

export const FORMATOS: Record<Formato, string> = {
  solo: 'Solo',
  duo: 'Duo',
  trio: 'Trio',
  squad: 'Squad',
};

export const TAMANHO_FORMATO: Record<Formato, number> = { solo: 1, duo: 2, trio: 3, squad: 4 };

export const PRESENCAS: Record<StatusPresenca, string> = {
  vou: 'Vou',
  atraso: 'Vou atrasar',
  nao_vou: 'Não vou',
};

export const STATUS_EQUIPE: Record<StatusEquipe, string> = {
  aberta: 'Lançando',
  enviada: 'Aguardando a staff',
  confirmada: 'Confirmado',
  recusada: 'Voltou pra correção',
};

export const ehCup = (t: TipoEvento) => t === 'cup_oficial' || t === 'cup_comunidade';
