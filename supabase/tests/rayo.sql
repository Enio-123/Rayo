-- Testes da Rayo: regras do PR Rayo, cups, cargos e quem vê o quê.
-- Rodar depois de supabase-local.sql e da migração, como superusuário:
--   psql -v ON_ERROR_STOP=1 -q -o /dev/null -f supabase/tests/rayo.sql
\set ON_ERROR_STOP 1

create schema teste;
grant usage on schema teste to anon, authenticated;

create function teste.confere(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU: %', p_msg; end if;
end $$;

create function teste.falha(p_sql text, p_trecho text) returns void language plpgsql as $$
declare v text;
begin
  begin
    execute p_sql;
  exception when others then
    v := sqlstate || ' ' || sqlerrm;
  end;
  if v is null then raise exception 'FALHOU: deveria dar erro: %', p_sql; end if;
  if position(lower(p_trecho) in lower(v)) = 0 then
    raise exception 'FALHOU: esperava "%", veio "%" em: %', p_trecho, v, p_sql;
  end if;
end $$;

create function teste.v(p text) returns uuid language sql stable as $$ select current_setting('teste.' || p)::uuid $$;
create function teste.pr(p uuid) returns integer language sql stable security definer set search_path = '' as $$ select pr from public.membros where id = p $$;
create function teste.div(p uuid) returns integer language sql stable security definer set search_path = '' as $$ select divisao from public.membros where id = p $$;
grant execute on all functions in schema teste to anon, authenticated;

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
\set como1 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000001'', false); set role authenticated;'
\set como2 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000002'', false); set role authenticated;'
\set como3 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000003'', false); set role authenticated;'
\set como4 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000004'', false); set role authenticated;'
\set como5 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000005'', false); set role authenticated;'
\set como6 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000006'', false); set role authenticated;'
\set como7 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000007'', false); set role authenticated;'
\set como8 'reset role; select set_config(''request.jwt.claim.sub'', ''00000000-0000-0000-0000-000000000008'', false); set role authenticated;'

-- ------------------------------------------------------------ cadastro pelo Discord
insert into auth.users (id, email, raw_user_meta_data) values
  (:'u1', 'enio@exemplo.com', '{"custom_claims":{"global_name":"Enio"},"full_name":"enio_user","avatar_url":"https://cdn.discordapp.com/avatars/1/a.png"}'),
  (:'u2', 'staff@exemplo.com', '{"full_name":"Staff Um"}'),
  (:'u3', 'lem@exemplo.com', '{"name":"lem"}'),
  (:'u4', 'beto@exemplo.com', '{"user_name":"beto"}'),
  (:'u5', 'caio@exemplo.com', '{}'),
  (:'u6', 'pend@exemplo.com', '{"name":"pendente","avatar_url":"http://inseguro.com/a.png"}'),
  (:'u7', 'outro@exemplo.com', '{"name":"outro"}'),
  (:'u8', 'zero@exemplo.com', '{"name":"zero"}');

select teste.confere((select count(*) from public.membros where status = 'pendente' and cargo = 'jogador') = 8, 'todo login novo vira membro pendente');
select teste.confere((select discord_nome from public.membros where id = :'u1') = 'Enio', 'nome de exibição do Discord tem prioridade');
select teste.confere((select avatar_url from public.membros where id = :'u1') like 'https://cdn.discordapp.com/%', 'avatar https guardado');
select teste.confere((select discord_nome from public.membros where id = :'u5') = 'caio', 'sem nome usa o começo do e-mail');
select teste.confere((select avatar_url from public.membros where id = :'u6') is null, 'avatar sem https é ignorado');
select teste.confere((select count(*) from public.lineups) = 4, '4 line-ups reais');
select teste.confere((select string_agg(nome, ' > ' order by ordem) from public.lineups) = 'Rayo Principal A > Rayo Elite B > Rayo Principal B > Rayo Academy', 'ordem das line-ups');

