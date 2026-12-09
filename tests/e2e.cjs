// Teste de ponta a ponta da Rayo.
// Recria o banco local, sobe o servidor de teste (tests/local/servidor.mjs) e roda os fluxos
// principais como pessoas diferentes, no celular (390x844) e no computador (1440x900).
// Fotos de cada tela em tests/saida/. Sai com código 1 se algum passo falhar.
const { chromium } = require('playwright');
const { spawn, execSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const RAIZ = path.resolve(__dirname, '..');
const PORTA = 54321;
const BASE = `http://127.0.0.1:${PORTA}/Rayo/`;
const SAIDA = path.join(__dirname, 'saida');
const CONTAS = require('./local/contas.json');
const CODIGO_DONO = 'RAYO-LOCAL-2026';

// ENTREGA=1 tira também fotos da tela do celular em alta (2x) pra mostrar o app.
const ENTREGA = process.env.ENTREGA === '1';
const CELULAR = { viewport: { width: 390, height: 844 }, deviceScaleFactor: ENTREGA ? 2 : 1, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const erros = [];
const recursosComFalha = [];
const paginas = [];
let navegador;
let servidor;
let n = 0;

// ------------------------------------------------------------ apoio

function conta(nome) {
  const c = CONTAS.find((x) => x.email.startsWith(`${nome}@`));
  if (!c) throw new Error(`conta de teste ${nome} não existe`);
  return c;
}

function partesSP(d) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

async function novaPagina(perfil, rotulo) {
  const ctx = await navegador.newContext({ ...perfil, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.rotulo = rotulo;
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => erros.push(`[${rotulo}] erro na página: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource/.test(m.text())) recursosComFalha.push(`[${rotulo}] ${m.text()} ${m.location()?.url ?? ''}`);
    else erros.push(`[${rotulo}] console: ${m.text()}`);
  });
  page.on('dialog', (d) => void d.accept());
  paginas.push(page);
  return page;
}

/** Abre uma rota carregando o app do zero (estado novo, sessão guardada). */
async function abrir(page, rota) {
  await page.goto(`${BASE}?t=${++n}#${rota}`);
  await page.locator('#raiz main').waitFor();
}

async function foto(page, nome, inteira = true) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SAIDA, `${nome}.png`), fullPage: inteira });
}

async function fotoEntrega(page, nome) {
  if (!ENTREGA) return;
  await page.getByRole('status').locator('.toast').waitFor({ state: 'detached', timeout: 6000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  fs.mkdirSync(path.join(SAIDA, 'entrega'), { recursive: true });
  await page.screenshot({ path: path.join(SAIDA, 'entrega', `${nome}.png`) });
}

/** Imagem 16:9 que faz o papel do print do placar nos testes. */
async function imagemDePrint() {
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 720 } });
  const pg = await ctx.newPage();
  await pg.setContent(`<body style="margin:0;background:#15151a;color:#9a9aa5;font:600 44px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:720px">Print do placar final (imagem de teste)</body>`);
  const buf = await pg.screenshot();
  await ctx.close();
  return buf;
}

async function toast(page, texto) {
  await page.getByRole('status').getByText(texto, { exact: false }).waitFor();
}

async function ausente(loc, msg) {
  if ((await loc.count()) > 0 && (await loc.first().isVisible())) throw new Error(msg);
}

async function entrar(page, nome) {
  const c = conta(nome);
  await abrir(page, '/entrar');
  const form = page.getByRole('form', { name: 'Entrada de teste' });
  await form.locator('input[name=email]').fill(c.email);
  await form.locator('input[name=senha]').fill(c.senha);
  await form.getByRole('button', { name: 'Entrar (teste)' }).click();
  await page.waitForURL((u) => !u.hash.includes('/entrar'));
}

