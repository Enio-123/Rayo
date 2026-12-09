-- Rayo: funções de apoio, cadastro pelo Discord e cálculo do PR Rayo.

-- ============================================================ funções de apoio

create function public.sou_ativo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros where id = auth.uid() and status = 'ativo')
$$;

create function public.sou_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros where id = auth.uid() and status = 'ativo' and cargo in ('dono','staff'))
$$;

create function public.sou_dono() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros where id = auth.uid() and status = 'ativo' and cargo = 'dono')
$$;

create function public.ha_dono() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros where cargo = 'dono')
$$;

create function public.sou_da_equipe(p_equipe uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cup_equipe_membros em
    join public.membros m on m.id = em.membro_id
    where em.equipe_id = p_equipe and em.membro_id = auth.uid() and m.status = 'ativo')
$$;

-- Caminho de print: "<id da equipe>/<arquivo>"
create function public.equipe_do_print(p_nome text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_nome, '/', 1)::uuid;
exception when others then
  return null;
end $$;

-- Ver o print: staff ou quem é da equipe.
create function public.pode_ver_print(p_nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.equipe_do_print(p_nome);
begin
  if v_id is null then return false; end if;
  return public.sou_staff() or public.sou_da_equipe(v_id);
end $$;

-- Enviar ou trocar o print: staff, ou quem é da equipe enquanto ela ainda não foi enviada.
create function public.pode_mudar_print(p_nome text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.equipe_do_print(p_nome);
begin
  if v_id is null then return false; end if;
  if public.sou_staff() then
    return exists (select 1 from public.cup_equipes where id = v_id and status <> 'confirmada');
  end if;
  return public.sou_da_equipe(v_id)
     and exists (select 1 from public.cup_equipes where id = v_id and status in ('aberta','recusada'));
end $$;

create function public.toca_atualizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  if tg_table_name = 'membros' then
    new.nick := nullif(btrim(new.nick), '');
    new.epic_nick := nullif(btrim(new.epic_nick), '');
  end if;
  return new;
end $$;
create trigger membros_atualizado before update on public.membros
  for each row execute function public.toca_atualizado();

-- Cada login novo vira um membro pendente.
create function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.membros (id, discord_nome, avatar_url)
  values (
    new.id,
    left(coalesce(m->'custom_claims'->>'global_name', m->>'full_name', m->>'name', m->>'user_name',
                  split_part(coalesce(new.email, ''), '@', 1)), 64),
    case when (m->>'avatar_url') ~ '^https://' then m->>'avatar_url' end)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

-- ============================================================ PR Rayo

create function public.pr_pontos_colocacao(p_colocacao integer, p_tabela jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce((
    select (e->>'pontos')::numeric
    from jsonb_array_elements(p_tabela) e
    where p_colocacao <= (e->>'ate')::integer
    order by (e->>'ate')::integer
    limit 1), 0)
$$;

-- Divisão nova: sobe na hora; só cai quando fica "margem" pontos abaixo do piso da atual.
create function public.pr_divisao(p_pr integer, p_atual integer, p_divs jsonb, p_margem integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  n integer := jsonb_array_length(p_divs);
  alvo integer := 0;
  atual integer;
  i integer;
begin
  if n = 0 then return 0; end if;
  atual := least(greatest(coalesce(p_atual, 0), 0), n - 1);
  for i in 0 .. n - 1 loop
    if p_pr >= (p_divs->i->>'min')::integer then alvo := i; end if;
  end loop;
  if alvo >= atual then return alvo; end if;
  if p_pr < (p_divs->atual->>'min')::integer - p_margem then return alvo; end if;
  return atual;
end $$;

-- Calcula (e, se pedido, grava) o PR de cada jogador da equipe, queda por queda.
create function public._pr_calcular(p_equipe uuid, p_aplicar boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.pr_config;
  ev public.eventos;
  v_peso numeric;
  v_temp smallint;
  n_div integer;
  estado jsonb := '{}'::jsonb;
  m record;
  q record;
  v_el integer;
  v_pr integer;
  v_div integer;
  v_base numeric;
  v_taxa integer;
  v_calc integer;
  v_novo integer;
  v_nova_div integer;
  k text;
begin
  select * into cfg from public.pr_config where id;
  select e.* into ev from public.eventos e join public.cup_equipes eq on eq.evento_id = e.id where eq.id = p_equipe;
  v_peso := case when ev.tipo = 'cup_oficial' then cfg.peso_oficial else cfg.peso_comunidade end;
  n_div := jsonb_array_length(cfg.divisoes);
  select id into v_temp from public.temporadas where fim is null order by inicio desc limit 1;

  for m in
    select mb.id, mb.pr, mb.divisao, coalesce(mb.nick, mb.discord_nome, 'Sem nick') as nick
    from public.cup_equipe_membros em join public.membros mb on mb.id = em.membro_id
    where em.equipe_id = p_equipe order by mb.id
  loop
    estado := estado || jsonb_build_object(m.id::text, jsonb_build_object(
      'nick', m.nick, 'antes', m.pr, 'pr', m.pr, 'div', least(m.divisao, greatest(n_div - 1, 0))));
  end loop;

  for q in select * from public.cup_quedas where equipe_id = p_equipe order by numero loop
    for m in select em.membro_id from public.cup_equipe_membros em where em.equipe_id = p_equipe order by em.membro_id loop
      k := m.membro_id::text;
      select ce.elims into v_el from public.cup_elims ce where ce.queda_id = q.id and ce.membro_id = m.membro_id;
      v_el := coalesce(v_el, 0);
      v_pr := (estado->k->>'pr')::integer;
      v_div := (estado->k->>'div')::integer;
      v_base := public.pr_pontos_colocacao(q.colocacao, cfg.colocacao) + cfg.pontos_elim * v_el;
      v_taxa := coalesce((cfg.divisoes->v_div->>'taxa')::integer, 0);
      v_calc := round(v_base * v_peso)::integer - v_taxa;
      v_novo := greatest(0, v_pr + v_calc);
      v_nova_div := public.pr_divisao(v_novo, v_div, cfg.divisoes, cfg.margem_queda);
      if p_aplicar then
        insert into public.pr_movimentos (membro_id, temporada_id, equipe_id, queda_id, tipo, delta, pr_depois, divisao_depois, detalhe)
        values (m.membro_id, v_temp, p_equipe, q.id, 'partida', v_novo - v_pr, v_novo, v_nova_div,
                jsonb_build_object('queda', q.numero, 'colocacao', q.colocacao, 'elims', v_el,
                                   'base', v_base, 'peso', v_peso, 'taxa', v_taxa, 'calculado', v_calc));
      end if;
      estado := jsonb_set(estado, array[k], (estado->k) || jsonb_build_object('pr', v_novo, 'div', v_nova_div));
    end loop;
  end loop;

  if p_aplicar then
    update public.membros mb
       set pr = (estado->(mb.id::text)->>'pr')::integer,
           divisao = (estado->(mb.id::text)->>'div')::integer
     where mb.id in (select membro_id from public.cup_equipe_membros where equipe_id = p_equipe);
  end if;
  return estado;
end $$;