-- ------------------------------------------------------------ código de dono
insert into privado.config values ('codigo_dono', extensions.crypt('RAYO-TESTE-123', extensions.gen_salt('bf', 6)));
:anon
select teste.falha($$select public.reivindicar_dono('RAYO-TESTE-123')$$, 'permission denied');
select teste.falha($$select * from privado.config$$, 'permission denied');
select teste.confere(not public.ha_dono(), 'ainda sem dono');
:como3
select teste.falha($$select public.reivindicar_dono('errado')$$, 'Código incorreto');
:como1
select teste.confere(public.reivindicar_dono('  RAYO-TESTE-123 '), 'dono reivindicado com o código');
:super
select teste.confere((select cargo || '/' || status from public.membros where id = :'u1') = 'dono/ativo', 'Enio vira dono ativo');
select teste.confere((select count(*) from privado.config) = 0, 'código apagado depois do uso');
:como3
select teste.falha($$select public.reivindicar_dono('RAYO-TESTE-123')$$, 'já tem dono');

-- ------------------------------------------------------------ cargos e membros
:como1
select public.staff_atualizar_membro(:'u2', '{"status":"ativo","cargo":"staff","lineup_id":1,"nick":"StaffUm"}');
:como2
select public.staff_atualizar_membro(:'u3', '{"status":"ativo","lineup_id":1,"nick":"Lem","funcao":"igl"}');
select public.staff_atualizar_membro(:'u4', '{"status":"ativo","lineup_id":1,"nick":"Beto"}');
select public.staff_atualizar_membro(:'u5', '{"status":"ativo","lineup_id":1,"nick":"Caio"}');
select public.staff_atualizar_membro(:'u7', '{"status":"ativo","lineup_id":2,"nick":"Outro"}');
select public.staff_atualizar_membro(:'u8', '{"status":"ativo","lineup_id":4,"nick":"Zero"}');
select teste.falha(format($$select public.staff_atualizar_membro(%L, '{"cargo":"staff"}')$$, :'u3'), 'Só o dono');
select teste.falha(format($$select public.staff_atualizar_membro(%L, '{"status":"inativo"}')$$, :'u1'), 'Só o dono');
select teste.falha(format($$select public.staff_atualizar_membro(%L, '{"status":"banido"}')$$, :'u3'), 'check');
:como1
select teste.falha(format($$select public.staff_atualizar_membro(%L, '{"cargo":"staff"}')$$, :'u1'), 'pelo menos um dono');
:como3
select teste.falha(format($$select public.staff_atualizar_membro(%L, '{"nick":"Hack"}')$$, :'u4'), 'Só a staff');
select teste.falha(format($$update public.membros set pr = 9999 where id = %L$$, :'u3'), 'permission denied');
select teste.falha(format($$update public.membros set cargo = 'dono' where id = %L$$, :'u3'), 'permission denied');
update public.membros set nick = '  Lemzin ', epic_nick = 'LEM 666' where id = :'u3';
with u as (update public.membros set nick = 'Hack' where id = :'u4' returning 1)
select teste.confere((select count(*) from u) = 0, 'ninguém muda o perfil dos outros');
:super
select teste.confere((select nick from public.membros where id = :'u3') = 'Lemzin', 'nick sem espaços nas pontas');
:como4
select teste.falha($$update public.membros set nick = 'LEMZIN' where id = auth.uid()$$, 'membros_nick_unico');

-- ------------------------------------------------------------ agenda, avisos e conquistas
:como2
insert into public.eventos (id, tipo, titulo, inicio, lineup_id)
  values ('e0000000-0000-0000-0000-000000000001', 'treino', 'Treino da Principal A', now() + interval '1 day', 1);
insert into public.eventos (id, tipo, titulo, inicio, formato, quedas, link)
  values ('e0000000-0000-0000-0000-000000000002', 'cup_comunidade', 'Cup da Comunidade', now() + interval '2 days', 'trio', 6, 'https://exemplo.com/cup');
insert into public.eventos (id, tipo, titulo, inicio, formato, quedas)
  values ('e0000000-0000-0000-0000-000000000003', 'cup_oficial', 'Victory Cup', now() + interval '3 days', 'duo', 10);
insert into public.eventos (id, tipo, titulo, inicio, formato, quedas)
  values ('e0000000-0000-0000-0000-000000000004', 'cup_comunidade', 'Cup Solo', now() + interval '4 days', 'solo', 30);
