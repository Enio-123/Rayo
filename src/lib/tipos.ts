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
  x1_partida_id?: string | null;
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

// ------------------------------------------------------------ x1

export type ModoX1 = 'build_fight' | 'box_fight' | 'realistic' | 'zone_wars';
export type StatusDesafio = 'pendente' | 'aceito' | 'concluido' | 'wo' | 'cancelado';
export type StatusTorneio = 'inscricoes' | 'andamento' | 'encerrado';

export interface X1Config {
  elo_inicial: number;
  k_calibracao: number;
  k_normal: number;
  jogos_calibracao: number;
  prazo_horas: number;
  intervalo_dias: number;
  max_abertos: number;
  pr_vitoria: number;
  pr_derrota: number;
  minimo_temporada: number;
}

export interface X1Elo {
  membro_id: string;
  elo: number;
  jogos: number;
  vitorias: number;
  derrotas: number;
}

export interface X1Desafio {
  id: string;
  desafiante: string;
  desafiado: string;
  status: StatusDesafio;
  modo: ModoX1 | null;
  criado_em: string;
  prazo: string;
  aceito_em: string | null;
  fechado_em: string | null;
}

export interface X1Partida {
  id: string;
  ordem: number;
  desafio_id: string | null;
  torneio_jogo_id: string | null;
  temporada_id: number | null;
  vencedor: string;
  perdedor: string;
  placar_vencedor: number | null;
  placar_perdedor: number | null;
  modo: ModoX1 | null;
  wo: boolean;
  elo_vencedor_antes: number | null;
  elo_perdedor_antes: number | null;
  delta_vencedor: number | null;
  delta_perdedor: number | null;
  pr_vencedor: number;
  pr_perdedor: number;
  lancado_em: string;
  estornado_em: string | null;
  motivo_estorno: string | null;
}

export interface X1Torneio {
  id: string;
  nome: string;
  modo: ModoX1;
  primeiro_a: number;
  inicio: string;
  status: StatusTorneio;
  campeao: string | null;
  criado_em: string;
}

export interface X1TorneioJogador {
  torneio_id: string;
  membro_id: string;
  semente: number | null;
}

export interface X1TorneioJogo {
  id: string;
  torneio_id: string;
  rodada: number;
  posicao: number;
  jogador_a: string | null;
  jogador_b: string | null;
  vencedor: string | null;
  bye: boolean;
}

export interface X1Campeao {
  temporada_id: number;
  nick: string;
  // Só pra quem entrou.
  elo?: number;
  jogos?: number;
  membro_id?: string | null;
}

export interface X1PosicaoPublica {
  posicao: number;
  nick: string;
}
