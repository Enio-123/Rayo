-- Testes do x1 com Elo. Rodar depois de rayo.sql, no mesmo banco (usa os membros e a temporada de lá):
--   psql -v ON_ERROR_STOP=1 -q -o /dev/null -f supabase/tests/x1.sql
-- Membros ativos vindos de rayo.sql: u1 dono, u2 StaffUm (staff), u3 Lemzin, u4 Beto, u5 Caio, u7 Outro, u8 Zero.
-- u6 continua pendente. Regras do PR no fim de rayo.sql: Faísca 0, Descarga 100, Trovão 600, margem 30.
\set ON_ERROR_STOP 1

\set u1 '00000000-0000-0000-0000-000000000001'
\set u2 '00000000-0000-0000-0000-000000000002'
\set u3 '00000000-0000-0000-0000-000000000003'
\set u4 '00000000-0000-0000-0000-000000000004'
\set u5 '00000000-0000-0000-0000-000000000005'
\set u6 '00000000-0000-0000-0000-000000000006'
\set u7 '00000000-0000-0000-0000-000000000007'
\set u8 '00000000-0000-0000-0000-000000000008'
\set super 'reset role;'
\set anon 'reset role; select set_config(''request.jwt.claim.sub'', '''', false); set role anon;'
\set como2 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000002'', false); set role authenticated;'
\set como3 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000003'', false); set role authenticated;'
\set como4 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000004'', false); set role authenticated;'
\set como5 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000005'', false); set role authenticated;'
\set como6 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000006'', false); set role authenticated;'
\set como7 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000007'', false); set role authenticated;'
\set como8 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000008'', false); set role authenticated;'

:super
create function teste.elo(p uuid) returns integer language sql stable security definer set search_path = '' as $$
  select elo from public.x1_elo where membro_id = p $$;
create function teste.jogos(p uuid) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select jogos from public.x1_elo where membro_id = p), 0) $$;
grant execute on function teste.elo(uuid), teste.jogos(uuid) to anon, authenticated;

-- ------------------------------------------------------------ conta do Elo
select teste.confere(public.x1_delta_elo(1000, 1000, 1, 40) = 20, 'Elo igual, K 40: vitória vale 20');
select teste.confere(public.x1_delta_elo(1000, 1000, 0, 40) = -20, 'Elo igual, K 40: derrota tira 20');
select teste.confere(public.x1_delta_elo(1000, 1200, 1, 20) = 15, 'ganhar de quem tem 200 a mais vale 15 com K 20');
select teste.confere(public.x1_delta_elo(1200, 1000, 0, 20) = -15, 'perder pra quem tem 200 a menos tira 15');
select teste.confere(public.x1_delta_elo(1200, 1000, 1, 20) = 5, 'ganhar do mais fraco vale pouco');
select teste.confere(public.x1_ordem_chave(8) = array[1,8,4,5,2,7,3,6], 'sementes da chave de 8');
select teste.confere(public.x1_ordem_chave(2) = array[1,2], 'sementes da chave de 2');

-- ------------------------------------------------------------ quem pode o quê
:anon
select teste.confere((select elo_inicial from public.x1_config) = 1000, 'público vê as regras do x1');
select teste.confere((select count(*) from public.x1_ranking_publico()) = 0, 'ranking público começa vazio');
select teste.falha($$select * from public.x1_elo$$, 'permission denied');
select teste.falha($$select * from public.x1_desafios$$, 'permission denied');
select teste.falha($$select * from public.x1_partidas$$, 'permission denied');
select teste.falha($$select * from public.x1_torneios$$, 'permission denied');
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u4'), 'permission denied');
select teste.falha($$select public.x1_delta_elo(1, 1, 1, 1)$$, 'permission denied');
select teste.falha($$select public._x1_recalcular()$$, 'permission denied');

:como6
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u4'), 'ainda não foi liberado');
select teste.confere((select count(*) from public.x1_desafios) = 0, 'pendente não vê desafios');

:como3
select teste.falha(format($$select public._x1_registrar(%L, %L, 7, 0, 'box_fight', false, null, null)$$, :'u3', :'u4'), 'permission denied');
select teste.falha($$select public._x1_recalcular()$$, 'permission denied');
select teste.falha(format($$insert into public.x1_desafios (desafiante, desafiado, prazo) values (%L, %L, now())$$, :'u3', :'u4'), 'permission denied');
select teste.falha($$update public.x1_config set pr_vitoria = 50$$, 'permission denied');
select teste.falha($$select public.x1_salvar_config('{"pr_vitoria":50}')$$, 'Só a staff');

-- ------------------------------------------------------------ desafio, aceite e resultado
:como3
select set_config('teste.d1', public.x1_desafiar(:'u4')::text, false);
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u3'), 'você mesmo');
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u6'), 'não está ativo');
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u4'), 'já têm um desafio aberto');
:como4
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u3'), 'já têm um desafio aberto');
:super
select teste.confere((select status = 'pendente' and modo is null and prazo between now() + interval '47 hours' and now() + interval '49 hours'
                        from public.x1_desafios where id = teste.v('d1')), 'desafio pendente com 48 h de prazo');
:como5
select teste.falha($$select public.x1_aceitar(teste.v('d1'), 'box_fight')$$, 'Só quem foi desafiado');
select teste.confere((select count(*) from public.x1_desafios) = 1, 'membro ativo vê os desafios da org');
:como4
select teste.falha($$select public.x1_aceitar(teste.v('d1'), 'solo')$$, 'Escolha o modo');
select public.x1_aceitar(teste.v('d1'), 'box_fight');
select teste.falha($$select public.x1_aceitar(teste.v('d1'), 'box_fight')$$, 'não está esperando');
:como3
select teste.falha($$select public.x1_cancelar(teste.v('d1'))$$, 'só antes do aceite');
select teste.falha(format($$select public.x1_lancar_resultado(teste.v('d1'), %L, 7, 4, null)$$, :'u3'), 'Só a staff');
:como2
select teste.falha(format($$select public.x1_lancar_resultado(teste.v('d1'), %L, 7, 4, null)$$, :'u5'), 'um dos dois do desafio');
select teste.falha(format($$select public.x1_lancar_resultado(teste.v('d1'), %L, 4, 7, null)$$, :'u4'), 'Placar inválido');
select teste.falha(format($$select public.x1_lancar_resultado(teste.v('d1'), %L, 21, 0, null)$$, :'u4'), 'Placar inválido');
select set_config('teste.p1', public.x1_lancar_resultado(teste.v('d1'), :'u4', 7, 4, null)::text, false);
:super
-- Os dois calibrando (K 40), Elo igual: +20 e −20. PR: Beto 29 + 3, Lem 43 − 1.
select teste.confere(teste.elo(:'u4') = 1020 and teste.elo(:'u3') = 980, 'Elo depois do primeiro x1');
select teste.confere(teste.pr(:'u4') = 32 and teste.pr(:'u3') = 42, 'x1 mexe um pouco no PR');
select teste.confere((select status = 'concluido' and modo = 'box_fight' from public.x1_desafios where id = teste.v('d1')), 'desafio concluído');
select teste.confere((select delta_vencedor = 20 and delta_perdedor = -20 and elo_vencedor_antes = 1000 and placar_vencedor = 7
                             and placar_perdedor = 4 and pr_vencedor = 3 and pr_perdedor = -1 and lancado_por = :'u2'
                        from public.x1_partidas where id = teste.v('p1')), 'partida guarda Elo, placar, PR e quem lançou');
select teste.confere((select count(*) from public.pr_movimentos where x1_partida_id = teste.v('p1') and tipo = 'ajuste') = 2, 'PR do x1 no histórico');
select teste.confere((select detalhe->>'placar' from public.pr_movimentos where x1_partida_id = teste.v('p1') and membro_id = :'u3') = '4 x 7',
                     'placar do ponto de vista de quem perdeu');
:como3
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u4'), 'jogaram um x1 há pouco');
select teste.confere((select count(*) from public.pr_movimentos where x1_partida_id is not null) = 2, 'membro ativo vê o histórico com o x1');

-- ------------------------------------------------------------ limite de desafios abertos e W.O.
:como5
select set_config('teste.d2', public.x1_desafiar(:'u3')::text, false);
select set_config('teste.d3', public.x1_desafiar(:'u7')::text, false);
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u8'), 'Você já tem 2 desafios abertos');
:como8
select teste.falha(format($$select public.x1_desafiar(%L)$$, :'u5'), 'Caio já tem 2 desafios abertos');
:como3
select teste.falha($$select public.x1_aplicar_wo(teste.v('d2'), auth.uid())$$, 'Só a staff');
:como2
select teste.falha(format($$select public.x1_aplicar_wo(teste.v('d2'), %L)$$, :'u8'), 'um dos dois do desafio');
select set_config('teste.p2', public.x1_aplicar_wo(teste.v('d2'), :'u3')::text, false);
:super
-- Caio 1000 (0 jogos) x Lem 980 (1 jogo), K 40 pros dois: Caio +19, Lem −19.
select teste.confere(teste.elo(:'u5') = 1019 and teste.elo(:'u3') = 961, 'W.O. conta como derrota no Elo');
select teste.confere(teste.pr(:'u5') = 123 and teste.pr(:'u3') = 41, 'W.O. conta como derrota no PR');
select teste.confere((select wo and placar_vencedor is null and vencedor = :'u5' from public.x1_partidas where id = teste.v('p2')), 'partida por W.O.');
select teste.confere((select status from public.x1_desafios where id = teste.v('d2')) = 'wo', 'desafio fechado por W.O.');
:como7
select teste.falha($$select public.x1_cancelar(teste.v('d3'))$$, 'Só quem desafiou');
:como5
select public.x1_cancelar(teste.v('d3'));
select teste.confere((select status from public.x1_desafios where id = teste.v('d3')) = 'cancelado', 'quem desafiou cancela antes do aceite');
select teste.falha($$select public.x1_cancelar(teste.v('d3'))$$, 'já foi encerrado');

-- ------------------------------------------------------------ ranking público
:anon
select teste.confere((select string_agg(posicao || ':' || nick, ',' order by posicao) from public.x1_ranking_publico()) = '1:Beto,2:Caio,3:Lemzin',
                     'público vê só posição e nick, por Elo');

-- ------------------------------------------------------------ estorno refaz tudo
:como3
select teste.falha($$select public.x1_estornar(teste.v('p1'), 'x')$$, 'Só a staff');
:como2
select public.x1_estornar(teste.v('p1'), 'Lancei o vencedor errado');
:super
-- Sobra só o W.O. (Caio x Lem, os dois em 1000): Caio 1020, Lem 980. Beto sai do ranking.
select teste.confere(teste.elo(:'u5') = 1020 and teste.elo(:'u3') = 980 and teste.elo(:'u4') is null, 'estorno refaz o Elo de todo mundo');
select teste.confere(teste.pr(:'u4') = 29 and teste.pr(:'u3') = 42, 'estorno devolve o PR');
select teste.confere((select status = 'aceito' and modo = 'box_fight' from public.x1_desafios where id = teste.v('d1')), 'desafio volta pra staff lançar o certo');
select teste.confere((select estornado_em is not null and motivo_estorno = 'Lancei o vencedor errado' from public.x1_partidas where id = teste.v('p1')), 'estorno registrado');
:como2
select teste.falha($$select public.x1_estornar(teste.v('p1'), 'de novo')$$, 'não está valendo');
select set_config('teste.p3', public.x1_lancar_resultado(teste.v('d1'), :'u3', 7, 5, null)::text, false);
:super
-- Lem 980 (1 jogo) x Beto 1000 (0 jogos), K 40: Lem +21, Beto −21. PR: Lem 42 + 3, Beto 29 − 1.
select teste.confere(teste.elo(:'u3') = 1001 and teste.elo(:'u4') = 979, 'resultado certo depois do estorno');
select teste.confere(teste.pr(:'u3') = 45 and teste.pr(:'u4') = 28, 'PR certo depois do estorno');

-- ------------------------------------------------------------ regras do x1
:como2
select teste.falha($$select public.x1_salvar_config('{"k_calibracao":500}')$$, 'K: de 1 a 100');
select teste.falha($$select public.x1_salvar_config('{"prazo_horas":0}')$$, 'Prazo do desafio');
select public.x1_salvar_config('{"elo_inicial":1200}');
:super
-- Tudo refeito começando de 1200: Caio 1220, Lem 1180 e depois Lem 1201, Beto 1179.
select teste.confere(teste.elo(:'u5') = 1220 and teste.elo(:'u3') = 1201 and teste.elo(:'u4') = 1179, 'mudar o Elo inicial refaz o ranking');
:como2
select public.x1_salvar_config('{"elo_inicial":1000,"intervalo_dias":0,"pr_vitoria":3,"pr_derrota":1}');
:super
select teste.confere(teste.elo(:'u5') = 1020 and teste.elo(:'u3') = 1001 and teste.elo(:'u4') = 979, 'voltar a regra volta o ranking');
select teste.confere((select intervalo_dias from public.x1_config) = 0, 'intervalo salvo');

-- ------------------------------------------------------------ torneio com chave
:como3
select teste.falha($$select public.x1_criar_torneio('Copa x1', 'box_fight', 3, now() + interval '1 day')$$, 'Só a staff');
:como2
select teste.falha($$select public.x1_criar_torneio('C', 'box_fight', 3, now())$$, 'nome de 2 a 60');
select teste.falha($$select public.x1_criar_torneio('Copa x1', 'solo', 3, now())$$, 'modo do torneio');
select set_config('teste.t1', public.x1_criar_torneio(' Copa x1 da Rayo ', 'box_fight', 3, now() + interval '1 day')::text, false);
:como3
select public.x1_inscricao(teste.v('t1'), auth.uid(), true);
select teste.falha(format($$select public.x1_inscricao(teste.v('t1'), %L, true)$$, :'u7'), 'Só a staff inscreve');
:como4
select public.x1_inscricao(teste.v('t1'), auth.uid(), true);
select public.x1_inscricao(teste.v('t1'), auth.uid(), true);
:como6
select teste.falha($$select public.x1_inscricao(teste.v('t1'), auth.uid(), true)$$, 'ainda não foi liberado');
:como2
select public.x1_inscricao(teste.v('t1'), :'u5', true);
select public.x1_inscricao(teste.v('t1'), :'u7', true);
select public.x1_inscricao(teste.v('t1'), :'u7', false);
select teste.confere((select count(*) from public.x1_torneio_jogadores where torneio_id = teste.v('t1')) = 3, 'três inscritos');
select teste.falha($$select public.x1_resultado_torneio(gen_random_uuid(), auth.uid(), 3, 0, false)$$, 'Jogo não encontrado');
select public.x1_gerar_chave(teste.v('t1'));
:super
-- Sementes pelo Elo: 1 Caio (1020), 2 Lem (1001), 3 Beto (979). Chave de 4: Caio passa direto; Lem x Beto.
select teste.confere((select string_agg(semente || ':' || membro_id, ',' order by semente) from public.x1_torneio_jogadores where torneio_id = teste.v('t1'))
                     = format('1:%s,2:%s,3:%s', :'u5', :'u3', :'u4'), 'sementes pelo Elo');
select teste.confere((select count(*) from public.x1_torneio_jogos where torneio_id = teste.v('t1')) = 3, 'chave de 4 tem 3 jogos');
select teste.confere((select bye and vencedor = :'u5' from public.x1_torneio_jogos where torneio_id = teste.v('t1') and rodada = 1 and posicao = 1), 'semente 1 passa direto');
select teste.confere((select jogador_a = :'u5' and jogador_b is null from public.x1_torneio_jogos where torneio_id = teste.v('t1') and rodada = 2), 'quem passou direto já está na final');
select teste.confere((select jogador_a = :'u3' and jogador_b = :'u4' from public.x1_torneio_jogos where torneio_id = teste.v('t1') and rodada = 1 and posicao = 2), 'Lem x Beto na primeira rodada');
select teste.confere((select status from public.x1_torneios where id = teste.v('t1')) = 'andamento', 'torneio em andamento');
select set_config('teste.j1', (select id::text from public.x1_torneio_jogos where torneio_id = teste.v('t1') and rodada = 1 and posicao = 2), false);
select set_config('teste.jf', (select id::text from public.x1_torneio_jogos where torneio_id = teste.v('t1') and rodada = 2), false);
:como7
select teste.falha($$select public.x1_inscricao(teste.v('t1'), auth.uid(), true)$$, 'já fecharam');
:como2
select teste.falha($$select public.x1_gerar_chave(teste.v('t1'))$$, 'já foi montada');
select teste.falha(format($$select public.x1_resultado_torneio(teste.v('jf'), %L, 3, 1, false)$$, :'u5'), 'espera os dois jogadores');
select teste.falha(format($$select public.x1_resultado_torneio(teste.v('j1'), %L, 3, 1, false)$$, :'u5'), 'um dos dois do jogo');
select set_config('teste.pt1', public.x1_resultado_torneio(teste.v('j1'), :'u4', 3, 2, false)::text, false);
:super
-- Beto 979 (1 jogo) x Lem 1001 (2 jogos), K 40: Beto +21, Lem −21.
select teste.confere(teste.elo(:'u4') = 1000 and teste.elo(:'u3') = 980, 'jogo de torneio vale Elo');
select teste.confere((select jogador_b from public.x1_torneio_jogos where id = teste.v('jf')) = :'u4', 'vencedor avança na chave');
:como2
select teste.falha($$select public.x1_desfazer_chave(teste.v('t1'))$$, 'já tem jogo valendo');
select set_config('teste.ptf', public.x1_resultado_torneio(teste.v('jf'), :'u5', null, null, true)::text, false);
:super
select teste.confere((select status = 'encerrado' and campeao = :'u5' from public.x1_torneios where id = teste.v('t1')), 'final por W.O. fecha o torneio');
:como2
select teste.falha($$select public.x1_estornar(teste.v('pt1'), 'x')$$, 'jogo seguinte dessa chave já tem resultado');
select public.x1_estornar(teste.v('ptf'), 'Caio apareceu e eles jogaram');
:super
select teste.confere((select status = 'andamento' and campeao is null from public.x1_torneios where id = teste.v('t1')), 'estornar a final reabre o torneio');
select teste.confere((select vencedor is null from public.x1_torneio_jogos where id = teste.v('jf')), 'final sem vencedor de novo');
:como2
select public.x1_resultado_torneio(teste.v('jf'), :'u5', 3, 0, false);
select teste.falha($$select public.x1_apagar_torneio(teste.v('t1'))$$, 'já tem jogo valendo');
:super
-- Caio 1020 (1 jogo) x Beto 1000 (2 jogos), K 40: Caio +19 = 1039, Beto −19 = 981.
select teste.confere((select campeao from public.x1_torneios where id = teste.v('t1')) = :'u5', 'campeão do torneio');
select teste.confere(teste.elo(:'u5') = 1039 and teste.elo(:'u4') = 981, 'Elo depois da final');

-- Torneio desmontado antes de valer e depois apagado.
:como2
select set_config('teste.t2', public.x1_criar_torneio('Treino x1', 'zone_wars', 5, now() + interval '2 days')::text, false);
select teste.falha($$select public.x1_gerar_chave(teste.v('t2'))$$, 'pelo menos 2 inscritos');
select public.x1_inscricao(teste.v('t2'), :'u7', true);
select public.x1_inscricao(teste.v('t2'), :'u8', true);
select public.x1_gerar_chave(teste.v('t2'));
select public.x1_desfazer_chave(teste.v('t2'));
:super
select teste.confere((select status from public.x1_torneios where id = teste.v('t2')) = 'inscricoes'
                     and (select count(*) from public.x1_torneio_jogos where torneio_id = teste.v('t2')) = 0, 'chave desmontada volta pras inscrições');
:como2
select public.x1_apagar_torneio(teste.v('t2'));
:super
select teste.confere((select count(*) from public.x1_torneios where id = teste.v('t2')) = 0, 'torneio sem jogo apagado');

-- ------------------------------------------------------------ campeão x1 da temporada
-- Na Temporada 2 (aberta desde rayo.sql), valendo: W.O. Caio x Lem, Lem x Beto, Beto x Lem (torneio) e Caio x Beto (final).
-- Jogos: Lem 3, Beto 3, Caio 2. Mínimo 3, então o Caio fica de fora mesmo se tiver o maior Elo.
:como2
select public.nova_temporada('Temporada 3');
:super
select teste.confere((select count(*) from public.x1_campeoes) = 1, 'temporada fechada tem campeão x1');
select teste.confere((select c.membro_id = (select e.membro_id from public.x1_elo e where e.membro_id in (:'u3', :'u4') order by e.elo desc limit 1)
                        and c.jogos = 3
                        from public.x1_campeoes c), 'campeão = maior Elo entre quem jogou o mínimo');
select teste.confere((select elo from public.x1_elo where membro_id = :'u5') > (select elo from public.x1_campeoes), 'Caio tem mais Elo mas jogou menos que o mínimo');
select teste.confere((select count(*) from public.x1_elo) = 3, 'o Elo não zera na temporada nova');
:anon
select teste.confere((select count(*) from (select temporada_id, nick from public.x1_campeoes) c) = 1, 'público vê o campeão x1 no hall');
select teste.falha($$select elo from public.x1_campeoes$$, 'permission denied');
:super

\echo 'Rayo x1: todos os testes do banco passaram.'