async function salvarPerfil(page, { nick, funcao }) {
  await abrir(page, '/perfil');
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Seu perfil' }) });
  await form.getByLabel('Nick na Rayo').fill(nick);
  if (funcao) await form.getByLabel('Função').selectOption(funcao);
  await form.getByRole('button', { name: 'Salvar perfil' }).click();
  await toast(page, 'Perfil salvo.');
  await page.getByRole('heading', { level: 1, name: nick }).waitFor();
}

async function editarMembro(page, nick, { acesso, lineup, cargo, botao }) {
  await page.locator('button.linha', { hasText: nick }).first().click();
  const folha = page.getByRole('dialog', { name: nick });
  await folha.waitFor();
  if (acesso) await folha.getByLabel('Acesso').selectOption(acesso);
  if (lineup) await folha.getByLabel('Line-up').selectOption({ label: lineup });
  if (cargo) await folha.getByLabel('Cargo').selectOption({ label: cargo });
  await folha.getByRole('button', { name: botao }).click();
  await folha.waitFor({ state: 'hidden' });
}

async function lancarQueda(page, numero, { colocacao, pontos, kills }) {
  await page.getByRole('button', { name: `Lançar queda ${numero}` }).click();
  const folha = page.getByRole('dialog', { name: `Lançar queda ${numero}` });
  await folha.getByLabel('Colocação', { exact: true }).fill(String(colocacao));
  await folha.getByLabel('Pontos da cup').fill(String(pontos));
  for (const [nick, k] of Object.entries(kills)) {
    for (let i = 0; i < k; i++) await folha.getByRole('button', { name: `Mais uma: Kills de ${nick}` }).click();
  }
  await folha.getByRole('button', { name: 'Salvar queda' }).click();
  await toast(page, `Queda ${numero} lançada.`);
  await folha.waitFor({ state: 'hidden' });
}

/** Número de PR mostrado na linha do ranking de um membro. */
async function prNaLista(page, nick) {
  const linha = page.locator('.linha', { has: page.locator('.linha-titulo', { hasText: new RegExp(`^${nick}$`) }) }).first();
  await linha.waitFor();
  return Number(await linha.locator('.linha-fim .numero').innerText());
}

function igual(atual, esperado, oque) {
  if (atual !== esperado) throw new Error(`${oque}: esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(atual)}`);
}

// ------------------------------------------------------------ passos

const passos = [];
const passo = (nome, fn) => passos.push({ nome, fn });
const P = {};

const agora = new Date();
const cup = partesSP(new Date(agora.getTime() - 20 * 60 * 1000));
const amanha = partesSP(new Date(agora.getTime() + 24 * 3600 * 1000));

passo('visitante vê o site público vazio (celular)', async () => {
  P.vis = await novaPagina(CELULAR, 'visitante');
  await abrir(P.vis, '/');
  await P.vis.getByRole('heading', { level: 1, name: 'RAYO' }).waitFor();
  for (const l of ['Rayo Principal A', 'Rayo Elite B', 'Rayo Principal B', 'Rayo Academy']) await P.vis.getByText(l).first().waitFor();
  await P.vis.getByText('Ranking vazio').waitFor();
  await P.vis.getByText('Nenhuma cup marcada').waitFor();
  await foto(P.vis, '01-inicio-vazio-celular');
  await abrir(P.vis, '/ranking');
  await P.vis.getByText('Ninguém no ranking ainda').waitFor();
  await P.vis.getByRole('heading', { name: 'Como funciona' }).waitFor();
  await foto(P.vis, '02-ranking-vazio-celular');
  // Área de membros pede login.
  await abrir(P.vis, '/agenda');
  await P.vis.getByRole('form', { name: 'Entrada de teste' }).waitFor();
  await P.vis.getByRole('button', { name: 'Entrar com Discord' }).waitFor();
  await foto(P.vis, '03-entrar-celular');
});

