-- Rayo: funções chamadas pelo app (dono, membros, cups, PR, temporada).

-- ============================================================ funções chamadas pelo app

create function public.reivindicar_dono(p_codigo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  if auth.uid() is null then raise exception 'Entre com o Discord primeiro.'; end if;
  if public.ha_dono() then raise exception 'A Rayo já tem dono.'; end if;
  select valor into v_hash from privado.config where chave = 'codigo_dono';
  if v_hash is null or extensions.crypt(btrim(p_codigo), v_hash) <> v_hash then
    raise exception 'Código incorreto.';
  end if;
  update public.membros set cargo = 'dono', status = 'ativo' where id = auth.uid();
  if not found then raise exception 'Seu perfil não foi encontrado. Saia e entre de novo.'; end if;
  delete from privado.config where chave = 'codigo_dono';
  return true;
end $$;

-- Staff muda status, cargo, line-up, função e nick de um membro (só as chaves enviadas).
create function public.staff_atualizar_membro(p_membro uuid, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  alvo public.membros;
  eu public.membros;
  v_cargo text;
begin
  select * into eu from public.membros where id = auth.uid();
  if eu.id is null or eu.status <> 'ativo' or eu.cargo not in ('dono','staff') then
    raise exception 'Só a staff pode mudar membros.' using errcode = '42501';
  end if;
  select * into alvo from public.membros where id = p_membro for update;
  if alvo.id is null then raise exception 'Membro não encontrado.'; end if;

  v_cargo := coalesce(p_dados->>'cargo', alvo.cargo);
  if eu.cargo <> 'dono' and (alvo.cargo in ('dono','staff') or v_cargo in ('dono','staff')) then
    raise exception 'Só o dono mexe em quem é staff.' using errcode = '42501';
  end if;
  if alvo.id = eu.id and eu.cargo = 'dono' and v_cargo <> 'dono'
     and not exists (select 1 from public.membros where cargo = 'dono' and id <> eu.id) then
    raise exception 'A Rayo precisa de pelo menos um dono.';
  end if;

  update public.membros set
    cargo = v_cargo,
    status = case when p_dados ? 'status' then p_dados->>'status' else status end,
    lineup_id = case when p_dados ? 'lineup_id' then (p_dados->>'lineup_id')::smallint else lineup_id end,
    funcao = case when p_dados ? 'funcao' then nullif(p_dados->>'funcao', '') else funcao end,
    nick = case when p_dados ? 'nick' then p_dados->>'nick' else nick end
  where id = p_membro;
end $$;

create function public.criar_equipe(p_evento uuid, p_nome text, p_membros uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ev public.eventos;
  v_id uuid;
  v_lineup smallint;
  v_max integer;
  v_m uuid;
begin
  if not public.sou_ativo() then raise exception 'Seu acesso ainda não foi liberado.' using errcode = '42501'; end if;
  select * into ev from public.eventos where id = p_evento;
  if ev.id is null or ev.tipo not in ('cup_oficial','cup_comunidade') then raise exception 'Esse evento não é uma cup.'; end if;
  if p_membros is null or not (auth.uid() = any(p_membros)) then raise exception 'Você precisa estar na equipe.'; end if;
  if cardinality(p_membros) <> (select count(distinct x) from unnest(p_membros) x) then raise exception 'Tem jogador repetido.'; end if;
  v_max := case ev.formato when 'solo' then 1 when 'duo' then 2 when 'trio' then 3 else 4 end;
  if cardinality(p_membros) > v_max then raise exception 'Essa cup aceita no máximo % jogador(es) por equipe.', v_max; end if;
  if exists (select 1 from unnest(p_membros) x where not exists (select 1 from public.membros where id = x and status = 'ativo')) then
    raise exception 'Todos da equipe precisam ser membros ativos.';
  end if;
  for v_m in
    select em.membro_id from public.cup_equipe_membros em join public.cup_equipes e on e.id = em.equipe_id
    where e.evento_id = p_evento and em.membro_id = any(p_membros) limit 1
  loop
    raise exception '% já está em outra equipe dessa cup.', (select coalesce(nick, discord_nome) from public.membros where id = v_m);
  end loop;
  select lineup_id into v_lineup from public.membros where id = auth.uid();
  insert into public.cup_equipes (evento_id, nome, lineup_id, criado_por)
  values (p_evento, btrim(p_nome), v_lineup, auth.uid()) returning id into v_id;
  insert into public.cup_equipe_membros (equipe_id, membro_id) select v_id, x from unnest(p_membros) x;
  return v_id;
end $$;

create function public._equipe_editavel(p_equipe uuid) returns public.cup_equipes
language plpgsql security definer set search_path = '' as $$
declare eq public.cup_equipes;
begin
  select * into eq from public.cup_equipes where id = p_equipe for update;
  if eq.id is null then raise exception 'Equipe não encontrada.'; end if;
  -- A staff corrige até confirmar; a equipe edita enquanto não envia.
  if public.sou_staff() then
    if eq.status = 'confirmada' then raise exception 'Resultado já confirmado. Estorne antes de corrigir.'; end if;
    return eq;
  end if;
  if not public.sou_da_equipe(p_equipe) then raise exception 'Você não está nessa equipe.' using errcode = '42501'; end if;
  if eq.status not in ('aberta','recusada') then raise exception 'Essa equipe já foi enviada pra staff.'; end if;
  return eq;
end $$;

create function public.atualizar_equipe(p_equipe uuid, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare eq public.cup_equipes;
begin
  eq := public._equipe_editavel(p_equipe);
  if p_dados ? 'print_path' and p_dados->>'print_path' is not null
     and split_part(p_dados->>'print_path', '/', 1) <> p_equipe::text then
    raise exception 'Print inválido.';
  end if;
  update public.cup_equipes set
    nome = case when p_dados ? 'nome' then btrim(p_dados->>'nome') else nome end,
    corte = case when p_dados ? 'corte' then (p_dados->>'corte')::integer else corte end,
    premiacao = case when p_dados ? 'premiacao' then nullif(btrim(p_dados->>'premiacao'), '') else premiacao end,
    print_path = case when p_dados ? 'print_path' then p_dados->>'print_path' else print_path end
  where id = p_equipe;
end $$;

-- Grava (ou corrige) uma queda: colocação, pontos que o jogo deu e kills de cada um.
create function public.salvar_queda(p_equipe uuid, p_numero integer, p_colocacao integer, p_pontos integer, p_elims jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  eq public.cup_equipes;
  v_quedas integer;
  v_id uuid;
  k text;
begin
  eq := public._equipe_editavel(p_equipe);
  select quedas into v_quedas from public.eventos where id = eq.evento_id;
  if p_numero < 1 or p_numero > coalesce(v_quedas, 30) then raise exception 'Queda fora do limite da cup.'; end if;
  if p_colocacao < 1 or p_colocacao > 100 then raise exception 'Colocação deve ser de 1 a 100.'; end if;
  if p_pontos is not null and (p_pontos < 0 or p_pontos > 10000) then raise exception 'Pontos da cup devem ser de 0 a 10000.'; end if;
  if p_elims is not null and jsonb_typeof(p_elims) <> 'object' then raise exception 'Kills inválidas.'; end if;
  for k in select jsonb_object_keys(coalesce(p_elims, '{}'::jsonb)) loop
    if not exists (select 1 from public.cup_equipe_membros where equipe_id = p_equipe and membro_id::text = k) then
      raise exception 'Kill lançada pra quem não é da equipe.';
    end if;
    if jsonb_typeof(p_elims->k) <> 'number' or (p_elims->>k)::numeric not between 0 and 99
       or (p_elims->>k)::numeric <> trunc((p_elims->>k)::numeric) then
      raise exception 'Kills devem ser um número inteiro de 0 a 99.';
    end if;
  end loop;

  insert into public.cup_quedas (equipe_id, numero, colocacao, pontos_cup)
  values (p_equipe, p_numero, p_colocacao, p_pontos)
  on conflict (equipe_id, numero) do update set colocacao = excluded.colocacao, pontos_cup = excluded.pontos_cup
  returning id into v_id;

  delete from public.cup_elims where queda_id = v_id;
  insert into public.cup_elims (queda_id, membro_id, elims)
  select v_id, em.membro_id, coalesce((p_elims->>(em.membro_id::text))::smallint, 0)
  from public.cup_equipe_membros em where em.equipe_id = p_equipe;
  return v_id;
end $$;

create function public.apagar_queda(p_equipe uuid, p_numero integer) returns void
language plpgsql security definer set search_path = '' as $$
declare eq public.cup_equipes;
begin
  eq := public._equipe_editavel(p_equipe);
  delete from public.cup_quedas where equipe_id = p_equipe and numero = p_numero;
end $$;

create function public.enviar_equipe(p_equipe uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare eq public.cup_equipes;
begin
  eq := public._equipe_editavel(p_equipe);
  if not exists (select 1 from public.cup_quedas where equipe_id = p_equipe) then
    raise exception 'Lance pelo menos uma queda antes de enviar.';
  end if;
  if eq.print_path is null then raise exception 'Anexe o print do placar final antes de enviar.'; end if;
  update public.cup_equipes set status = 'enviada', enviado_em = now() where id = p_equipe;
end $$;

-- Rayo: envio, confirmação, estorno, regras do PR e temporada.

-- A equipe puxa de volta um envio que a staff ainda não confirmou.
create function public.reabrir_envio(p_equipe uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sou_da_equipe(p_equipe) then raise exception 'Você não está nessa equipe.' using errcode = '42501'; end if;
  update public.cup_equipes set status = 'aberta', enviado_em = null where id = p_equipe and status = 'enviada';
  if not found then raise exception 'Essa equipe não está aguardando a staff.'; end if;
end $$;

create function public.apagar_equipe(p_equipe uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare eq public.cup_equipes;
begin
  select * into eq from public.cup_equipes where id = p_equipe for update;
  if eq.id is null then raise exception 'Equipe não encontrada.'; end if;
  if not (public.sou_staff() or eq.criado_por = auth.uid()) then
    raise exception 'Só quem montou a equipe ou a staff pode apagar.' using errcode = '42501';
  end if;
  if eq.status = 'confirmada' then raise exception 'Resultado confirmado não pode ser apagado. Peça pra staff estornar.'; end if;
  delete from public.cup_equipes where id = p_equipe;
end $$;

create function public.simular_pr(p_equipe uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sou_ativo() then raise exception 'Seu acesso ainda não foi liberado.' using errcode = '42501'; end if;
  return public._pr_calcular(p_equipe, false);
end $$;

create function public.confirmar_equipe(p_equipe uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare eq public.cup_equipes; res jsonb;
begin
  if not public.sou_staff() then raise exception 'Só a staff confirma resultados.' using errcode = '42501'; end if;
  select * into eq from public.cup_equipes where id = p_equipe for update;
  if eq.id is null then raise exception 'Equipe não encontrada.'; end if;
  if eq.status <> 'enviada' then raise exception 'Essa equipe não está aguardando confirmação.'; end if;
  perform 1 from public.membros
   where id in (select membro_id from public.cup_equipe_membros where equipe_id = p_equipe)
   order by id for update;
  res := public._pr_calcular(p_equipe, true);
  update public.cup_equipes set status = 'confirmada', confirmado_por = auth.uid(), confirmado_em = now()
   where id = p_equipe;
  return res;
end $$;

create function public.recusar_equipe(p_equipe uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sou_staff() then raise exception 'Só a staff recusa resultados.' using errcode = '42501'; end if;
  update public.cup_equipes set status = 'recusada', obs_staff = left(nullif(btrim(p_motivo), ''), 300)
   where id = p_equipe and status = 'enviada';
  if not found then raise exception 'Essa equipe não está aguardando confirmação.'; end if;
end $$;

-- Desfaz o PR de um resultado confirmado e devolve a equipe pra correção.
create function public.estornar_equipe(p_equipe uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.pr_config;
  eq public.cup_equipes;
  r record;
  mb public.membros;
  v_novo integer;
  v_div integer;
  v_temp smallint;
begin
  if not public.sou_staff() then raise exception 'Só a staff estorna resultados.' using errcode = '42501'; end if;
  select * into eq from public.cup_equipes where id = p_equipe for update;
  if eq.id is null or eq.status <> 'confirmada' then raise exception 'Só dá pra estornar resultado confirmado.'; end if;
  select * into cfg from public.pr_config where id;
  select id into v_temp from public.temporadas where fim is null order by inicio desc limit 1;
  for r in
    select membro_id, sum(delta)::integer as liquido from public.pr_movimentos
    where equipe_id = p_equipe group by membro_id order by membro_id
  loop
    if r.liquido <> 0 then
      select * into mb from public.membros where id = r.membro_id for update;
      v_novo := greatest(0, mb.pr - r.liquido);
      v_div := public.pr_divisao(v_novo, mb.divisao, cfg.divisoes, cfg.margem_queda);
      insert into public.pr_movimentos (membro_id, temporada_id, equipe_id, tipo, delta, pr_depois, divisao_depois, detalhe)
      values (mb.id, v_temp, p_equipe, 'estorno', v_novo - mb.pr, v_novo, v_div, jsonb_build_object('motivo', p_motivo));
      update public.membros set pr = v_novo, divisao = v_div where id = mb.id;
    end if;
  end loop;
  update public.cup_equipes
     set status = 'aberta', confirmado_por = null, confirmado_em = null, enviado_em = null,
         obs_staff = left(nullif(btrim(p_motivo), ''), 300)
   where id = p_equipe;
end $$;

create function public.salvar_pr_config(p_config jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := p_config->'colocacao';
  d jsonb := p_config->'divisoes';
  i integer;
  ant integer := 0;
begin
  if not public.sou_staff() then raise exception 'Só a staff muda as regras do PR.' using errcode = '42501'; end if;
  if jsonb_typeof(c) <> 'array' or jsonb_array_length(c) not between 1 and 20 then raise exception 'Tabela de colocação inválida.'; end if;
  for i in 0 .. jsonb_array_length(c) - 1 loop
    if (c->i->>'ate')::integer is null or (c->i->>'ate')::integer <= ant or (c->i->>'ate')::integer > 100
       or (c->i->>'pontos')::numeric is null or (c->i->>'pontos')::numeric not between 0 and 500 then
      raise exception 'Colocação na linha %: posições em ordem crescente até 100 e pontos de 0 a 500.', i + 1;
    end if;
    ant := (c->i->>'ate')::integer;
  end loop;
  if jsonb_typeof(d) <> 'array' or jsonb_array_length(d) not between 2 and 10 then raise exception 'Use de 2 a 10 divisões.'; end if;
  ant := -1;
  for i in 0 .. jsonb_array_length(d) - 1 loop
    if char_length(btrim(coalesce(d->i->>'nome', ''))) not between 2 and 20
       or (d->i->>'min')::integer is null or (d->i->>'min')::integer <= ant
       or (d->i->>'taxa')::integer is null or (d->i->>'taxa')::integer not between 0 and 100 then
      raise exception 'Divisão na linha %: nome de 2 a 20 letras, pontos mínimos crescentes e taxa de 0 a 100.', i + 1;
    end if;
    if i = 0 and (d->i->>'min')::integer <> 0 then raise exception 'A primeira divisão começa em 0.'; end if;
    ant := (d->i->>'min')::integer;
  end loop;

  if coalesce((p_config->>'pontos_elim')::numeric, 0) not between 0 and 100 then raise exception 'Pontos por eliminação: de 0 a 100.'; end if;
  if coalesce((p_config->>'peso_oficial')::numeric, 1) not between 0 and 10
     or coalesce((p_config->>'peso_comunidade')::numeric, 1) not between 0 and 10 then
    raise exception 'Peso da cup: de 0 a 10.';
  end if;
  if coalesce((p_config->>'margem_queda')::integer, 0) not between 0 and 1000 then raise exception 'Margem pra cair: de 0 a 1000.'; end if;

  update public.pr_config set
    colocacao = c,
    divisoes = d,
    pontos_elim = coalesce((p_config->>'pontos_elim')::numeric, pontos_elim),
    peso_oficial = coalesce((p_config->>'peso_oficial')::numeric, peso_oficial),
    peso_comunidade = coalesce((p_config->>'peso_comunidade')::numeric, peso_comunidade),
    margem_queda = coalesce((p_config->>'margem_queda')::integer, margem_queda),
    atualizado_em = now()
  where id;
  -- Limites novos: cada um vai pra divisão que o PR dele alcança.
  update public.membros set divisao = public.pr_divisao(pr, 0, d, 0);
end $$;

-- Fecha a temporada: top 3 vai pro hall da fama e todo mundo volta pra metade do PR.
create function public.nova_temporada(p_nome text) returns smallint
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.pr_config;
  v_velha smallint;
  v_nova smallint;
  mb record;
  v_novo integer;
begin
  if not public.sou_staff() then raise exception 'Só a staff começa temporada.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 2 and 40 then raise exception 'Dê um nome de 2 a 40 letras pra temporada.'; end if;
  select * into cfg from public.pr_config where id;
  perform 1 from public.membros order by id for update;
  update public.temporadas set fim = now() where fim is null returning id into v_velha;
  if v_velha is not null then
    insert into public.hall_fama (temporada_id, posicao, membro_id, nick, pr)
    select v_velha, row_number() over (order by pr desc, entrou_em), id, coalesce(nick, discord_nome, 'Sem nick'), pr
    from public.membros where status = 'ativo' and pr > 0
    order by pr desc, entrou_em limit 3;
  end if;
  insert into public.temporadas (nome) values (btrim(p_nome)) returning id into v_nova;
  for mb in select id, pr from public.membros where pr > 0 order by id loop
    v_novo := mb.pr / 2;
    insert into public.pr_movimentos (membro_id, temporada_id, tipo, delta, pr_depois, divisao_depois)
    values (mb.id, v_nova, 'temporada', v_novo - mb.pr, v_novo, public.pr_divisao(v_novo, 0, cfg.divisoes, 0));
    update public.membros set pr = v_novo, divisao = public.pr_divisao(v_novo, 0, cfg.divisoes, 0) where id = mb.id;
  end loop;
  return v_nova;
end $$;

-- Rayo: RLS, permissões da API, prints no Storage e dados iniciais.

-- ============================================================ RLS

alter table public.lineups enable row level security;
alter table public.membros enable row level security;
alter table public.eventos enable row level security;
alter table public.presencas enable row level security;
alter table public.avisos enable row level security;
alter table public.cup_equipes enable row level security;
alter table public.cup_equipe_membros enable row level security;
alter table public.cup_quedas enable row level security;
alter table public.cup_elims enable row level security;
alter table public.pr_config enable row level security;
alter table public.temporadas enable row level security;
alter table public.pr_movimentos enable row level security;
alter table public.hall_fama enable row level security;
alter table public.conquistas enable row level security;

create policy lineups_ler on public.lineups for select to anon, authenticated using (true);
create policy lineups_criar on public.lineups for insert to authenticated with check ((select public.sou_staff()));
create policy lineups_mudar on public.lineups for update to authenticated using ((select public.sou_staff())) with check ((select public.sou_staff()));
create policy lineups_apagar on public.lineups for delete to authenticated using ((select public.sou_staff()));

create policy membros_publico on public.membros for select to anon using (status = 'ativo');
create policy membros_ler on public.membros for select to authenticated
  using (status = 'ativo' or id = (select auth.uid()) or (select public.sou_staff()));
create policy membros_editar_proprio on public.membros for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy eventos_publico on public.eventos for select to anon using (tipo in ('cup_oficial','cup_comunidade'));
create policy eventos_ler on public.eventos for select to authenticated
  using (tipo in ('cup_oficial','cup_comunidade') or (select public.sou_ativo()));
create policy eventos_criar on public.eventos for insert to authenticated
  with check ((select public.sou_staff()) and criado_por = (select auth.uid()));
create policy eventos_mudar on public.eventos for update to authenticated using ((select public.sou_staff())) with check ((select public.sou_staff()));
create policy eventos_apagar on public.eventos for delete to authenticated using ((select public.sou_staff()));

create policy presencas_ler on public.presencas for select to authenticated using ((select public.sou_ativo()));
create policy presencas_marcar on public.presencas for insert to authenticated
  with check (membro_id = (select auth.uid()) and (select public.sou_ativo()));
create policy presencas_mudar on public.presencas for update to authenticated
  using (membro_id = (select auth.uid())) with check (membro_id = (select auth.uid()) and (select public.sou_ativo()));
create policy presencas_apagar on public.presencas for delete to authenticated using (membro_id = (select auth.uid()));

create policy avisos_ler on public.avisos for select to authenticated using ((select public.sou_ativo()));
create policy avisos_criar on public.avisos for insert to authenticated
  with check ((select public.sou_staff()) and criado_por = (select auth.uid()));
create policy avisos_mudar on public.avisos for update to authenticated using ((select public.sou_staff())) with check ((select public.sou_staff()));
create policy avisos_apagar on public.avisos for delete to authenticated using ((select public.sou_staff()));

create policy equipes_publico on public.cup_equipes for select to anon using (status = 'confirmada');
create policy equipes_ler on public.cup_equipes for select to authenticated
  using (status = 'confirmada' or (select public.sou_ativo()));

create policy equipe_membros_publico on public.cup_equipe_membros for select to anon
  using (exists (select 1 from public.cup_equipes e where e.id = equipe_id and e.status = 'confirmada'));
create policy equipe_membros_ler on public.cup_equipe_membros for select to authenticated
  using ((select public.sou_ativo()) or exists (select 1 from public.cup_equipes e where e.id = equipe_id and e.status = 'confirmada'));

create policy quedas_publico on public.cup_quedas for select to anon
  using (exists (select 1 from public.cup_equipes e where e.id = equipe_id and e.status = 'confirmada'));
create policy quedas_ler on public.cup_quedas for select to authenticated
  using ((select public.sou_ativo()) or exists (select 1 from public.cup_equipes e where e.id = equipe_id and e.status = 'confirmada'));

create policy elims_publico on public.cup_elims for select to anon
  using (exists (select 1 from public.cup_quedas q join public.cup_equipes e on e.id = q.equipe_id
                 where q.id = queda_id and e.status = 'confirmada'));
create policy elims_ler on public.cup_elims for select to authenticated
  using ((select public.sou_ativo()) or exists (select 1 from public.cup_quedas q join public.cup_equipes e on e.id = q.equipe_id
                 where q.id = queda_id and e.status = 'confirmada'));

create policy pr_config_ler on public.pr_config for select to anon, authenticated using (true);
create policy temporadas_ler on public.temporadas for select to anon, authenticated using (true);
create policy hall_ler on public.hall_fama for select to anon, authenticated using (true);
create policy movimentos_ler on public.pr_movimentos for select to authenticated
  using (membro_id = (select auth.uid()) or (select public.sou_ativo()));

create policy conquistas_ler on public.conquistas for select to anon, authenticated using (true);
create policy conquistas_criar on public.conquistas for insert to authenticated
  with check ((select public.sou_staff()) and criado_por = (select auth.uid()));
create policy conquistas_mudar on public.conquistas for update to authenticated using ((select public.sou_staff())) with check ((select public.sou_staff()));
create policy conquistas_apagar on public.conquistas for delete to authenticated using ((select public.sou_staff()));

-- ============================================================ permissões da API

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

grant select on public.lineups, public.pr_config, public.temporadas, public.hall_fama, public.conquistas to anon, authenticated;
grant insert, update, delete on public.lineups, public.conquistas to authenticated;
grant usage on sequence public.lineups_id_seq to authenticated;

grant select (id, nick, avatar_url, lineup_id, funcao, cargo, pr, divisao, status) on public.membros to anon;
grant select on public.membros to authenticated;
grant update (nick, epic_nick, funcao) on public.membros to authenticated;

grant select (id, tipo, titulo, inicio, fim, lineup_id, formato, quedas) on public.eventos to anon;
grant select, insert, update, delete on public.eventos to authenticated;
grant select, insert, update, delete on public.presencas to authenticated;
grant select, insert, update, delete on public.avisos to authenticated;

grant select (id, evento_id, nome, lineup_id, status, premiacao, confirmado_em) on public.cup_equipes to anon;
grant select on public.cup_equipe_membros, public.cup_quedas, public.cup_elims to anon;
grant select on public.cup_equipes, public.cup_equipe_membros, public.cup_quedas, public.cup_elims, public.pr_movimentos to authenticated;

grant execute on function public.sou_ativo(), public.sou_staff(), public.sou_dono(), public.ha_dono()
  to anon, authenticated;
grant execute on function public.sou_da_equipe(uuid), public.equipe_do_print(text),
  public.pode_ver_print(text), public.pode_mudar_print(text) to authenticated;
grant execute on function
  public.reivindicar_dono(text), public.staff_atualizar_membro(uuid, jsonb),
  public.criar_equipe(uuid, text, uuid[]), public.atualizar_equipe(uuid, jsonb),
  public.salvar_queda(uuid, integer, integer, integer, jsonb), public.apagar_queda(uuid, integer),
  public.enviar_equipe(uuid), public.reabrir_envio(uuid), public.apagar_equipe(uuid),
  public.simular_pr(uuid), public.confirmar_equipe(uuid), public.recusar_equipe(uuid, text),
  public.estornar_equipe(uuid, text), public.salvar_pr_config(jsonb), public.nova_temporada(text)
  to authenticated;

-- ============================================================ prints do placar (Storage)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prints', 'prints', false, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy prints_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'prints' and public.pode_mudar_print(name));
create policy prints_ler on storage.objects for select to authenticated
  using (bucket_id = 'prints' and public.pode_ver_print(name));
create policy prints_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'prints' and public.pode_mudar_print(name));

-- ============================================================ dados iniciais (reais da org)

insert into public.lineups (nome, ordem) values
  ('Rayo Principal A', 1), ('Rayo Elite B', 2), ('Rayo Principal B', 3), ('Rayo Academy', 4);

insert into public.pr_config (id, colocacao, pontos_elim, peso_oficial, peso_comunidade, margem_queda, divisoes)
values (true,
  '[{"ate":1,"pontos":25},{"ate":3,"pontos":18},{"ate":5,"pontos":14},{"ate":10,"pontos":10},{"ate":15,"pontos":6},{"ate":25,"pontos":3}]',
  4, 1.5, 1.0, 50,
  '[{"nome":"Faísca","min":0,"taxa":2},{"nome":"Descarga","min":250,"taxa":5},{"nome":"Trovão","min":600,"taxa":8},{"nome":"Tempestade","min":1000,"taxa":12},{"nome":"Relâmpago","min":1500,"taxa":16}]');

insert into public.temporadas (nome) values ('Temporada 1');
