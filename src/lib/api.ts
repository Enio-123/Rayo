import { BUCKET_PRINTS, supabase } from './supabase';
import type {
  Aviso, Conquista, Elim, Equipe, EquipeMembro, EstadoPr, Evento, HallFama, Lineup, Membro, ModoX1, Movimento,
  PrConfig, Presenca, Queda, StatusPresenca, Temporada, X1Campeao, X1Config, X1Desafio, X1Elo, X1Partida,
  X1PosicaoPublica, X1Torneio, X1TorneioJogador, X1TorneioJogo,
} from './tipos';

// Colunas que o público (sem login) pode ler. Quem entrou recebe as mesmas nas listas gerais.
const COLS_MEMBRO = 'id,nick,avatar_url,lineup_id,funcao,cargo,pr,divisao,status';
const COLS_EVENTO_PUBLICO = 'id,tipo,titulo,inicio,fim,lineup_id,formato,quedas';
const COLS_EQUIPE_PUBLICA = 'id,evento_id,nome,lineup_id,status,premiacao,confirmado_em';

interface Resposta<T> {
  data: T | null;
  error: unknown;
}

function ok<T>(r: Resposta<T>): T {
  if (r.error) throw r.error;
  return r.data as T;
}

// ------------------------------------------------------------ base (line-ups, membros, regras)

export interface Base {
  lineups: Lineup[];
  membros: Membro[];
  config: PrConfig | null;
}

export async function carregarBase(): Promise<Base> {
  const [l, m, c] = await Promise.all([
    supabase.from('lineups').select('id,nome,ordem,formato').order('ordem').order('nome'),
    supabase.from('membros').select(COLS_MEMBRO),
    supabase.from('pr_config').select('colocacao,pontos_elim,peso_oficial,peso_comunidade,margem_queda,divisoes').maybeSingle(),
  ]);
  return {
    lineups: ok(l) as Lineup[],
    membros: ok(m) as Membro[],
    config: (ok(c) as PrConfig | null) ?? null,
  };
}

export async function listarMembrosCompletos(): Promise<Membro[]> {
  return ok(await supabase.from('membros').select('*').order('entrou_em')) as Membro[];
}

export async function atualizarMeuPerfil(id: string, dados: { nick?: string | null; epic_nick?: string | null; funcao?: string | null }) {
  ok(await supabase.from('membros').update(dados).eq('id', id));
}

export async function staffAtualizarMembro(id: string, dados: Record<string, unknown>) {
  ok(await supabase.rpc('staff_atualizar_membro', { p_membro: id, p_dados: dados }));
}

export async function reivindicarDono(codigo: string) {
  ok(await supabase.rpc('reivindicar_dono', { p_codigo: codigo }));
}

export async function haDono(): Promise<boolean> {
  return Boolean(ok(await supabase.rpc('ha_dono')));
}

// ------------------------------------------------------------ line-ups

export async function criarLineup(nome: string, ordem: number, formato: string | null) {
  ok(await supabase.from('lineups').insert({ nome, ordem, formato }));
}

export async function atualizarLineup(id: number, dados: Partial<Lineup>) {
  ok(await supabase.from('lineups').update(dados).eq('id', id));
}

export async function apagarLineup(id: number) {
  ok(await supabase.from('lineups').delete().eq('id', id));
}

// ------------------------------------------------------------ agenda e presença

export async function listarEventos(opcoes: { desde?: string; ate?: string; publico?: boolean; soCups?: boolean; limite?: number } = {}): Promise<Evento[]> {
  let q = supabase.from('eventos').select(opcoes.publico ? COLS_EVENTO_PUBLICO : '*');
  if (opcoes.desde) q = q.gte('inicio', opcoes.desde);
  if (opcoes.ate) q = q.lte('inicio', opcoes.ate);
  if (opcoes.soCups) q = q.in('tipo', ['cup_oficial', 'cup_comunidade']);
  q = q.order('inicio', { ascending: true });
  if (opcoes.limite) q = q.limit(opcoes.limite);
  return ok(await q) as unknown as Evento[];
}

export async function buscarEvento(id: string): Promise<Evento | null> {
  return (ok(await supabase.from('eventos').select('*').eq('id', id).maybeSingle()) as Evento | null) ?? null;
}