passo('dono entra, erra o código, vira dono e coloca o nick', async () => {
  P.dono = await novaPagina(CELULAR, 'dono');
  await entrar(P.dono, 'dono');
  await abrir(P.dono, '/perfil');
  await P.dono.getByText('A staff precisa liberar o seu acesso').waitFor();
  await P.dono.getByRole('heading', { name: 'Primeiro acesso do dono' }).waitFor();
  await foto(P.dono, '04-perfil-pendente-dono-celular');
  await P.dono.getByLabel('Código de dono').fill('CODIGO-ERRADO');
  await P.dono.getByRole('button', { name: 'Virar dono' }).click();
  await P.dono.getByText('Código incorreto.').waitFor();
  await P.dono.getByLabel('Código de dono').fill(CODIGO_DONO);
  await P.dono.getByRole('button', { name: 'Virar dono' }).click();
  await toast(P.dono, 'Pronto: você é o dono da Rayo.');
  await P.dono.getByRole('link', { name: 'Painel da staff' }).waitFor();
  await salvarPerfil(P.dono, { nick: 'Lumen', funcao: 'igl' });
  await P.dono.locator('.nav-inferior').getByRole('link', { name: 'Hoje' }).waitFor();
});

passo('membros novos entram e preenchem o perfil enquanto esperam', async () => {
  P.staff = await novaPagina(PC, 'staff');
  P.ana = await novaPagina(CELULAR, 'ana');
  P.bia = await novaPagina(CELULAR, 'bia');
  P.caio = await novaPagina(CELULAR, 'caio');
  P.novo = await novaPagina(CELULAR, 'novo');
  const perfis = [
    [P.staff, 'staff', 'Trovo', 'suporte'],
    [P.ana, 'ana', 'Ana', 'fragger'],
    [P.bia, 'bia', 'Bia', 'suporte'],
    [P.caio, 'caio', 'Caio', 'flex'],
    [P.novo, 'novo', 'Novato', null],
  ];
  for (const [page, nome, nick, funcao] of perfis) {
    await entrar(page, nome);
    await salvarPerfil(page, { nick, funcao });
    // Já tem dono: o formulário do código some.
    await ausente(page.getByRole('heading', { name: 'Primeiro acesso do dono' }), `${nick} ainda vê o formulário de dono`);
  }
  // Nick repetido é recusado.
  await abrir(P.novo, '/perfil');
  const form = P.novo.locator('form', { has: P.novo.getByRole('heading', { name: 'Seu perfil' }) });
  await form.getByLabel('Nick na Rayo').fill('ana');
  await form.getByRole('button', { name: 'Salvar perfil' }).click();
  await P.novo.getByText('Esse nick já está em uso por outro membro.').waitFor();
  // Pendente não abre a área de membros nem o painel.
  await abrir(P.novo, '/cups');
  await P.novo.getByText('Seu acesso ainda não foi liberado').waitFor();
  await abrir(P.novo, '/staff');
  await P.novo.getByText('Só a staff e o dono da Rayo abrem esse painel.').waitFor();
});

passo('dono libera os membros, põe nas line-ups e escolhe a staff', async () => {
  await abrir(P.dono, '/staff?aba=membros');
  const pendentes = P.dono.getByRole('region', { name: 'Aguardando liberação' });
  await pendentes.getByText('Trovo').waitFor();
  await foto(P.dono, '05-staff-membros-pendentes-celular');
  await editarMembro(P.dono, 'Trovo', { acesso: 'ativo', lineup: 'Rayo Principal A', cargo: 'Staff', botao: 'Liberar acesso' });
  await toast(P.dono, 'Trovo liberado.');
  await editarMembro(P.dono, 'Ana', { acesso: 'ativo', lineup: 'Rayo Principal A', botao: 'Liberar acesso' });
  await editarMembro(P.dono, 'Bia', { acesso: 'ativo', lineup: 'Rayo Principal A', botao: 'Liberar acesso' });
  await editarMembro(P.dono, 'Caio', { acesso: 'ativo', lineup: 'Rayo Elite B', botao: 'Liberar acesso' });
  await editarMembro(P.dono, 'Lumen', { lineup: 'Rayo Principal A', botao: 'Salvar' });
  await toast(P.dono, 'Membro atualizado.');
  const ativos = P.dono.getByRole('region', { name: 'Ativos' });
  for (const nick of ['Lumen', 'Trovo', 'Ana', 'Bia', 'Caio']) await ativos.getByText(nick, { exact: true }).waitFor();
  await P.dono.getByRole('region', { name: 'Aguardando liberação' }).getByText('Novato').waitFor();
  await foto(P.dono, '06-staff-membros-celular');
});