insert into public.avisos (texto, fixado) values ('Treino amanhã às 20h, chega 10 min antes.', true);
insert into public.conquistas (titulo, data, resultado) values ('Cup da Comunidade de novembro', current_date, 'Top 3');
select teste.falha(format($$insert into public.eventos (tipo, titulo, inicio, criado_por) values ('treino', 'Falso', now(), %L)$$, :'u1'), 'row-level security');
insert into public.lineups (nome, ordem) values ('Rayo Teste', 9);
delete from public.lineups where nome = 'Rayo Teste';
:como3
select teste.falha($$insert into public.eventos (tipo, titulo, inicio) values ('treino', 'Treino falso', now())$$, 'row-level security');
select teste.falha($$insert into public.avisos (texto) values ('oi')$$, 'row-level security');
select teste.falha($$insert into public.lineups (nome) values ('Rayo Hack')$$, 'row-level security');
select teste.confere((select count(*) from public.eventos) = 4, 'membro ativo vê a agenda toda');
select teste.confere((select count(*) from public.avisos) = 1, 'membro ativo vê os avisos');
insert into public.presencas (evento_id, membro_id, status) values ('e0000000-0000-0000-0000-000000000001', :'u3', 'vou');
update public.presencas set status = 'atraso' where membro_id = :'u3';
select teste.falha(format($$insert into public.presencas (evento_id, membro_id, status) values ('e0000000-0000-0000-0000-000000000001', %L, 'vou')$$, :'u4'), 'row-level security');
:como4
select teste.confere((select status from public.presencas where membro_id = :'u3') = 'atraso', 'presença dos outros visível pra quem é ativo');
with u as (update public.presencas set status = 'nao_vou' where membro_id = :'u3' returning 1)
select teste.confere((select count(*) from u) = 0, 'ninguém muda a presença dos outros');

:como6
select teste.confere((select count(*) from public.eventos) = 3, 'pendente vê só as cups');
select teste.confere((select count(*) from public.avisos) = 0, 'pendente não vê avisos');
select teste.confere((select count(*) from public.presencas) = 0, 'pendente não vê presença');
select teste.confere((select count(*) from public.membros) = 8, 'pendente vê os 7 ativos e a si mesmo');
select teste.falha($$insert into public.presencas (evento_id, membro_id, status) values ('e0000000-0000-0000-0000-000000000001', auth.uid(), 'vou')$$, 'row-level security');
select teste.falha($$select public.criar_equipe('e0000000-0000-0000-0000-000000000002', 'X', array[auth.uid()])$$, 'ainda não foi liberado');

:anon
select teste.confere((select count(*) from public.membros) = 7, 'público vê só os 7 ativos');
select teste.confere((select count(*) from public.membros where nick is not null) = 6, 'público lê nick (o dono ainda não pôs o dele)');
select teste.falha($$select epic_nick from public.membros$$, 'permission denied');
select teste.falha($$select discord_nome from public.membros$$, 'permission denied');
select teste.confere((select count(*) from public.eventos) = 3, 'público vê só as cups');
select teste.falha($$select link from public.eventos$$, 'permission denied');
select teste.falha($$select * from public.avisos$$, 'permission denied');
select teste.falha($$select * from public.presencas$$, 'permission denied');
select teste.falha($$select * from public.pr_movimentos$$, 'permission denied');
select teste.falha($$insert into public.conquistas (titulo, data) values ('x', current_date)$$, 'permission denied');
select teste.confere((select count(*) from public.lineups) = 4, 'público vê as line-ups');
select teste.confere((select count(*) from public.conquistas) = 1, 'público vê as conquistas');
select teste.confere(public.ha_dono(), 'público sabe que já tem dono');