export type NovoEvento = Omit<Evento, 'id' | 'criado_por'>;

export async function criarEventos(eventos: NovoEvento[]) {
  ok(await supabase.from('eventos').insert(eventos));
}

export async function atualizarEvento(id: string, dados: Partial<NovoEvento>) {
  ok(await supabase.from('eventos').update(dados).eq('id', id));
}

export async function apagarEvento(id: string) {
  ok(await supabase.from('eventos').delete().eq('id', id));
}

export async function apagarSerieDesde(serieId: string, desde: string) {
  ok(await supabase.from('eventos').delete().eq('serie_id', serieId).gte('inicio', desde));
}

export async function listarPresencas(eventoIds: string[]): Promise<Presenca[]> {
  if (eventoIds.length === 0) return [];
  return ok(await supabase.from('presencas').select('evento_id,membro_id,status').in('evento_id', eventoIds)) as Presenca[];
}

export async function marcarPresenca(eventoId: string, membroId: string, status: StatusPresenca) {
  ok(await supabase.from('presencas').upsert(
    { evento_id: eventoId, membro_id: membroId, status, atualizado_em: new Date().toISOString() },
    { onConflict: 'evento_id,membro_id' },
  ));
}

export async function limparPresenca(eventoId: string, membroId: string) {
  ok(await supabase.from('presencas').delete().eq('evento_id', eventoId).eq('membro_id', membroId));
}

// ------------------------------------------------------------ avisos e conquistas

export async function listarAvisos(): Promise<Aviso[]> {
  return ok(await supabase.from('avisos').select('*').order('fixado', { ascending: false }).order('criado_em', { ascending: false }).limit(30)) as Aviso[];
}

export async function criarAviso(texto: string, lineupId: number | null, fixado: boolean) {
  ok(await supabase.from('avisos').insert({ texto, lineup_id: lineupId, fixado }));
}

export async function fixarAviso(id: string, fixado: boolean) {
  ok(await supabase.from('avisos').update({ fixado }).eq('id', id));
}

export async function apagarAviso(id: string) {
  ok(await supabase.from('avisos').delete().eq('id', id));
}

export async function listarConquistas(): Promise<Conquista[]> {
  return ok(await supabase.from('conquistas').select('id,titulo,data,lineup_id,resultado,premiacao,link').order('data', { ascending: false })) as Conquista[];
}

export async function criarConquista(c: Omit<Conquista, 'id'>) {
  ok(await supabase.from('conquistas').insert(c));
}

export async function apagarConquista(id: string) {
  ok(await supabase.from('conquistas').delete().eq('id', id));
}

// ------------------------------------------------------------ cups

export interface EquipeCompleta extends Equipe {
  membros: string[];
  quedas: (Queda & { elims: Record<string, number> })[];
}

async function completarEquipes(equipes: Equipe[]): Promise<EquipeCompleta[]> {
  if (equipes.length === 0) return [];
  const ids = equipes.map((e) => e.id);
  const [em, qd] = await Promise.all([
    supabase.from('cup_equipe_membros').select('equipe_id,membro_id').in('equipe_id', ids),
    supabase.from('cup_quedas').select('id,equipe_id,numero,colocacao,pontos_cup').in('equipe_id', ids).order('numero'),
  ]);
  const membros = ok(em) as EquipeMembro[];
  const quedas = ok(qd) as Queda[];
  const elims: Elim[] = quedas.length
    ? (ok(await supabase.from('cup_elims').select('queda_id,membro_id,elims').in('queda_id', quedas.map((q) => q.id))) as Elim[])
    : [];
  return equipes.map((e) => ({
    ...e,
    membros: membros.filter((m) => m.equipe_id === e.id).map((m) => m.membro_id),
    quedas: quedas
      .filter((q) => q.equipe_id === e.id)
      .map((q) => ({
        ...q,
        elims: Object.fromEntries(elims.filter((x) => x.queda_id === q.id).map((x) => [x.membro_id, x.elims])),
      })),
  }));
}

export async function listarEquipesDaCup(eventoId: string): Promise<EquipeCompleta[]> {
  const eq = ok(await supabase.from('cup_equipes').select('*').eq('evento_id', eventoId).order('criado_em')) as Equipe[];
  return completarEquipes(eq);
}

