-- Rayo: x1 com Elo (pedido junto com o mapa x1 do Fortnite).
-- Regras escolhidas pelo dono:
--   * só Elo;
--   * qualquer membro desafia qualquer membro, e o desafiado escolhe o modo;
--   * 48 h pra aceitar e jogar, e quem não joga perde por W.O.;
--   * só a staff lança o resultado;
--   * o Elo nunca zera;
--   * o público vê só nick e posição;
--   * torneio com chave quando a staff marcar;
--   * o x1 mexe "um pouco" no PR Rayo;
--   * o campeão x1 da temporada vai pro hall da fama.
-- Tudo aqui é aditivo: tabelas e funções novas, um gatilho e uma coluna nova em pr_movimentos.

-- ============================================================ tabelas

create table public.x1_config (
  id boolean primary key default true check (id),
  elo_inicial integer not null default 1000 check (elo_inicial between 100 and 3000),
  k_calibracao smallint not null default 40 check (k_calibracao between 1 and 100),
  k_normal smallint not null default 20 check (k_normal between 1 and 100),
  jogos_calibracao smallint not null default 10 check (jogos_calibracao between 0 and 50),
  prazo_horas smallint not null default 48 check (prazo_horas between 1 and 336),
  intervalo_dias smallint not null default 7 check (intervalo_dias between 0 and 30),
  max_abertos smallint not null default 2 check (max_abertos between 1 and 10),
  pr_vitoria smallint not null default 3 check (pr_vitoria between 0 and 50),
  pr_derrota smallint not null default 1 check (pr_derrota between 0 and 50),
  minimo_temporada smallint not null default 3 check (minimo_temporada between 0 and 100),
  atualizado_em timestamptz not null default now()
);

-- Elo atual de quem já jogou. Quem nunca jogou começa com x1_config.elo_inicial.
create table public.x1_elo (
  membro_id uuid primary key references public.membros(id) on delete cascade,
  elo integer not null check (elo >= 100),
  jogos integer not null default 0 check (jogos >= 0),
  vitorias integer not null default 0 check (vitorias >= 0),
  derrotas integer not null default 0 check (derrotas >= 0),
  atualizado_em timestamptz not null default now()
);