-- ------------------------------------------------------------ cup da comunidade (trio)
:como3
select set_config('teste.t1', public.criar_equipe('e0000000-0000-0000-0000-000000000002', ' Rayo Trio ', array[:'u3', :'u4', :'u5']::uuid[])::text, false);
select teste.falha(format($$select public.criar_equipe('e0000000-0000-0000-0000-000000000002', 'Outra', array[%L]::uuid[])$$, :'u3'), 'já está em outra equipe');
:como7
select teste.falha(format($$select public.criar_equipe('e0000000-0000-0000-0000-000000000002', 'X', array[%L, %L, %L, %L]::uuid[])$$, :'u7', :'u1', :'u2', :'u8'), 'no máximo 3');
select teste.falha(format($$select public.criar_equipe('e0000000-0000-0000-0000-000000000002', 'X', array[%L]::uuid[])$$, :'u1'), 'precisa estar na equipe');
select teste.falha(format($$select public.criar_equipe('e0000000-0000-0000-0000-000000000002', 'X', array[%L, %L]::uuid[])$$, :'u7', :'u6'), 'membros ativos');
select teste.falha(format($$select public.criar_equipe('e0000000-0000-0000-0000-000000000001', 'X', array[%L]::uuid[])$$, :'u7'), 'não é uma cup');
select teste.falha($$select public.salvar_queda(teste.v('t1'), 4, 10, 0, '{}')$$, 'não está nessa equipe');

:como3
select public.salvar_queda(teste.v('t1'), 1, 1, 65, jsonb_build_object(:'u3', 3, :'u4', 1, :'u5', 0));
select public.salvar_queda(teste.v('t1'), 2, 8, 30, jsonb_build_object(:'u3', 2));
select public.salvar_queda(teste.v('t1'), 3, 40, 0, '{}');
select teste.falha(format($$select public.salvar_queda(teste.v('t1'), 4, 10, 0, jsonb_build_object(%L, 1))$$, :'u6'), 'não é da equipe');
select teste.falha(format($$select public.salvar_queda(teste.v('t1'), 4, 10, 0, jsonb_build_object(%L, 120))$$, :'u3'), 'de 0 a 99');
select teste.falha(format($$select public.salvar_queda(teste.v('t1'), 4, 10, 0, jsonb_build_object(%L, 1.5))$$, :'u3'), 'de 0 a 99');
select teste.falha($$select public.salvar_queda(teste.v('t1'), 7, 10, 0, '{}')$$, 'fora do limite');
select teste.falha($$select public.salvar_queda(teste.v('t1'), 4, 0, 0, '{}')$$, 'Colocação');
select teste.falha($$select public.salvar_queda(teste.v('t1'), 4, 10, -5, '{}')$$, 'Pontos da cup');
select teste.confere((select nome from public.cup_equipes where id = teste.v('t1')) = 'Rayo Trio', 'nome da equipe sem espaços');
select teste.confere((select count(*) from public.cup_elims ce join public.cup_quedas q on q.id = ce.queda_id where q.equipe_id = teste.v('t1')) = 9, 'kills guardadas pra cada um em cada queda');

-- Faísca, taxa 2, peso 1:
--   Lem:  (25 + 3x4) - 2 = 35 | (10 + 2x4) - 2 = 16 | 0 - 2 = -2  => 49
--   Beto: (25 + 4) - 2 = 27   | 10 - 2 = 8          | -2          => 33
--   Caio: 25 - 2 = 23         | 8                   | -2          => 29
select teste.confere(
  (select (r->:'u3'->>'pr')::int = 49 and (r->:'u4'->>'pr')::int = 33 and (r->:'u5'->>'pr')::int = 29
     from (select public.simular_pr(teste.v('t1')) r) s), 'simulação da cup da comunidade');