export async function listarEquipesDosEventos(eventoIds: string[]): Promise<Equipe[]> {
  if (eventoIds.length === 0) return [];
  return ok(await supabase.from('cup_equipes').select('*').in('evento_id', eventoIds)) as Equipe[];
}

export async function listarEquipesPorStatus(status: string[], limite = 30): Promise<EquipeCompleta[]> {
  const eq = ok(await supabase.from('cup_equipes').select('*').in('status', status).order('enviado_em', { ascending: false }).limit(limite)) as Equipe[];
  return completarEquipes(eq);
}

export async function listarResultadosPublicos(limite = 20): Promise<EquipeCompleta[]> {
  const eq = ok(await supabase.from('cup_equipes').select(COLS_EQUIPE_PUBLICA).eq('status', 'confirmada')
    .order('confirmado_em', { ascending: false }).limit(limite)) as unknown as Equipe[];
  return completarEquipes(eq);
}

export async function listarEventosPorIds(ids: string[], publico = false): Promise<Evento[]> {
  if (ids.length === 0) return [];
  return ok(await supabase.from('eventos').select(publico ? COLS_EVENTO_PUBLICO : '*').in('id', ids)) as unknown as Evento[];
}

export async function criarEquipe(eventoId: string, nome: string, membros: string[]): Promise<string> {
  return ok(await supabase.rpc('criar_equipe', { p_evento: eventoId, p_nome: nome, p_membros: membros })) as string;
}

export async function atualizarEquipe(id: string, dados: { nome?: string; corte?: number | null; premiacao?: string | null; print_path?: string | null }) {
  ok(await supabase.rpc('atualizar_equipe', { p_equipe: id, p_dados: dados }));
}

export async function salvarQueda(equipeId: string, numero: number, colocacao: number, pontos: number | null, elims: Record<string, number>) {
  ok(await supabase.rpc('salvar_queda', { p_equipe: equipeId, p_numero: numero, p_colocacao: colocacao, p_pontos: pontos, p_elims: elims }));
}

export async function apagarQueda(equipeId: string, numero: number) {
  ok(await supabase.rpc('apagar_queda', { p_equipe: equipeId, p_numero: numero }));
}

export async function enviarEquipe(id: string) {
  ok(await supabase.rpc('enviar_equipe', { p_equipe: id }));
}

export async function reabrirEnvio(id: string) {
  ok(await supabase.rpc('reabrir_envio', { p_equipe: id }));
}

export async function apagarEquipe(id: string) {
  ok(await supabase.rpc('apagar_equipe', { p_equipe: id }));
}

export async function simularPr(id: string): Promise<EstadoPr> {
  return ok(await supabase.rpc('simular_pr', { p_equipe: id })) as EstadoPr;
}

export async function confirmarEquipe(id: string): Promise<EstadoPr> {
  return ok(await supabase.rpc('confirmar_equipe', { p_equipe: id })) as EstadoPr;
}

export async function recusarEquipe(id: string, motivo: string) {
  ok(await supabase.rpc('recusar_equipe', { p_equipe: id, p_motivo: motivo }));
}

export async function estornarEquipe(id: string, motivo: string) {
  ok(await supabase.rpc('estornar_equipe', { p_equipe: id, p_motivo: motivo }));
}

/** Reduz o print (lado maior até 1600 px) antes de enviar. */
export async function comprimirImagem(arquivo: Blob): Promise<{ blob: Blob; ext: string }> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const tentar = (tipo: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, tipo, q));
  const webp = await tentar('image/webp', 0.82);
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' };
  const jpg = await tentar('image/jpeg', 0.85);
  if (!jpg) throw new Error('Não deu pra ler essa imagem.');
  return { blob: jpg, ext: 'jpg' };
}

export async function enviarPrint(equipeId: string, arquivo: Blob, anterior?: string | null): Promise<string> {
  const { blob, ext } = await comprimirImagem(arquivo);
  const caminho = `${equipeId}/${Date.now()}.${ext}`;
  ok(await supabase.storage.from(BUCKET_PRINTS).upload(caminho, blob, { contentType: blob.type, upsert: false }));
  await atualizarEquipe(equipeId, { print_path: caminho });
  if (anterior && anterior !== caminho) {
    await supabase.storage.from(BUCKET_PRINTS).remove([anterior]);
  }
  return caminho;
}

