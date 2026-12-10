# Rayo

Site e app da Rayo, org de Fortnite. Uma parte pública (início, line-ups, ranking PR Rayo, ranking x1 e conquistas) e uma área dos membros (hoje, agenda com presença, dia de cup, desafios e torneios de x1 e perfil), com o painel da staff.

Endereço: https://enio-123.github.io/Rayo/

## Como é feito

- **App:** React + TypeScript + Vite, PWA instalável (botão de instalar dentro do app), publicado no GitHub Pages pelo workflow `Testar e publicar` a cada push na `main`.
- **Banco e login:** Supabase (projeto `zsynyzsaoewqxdbrkpvk`, São Paulo). Entrada só com o Discord. Quem pode ver e mudar o quê fica no próprio banco (RLS e permissões por coluna); o cálculo do PR Rayo roda em funções do banco. O app só mostra prévias com a mesma conta (`src/lib/pr.ts`).
- **Migrações:** `supabase/migrations`, aplicadas em ordem.

## Rodar

```bash
npm ci
npm run dev
```

O app usa o Supabase de produção com a chave publicável (feita pra ficar no app). Pra apontar pra outro projeto, copie `.env.example` pra `.env.local`.

## Testes

- `npm test`: regras do PR Rayo, conta do Elo do x1, corte do dia de cup e datas.
- Banco: `supabase/tests/rayo.sql` e depois `supabase/tests/x1.sql` rodam num Postgres comum depois de `supabase/tests/supabase-local.sql` e das migrações (é o job `banco` do workflow). Cobrem cadastro, código de dono, permissões, presença, cups, cálculo e estorno do PR, divisões com margem, print e temporada, e no x1: desafios, prazo, W.O., Elo, PR, ranking público, torneio com chave, estorno e campeão da temporada.
- Ponta a ponta: `npm run e2e`. Precisa de um Postgres local (`PGHOST`, `PGPORT`) e do Chromium do Playwright. Recria o banco `rayo_local`, sobe `tests/local/servidor.mjs` (imita as partes do Supabase que o app usa, em cima das migrações reais, com o RLS valendo) e roda os fluxos como dono, staff, jogadores, novato e visitante, no celular e no computador. As fotos de cada tela ficam em `tests/saida/`.

## Primeiro acesso do dono

O banco guarda só o hash de um código de uso único. O dono entra com o Discord, abre o Perfil, digita o código e vira dono; o código é apagado na hora. O código não fica neste repositório.

## PR Rayo

Cada partida de cup confirmada pela staff soma, pra cada jogador da equipe, os pontos da colocação e 4 por kill, e desconta a taxa da divisão. Cup oficial vale 1,5 vez os ganhos. Divisões: Faísca (0), Descarga (250), Trovão (600), Tempestade (1000) e Relâmpago (1500), com taxa de 2 a 16 por partida. Sobe na hora, só cai 50 pontos abaixo do piso, e o PR nunca fica negativo. Na temporada nova todo mundo volta pra metade e o top 3 vai pro hall da fama. A staff ajusta tudo no painel.

## x1 com Elo

Qualquer membro desafia qualquer membro. O desafiado tem 48 h pra aceitar e escolher o modo (build fight, box fight, realistic ou zone wars), e quem não joga no prazo perde por W.O. (conta como derrota). Só a staff lança o resultado. O Elo segue a conta da FIDE: todo mundo começa com 1000, os 10 primeiros x1 de cada um valem até 40 pontos e depois até 20, e o Elo nunca fica abaixo de 100. A mesma dupla só se enfrenta de novo depois de 7 dias e cada membro tem até 2 desafios abertos. O x1 mexe um pouco no PR Rayo (+3 na vitória, −1 na derrota). O ranking nunca zera; no fim da temporada o maior Elo entre quem fez pelo menos 3 x1 nela vira campeão x1 no hall da fama. A staff marca torneios com chave (sementes pelo Elo, quem sobra passa direto). O público vê só posição e nick. Estornar um x1 devolve o PR, refaz o Elo de todo mundo com o histórico e reabre o desafio ou o jogo da chave. Tudo isso a staff ajusta no painel; a conta roda em funções do banco e o app só mostra prévias com a mesma conta (`src/lib/x1.ts`).