passo('staff marca a cup de hoje e um treino semanal', async () => {
  await abrir(P.staff, '/cups');
  await P.staff.getByRole('link', { name: 'Painel da staff' }).waitFor();
  await P.staff.getByRole('button', { name: 'Nova cup' }).click();
  let f = P.staff.getByRole('dialog', { name: 'Novo evento' });
  await f.getByLabel('Tipo').selectOption('cup_comunidade');
  await f.getByLabel('Título', { exact: true }).fill('Cup Relâmpago');
  await f.getByLabel('Dia', { exact: true }).fill(cup.dia);
  await f.getByLabel('Começa', { exact: true }).fill(cup.hora);
  await f.getByLabel('Formato').selectOption('trio');
  await f.getByLabel('Quedas', { exact: true }).fill('6');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await toast(P.staff, 'Evento criado.');
  await P.staff.locator('a.linha', { hasText: 'Cup Relâmpago' }).waitFor();

  await abrir(P.staff, '/agenda');
  await P.staff.getByRole('button', { name: 'Novo evento' }).click();
  f = P.staff.getByRole('dialog', { name: 'Novo evento' });
  await f.getByLabel('Tipo').selectOption('treino');
  await f.getByLabel('Título', { exact: true }).fill('Treino de rotação');
  await f.getByLabel('Dia', { exact: true }).fill(amanha.dia);
  await f.getByLabel('Começa', { exact: true }).fill('20:00');
  await f.getByLabel('Termina').fill('22:00');
  await f.getByLabel('Pra quem').selectOption({ label: 'Rayo Principal A' });
  await f.getByLabel('Repetir').selectOption('4');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await toast(P.staff, '4 eventos criados, um por semana.');
  igual(await P.staff.locator('button.linha', { hasText: 'Treino de rotação' }).count(), 4, 'treinos na agenda');
  await P.staff.locator('button.linha', { hasText: 'Cup Relâmpago' }).waitFor();
  await foto(P.staff, '07-agenda-pc');
});

passo('staff publica um aviso fixado', async () => {
  await abrir(P.staff, '/staff?aba=avisos');
  await P.staff.getByLabel('Aviso', { exact: true }).fill('Cup hoje: todo mundo no Discord 15 minutos antes.');
  await P.staff.getByLabel('Fixar no topo').check();
  await P.staff.getByRole('button', { name: 'Publicar' }).click();
  await toast(P.staff, 'Aviso publicado.');
});