export async function urlDoPrint(caminho: string): Promise<string> {
  const r = ok(await supabase.storage.from(BUCKET_PRINTS).createSignedUrl(caminho, 3600)) as { signedUrl: string };
  return r.signedUrl;
}

// ------------------------------------------------------------ PR Rayo, temporadas e hall da fama

export async function listarMovimentos(membroId: string, limite = 200): Promise<Movimento[]> {
  return ok(await supabase.from('pr_movimentos').select('*').eq('membro_id', membroId).order('id', { ascending: false }).limit(limite)) as Movimento[];
}

export async function salvarPrConfig(cfg: PrConfig) {
  ok(await supabase.rpc('salvar_pr_config', { p_config: cfg }));
}

export async function novaTemporada(nome: string) {
  ok(await supabase.rpc('nova_temporada', { p_nome: nome }));
}

export async function listarTemporadas(): Promise<Temporada[]> {
  return ok(await supabase.from('temporadas').select('*').order('inicio', { ascending: false })) as Temporada[];
}

export async function listarHall(): Promise<HallFama[]> {
  return ok(await supabase.from('hall_fama').select('id,temporada_id,posicao,membro_id,nick,pr').order('temporada_id', { ascending: false }).order('posicao')) as HallFama[];
}

export async function minhasEquipes(membroId: string): Promise<string[]> {
  const r = ok(await supabase.from('cup_equipe_membros').select('equipe_id').eq('membro_id', membroId)) as { equipe_id: string }[];
  return r.map((x) => x.equipe_id);
}

export async function movimentosDaEquipe(equipeId: string): Promise<Movimento[]> {
  return ok(await supabase.from('pr_movimentos').select('*').eq('equipe_id', equipeId).order('id')) as Movimento[];
}

// ------------------------------------------------------------ x1

const COLS_X1_CONFIG = 'elo_inicial,k_calibracao,k_normal,jogos_calibracao,prazo_horas,intervalo_dias,max_abertos,pr_vitoria,pr_derrota,minimo_temporada';

export async function carregarX1Config(): Promise<X1Config | null> {
  return (ok(await supabase.from('x1_config').select(COLS_X1_CONFIG).maybeSingle()) as X1Config | null) ?? null;
}

export async function salvarX1Config(cfg: X1Config) {
  ok(await supabase.rpc('x1_salvar_config', { p_config: cfg }));
}

/** Ranking que o público vê: só posição e nick. */
export async function rankingX1Publico(): Promise<X1PosicaoPublica[]> {
  return ok(await supabase.rpc('x1_ranking_publico')) as X1PosicaoPublica[];
}

export async function listarElos(): Promise<X1Elo[]> {
  return ok(await supabase.from('x1_elo').select('membro_id,elo,jogos,vitorias,derrotas')) as X1Elo[];
}

export async function buscarMeuElo(membroId: string): Promise<X1Elo | null> {
  return (ok(await supabase.from('x1_elo').select('membro_id,elo,jogos,vitorias,derrotas').eq('membro_id', membroId).maybeSingle()) as X1Elo | null) ?? null;
}

export async function listarDesafiosAbertos(): Promise<X1Desafio[]> {
  return ok(await supabase.from('x1_desafios').select('*').in('status', ['pendente', 'aceito']).order('prazo')) as X1Desafio[];
}

export async function listarPartidasX1(opcoes: { limite?: number; comEstornadas?: boolean; jogos?: string[] } = {}): Promise<X1Partida[]> {
  let q = supabase.from('x1_partidas').select('*');
  if (!opcoes.comEstornadas) q = q.is('estornado_em', null);
  if (opcoes.jogos) {
    if (opcoes.jogos.length === 0) return [];
    q = q.in('torneio_jogo_id', opcoes.jogos);
  }
  q = q.order('ordem', { ascending: false });
  if (opcoes.limite) q = q.limit(opcoes.limite);
  return ok(await q) as X1Partida[];
}