select teste.confere(teste.pr(:'u3') = 0, 'simular não muda o PR');
select teste.falha($$select public.enviar_equipe(teste.v('t1'))$$, 'Anexe o print');
select teste.falha($$select public.atualizar_equipe(teste.v('t1'), '{"print_path":"00000000-0000-0000-0000-000000000000/x.png"}')$$, 'Print inválido');
insert into storage.objects (bucket_id, name) values ('prints', current_setting('teste.t1') || '/final.webp');
:como7
select teste.falha($$insert into storage.objects (bucket_id, name) values ('prints', current_setting('teste.t1') || '/hack.webp')$$, 'row-level security');
select teste.falha($$insert into storage.objects (bucket_id, name) values ('prints', 'qualquer/coisa.webp')$$, 'row-level security');
select teste.confere((select count(*) from storage.objects) = 0, 'quem não é da equipe não vê o print');
:como4
select teste.confere((select count(*) from storage.objects) = 1, 'a equipe vê o print');
:como2
select teste.confere((select count(*) from storage.objects) = 1, 'a staff vê o print');
:como3
select public.atualizar_equipe(teste.v('t1'), jsonb_build_object('print_path', current_setting('teste.t1') || '/final.webp', 'corte', 120, 'premiacao', 'R$ 50'));
select public.enviar_equipe(teste.v('t1'));
select teste.falha($$select public.salvar_queda(teste.v('t1'), 4, 10, 0, '{}')$$, 'já foi enviada');
select teste.falha($$select public.confirmar_equipe(teste.v('t1'))$$, 'Só a staff');
select teste.falha($$insert into storage.objects (bucket_id, name) values ('prints', current_setting('teste.t1') || '/outro.webp')$$, 'row-level security');
select public.reabrir_envio(teste.v('t1'));
select public.enviar_equipe(teste.v('t1'));
:como2
select public.salvar_queda(teste.v('t1'), 3, 40, 0, '{}');
select public.confirmar_equipe(teste.v('t1'));
:super
select teste.confere(teste.pr(:'u3') = 49 and teste.pr(:'u4') = 33 and teste.pr(:'u5') = 29, 'PR gravado na confirmação');
select teste.confere((select count(*) from public.pr_movimentos where equipe_id = teste.v('t1') and tipo = 'partida') = 9, 'um movimento por jogador por queda');
select teste.confere((select string_agg(delta::text, ',' order by id) from public.pr_movimentos where membro_id = :'u3') = '35,16,-2', 'movimentos do Lem queda a queda');
select teste.confere((select status from public.cup_equipes where id = teste.v('t1')) = 'confirmada', 'equipe confirmada');
select teste.confere((select confirmado_por from public.cup_equipes where id = teste.v('t1')) = :'u2', 'quem confirmou fica guardado');
:como2
select teste.falha($$select public.confirmar_equipe(teste.v('t1'))$$, 'não está aguardando');
:como3
select teste.falha($$select public.apagar_equipe(teste.v('t1'))$$, 'não pode ser apagado');
with u as (delete from storage.objects returning 1)
select teste.confere((select count(*) from u) = 0, 'print de resultado confirmado não pode ser apagado');
:anon
select teste.confere((select count(*) from public.cup_equipes) = 1, 'público vê o resultado confirmado');
select teste.confere((select count(*) from public.cup_quedas) = 3, 'público vê as quedas confirmadas');
select teste.confere((select count(*) from public.cup_elims) = 9, 'público vê as kills confirmadas');
select teste.falha($$select print_path from public.cup_equipes$$, 'permission denied');

-- ------------------------------------------------------------ cup oficial (duo, peso 1,5)
:como3
select set_config('teste.t2', public.criar_equipe('e0000000-0000-0000-0000-000000000003', 'Rayo Duo', array[:'u3', :'u4']::uuid[])::text, false);
select teste.falha(format($$select public.criar_equipe('e0000000-0000-0000-0000-000000000003', 'Rayo Trio', array[%L, %L, %L]::uuid[])$$, :'u5', :'u7', :'u8'), 'Você precisa estar');
select public.salvar_queda(teste.v('t2'), 1, 2, 50, jsonb_build_object(:'u3', 2));
-- Lem: (18 + 8) x 1,5 = 39 - 2 = 37 => 86 | Beto: 18 x 1,5 = 27 - 2 = 25 => 58
insert into storage.objects (bucket_id, name) values ('prints', current_setting('teste.t2') || '/final.png');
select public.atualizar_equipe(teste.v('t2'), jsonb_build_object('print_path', current_setting('teste.t2') || '/final.png'));
select public.enviar_equipe(teste.v('t2'));
:como2
select public.confirmar_equipe(teste.v('t2'));
select teste.confere(teste.pr(:'u3') = 86 and teste.pr(:'u4') = 58, 'cup oficial vale 1,5 e a taxa não muda');