passo('membros marcam presença; Caio (outra line-up) não vê o treino da Principal A', async () => {
  await abrir(P.ana, '/agenda');
  await P.ana.locator('button.linha', { hasText: 'Cup Relâmpago' }).click();
  let folha = P.ana.getByRole('dialog', { name: 'Cup Relâmpago' });
  await folha.getByRole('group', { name: 'Sua presença' }).getByRole('button', { name: 'Vou', exact: true }).click();
  await folha.getByText('Vou:').waitFor();
  await foto(P.ana, '08-agenda-presenca-celular', false);
  await folha.getByRole('button', { name: 'Fechar' }).click();
  await P.ana.locator('button.linha', { hasText: 'Cup Relâmpago' }).getByText('Vou', { exact: true }).waitFor();

  await abrir(P.bia, '/agenda');
  await P.bia.locator('button.linha', { hasText: 'Cup Relâmpago' }).click();
  folha = P.bia.getByRole('dialog', { name: 'Cup Relâmpago' });
  await folha.getByRole('group', { name: 'Sua presença' }).getByRole('button', { name: 'Atraso', exact: true }).click();
  await folha.getByText('Ana').waitFor();
  await folha.getByRole('button', { name: 'Fechar' }).click();

  await abrir(P.caio, '/agenda');
  await P.caio.locator('button.linha', { hasText: 'Cup Relâmpago' }).waitFor();
  igual(await P.caio.locator('button.linha', { hasText: 'Treino de rotação' }).count(), 0, 'treinos da Principal A na agenda do Caio (filtro da line-up)');
  await P.caio.getByRole('group', { name: 'Mostrar' }).getByRole('button', { name: 'Toda a org' }).click();
  igual(await P.caio.locator('button.linha', { hasText: 'Treino de rotação' }).count(), 4, 'treinos com "Toda a org"');
});

passo('Ana vê o dia na tela Hoje com o aviso', async () => {
  await abrir(P.ana, '/');
  await P.ana.getByRole('heading', { name: 'Próximo compromisso' }).waitFor();
  await P.ana.getByText('Cup hoje: todo mundo no Discord 15 minutos antes.').waitFor();
  await foto(P.ana, '09-hoje-celular');
  await fotoEntrega(P.ana, '2-hoje');
});

passo('Ana monta o trio, lança 2 quedas, define o corte e anexa o print', async () => {
  await abrir(P.ana, '/cups');
  await P.ana.locator('a.linha', { hasText: 'Cup Relâmpago' }).click();
  await P.ana.getByRole('heading', { name: 'Monte sua equipe' }).waitFor();
  P.urlCup = P.ana.url().replace(/\?t=\d+/, '');
  await P.ana.getByLabel('Nome da equipe').fill('Rayo Faísca');
  await P.ana.locator('label.linha', { hasText: 'Bia' }).locator('input[type=checkbox]').check();
  await P.ana.locator('label.linha', { hasText: 'Caio' }).locator('input[type=checkbox]').check();
  // Trio: com 2 parceiros marcados, os outros ficam bloqueados.
  if (!(await P.ana.locator('label.linha', { hasText: 'Trovo' }).locator('input[type=checkbox]').isDisabled())) throw new Error('trio aceitou um terceiro parceiro');
  await P.ana.getByRole('button', { name: 'Montar equipe' }).click();
  await toast(P.ana, 'Equipe montada. Agora é lançar as quedas.');
  await P.ana.getByRole('heading', { name: 'Rayo Faísca' }).waitFor();

  await lancarQueda(P.ana, 1, { colocacao: 3, pontos: 48, kills: { Ana: 2, Bia: 1 } });
  await lancarQueda(P.ana, 2, { colocacao: 12, pontos: 20, kills: { Ana: 1 } });

  // Prévia do PR: queda 1 (3º) = 18 + 4 por kill − 2 de taxa; queda 2 (12º) = 6 + 4 por kill − 2.
  const previa = P.ana.getByRole('region', { name: 'PR Rayo se a staff confirmar' });
  await previa.getByText('0 → 32').waitFor();
  await previa.getByText('0 → 24').waitFor();
  await previa.getByText('0 → 20').waitFor();

  await P.ana.getByRole('button', { name: 'Definir corte' }).click();
  await P.ana.getByLabel('Corte', { exact: true }).fill('150');
  await P.ana.getByRole('button', { name: 'Salvar', exact: true }).click();
  await P.ana.getByText('pro corte de 150', { exact: false }).waitFor();

  // O "print" do teste é uma imagem 16:9 gerada aqui (qualquer imagem serve).
  const imagem = await imagemDePrint();
  await P.ana.locator('input[type=file]').setInputFiles({ name: 'placar.png', mimeType: 'image/png', buffer: imagem });
  await toast(P.ana, 'Print anexado.');
  await P.ana.getByRole('region', { name: 'Print do placar final' }).locator('img').waitFor();
  await P.ana.getByRole('button', { name: 'Trocar print' }).waitFor();
  await foto(P.ana, '10-dia-de-cup-celular');
  await fotoEntrega(P.ana, '3-dia-de-cup');
});