export async function desafiar(membroId: string): Promise<string> {
  return ok(await supabase.rpc('x1_desafiar', { p_desafiado: membroId })) as string;
}

export async function aceitarDesafio(id: string, modo: ModoX1) {
  ok(await supabase.rpc('x1_aceitar', { p_desafio: id, p_modo: modo }));
}

export async function cancelarDesafio(id: string) {
  ok(await supabase.rpc('x1_cancelar', { p_desafio: id }));
}

export async function lancarResultadoX1(desafio: string, vencedor: string, placarV: number, placarP: number, modo: ModoX1 | null) {
  ok(await supabase.rpc('x1_lancar_resultado', { p_desafio: desafio, p_vencedor: vencedor, p_placar_v: placarV, p_placar_p: placarP, p_modo: modo }));
}

export async function aplicarWo(desafio: string, ausente: string) {
  ok(await supabase.rpc('x1_aplicar_wo', { p_desafio: desafio, p_ausente: ausente }));
}

export async function estornarX1(partida: string, motivo: string) {
  ok(await supabase.rpc('x1_estornar', { p_partida: partida, p_motivo: motivo }));
}

export async function listarTorneios(): Promise<X1Torneio[]> {
  return ok(await supabase.from('x1_torneios').select('id,nome,modo,primeiro_a,inicio,status,campeao,criado_em').order('inicio', { ascending: false }).limit(30)) as X1Torneio[];
}

export interface TorneioCompleto {
  torneio: X1Torneio;
  jogadores: X1TorneioJogador[];
  jogos: X1TorneioJogo[];
  partidas: X1Partida[];
}

export async function buscarTorneio(id: string): Promise<TorneioCompleto | null> {
  const t = ok(await supabase.from('x1_torneios').select('id,nome,modo,primeiro_a,inicio,status,campeao,criado_em').eq('id', id).maybeSingle()) as X1Torneio | null;
  if (!t) return null;
  const [j, g] = await Promise.all([
    supabase.from('x1_torneio_jogadores').select('torneio_id,membro_id,semente').eq('torneio_id', id),
    supabase.from('x1_torneio_jogos').select('id,torneio_id,rodada,posicao,jogador_a,jogador_b,vencedor,bye').eq('torneio_id', id).order('rodada').order('posicao'),
  ]);
  const jogos = ok(g) as X1TorneioJogo[];
  const partidas = await listarPartidasX1({ jogos: jogos.map((x) => x.id) });
  return { torneio: t, jogadores: ok(j) as X1TorneioJogador[], jogos, partidas };
}

export async function criarTorneio(nome: string, modo: ModoX1, primeiroA: number, inicio: string): Promise<string> {
  return ok(await supabase.rpc('x1_criar_torneio', { p_nome: nome, p_modo: modo, p_primeiro_a: primeiroA, p_inicio: inicio })) as string;
}

export async function inscricaoTorneio(torneio: string, membro: string, dentro: boolean) {
  ok(await supabase.rpc('x1_inscricao', { p_torneio: torneio, p_membro: membro, p_dentro: dentro }));
}

export async function gerarChave(torneio: string) {
  ok(await supabase.rpc('x1_gerar_chave', { p_torneio: torneio }));
}

export async function desfazerChave(torneio: string) {
  ok(await supabase.rpc('x1_desfazer_chave', { p_torneio: torneio }));
}

export async function resultadoTorneio(jogo: string, vencedor: string, placarV: number | null, placarP: number | null, wo: boolean) {
  ok(await supabase.rpc('x1_resultado_torneio', { p_jogo: jogo, p_vencedor: vencedor, p_placar_v: placarV, p_placar_p: placarP, p_wo: wo }));
}

export async function apagarTorneio(torneio: string) {
  ok(await supabase.rpc('x1_apagar_torneio', { p_torneio: torneio }));
}

/** Campeões x1 das temporadas. O público lê só a temporada e o nick. */
export async function listarCampeoesX1(publico: boolean): Promise<X1Campeao[]> {
  return ok(await supabase.from('x1_campeoes').select(publico ? 'temporada_id,nick' : 'temporada_id,nick,elo,jogos,membro_id')) as X1Campeao[];
}