-- ------------------------------------------------------------ subir de divisão na hora
:super
update public.membros set pr = 240 where id = :'u5';
:como5
select set_config('teste.t3', public.criar_equipe('e0000000-0000-0000-0000-000000000004', 'Caio Solo', array[:'u5']::uuid[])::text, false);
select public.salvar_queda(teste.v('t3'), 1, 1, 0, jsonb_build_object(:'u5', 3));
select public.salvar_queda(teste.v('t3'), 2, 50, 0, '{}');
-- 240 + 37 - 2 = 275 (sobe pra Descarga) e depois paga a taxa da Descarga: 275 - 5 = 270
select teste.confere((select (r->:'u5'->>'pr')::int = 270 and (r->:'u5'->>'div')::int = 1 from (select public.simular_pr(teste.v('t3')) r) s), 'sobe na hora e já paga a taxa nova');
select public.apagar_equipe(teste.v('t3'));
select teste.confere(not exists (select 1 from public.cup_equipes where id = teste.v('t3')), 'quem montou apaga a equipe aberta');

-- ------------------------------------------------------------ margem pra cair de divisão
:super
update public.membros set pr = 210, divisao = 1 where id = :'u7';
:como7
select set_config('teste.t4', public.criar_equipe('e0000000-0000-0000-0000-000000000004', 'Outro Solo', array[:'u7']::uuid[])::text, false);
select public.salvar_queda(teste.v('t4'), n, 60, 0, '{}') from generate_series(1, 4) n;
insert into storage.objects (bucket_id, name) values ('prints', current_setting('teste.t4') || '/final.jpg');
select public.atualizar_equipe(teste.v('t4'), jsonb_build_object('print_path', current_setting('teste.t4') || '/final.jpg'));
select public.enviar_equipe(teste.v('t4'));
:como1
select public.confirmar_equipe(teste.v('t4'));
:super
-- Descarga começa em 250, margem 50: 205 e 200 seguem na Descarga, 195 cai e a taxa volta a ser 2
select teste.confere((select string_agg(pr_depois || '/' || divisao_depois, ',' order by id) from public.pr_movimentos where membro_id = :'u7') = '205/1,200/1,195/0,193/0', 'só cai 50 abaixo do piso');
select teste.confere(teste.pr(:'u7') = 193 and teste.div(:'u7') = 0, 'PR e divisão finais com margem');

-- ------------------------------------------------------------ PR nunca abaixo de zero
:como8
select set_config('teste.t5', public.criar_equipe('e0000000-0000-0000-0000-000000000004', 'Zero Solo', array[:'u8']::uuid[])::text, false);
select public.salvar_queda(teste.v('t5'), 1, 90, 0, '{}');
insert into storage.objects (bucket_id, name) values ('prints', current_setting('teste.t5') || '/final.webp');
select public.atualizar_equipe(teste.v('t5'), jsonb_build_object('print_path', current_setting('teste.t5') || '/final.webp'));
select public.enviar_equipe(teste.v('t5'));
:como2
select public.confirmar_equipe(teste.v('t5'));
select teste.confere(teste.pr(:'u8') = 0, 'PR não fica negativo');
select teste.confere((select delta from public.pr_movimentos where membro_id = :'u8') = 0, 'movimento registra o que mudou de verdade');

-- ------------------------------------------------------------ estorno, recusa e reenvio
:como3
select teste.falha($$select public.estornar_equipe(teste.v('t1'), 'x')$$, 'Só a staff');
:como2
select public.estornar_equipe(teste.v('t1'), 'Print errado');
:super
-- Lem 86 - 49 = 37 | Beto 58 - 33 = 25 | Caio 240 - 29 = 211
select teste.confere(teste.pr(:'u3') = 37 and teste.pr(:'u4') = 25 and teste.pr(:'u5') = 211, 'estorno tira o que a cup deu');
select teste.confere((select status || '/' || obs_staff from public.cup_equipes where id = teste.v('t1')) = 'aberta/Print errado', 'equipe volta pra correção com o motivo');
select teste.confere((select count(*) from public.pr_movimentos where equipe_id = teste.v('t1') and tipo = 'estorno') = 3, 'estorno registrado');
:como3
select public.enviar_equipe(teste.v('t1'));
:como2
select public.recusar_equipe(teste.v('t1'), 'Na queda 2 vocês ficaram em 9º');
:como4
select public.salvar_queda(teste.v('t1'), 2, 9, 28, jsonb_build_object(:'u3', 2));
select public.enviar_equipe(teste.v('t1'));
:como2
select public.confirmar_equipe(teste.v('t1'));
:super
-- Lem 37 + 35 + 16 - 2 = 86 | Beto 25 + 27 + 8 - 2 = 58 | Caio 211 + 23 + 8 - 2 = 240
select teste.confere(teste.pr(:'u3') = 86 and teste.pr(:'u4') = 58 and teste.pr(:'u5') = 240, 'reconfirmação depois da correção');

