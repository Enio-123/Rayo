export type Cargo = 'dono' | 'staff' | 'coach' | 'capitao' | 'jogador';
export type StatusMembro = 'pendente' | 'ativo' | 'inativo';
export type Funcao = 'igl' | 'fragger' | 'suporte' | 'flex';
export type Formato = 'solo' | 'duo' | 'trio' | 'squad';
export type TipoEvento = 'treino' | 'cup_oficial' | 'cup_comunidade' | 'evento_interno' | 'outro';
export type StatusPresenca = 'vou' | 'atraso' | 'nao_vou';
export type StatusEquipe = 'aberta' | 'enviada' | 'confirmada' | 'recusada';

export interface Lineup {
  id: number;
  nome: string;
  ordem: number;
  formato: Formato | null;
}

export interface Membro {
  id: string;
  nick: string | null;
  avatar_url: string | null;
  lineup_id: number | null;
  funcao: Funcao | null;
  cargo: Cargo;
  pr: number;
  divisao: number;
  status: StatusMembro;
  // Só para quem entrou (o público não recebe estes campos).
  discord_nome?: string | null;
  epic_nick?: string | null;
  entrou_em?: string;
}

export interface Evento {
  id: string;
  tipo: TipoEvento;
  titulo: string;
  inicio: string;
  fim: string | null;
  lineup_id: number | null;
  formato: Formato | null;
  quedas: number | null;
  link?: string | null;
  descricao?: string | null;
  serie_id?: string | null;
  criado_por?: string | null;
}

export interface Presenca {
  evento_id: string;
  membro_id: string;
  status: StatusPresenca;
}

export interface Aviso {
  id: string;
  texto: string;
  lineup_id: number | null;
  fixado: boolean;
  criado_por: string | null;
  criado_em: string;
}

export interface Equipe {
  id: string;
  evento_id: string;
  nome: string;
  lineup_id: number | null;
  status: StatusEquipe;
  premiacao: string | null;
  confirmado_em: string | null;
  corte?: number | null;
  print_path?: string | null;
  obs_staff?: string | null;
  criado_por?: string | null;
  enviado_em?: string | null;
  confirmado_por?: string | null;
}

export interface EquipeMembro {
  equipe_id: string;
  membro_id: string;
}

export interface Queda {
  id: string;
  equipe_id: string;
  numero: number;
  colocacao: number;
  pontos_cup: number | null;
}

export interface Elim {
  queda_id: string;
  membro_id: string;
  elims: number;
}

export interface FaixaColocacao {
  ate: number;
  pontos: number;
}

export interface Divisao {
  nome: string;
  min: number;
  taxa: number;
}

export interface PrConfig {
  colocacao: FaixaColocacao[];
  pontos_elim: number;
  peso_oficial: number;
  peso_comunidade: number;
  margem_queda: number;
  divisoes: Divisao[];
}

export interface Movimento {
  id: number;
  membro_id: string;
  temporada_id: number | null;
  equipe_id: string | null;
  queda_id: string | null;
  tipo: 'partida' | 'estorno' | 'temporada' | 'ajuste';
  delta: number;
  pr_depois: number;
  divisao_depois: number;
  detalhe: Record<string, unknown> | null;
  criado_em: string;
}

export interface Temporada {
  id: number;
  nome: string;
  inicio: string;
  fim: string | null;
}

export interface HallFama {
  id: number;
  temporada_id: number;
  posicao: number;
  membro_id: string | null;
  nick: string;
  pr: number;
}

export interface Conquista {
  id: string;
  titulo: string;
  data: string;
  lineup_id: number | null;
  resultado: string | null;
  premiacao: string | null;
  link: string | null;
}

// Resultado de simular_pr / confirmar_equipe, por id de membro.
export type EstadoPr = Record<string, { nick: string; antes: number; pr: number; div: number }>;