passo('Ana envia; Bia vê a equipe travada esperando a staff', async () => {
  await P.ana.getByRole('button', { name: 'Enviar pra staff confirmar' }).click();
  await toast(P.ana, 'Enviado pra staff.');
  await P.ana.getByText('Enviado pra staff. Os pontos valem quando a staff confirmar o print.').waitFor();
  await ausente(P.ana.getByRole('button', { name: /Lançar queda/ }), 'equipe enviada ainda deixa lançar queda');

  await P.bia.goto(P.urlCup);
  await P.bia.reload();
  await P.bia.getByRole('heading', { name: 'Rayo Faísca' }).waitFor();
  await P.bia.getByText('Enviado pra staff. Os pontos valem quando a staff confirmar o print.').waitFor();
});

passo('staff confere o print e confirma o resultado (computador)', async () => {
  await abrir(P.staff, '/staff');
  const cartao = P.staff.getByRole('article', { name: 'Resultado de Rayo Faísca' });
  await cartao.waitFor();
  await cartao.locator('img').first().waitFor();
  await cartao.getByText('0 → 32').waitFor();
  await foto(P.staff, '11-staff-resultados-pc');
  if (ENTREGA) {
    await abrir(P.dono, '/staff');
    await P.dono.getByRole('article', { name: 'Resultado de Rayo Faísca' }).locator('img').first().waitFor();
    await fotoEntrega(P.dono, '4-staff');
  }
  await cartao.getByRole('button', { name: 'Confirmar e aplicar PR' }).click();
  await toast(P.staff, 'Resultado confirmado. PR atualizado.');
  await P.staff.getByRole('region', { name: 'Confirmados recentemente' }).getByText('Rayo Faísca').waitFor();
});

passo('ranking, início e conquistas mostram o resultado pro público', async () => {
  await abrir(P.vis, '/ranking');
  igual(await prNaLista(P.vis, 'Ana'), 32, 'PR da Ana');
  igual(await prNaLista(P.vis, 'Bia'), 24, 'PR da Bia');
  igual(await prNaLista(P.vis, 'Caio'), 20, 'PR do Caio');
  igual(await P.vis.locator('.posicao').first().innerText(), '1', 'primeira posição');
  await foto(P.vis, '12-ranking-celular');
  await abrir(P.vis, '/conquistas');
  await P.vis.getByRole('region', { name: 'Cups confirmadas' }).getByText('Cup Relâmpago').waitFor();
  await P.vis.getByText('68 pontos em 2 quedas · melhor colocação 3º').waitFor();
  await foto(P.vis, '13-conquistas-celular');
  await abrir(P.vis, '/lineups');
  await P.vis.getByText('Ana').first().waitFor();
  await foto(P.vis, '14-lineups-celular');
  await abrir(P.vis, '/');
  await P.vis.getByRole('region', { name: 'Top PR Rayo' }).getByText('Ana').waitFor();
  await foto(P.vis, '15-inicio-celular');
  await fotoEntrega(P.vis, '1-inicio');
  await abrir(P.vis, '/ranking');
  await P.vis.getByText('Ana').first().waitFor();
  await fotoEntrega(P.vis, '5-ranking');
  // O que o público não vê: nick da Epic e membro pendente.
  await ausente(P.vis.getByText('Novato'), 'visitante vê membro pendente');
});