-- ------------------------------------------------------------ quem vê o histórico do PR
:como6
select teste.confere((select count(*) from public.pr_movimentos) = 0, 'pendente não vê histórico dos outros');
:como8
select teste.confere((select count(*) from public.pr_movimentos) > 0, 'membro ativo vê o histórico');

-- ------------------------------------------------------------ regras do PR pela staff
:como3
select teste.falha($$select public.salvar_pr_config((select to_jsonb(c) from public.pr_config c))$$, 'Só a staff');
:como2
select teste.falha($$select public.salvar_pr_config('{"colocacao":[{"ate":1,"pontos":25}],"divisoes":[{"nome":"Aa","min":0,"taxa":2},{"nome":"Bê","min":0,"taxa":3}]}')$$, 'Divisão na linha 2');
select teste.falha($$select public.salvar_pr_config('{"colocacao":[{"ate":1,"pontos":25}],"divisoes":[{"nome":"Aa","min":10,"taxa":2},{"nome":"Bê","min":100,"taxa":3}]}')$$, 'começa em 0');
select teste.falha($$select public.salvar_pr_config('{"colocacao":[{"ate":5,"pontos":25},{"ate":3,"pontos":18}],"divisoes":[{"nome":"Aa","min":0,"taxa":2},{"nome":"Bê","min":100,"taxa":3}]}')$$, 'Colocação na linha 2');
select teste.falha($$select public.salvar_pr_config('{"colocacao":[{"ate":1,"pontos":25}],"divisoes":[{"nome":"Aa","min":0,"taxa":2},{"nome":"Bê","min":100,"taxa":3}],"peso_oficial":50}')$$, 'Peso da cup');

-- ------------------------------------------------------------ virada de temporada
:como3
select teste.falha($$select public.nova_temporada('Temporada 2')$$, 'Só a staff');
:como2
select teste.falha($$select public.nova_temporada('x')$$, 'nome de 2 a 40');
select public.nova_temporada('Temporada 2');
:super
-- Top 3: Caio 240, Outro 193, Lem 86
select teste.confere((select string_agg(posicao || ':' || nick || ':' || pr, ',' order by posicao) from public.hall_fama) = '1:Caio:240,2:Outro:193,3:Lemzin:86', 'top 3 vai pro hall da fama');
select teste.confere(teste.pr(:'u5') = 120 and teste.pr(:'u7') = 96 and teste.pr(:'u3') = 43 and teste.pr(:'u4') = 29, 'todo mundo volta pra metade');
select teste.confere((select count(*) from public.temporadas where fim is null) = 1, 'só uma temporada aberta');
select teste.confere((select nome from public.temporadas where fim is null) = 'Temporada 2', 'temporada nova aberta');
select teste.confere((select count(*) from public.pr_movimentos where tipo = 'temporada') = 4, 'virada registrada pra quem tinha PR');

:como2
select public.salvar_pr_config('{"colocacao":[{"ate":1,"pontos":25},{"ate":10,"pontos":10}],"pontos_elim":5,"peso_oficial":2,"peso_comunidade":1,"margem_queda":30,"divisoes":[{"nome":"Faísca","min":0,"taxa":2},{"nome":"Descarga","min":100,"taxa":5},{"nome":"Trovão","min":600,"taxa":8}]}');
:super
select teste.confere(teste.div(:'u5') = 1 and teste.div(:'u7') = 0, 'divisões recalculadas com os limites novos');
select teste.confere((select pontos_elim = 5 and margem_queda = 30 and jsonb_array_length(divisoes) = 3 from public.pr_config), 'regras novas salvas');
:anon
select teste.confere((select count(*) from public.hall_fama) = 3, 'público vê o hall da fama');
select teste.confere((select count(*) from public.pr_config) = 1, 'público vê as regras do PR');
:super

\echo 'Rayo: todos os testes do banco passaram.'