create table public.x1_desafios (
  id uuid primary key default gen_random_uuid(),
  desafiante uuid not null references public.membros(id) on delete cascade,
  desafiado uuid not null references public.membros(id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente','aceito','concluido','wo','cancelado')),
  modo text check (modo in ('build_fight','box_fight','realistic','zone_wars')),
  criado_em timestamptz not null default now(),
  prazo timestamptz not null,
  aceito_em timestamptz,
  fechado_em timestamptz,
  fechado_por uuid references public.membros(id) on delete set null,
  check (desafiante <> desafiado)
);
create index x1_desafios_desafiante on public.x1_desafios (desafiante, status);
create index x1_desafios_desafiado on public.x1_desafios (desafiado, status);
-- Um desafio aberto por dupla.
create unique index x1_desafios_dupla_aberta on public.x1_desafios (least(desafiante, desafiado), greatest(desafiante, desafiado))
  where status in ('pendente','aceito');

create table public.x1_torneios (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  modo text not null check (modo in ('build_fight','box_fight','realistic','zone_wars')),
  primeiro_a smallint not null default 7 check (primeiro_a between 1 and 20),
  inicio timestamptz not null,
  status text not null default 'inscricoes' check (status in ('inscricoes','andamento','encerrado')),
  campeao uuid references public.membros(id) on delete set null,
  criado_por uuid default auth.uid() references public.membros(id) on delete set null,
  criado_em timestamptz not null default now()
);

create table public.x1_torneio_jogadores (
  torneio_id uuid not null references public.x1_torneios(id) on delete cascade,
  membro_id uuid not null references public.membros(id) on delete cascade,
  semente smallint check (semente between 1 and 32),
  inscrito_em timestamptz not null default clock_timestamp(),
  primary key (torneio_id, membro_id)
);
create index x1_torneio_jogadores_membro on public.x1_torneio_jogadores (membro_id);

create table public.x1_torneio_jogos (
  id uuid primary key default gen_random_uuid(),
  torneio_id uuid not null references public.x1_torneios(id) on delete cascade,
  rodada smallint not null check (rodada between 1 and 5),
  posicao smallint not null check (posicao between 1 and 16),
  jogador_a uuid references public.membros(id) on delete set null,
  jogador_b uuid references public.membros(id) on delete set null,
  vencedor uuid references public.membros(id) on delete set null,
  bye boolean not null default false,
  unique (torneio_id, rodada, posicao)
);

create table public.x1_partidas (
  id uuid primary key default gen_random_uuid(),
  ordem bigint generated always as identity unique,
  desafio_id uuid references public.x1_desafios(id) on delete set null,
  torneio_jogo_id uuid references public.x1_torneio_jogos(id) on delete set null,
  temporada_id smallint references public.temporadas(id) on delete set null,
  vencedor uuid not null references public.membros(id) on delete cascade,
  perdedor uuid not null references public.membros(id) on delete cascade,
  placar_vencedor smallint check (placar_vencedor between 1 and 20),
  placar_perdedor smallint check (placar_perdedor between 0 and 19),
  modo text check (modo in ('build_fight','box_fight','realistic','zone_wars')),
  wo boolean not null default false,
  elo_vencedor_antes integer,
  elo_perdedor_antes integer,
  delta_vencedor integer,
  delta_perdedor integer,
  pr_vencedor integer not null default 0,
  pr_perdedor integer not null default 0,
  lancado_por uuid references public.membros(id) on delete set null,
  lancado_em timestamptz not null default now(),
  estornado_em timestamptz,
  motivo_estorno text check (char_length(motivo_estorno) <= 300),
  check (vencedor <> perdedor),
  check (wo or (placar_vencedor is not null and placar_perdedor is not null and placar_vencedor > placar_perdedor))
);
create index x1_partidas_vencedor on public.x1_partidas (vencedor);
create index x1_partidas_perdedor on public.x1_partidas (perdedor);
create index x1_partidas_desafio on public.x1_partidas (desafio_id);
create index x1_partidas_jogo on public.x1_partidas (torneio_jogo_id);
create index x1_partidas_temporada on public.x1_partidas (temporada_id);

-- Campeão x1 de cada temporada (vai pro hall da fama).
create table public.x1_campeoes (
  temporada_id smallint primary key references public.temporadas(id) on delete cascade,
  membro_id uuid references public.membros(id) on delete set null,
  nick text not null,
  elo integer not null,
  jogos integer not null,
  criado_em timestamptz not null default now()
);

-- O PR que o x1 dá ou tira fica no histórico do PR, ligado à partida.
alter table public.pr_movimentos add column x1_partida_id uuid references public.x1_partidas(id) on delete set null;
create index pr_movimentos_x1 on public.pr_movimentos (x1_partida_id) where x1_partida_id is not null;

insert into public.x1_config (id) values (true);

-- ============================================================ Elo

-- Pontos de Elo de um x1: K × (resultado − esperado), com esperado = 1 / (1 + 10^((adversário − eu) / 400)).
create function public.x1_delta_elo(p_elo integer, p_elo_adv integer, p_resultado numeric, p_k integer) returns integer
language sql immutable set search_path = '' as $$
  select round(p_k * (p_resultado - 1 / (1 + power(10::numeric, (p_elo_adv - p_elo)::numeric / 400))))::integer
$$;

-- Aplica o Elo de uma partida em cima do Elo atual dos dois (K maior enquanto calibra).
create function public._x1_elo_aplicar(p_partida uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.x1_config;
  p public.x1_partidas;
  ev integer;
  ep integer;
  jv integer;
  jp integer;
  nv integer;
  np integer;
begin
  select * into cfg from public.x1_config where id;
  select * into p from public.x1_partidas where id = p_partida;
  select coalesce(max(elo), cfg.elo_inicial), coalesce(max(jogos), 0) into ev, jv from public.x1_elo where membro_id = p.vencedor;
  select coalesce(max(elo), cfg.elo_inicial), coalesce(max(jogos), 0) into ep, jp from public.x1_elo where membro_id = p.perdedor;
  nv := greatest(100, ev + public.x1_delta_elo(ev, ep, 1,
          case when jv < cfg.jogos_calibracao then cfg.k_calibracao else cfg.k_normal end));
  np := greatest(100, ep + public.x1_delta_elo(ep, ev, 0,
          case when jp < cfg.jogos_calibracao then cfg.k_calibracao else cfg.k_normal end));
  insert into public.x1_elo as e (membro_id, elo, jogos, vitorias, derrotas) values (p.vencedor, nv, 1, 1, 0)
  on conflict (membro_id) do update
    set elo = excluded.elo, jogos = e.jogos + 1, vitorias = e.vitorias + 1, atualizado_em = now();
  insert into public.x1_elo as e (membro_id, elo, jogos, vitorias, derrotas) values (p.perdedor, np, 1, 0, 1)
  on conflict (membro_id) do update
    set elo = excluded.elo, jogos = e.jogos + 1, derrotas = e.derrotas + 1, atualizado_em = now();
  update public.x1_partidas
     set elo_vencedor_antes = ev, elo_perdedor_antes = ep, delta_vencedor = nv - ev, delta_perdedor = np - ep
   where id = p_partida;
end $$;

-- Refaz o Elo de todo mundo com todos os x1 valendo, na ordem em que foram lançados.
-- Usado quando a staff estorna um x1 ou muda as regras do Elo.
create function public._x1_recalcular() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  delete from public.x1_elo where true;
  for r in select id from public.x1_partidas where estornado_em is null order by ordem loop
    perform public._x1_elo_aplicar(r.id);
  end loop;
end $$;

-- "Um pouco" de PR Rayo: vitória soma, derrota tira (valores da staff). Usa as mesmas divisões das cups.
create function public._x1_pr(p_partida uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.x1_config;
  prc public.pr_config;
  p public.x1_partidas;
  v_temp smallint;
  r record;
  mb public.membros;
  v_novo integer;
  v_div integer;
begin
  select * into cfg from public.x1_config where id;
  select * into prc from public.pr_config where id;
  select * into p from public.x1_partidas where id = p_partida;
  select id into v_temp from public.temporadas where fim is null order by inicio desc limit 1;
  for r in
    select p.vencedor as membro, p.perdedor as adversario, cfg.pr_vitoria::integer as ganho, true as venceu
    union all
    select p.perdedor, p.vencedor, -cfg.pr_derrota::integer, false
  loop
    continue when r.ganho = 0;
    select * into mb from public.membros where id = r.membro for update;
    v_novo := greatest(0, mb.pr + r.ganho);
    v_div := public.pr_divisao(v_novo, mb.divisao, prc.divisoes, prc.margem_queda);
    insert into public.pr_movimentos (membro_id, temporada_id, tipo, delta, pr_depois, divisao_depois, detalhe, x1_partida_id)
    values (mb.id, v_temp, 'ajuste', v_novo - mb.pr, v_novo, v_div,
            jsonb_build_object(
              'x1', true,
              'resultado', case when r.venceu then 'vitoria' else 'derrota' end,
              'wo', p.wo,
              'adversario', (select coalesce(nick, discord_nome, 'Sem nick') from public.membros where id = r.adversario),
              'placar', case when p.wo then null
                             when r.venceu then concat(p.placar_vencedor, ' x ', p.placar_perdedor)
                             else concat(p.placar_perdedor, ' x ', p.placar_vencedor) end),
            p_partida);
    update public.membros set pr = v_novo, divisao = v_div where id = mb.id;
    if r.venceu then
      update public.x1_partidas set pr_vencedor = v_novo - mb.pr where id = p_partida;
    else
      update public.x1_partidas set pr_perdedor = v_novo - mb.pr where id = p_partida;
    end if;
  end loop;
end $$;

create function public._x1_validar_placar(p_v integer, p_p integer) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_v is null or p_p is null or p_v not between 1 and 20 or p_p < 0 or p_p >= p_v then
    raise exception 'Placar inválido: o vencedor precisa ter mais rodadas que o perdedor (no máximo 20).';
  end if;
end $$;

create function public._x1_modo_valido(p_modo text) returns boolean
language sql immutable set search_path = '' as $$
  select p_modo in ('build_fight','box_fight','realistic','zone_wars')
$$;

-- Grava um x1 e aplica Elo e PR. Quem chama já conferiu permissão e dados.
create function public._x1_registrar(p_vencedor uuid, p_perdedor uuid, p_placar_v integer, p_placar_p integer,
                                     p_modo text, p_wo boolean, p_desafio uuid, p_jogo uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_temp smallint;
begin
  perform 1 from public.membros where id in (p_vencedor, p_perdedor) order by id for update;
  select id into v_temp from public.temporadas where fim is null order by inicio desc limit 1;
  insert into public.x1_partidas (desafio_id, torneio_jogo_id, temporada_id, vencedor, perdedor,
                                  placar_vencedor, placar_perdedor, modo, wo, lancado_por)
  values (p_desafio, p_jogo, v_temp, p_vencedor, p_perdedor,
          case when p_wo then null else p_placar_v end, case when p_wo then null else p_placar_p end,
          p_modo, p_wo, auth.uid())
  returning id into v_id;
  perform public._x1_elo_aplicar(v_id);
  perform public._x1_pr(v_id);
  return v_id;
end $$;

-- ============================================================ desafios

create function public.x1_desafiar(p_desafiado uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.x1_config;
  v_eu uuid := auth.uid();
  alvo public.membros;
  v_ultimo timestamptz;
  v_id uuid;
begin
  if not public.sou_ativo() then raise exception 'Seu acesso ainda não foi liberado.' using errcode = '42501'; end if;
  if p_desafiado = v_eu then raise exception 'Você não pode desafiar você mesmo.'; end if;
  select * into cfg from public.x1_config where id;
  select * into alvo from public.membros where id = p_desafiado;
  if alvo.id is null or alvo.status <> 'ativo' then raise exception 'Esse membro não está ativo na Rayo.'; end if;
  perform 1 from public.membros where id in (v_eu, p_desafiado) order by id for update;

  if exists (select 1 from public.x1_desafios
             where status in ('pendente','aceito')
               and least(desafiante, desafiado) = least(v_eu, p_desafiado)
               and greatest(desafiante, desafiado) = greatest(v_eu, p_desafiado)) then
    raise exception 'Vocês já têm um desafio aberto.';
  end if;
  select max(lancado_em) into v_ultimo from public.x1_partidas
   where estornado_em is null
     and ((vencedor = v_eu and perdedor = p_desafiado) or (vencedor = p_desafiado and perdedor = v_eu));
  if v_ultimo is not null and v_ultimo > now() - make_interval(days => cfg.intervalo_dias) then
    raise exception 'Vocês jogaram um x1 há pouco. Dá pra desafiar de novo a partir de %.',
      to_char((v_ultimo + make_interval(days => cfg.intervalo_dias)) at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI');
  end if;
  if (select count(*) from public.x1_desafios where status in ('pendente','aceito') and v_eu in (desafiante, desafiado)) >= cfg.max_abertos then
    raise exception 'Você já tem % desafios abertos. Termine um antes de desafiar de novo.', cfg.max_abertos;
  end if;
  if (select count(*) from public.x1_desafios where status in ('pendente','aceito') and p_desafiado in (desafiante, desafiado)) >= cfg.max_abertos then
    raise exception '% já tem % desafios abertos. Tente de novo depois.', coalesce(alvo.nick, alvo.discord_nome, 'Esse membro'), cfg.max_abertos;
  end if;

  insert into public.x1_desafios (desafiante, desafiado, prazo)
  values (v_eu, p_desafiado, now() + make_interval(hours => cfg.prazo_horas))
  returning id into v_id;
  return v_id;
end $$;

-- O desafiado aceita escolhendo o modo.
create function public.x1_aceitar(p_desafio uuid, p_modo text) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.x1_desafios;
begin
  select * into d from public.x1_desafios where id = p_desafio for update;
  if d.id is null then raise exception 'Desafio não encontrado.'; end if;
  if d.desafiado <> auth.uid() or not public.sou_ativo() then
    raise exception 'Só quem foi desafiado escolhe o modo.' using errcode = '42501';
  end if;
  if d.status <> 'pendente' then raise exception 'Esse desafio não está esperando resposta.'; end if;
  if now() > d.prazo then raise exception 'O prazo desse desafio acabou. A staff decide o W.O.'; end if;
  if not coalesce(public._x1_modo_valido(p_modo), false) then
    raise exception 'Escolha o modo: build fight, box fight, realistic ou zone wars.';
  end if;
  update public.x1_desafios set status = 'aceito', modo = p_modo, aceito_em = now() where id = p_desafio;
end $$;

-- Quem desafiou cancela antes do aceite; a staff cancela qualquer desafio aberto.
create function public.x1_cancelar(p_desafio uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.x1_desafios;
begin
  select * into d from public.x1_desafios where id = p_desafio for update;
  if d.id is null then raise exception 'Desafio não encontrado.'; end if;
  if d.status not in ('pendente','aceito') then raise exception 'Esse desafio já foi encerrado.'; end if;
  if not public.sou_staff() and not (d.desafiante = auth.uid() and d.status = 'pendente' and public.sou_ativo()) then
    raise exception 'Só quem desafiou cancela, e só antes do aceite. Depois disso, fale com a staff.' using errcode = '42501';
  end if;
  update public.x1_desafios set status = 'cancelado', fechado_em = now(), fechado_por = auth.uid() where id = p_desafio;
end $$;

create function public.x1_lancar_resultado(p_desafio uuid, p_vencedor uuid, p_placar_v integer, p_placar_p integer, p_modo text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.x1_desafios;
  v_modo text;
  v_id uuid;
begin
  if not public.sou_staff() then raise exception 'Só a staff lança resultado de x1.' using errcode = '42501'; end if;
  select * into d from public.x1_desafios where id = p_desafio for update;
  if d.id is null then raise exception 'Desafio não encontrado.'; end if;
  if d.status not in ('pendente','aceito') then raise exception 'Esse desafio já foi encerrado.'; end if;
  if p_vencedor is null or p_vencedor not in (d.desafiante, d.desafiado) then
    raise exception 'O vencedor precisa ser um dos dois do desafio.';
  end if;
  perform public._x1_validar_placar(p_placar_v, p_placar_p);
  v_modo := coalesce(nullif(p_modo, ''), d.modo);
  if not coalesce(public._x1_modo_valido(v_modo), false) then raise exception 'Escolha o modo que eles jogaram.'; end if;
  v_id := public._x1_registrar(p_vencedor, case when p_vencedor = d.desafiante then d.desafiado else d.desafiante end,
                               p_placar_v, p_placar_p, v_modo, false, d.id, null);
  update public.x1_desafios set status = 'concluido', modo = v_modo, fechado_em = now(), fechado_por = auth.uid()
   where id = p_desafio;
  return v_id;
end $$;

-- W.O.: quem não jogou perde, como numa derrota normal.
create function public.x1_aplicar_wo(p_desafio uuid, p_ausente uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.x1_desafios;
  v_id uuid;
begin
  if not public.sou_staff() then raise exception 'Só a staff aplica W.O.' using errcode = '42501'; end if;
  select * into d from public.x1_desafios where id = p_desafio for update;
  if d.id is null then raise exception 'Desafio não encontrado.'; end if;
  if d.status not in ('pendente','aceito') then raise exception 'Esse desafio já foi encerrado.'; end if;
  if p_ausente is null or p_ausente not in (d.desafiante, d.desafiado) then
    raise exception 'Quem não jogou precisa ser um dos dois do desafio.';
  end if;
  v_id := public._x1_registrar(case when p_ausente = d.desafiante then d.desafiado else d.desafiante end, p_ausente,
                               null, null, d.modo, true, d.id, null);
  update public.x1_desafios set status = 'wo', fechado_em = now(), fechado_por = auth.uid() where id = p_desafio;
  return v_id;
end $$;

-- ============================================================ torneios

-- Ordem das sementes na chave (1 x último, e o 1 e o 2 só se cruzam na final).
create function public.x1_ordem_chave(p_tamanho integer) returns integer[]
language plpgsql immutable set search_path = '' as $$
declare
  ordem integer[] := array[1];
  nova integer[];
  n integer := 1;
  s integer;
begin
  while n < p_tamanho loop
    n := n * 2;
    nova := '{}';
    foreach s in array ordem loop
      nova := nova || s || (n + 1 - s);
    end loop;
    ordem := nova;
  end loop;
  return ordem;
end $$;

-- Leva o vencedor de um jogo pro jogo seguinte (ou fecha o torneio na final).
create function public._x1_avancar(p_jogo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.x1_torneio_jogos;
  v_ult smallint;
begin
  select * into j from public.x1_torneio_jogos where id = p_jogo;
  select max(rodada) into v_ult from public.x1_torneio_jogos where torneio_id = j.torneio_id;
  if j.rodada = v_ult then
    update public.x1_torneios set campeao = j.vencedor, status = 'encerrado' where id = j.torneio_id;
  elsif j.posicao % 2 = 1 then
    update public.x1_torneio_jogos set jogador_a = j.vencedor
     where torneio_id = j.torneio_id and rodada = j.rodada + 1 and posicao = (j.posicao + 1) / 2;
  else
    update public.x1_torneio_jogos set jogador_b = j.vencedor
     where torneio_id = j.torneio_id and rodada = j.rodada + 1 and posicao = j.posicao / 2;
  end if;
end $$;

create function public.x1_criar_torneio(p_nome text, p_modo text, p_primeiro_a integer, p_inicio timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.sou_staff() then raise exception 'Só a staff marca torneio.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 2 and 60 then raise exception 'Dê um nome de 2 a 60 letras pro torneio.'; end if;
  if not coalesce(public._x1_modo_valido(p_modo), false) then raise exception 'Escolha o modo do torneio.'; end if;
  if p_primeiro_a is null or p_primeiro_a not between 1 and 20 then raise exception 'Primeiro a: de 1 a 20 rodadas.'; end if;
  if p_inicio is null then raise exception 'Escolha o dia e a hora do torneio.'; end if;
  insert into public.x1_torneios (nome, modo, primeiro_a, inicio, criado_por)
  values (btrim(p_nome), p_modo, p_primeiro_a, p_inicio, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- O membro se inscreve ou sai; a staff inscreve ou tira qualquer um. Só enquanto as inscrições estão abertas.
create function public.x1_inscricao(p_torneio uuid, p_membro uuid, p_dentro boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.x1_torneios;
begin
  select * into t from public.x1_torneios where id = p_torneio for update;
  if t.id is null then raise exception 'Torneio não encontrado.'; end if;
  if p_membro is distinct from auth.uid() and not public.sou_staff() then
    raise exception 'Só a staff inscreve outros membros.' using errcode = '42501';
  end if;
  if not public.sou_ativo() then raise exception 'Seu acesso ainda não foi liberado.' using errcode = '42501'; end if;
  if t.status <> 'inscricoes' then raise exception 'As inscrições desse torneio já fecharam.'; end if;
  if p_dentro then
    if not exists (select 1 from public.membros where id = p_membro and status = 'ativo') then
      raise exception 'Esse membro não está ativo na Rayo.';
    end if;
    if not exists (select 1 from public.x1_torneio_jogadores where torneio_id = p_torneio and membro_id = p_membro)
       and (select count(*) from public.x1_torneio_jogadores where torneio_id = p_torneio) >= 32 then
      raise exception 'O torneio já tem 32 inscritos.';
    end if;
    insert into public.x1_torneio_jogadores (torneio_id, membro_id) values (p_torneio, p_membro) on conflict do nothing;
  else
    delete from public.x1_torneio_jogadores where torneio_id = p_torneio and membro_id = p_membro;
  end if;
end $$;

-- Fecha as inscrições e monta a chave: sementes pelo Elo, quem sobra passa direto (bye).
create function public.x1_gerar_chave(p_torneio uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.x1_config;
  t public.x1_torneios;
  v_ids uuid[];
  n integer;
  tam integer := 2;
  rodadas integer := 1;
  qtd integer;
  ordem integer[];
  a uuid;
  b uuid;
  i integer;
  r integer;
  j record;
begin
  if not public.sou_staff() then raise exception 'Só a staff monta a chave.' using errcode = '42501'; end if;
  select * into cfg from public.x1_config where id;
  select * into t from public.x1_torneios where id = p_torneio for update;
  if t.id is null then raise exception 'Torneio não encontrado.'; end if;
  if t.status <> 'inscricoes' then raise exception 'A chave desse torneio já foi montada.'; end if;
  delete from public.x1_torneio_jogadores tj
   where tj.torneio_id = p_torneio
     and not exists (select 1 from public.membros m where m.id = tj.membro_id and m.status = 'ativo');
  select array_agg(tj.membro_id order by coalesce(e.elo, cfg.elo_inicial) desc, coalesce(e.vitorias, 0) desc, tj.inscrito_em)
    into v_ids
    from public.x1_torneio_jogadores tj left join public.x1_elo e on e.membro_id = tj.membro_id
   where tj.torneio_id = p_torneio;
  n := coalesce(cardinality(v_ids), 0);
  if n < 2 then raise exception 'Precisa de pelo menos 2 inscritos pra montar a chave.'; end if;
  while tam < n loop
    tam := tam * 2;
    rodadas := rodadas + 1;
  end loop;
  for i in 1 .. n loop
    update public.x1_torneio_jogadores set semente = i where torneio_id = p_torneio and membro_id = v_ids[i];
  end loop;

  ordem := public.x1_ordem_chave(tam);
  for i in 1 .. tam / 2 loop
    a := case when ordem[2 * i - 1] <= n then v_ids[ordem[2 * i - 1]] end;
    b := case when ordem[2 * i] <= n then v_ids[ordem[2 * i]] end;
    insert into public.x1_torneio_jogos (torneio_id, rodada, posicao, jogador_a, jogador_b, vencedor, bye)
    values (p_torneio, 1, i, a, b, case when a is null then b when b is null then a end, a is null or b is null);
  end loop;
  qtd := tam / 2;
  for r in 2 .. rodadas loop
    qtd := qtd / 2;
    for i in 1 .. qtd loop
      insert into public.x1_torneio_jogos (torneio_id, rodada, posicao) values (p_torneio, r, i);
    end loop;
  end loop;
  update public.x1_torneios set status = 'andamento' where id = p_torneio;
  for j in select id from public.x1_torneio_jogos where torneio_id = p_torneio and rodada = 1 and bye order by posicao loop
    perform public._x1_avancar(j.id);
  end loop;
end $$;

-- Desmonta a chave (volta pras inscrições) enquanto nenhum jogo valeu.
create function public.x1_desfazer_chave(p_torneio uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.x1_torneios;
begin
  if not public.sou_staff() then raise exception 'Só a staff mexe na chave.' using errcode = '42501'; end if;
  select * into t from public.x1_torneios where id = p_torneio for update;
  if t.id is null then raise exception 'Torneio não encontrado.'; end if;
  if t.status <> 'andamento' then raise exception 'Esse torneio não tem chave em andamento.'; end if;
  if exists (select 1 from public.x1_partidas p join public.x1_torneio_jogos j on j.id = p.torneio_jogo_id
             where j.torneio_id = p_torneio and p.estornado_em is null) then
    raise exception 'Essa chave já tem jogo valendo. Estorne os jogos antes de desmontar.';
  end if;
  delete from public.x1_torneio_jogos where torneio_id = p_torneio;
  update public.x1_torneio_jogadores set semente = null where torneio_id = p_torneio;
  update public.x1_torneios set status = 'inscricoes', campeao = null where id = p_torneio;
end $$;

create function public.x1_resultado_torneio(p_jogo uuid, p_vencedor uuid, p_placar_v integer, p_placar_p integer, p_wo boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  j public.x1_torneio_jogos;
  t public.x1_torneios;
  v_wo boolean := coalesce(p_wo, false);
  v_id uuid;
begin
  if not public.sou_staff() then raise exception 'Só a staff lança resultado de torneio.' using errcode = '42501'; end if;
  select * into j from public.x1_torneio_jogos where id = p_jogo for update;
  if j.id is null then raise exception 'Jogo não encontrado.'; end if;
  select * into t from public.x1_torneios where id = j.torneio_id for update;
  if t.status <> 'andamento' then raise exception 'Esse torneio não está em andamento.'; end if;
  if j.vencedor is not null then raise exception 'Esse jogo já tem resultado.'; end if;
  if j.jogador_a is null or j.jogador_b is null then raise exception 'Esse jogo ainda espera os dois jogadores.'; end if;
  if p_vencedor is null or p_vencedor not in (j.jogador_a, j.jogador_b) then
    raise exception 'O vencedor precisa ser um dos dois do jogo.';
  end if;
  if not v_wo then perform public._x1_validar_placar(p_placar_v, p_placar_p); end if;
  v_id := public._x1_registrar(p_vencedor, case when p_vencedor = j.jogador_a then j.jogador_b else j.jogador_a end,
                               p_placar_v, p_placar_p, t.modo, v_wo, null, j.id);
  update public.x1_torneio_jogos set vencedor = p_vencedor where id = j.id;
  perform public._x1_avancar(j.id);
  return v_id;
end $$;

create function public.x1_apagar_torneio(p_torneio uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.sou_staff() then raise exception 'Só a staff apaga torneio.' using errcode = '42501'; end if;
  if exists (select 1 from public.x1_partidas p join public.x1_torneio_jogos j on j.id = p.torneio_jogo_id
             where j.torneio_id = p_torneio and p.estornado_em is null) then
    raise exception 'Esse torneio já tem jogo valendo. Estorne os jogos antes de apagar.';
  end if;
  delete from public.x1_torneios where id = p_torneio;
  if not found then raise exception 'Torneio não encontrado.'; end if;
end $$;

-- ============================================================ correções e regras

-- Desfaz um x1: devolve o PR, refaz o Elo de todo mundo e reabre o desafio (ou o jogo da chave)
-- pra staff lançar o resultado certo.
create function public.x1_estornar(p_partida uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  prc public.pr_config;
  p public.x1_partidas;
  j public.x1_torneio_jogos;
  prox public.x1_torneio_jogos;
  v_ult smallint;
  v_temp smallint;
  r record;
  mb public.membros;
  v_novo integer;
  v_div integer;
  v_motivo text := left(nullif(btrim(p_motivo), ''), 300);
begin
  if not public.sou_staff() then raise exception 'Só a staff estorna x1.' using errcode = '42501'; end if;
  select * into p from public.x1_partidas where id = p_partida for update;
  if p.id is null or p.estornado_em is not null then raise exception 'Esse x1 não está valendo.'; end if;

  if p.torneio_jogo_id is not null then
    select * into j from public.x1_torneio_jogos where id = p.torneio_jogo_id for update;
    select max(rodada) into v_ult from public.x1_torneio_jogos where torneio_id = j.torneio_id;
    if j.rodada < v_ult then
      select * into prox from public.x1_torneio_jogos
       where torneio_id = j.torneio_id and rodada = j.rodada + 1 and posicao = (j.posicao + 1) / 2 for update;
      if prox.vencedor is not null then
        raise exception 'O jogo seguinte dessa chave já tem resultado. Estorne ele primeiro.';
      end if;
      update public.x1_torneio_jogos
         set jogador_a = case when j.posicao % 2 = 1 then null else jogador_a end,
             jogador_b = case when j.posicao % 2 = 0 then null else jogador_b end
       where id = prox.id;
    else
      update public.x1_torneios set campeao = null, status = 'andamento' where id = j.torneio_id;
    end if;
    update public.x1_torneio_jogos set vencedor = null where id = j.id;
  end if;

  select * into prc from public.pr_config where id;
  select id into v_temp from public.temporadas where fim is null order by inicio desc limit 1;
  for r in
    select membro_id, sum(delta)::integer as liquido from public.pr_movimentos
     where x1_partida_id = p_partida group by membro_id order by membro_id
  loop
    if r.liquido <> 0 then
      select * into mb from public.membros where id = r.membro_id for update;
      v_novo := greatest(0, mb.pr - r.liquido);
      v_div := public.pr_divisao(v_novo, mb.divisao, prc.divisoes, prc.margem_queda);
      insert into public.pr_movimentos (membro_id, temporada_id, tipo, delta, pr_depois, divisao_depois, detalhe, x1_partida_id)
      values (mb.id, v_temp, 'estorno', v_novo - mb.pr, v_novo, v_div, jsonb_build_object('x1', true, 'motivo', v_motivo), p_partida);
      update public.membros set pr = v_novo, divisao = v_div where id = mb.id;
    end if;
  end loop;

  update public.x1_partidas set estornado_em = now(), motivo_estorno = v_motivo where id = p_partida;
  if p.desafio_id is not null then
    begin
      update public.x1_desafios
         set status = 'aceito', modo = coalesce(modo, p.modo), fechado_em = null, fechado_por = null
       where id = p.desafio_id;
    exception when unique_violation then
      raise exception 'Esses dois já têm outro desafio aberto. Cancele aquele antes de estornar este.';
    end;
  end if;
  perform public._x1_recalcular();
end $$;

create function public.x1_salvar_config(p_config jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  velho public.x1_config;
  novo public.x1_config;
begin
  if not public.sou_staff() then raise exception 'Só a staff muda as regras do x1.' using errcode = '42501'; end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then raise exception 'Regras inválidas.'; end if;
  select * into velho from public.x1_config where id for update;
  novo := velho;
  novo.elo_inicial := coalesce((p_config->>'elo_inicial')::integer, velho.elo_inicial);
  novo.k_calibracao := coalesce((p_config->>'k_calibracao')::integer, velho.k_calibracao);
  novo.k_normal := coalesce((p_config->>'k_normal')::integer, velho.k_normal);
  novo.jogos_calibracao := coalesce((p_config->>'jogos_calibracao')::integer, velho.jogos_calibracao);
  novo.prazo_horas := coalesce((p_config->>'prazo_horas')::integer, velho.prazo_horas);
  novo.intervalo_dias := coalesce((p_config->>'intervalo_dias')::integer, velho.intervalo_dias);
  novo.max_abertos := coalesce((p_config->>'max_abertos')::integer, velho.max_abertos);
  novo.pr_vitoria := coalesce((p_config->>'pr_vitoria')::integer, velho.pr_vitoria);
  novo.pr_derrota := coalesce((p_config->>'pr_derrota')::integer, velho.pr_derrota);
  novo.minimo_temporada := coalesce((p_config->>'minimo_temporada')::integer, velho.minimo_temporada);

  if novo.elo_inicial not between 100 and 3000 then raise exception 'Elo inicial: de 100 a 3000.'; end if;
  if novo.k_calibracao not between 1 and 100 or novo.k_normal not between 1 and 100 then raise exception 'K: de 1 a 100.'; end if;
  if novo.jogos_calibracao not between 0 and 50 then raise exception 'Jogos de calibração: de 0 a 50.'; end if;
  if novo.prazo_horas not between 1 and 336 then raise exception 'Prazo do desafio: de 1 a 336 horas.'; end if;
  if novo.intervalo_dias not between 0 and 30 then raise exception 'Intervalo entre x1 da mesma dupla: de 0 a 30 dias.'; end if;
  if novo.max_abertos not between 1 and 10 then raise exception 'Desafios abertos por membro: de 1 a 10.'; end if;
  if novo.pr_vitoria not between 0 and 50 or novo.pr_derrota not between 0 and 50 then raise exception 'PR por x1: de 0 a 50.'; end if;
  if novo.minimo_temporada not between 0 and 100 then raise exception 'Mínimo de x1 na temporada: de 0 a 100.'; end if;

  update public.x1_config set
    elo_inicial = novo.elo_inicial, k_calibracao = novo.k_calibracao, k_normal = novo.k_normal,
    jogos_calibracao = novo.jogos_calibracao, prazo_horas = novo.prazo_horas, intervalo_dias = novo.intervalo_dias,
    max_abertos = novo.max_abertos, pr_vitoria = novo.pr_vitoria, pr_derrota = novo.pr_derrota,
    minimo_temporada = novo.minimo_temporada, atualizado_em = now()
  where id;
  -- Regras novas do Elo valem pra história toda: o ranking é refeito com todos os x1.
  if (novo.elo_inicial, novo.k_calibracao, novo.k_normal, novo.jogos_calibracao)
     is distinct from (velho.elo_inicial, velho.k_calibracao, velho.k_normal, velho.jogos_calibracao) then
    perform public._x1_recalcular();
  end if;
end $$;

-- ============================================================ ranking público e campeão da temporada

-- O público vê só a posição e o nick de quem já jogou x1.
create function public.x1_ranking_publico() returns table (posicao integer, nick text)
language sql stable security definer set search_path = '' as $$
  select (row_number() over (order by e.elo desc, e.vitorias desc, lower(coalesce(m.nick, '')), m.id))::integer,
         coalesce(m.nick, 'Sem nick')
    from public.x1_elo e join public.membros m on m.id = e.membro_id
   where m.status = 'ativo' and e.jogos > 0
   order by 1
$$;

-- Quando a staff fecha a temporada, o maior Elo entre quem jogou o mínimo de x1 nela vira o campeão x1.
create function public._x1_fechar_temporada() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cfg public.x1_config;
begin
  if old.fim is null and new.fim is not null then
    select * into cfg from public.x1_config where id;
    insert into public.x1_campeoes (temporada_id, membro_id, nick, elo, jogos)
    select new.id, m.id, coalesce(m.nick, m.discord_nome, 'Sem nick'), e.elo, c.jogos
      from public.x1_elo e
      join public.membros m on m.id = e.membro_id
      join (select x.membro_id, count(*)::integer as jogos
              from (select vencedor as membro_id from public.x1_partidas where temporada_id = new.id and estornado_em is null
                    union all
                    select perdedor from public.x1_partidas where temporada_id = new.id and estornado_em is null) x
             group by x.membro_id) c on c.membro_id = m.id
     where m.status = 'ativo' and c.jogos >= greatest(cfg.minimo_temporada, 1)
     order by e.elo desc, e.vitorias desc, m.entrou_em
     limit 1
    on conflict (temporada_id) do nothing;
  end if;
  return new;
end $$;
create trigger x1_campeao_da_temporada after update of fim on public.temporadas
  for each row execute function public._x1_fechar_temporada();

-- ============================================================ RLS e permissões

alter table public.x1_config enable row level security;
alter table public.x1_elo enable row level security;
alter table public.x1_desafios enable row level security;
alter table public.x1_torneios enable row level security;
alter table public.x1_torneio_jogadores enable row level security;
alter table public.x1_torneio_jogos enable row level security;
alter table public.x1_partidas enable row level security;
alter table public.x1_campeoes enable row level security;

create policy x1_config_ler on public.x1_config for select to anon, authenticated using (true);
create policy x1_elo_ler on public.x1_elo for select to authenticated using ((select public.sou_ativo()));
create policy x1_desafios_ler on public.x1_desafios for select to authenticated using ((select public.sou_ativo()));
create policy x1_torneios_ler on public.x1_torneios for select to authenticated using ((select public.sou_ativo()));
create policy x1_torneio_jogadores_ler on public.x1_torneio_jogadores for select to authenticated using ((select public.sou_ativo()));
create policy x1_torneio_jogos_ler on public.x1_torneio_jogos for select to authenticated using ((select public.sou_ativo()));
create policy x1_partidas_ler on public.x1_partidas for select to authenticated using ((select public.sou_ativo()));
create policy x1_campeoes_ler on public.x1_campeoes for select to anon, authenticated using (true);

-- Nada é escrito direto pela API: tudo passa pelas funções acima.
revoke all on public.x1_config, public.x1_elo, public.x1_desafios, public.x1_torneios, public.x1_torneio_jogadores,
  public.x1_torneio_jogos, public.x1_partidas, public.x1_campeoes from public, anon, authenticated;
grant select on public.x1_config to anon, authenticated;
grant select on public.x1_elo, public.x1_desafios, public.x1_torneios, public.x1_torneio_jogadores,
  public.x1_torneio_jogos, public.x1_partidas, public.x1_campeoes to authenticated;
grant select (temporada_id, nick) on public.x1_campeoes to anon;
revoke all on sequence public.x1_partidas_ordem_seq from public, anon, authenticated;

revoke execute on function
  public.x1_delta_elo(integer, integer, numeric, integer), public._x1_elo_aplicar(uuid), public._x1_recalcular(),
  public._x1_pr(uuid), public._x1_validar_placar(integer, integer), public._x1_modo_valido(text),
  public._x1_registrar(uuid, uuid, integer, integer, text, boolean, uuid, uuid),
  public.x1_desafiar(uuid), public.x1_aceitar(uuid, text), public.x1_cancelar(uuid),
  public.x1_lancar_resultado(uuid, uuid, integer, integer, text), public.x1_aplicar_wo(uuid, uuid),
  public.x1_ordem_chave(integer), public._x1_avancar(uuid), public.x1_criar_torneio(text, text, integer, timestamptz),
  public.x1_inscricao(uuid, uuid, boolean), public.x1_gerar_chave(uuid), public.x1_desfazer_chave(uuid),
  public.x1_resultado_torneio(uuid, uuid, integer, integer, boolean), public.x1_apagar_torneio(uuid),
  public.x1_estornar(uuid, text), public.x1_salvar_config(jsonb), public.x1_ranking_publico(),
  public._x1_fechar_temporada()
  from public, anon, authenticated;

grant execute on function public.x1_ranking_publico() to anon, authenticated;
grant execute on function
  public.x1_desafiar(uuid), public.x1_aceitar(uuid, text), public.x1_cancelar(uuid),
  public.x1_lancar_resultado(uuid, uuid, integer, integer, text), public.x1_aplicar_wo(uuid, uuid),
  public.x1_criar_torneio(text, text, integer, timestamptz), public.x1_inscricao(uuid, uuid, boolean),
  public.x1_gerar_chave(uuid), public.x1_desfazer_chave(uuid),
  public.x1_resultado_torneio(uuid, uuid, integer, integer, boolean), public.x1_apagar_torneio(uuid),
  public.x1_estornar(uuid, text), public.x1_salvar_config(jsonb)
  to authenticated;