passo('Ana vê o PR e o histórico no perfil', async () => {
  await abrir(P.ana, '/perfil');
  await P.ana.getByRole('heading', { name: 'Histórico do PR' }).waitFor();
  await P.ana.getByText('Cup Relâmpago · queda 1 · 3º, 2 kills').waitFor();
  await P.ana.getByText('Cup Relâmpago · queda 2 · 12º, 1 kill').waitFor();
  await P.ana.locator('.linha .numero', { hasText: '+24' }).waitFor();
  await foto(P.ana, '16-perfil-celular');
});

passo('telas grandes no computador (dono)', async () => {
  P.donoPc = await novaPagina(PC, 'dono-pc');
  await entrar(P.donoPc, 'dono');
  await abrir(P.donoPc, '/');
  await P.donoPc.getByRole('heading', { name: 'Próximo compromisso' }).waitFor();
  await foto(P.donoPc, '17-hoje-pc');
  await abrir(P.donoPc, '/ranking');
  await P.donoPc.getByText('Lumen').first().waitFor();
  await foto(P.donoPc, '18-ranking-pc');
  await abrir(P.donoPc, P.urlCup.split('#')[1]);
  await P.donoPc.getByRole('heading', { name: 'Monte sua equipe' }).waitFor();
  await P.donoPc.getByRole('region', { name: 'Outras equipes da org' }).getByText('Rayo Faísca').waitFor();
  await foto(P.donoPc, '19-dia-de-cup-pc');
  await abrir(P.donoPc, '/staff?aba=pr');
  await P.donoPc.getByRole('heading', { name: 'Temporada' }).first().waitFor();
  await foto(P.donoPc, '20-regras-pr-pc');
});

// ------------------------------------------------------------ execução

async function subirServidor() {
  servidor = spawn(process.execPath, [path.join(__dirname, 'local/servidor.mjs')], { cwd: RAIZ, env: { ...process.env, PORTA: String(PORTA) }, stdio: ['ignore', 'pipe', 'pipe'] });
  servidor.stderr.on('data', (d) => process.stderr.write(`[servidor] ${d}`));
  await new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('servidor local não subiu')), 15000);
    servidor.stdout.on('data', (d) => {
      if (String(d).includes('Rayo local em')) {
        clearTimeout(t);
        ok();
      }
    });
    servidor.on('exit', (c) => falha(new Error(`servidor saiu com código ${c}`)));
  });
}

(async () => {
  fs.rmSync(SAIDA, { recursive: true, force: true });
  fs.mkdirSync(SAIDA, { recursive: true });
  if (!process.env.SEM_BUILD) execSync('npx vite build --mode teste --outDir dist-teste', { cwd: RAIZ, stdio: 'ignore' });
  const { preparar } = await import(path.join(__dirname, 'local/preparar.mjs'));
  await preparar();
  await subirServidor();
  navegador = await chromium.launch();
  let ok = true;
  try {
    for (const p of passos) {
      const t0 = Date.now();
      try {
        await p.fn();
        console.log(`ok     ${p.nome} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      } catch (e) {
        ok = false;
        console.log(`FALHA  ${p.nome}\n       ${String(e.message).split('\n').slice(0, 4).join('\n       ')}`);
        for (const pg of paginas) await pg.screenshot({ path: path.join(SAIDA, `FALHA-${pg.rotulo}.png`), fullPage: true }).catch(() => {});
        break;
      }
    }
  } finally {
    await navegador.close();
    servidor.kill();
  }
  if (recursosComFalha.length) console.log(`\nRequisições com erro (${recursosComFalha.length}):\n  ${recursosComFalha.join('\n  ')}`);
  if (erros.length) {
    ok = false;
    console.log(`\nErros no navegador (${erros.length}):\n  ${erros.join('\n  ')}`);
  }
  console.log(ok ? '\nTUDO CERTO' : '\nFALHOU');
  process.exit(ok ? 0 : 1);
})();
