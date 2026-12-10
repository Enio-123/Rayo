// Servidor de teste local da Rayo.
// Imita só as partes do Supabase que o app usa (entrar com senha, REST, RPC e Storage),
// em cima de um Postgres local com as migrações reais. Quem decide o que cada um pode ver
// ou mudar é o próprio banco (RLS e permissões), igual em produção.
// Também serve o build de teste em /Rayo/.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const PORTA = Number(process.env.PORTA ?? 54321);
const DIST = process.env.DIST ?? path.resolve(aqui, '../../dist-teste');
const ARMAZEM = path.resolve(aqui, '.armazenamento');
const SEGREDO = 'segredo-local-de-teste';
const CONTAS = JSON.parse(fs.readFileSync(path.join(aqui, 'contas.json'), 'utf8'));

const pool = new pg.Pool({
  host: process.env.PGHOST ?? '/tmp/pgrayo',
  port: Number(process.env.PGPORT ?? 5433),
  user: process.env.PGUSER ?? 'postgres',
  database: process.env.PGDATABASE ?? 'rayo_local',
  max: 8,
});
// Datas como texto ISO, igual ao PostgREST.
pg.types.setTypeParser(1184, (v) => new Date(v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString());

// ------------------------------------------------------------ utilidades

const b64url = (b) => Buffer.from(b).toString('base64url');
function assinar(payload) {
  const cab = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const corpo = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SEGREDO).update(`${cab}.${corpo}`).digest('base64url');
  return `${cab}.${corpo}.${sig}`;
}
function verificar(token) {
  const [cab, corpo, sig] = String(token ?? '').split('.');
  if (!sig) return null;
  const certo = crypto.createHmac('sha256', SEGREDO).update(`${cab}.${corpo}`).digest('base64url');
  if (certo !== sig) return null;
  const p = JSON.parse(Buffer.from(corpo, 'base64url').toString());
  if (p.exp && p.exp < Date.now() / 1000) return null;
  return p;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, prefer, accept, x-client-info, x-upsert, range, accept-profile, content-profile, cache-control, x-supabase-api-version',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS, HEAD',
  'access-control-expose-headers': 'content-range',
};

function responder(res, status, corpo, extra = {}) {
  const h = { ...CORS, ...extra };
  if (corpo === undefined || corpo === null) {
    res.writeHead(status, h);
    return res.end();
  }
  const txt = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...h });
  res.end(txt);
}

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    const partes = [];
    req.on('data', (c) => partes.push(c));
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}

const ident = (n) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(n)) throw Object.assign(new Error(`nome inválido: ${n}`), { status: 400, code: 'PGRST100' });
  return `"${n}"`;
};

function erroPg(res, e) {
  const status = e.status ?? (e.code === '42501' ? 403 : e.code === '23505' ? 409 : e.code === 'P0001' ? 400 : 400);
  responder(res, status, { code: e.code ?? 'PGRST000', message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

/** Roda SQL como o usuário do token (anon ou authenticated), numa transação, com RLS. */
async function comoUsuario(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query("select set_config('role', $1, true), set_config('request.jwt.claims', $2, true), set_config('request.jwt.claim.sub', $3, true)", [
      claims?.role === 'authenticated' ? 'authenticated' : 'anon',
      JSON.stringify(claims ?? { role: 'anon' }),
      claims?.sub ?? '',
    ]);
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

function claimsDe(req) {
  const auth = req.headers.authorization ?? '';
  return verificar(auth.replace(/^Bearer\s+/i, '')) ?? { role: 'anon' };
}

// ------------------------------------------------------------ auth

const refreshs = new Map();
function usuarioJson(conta) {
  const agora = new Date().toISOString();
  return {
    id: conta.id, aud: 'authenticated', role: 'authenticated', email: conta.email, phone: '',
    email_confirmed_at: agora, confirmed_at: agora, last_sign_in_at: agora,
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: conta.meta ?? {},
    identities: [], created_at: agora, updated_at: agora, is_anonymous: false,
  };
}
function novaSessao(conta) {
  const agora = Math.floor(Date.now() / 1000);
  const exp = agora + 3600;
  const access_token = assinar({
    sub: conta.id, role: 'authenticated', aud: 'authenticated', email: conta.email, exp, iat: agora,
    session_id: crypto.randomUUID(), aal: 'aal1', is_anonymous: false,
    app_metadata: { provider: 'email' }, user_metadata: conta.meta ?? {},
  });
  const refresh_token = crypto.randomBytes(16).toString('hex');
  refreshs.set(refresh_token, conta.email);
  return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token, user: usuarioJson(conta) };
}

async function auth(req, res, url) {
  const rota = url.pathname.replace('/auth/v1', '');
  if (rota === '/token' && req.method === 'POST') {
    const corpo = JSON.parse((await lerCorpo(req)).toString() || '{}');
    const tipo = url.searchParams.get('grant_type');
    let conta = null;
    if (tipo === 'password') {
      conta = CONTAS.find((c) => c.email === corpo.email && c.senha === corpo.password);
      if (!conta) return responder(res, 400, { code: 'invalid_credentials', error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
    } else if (tipo === 'refresh_token') {
      const email = refreshs.get(corpo.refresh_token);
      conta = CONTAS.find((c) => c.email === email);
      if (!conta) return responder(res, 400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
    }
    if (!conta) return responder(res, 400, { msg: 'grant_type não suportado' });
    return responder(res, 200, novaSessao(conta));
  }
  if (rota === '/user' && req.method === 'GET') {
    const c = claimsDe(req);
    const conta = CONTAS.find((x) => x.id === c.sub);
    if (!conta) return responder(res, 401, { code: 'bad_jwt', msg: 'invalid JWT' });
    return responder(res, 200, usuarioJson(conta));
  }
  if (rota === '/logout') return responder(res, 204);
  return responder(res, 404, { msg: `rota de auth não imitada: ${rota}` });
}

// ------------------------------------------------------------ REST (subconjunto do PostgREST)

function valoresLista(v) {
  // in.(a,b,"c d")
  const dentro = v.replace(/^\(/, '').replace(/\)$/, '');
  const out = [];
  let atual = '';
  let aspas = false;
  for (const ch of dentro) {
    if (ch === '"') aspas = !aspas;
    else if (ch === ',' && !aspas) {
      out.push(atual);
      atual = '';
    } else atual += ch;
  }
  if (atual !== '' || dentro.endsWith(',')) out.push(atual);
  return out;
}

function montarFiltros(params, alias, valores) {
  const reservados = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
  const conds = [];
  for (const [col, bruto] of params) {
    if (reservados.has(col)) continue;
    let expr = bruto;
    let negar = false;
    if (expr.startsWith('not.')) {
      negar = true;
      expr = expr.slice(4);
    }
    const ponto = expr.indexOf('.');
    const op = expr.slice(0, ponto);
    const val = expr.slice(ponto + 1);
    const c = `${alias}.${ident(col)}`;
    let sql;
    const p = () => {
      valores.push(val);
      return `$${valores.length}`;
    };
    switch (op) {
      case 'eq': sql = `${c} = ${p()}`; break;
      case 'neq': sql = `${c} <> ${p()}`; break;
      case 'gt': sql = `${c} > ${p()}`; break;
      case 'gte': sql = `${c} >= ${p()}`; break;
      case 'lt': sql = `${c} < ${p()}`; break;
      case 'lte': sql = `${c} <= ${p()}`; break;
      case 'like': sql = `${c}::text like ${p()}`; break;
      case 'ilike': sql = `${c}::text ilike ${p()}`; break;
      case 'is': {
        const v = val.toLowerCase();
        if (!['null', 'true', 'false'].includes(v)) throw Object.assign(new Error('is inválido'), { status: 400 });
        sql = `${c} is ${v}`;
        break;
      }
      case 'in': {
        valores.push(valoresLista(val));
        sql = `${c}::text = any($${valores.length}::text[])`;
        break;
      }
      default:
        throw Object.assign(new Error(`operador não imitado: ${op}`), { status: 400, code: 'PGRST100' });
    }
    conds.push(negar ? `not (${sql})` : sql);
  }
  return conds.length ? `where ${conds.join(' and ')}` : '';
}

function colunasSelect(sel) {
  if (!sel || sel === '*') return '*';
  if (/[()!:]/.test(sel)) throw Object.assign(new Error(`select com recurso embutido não imitado: ${sel}`), { status: 400, code: 'PGRST100' });
  return sel.split(',').map((c) => ident(c.trim())).join(', ');
}

function ordem(params) {
  const o = params.get('order');
  if (!o) return '';
  return `order by ${o
    .split(',')
    .map((p) => {
      const [col, ...mods] = p.split('.');
      let s = ident(col);
      if (mods.includes('desc')) s += ' desc';
      else s += ' asc';
      if (mods.includes('nullsfirst')) s += ' nulls first';
      if (mods.includes('nullslast')) s += ' nulls last';
      return s;
    })
    .join(', ')}`;
}

function prefere(req, chave) {
  const p = String(req.headers.prefer ?? '');
  const m = p.match(new RegExp(`${chave}=([a-z-]+)`));
  return m ? m[1] : null;
}

const tabelaPorFuncao = new Map();
async function devolveTabela(nome) {
  if (!tabelaPorFuncao.has(nome)) {
    const r = await pool.query("select bool_or(proretset) as t from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [nome]);
    tabelaPorFuncao.set(nome, Boolean(r.rows[0]?.t));
  }
  return tabelaPorFuncao.get(nome);
}

async function rest(req, res, url) {
  const partes = url.pathname.replace('/rest/v1/', '').split('/');
  const claims = claimsDe(req);
  const params = url.searchParams;

  if (partes[0] === 'rpc') {
    const fn = ident(partes[1]);
    const corpo = req.method === 'GET' ? Object.fromEntries(params) : JSON.parse((await lerCorpo(req)).toString() || '{}');
    const nomes = Object.keys(corpo);
    const args = nomes.map((n, i) => `${ident(n)} => $${i + 1}`).join(', ');
    const valores = nomes.map((n) => {
      const v = corpo[n];
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) return JSON.stringify(v);
      return v;
    });
    // Função que devolve uma tabela (returns table / setof) vira uma lista JSON, igual ao PostgREST.
    if (await devolveTabela(partes[1])) {
      const t = await comoUsuario(claims, (c) => c.query(`select coalesce(json_agg(t), '[]'::json) as r from public.${fn}(${args}) as t`, valores));
      return responder(res, 200, t.rows[0].r);
    }
    const r = await comoUsuario(claims, (c) => c.query(`select public.${fn}(${args}) as r`, valores));
    const tipo = r.fields[0]?.dataTypeID;
    const v = r.rows[0]?.r;
    if (tipo === 2278 /* void */) return responder(res, 204);
    // Sempre JSON: um uuid sozinho vai como "texto" entre aspas, igual ao PostgREST.
    return responder(res, 200, JSON.stringify(v === undefined ? null : v));
  }

  const tabela = `public.${ident(partes[0])}`;
  const umSo = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
  const valores = [];

  if (req.method === 'GET' || req.method === 'HEAD') {
    const where = montarFiltros(params, 'x', valores);
    const lim = params.get('limit') ? `limit ${Number(params.get('limit'))}` : '';
    const off = params.get('offset') ? `offset ${Number(params.get('offset'))}` : '';
    const sql = `select coalesce(json_agg(t), '[]'::json) as r from (select ${colunasSelect(params.get('select'))} from ${tabela} as x ${where} ${ordem(params)} ${lim} ${off}) t`;
    const linhas = (await comoUsuario(claims, (c) => c.query(sql, valores))).rows[0].r;
    if (umSo) {
      if (linhas.length !== 1) return responder(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${linhas.length} rows`, hint: null });
      return responder(res, 200, linhas[0]);
    }
    return responder(res, 200, linhas, { 'content-range': `0-${Math.max(linhas.length - 1, 0)}/*` });
  }

  const retorno = prefere(req, 'return') === 'representation';
  const retornar = retorno ? `returning ${colunasSelect(params.get('select'))}` : '';
  const empacotar = (dml) =>
    retorno ? `with m as (${dml}) select coalesce(json_agg(m), '[]'::json) as r from m` : dml;

  if (req.method === 'POST') {
    let corpo = JSON.parse((await lerCorpo(req)).toString() || '[]');
    if (!Array.isArray(corpo)) corpo = [corpo];
    const colsParam = params.get('columns');
    const cols = colsParam ? colsParam.split(',').map((c) => c.replace(/"/g, '').trim()) : [...new Set(corpo.flatMap((o) => Object.keys(o)))];
    const lista = cols.map(ident).join(', ');
    valores.push(JSON.stringify(corpo));
    let dml = `insert into ${tabela} (${lista}) select ${lista} from json_populate_recordset(null::${tabela}, $1::json)`;
    if (prefere(req, 'resolution') === 'merge-duplicates') {
      const conflito = (params.get('on_conflict') ?? '').split(',').filter(Boolean);
      const resto = cols.filter((c) => !conflito.includes(c));
      dml += ` on conflict (${conflito.map(ident).join(', ')}) do ${resto.length ? `update set ${resto.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(', ')}` : 'nothing'}`;
    }
    dml += ` ${retornar}`;
    const r = await comoUsuario(claims, (c) => c.query(empacotar(dml), valores));
    return retorno ? responder(res, 201, umSo ? r.rows[0].r[0] : r.rows[0].r) : responder(res, 201);
  }

  if (req.method === 'PATCH') {
    const corpo = JSON.parse((await lerCorpo(req)).toString() || '{}');
    const cols = Object.keys(corpo);
    valores.push(JSON.stringify(corpo));
    const where = montarFiltros(params, 'x', valores);
    const sets = cols.map((c) => `${ident(c)} = r.${ident(c)}`).join(', ');
    const dml = `update ${tabela} as x set ${sets} from json_populate_record(null::${tabela}, $1::json) as r ${where} ${retornar.replace('returning ', 'returning x.').replace(/, "/g, ', x."')}`;
    const r = await comoUsuario(claims, (c) => c.query(empacotar(dml), valores));
    return retorno ? responder(res, 200, umSo ? r.rows[0].r[0] : r.rows[0].r) : responder(res, 204);
  }

  if (req.method === 'DELETE') {
    const where = montarFiltros(params, 'x', valores);
    const dml = `delete from ${tabela} as x ${where} ${retornar}`;
    const r = await comoUsuario(claims, (c) => c.query(empacotar(dml), valores));
    return retorno ? responder(res, 200, r.rows[0].r) : responder(res, 204);
  }

  return responder(res, 405, { message: 'método não imitado' });
}

// ------------------------------------------------------------ Storage (envio, link assinado, apagar)

function arquivoDoMultipart(buf, tipo) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(tipo ?? '');
  if (!m) return { dados: buf, tipo: tipo ?? 'application/octet-stream' };
  const limite = Buffer.from(`--${m[1] ?? m[2]}`);
  let inicio = buf.indexOf(limite);
  while (inicio !== -1) {
    const prox = buf.indexOf(limite, inicio + limite.length);
    if (prox === -1) break;
    const parte = buf.subarray(inicio + limite.length + 2, prox - 2);
    const fimCab = parte.indexOf('\r\n\r\n');
    const cab = parte.subarray(0, fimCab).toString();
    if (/filename=|name=""/i.test(cab)) {
      const ct = /content-type:\s*([^\r\n]+)/i.exec(cab)?.[1] ?? 'application/octet-stream';
      return { dados: parte.subarray(fimCab + 4), tipo: ct.trim() };
    }
    inicio = prox;
  }
  return { dados: Buffer.alloc(0), tipo: 'application/octet-stream' };
}

function tokenArquivo(caminho, exp) {
  return crypto.createHmac('sha256', SEGREDO).update(`${caminho}:${exp}`).digest('base64url');
}

async function storage(req, res, url) {
  const claims = claimsDe(req);
  const rota = decodeURIComponent(url.pathname.replace('/storage/v1', ''));

  // GET /object/sign/<bucket>/<caminho>?token=
  if (req.method === 'GET' && rota.startsWith('/object/sign/')) {
    const caminho = rota.replace('/object/sign/', '');
    const [exp, tok] = String(url.searchParams.get('token') ?? '').split('.');
    if (!exp || Number(exp) < Date.now() / 1000 || tok !== tokenArquivo(caminho, exp)) return responder(res, 400, { message: 'link inválido' });
    const arq = path.join(ARMAZEM, caminho);
    if (!fs.existsSync(arq)) return responder(res, 404, { message: 'não encontrado' });
    const meta = JSON.parse(fs.readFileSync(`${arq}.meta`, 'utf8'));
    res.writeHead(200, { ...CORS, 'content-type': meta.tipo });
    return res.end(fs.readFileSync(arq));
  }

  // POST /object/sign/<bucket>/<caminho>
  if (req.method === 'POST' && rota.startsWith('/object/sign/')) {
    const [bucket, ...resto] = rota.replace('/object/sign/', '').split('/');
    const nome = resto.join('/');
    const corpo = JSON.parse((await lerCorpo(req)).toString() || '{}');
    const achou = await comoUsuario(claims, (c) => c.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [bucket, nome]));
    if (achou.rowCount === 0) return responder(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    const exp = Math.floor(Date.now() / 1000) + Number(corpo.expiresIn ?? 60);
    const caminho = `${bucket}/${nome}`;
    return responder(res, 200, { signedURL: `/object/sign/${caminho}?token=${exp}.${tokenArquivo(caminho, exp)}` });
  }

  // POST /object/<bucket>/<caminho>  (envio)
  if ((req.method === 'POST' || req.method === 'PUT') && rota.startsWith('/object/')) {
    const [bucket, ...resto] = rota.replace('/object/', '').split('/');
    const nome = resto.join('/');
    const { dados, tipo } = arquivoDoMultipart(await lerCorpo(req), req.headers['content-type']);
    const linha = await comoUsuario(claims, (c) =>
      c.query('insert into storage.objects (bucket_id, name, owner) values ($1, $2, auth.uid()) returning id', [bucket, nome]),
    );
    const arq = path.join(ARMAZEM, bucket, nome);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, dados);
    fs.writeFileSync(`${arq}.meta`, JSON.stringify({ tipo }));
    return responder(res, 200, { Id: linha.rows[0].id, Key: `${bucket}/${nome}` });
  }

  // DELETE /object/<bucket>  { prefixes: [...] }
  if (req.method === 'DELETE' && rota.startsWith('/object/')) {
    const bucket = rota.replace('/object/', '').split('/')[0];
    const corpo = JSON.parse((await lerCorpo(req)).toString() || '{}');
    const r = await comoUsuario(claims, (c) =>
      c.query('delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name', [bucket, corpo.prefixes ?? []]),
    );
    for (const { name } of r.rows) {
      const arq = path.join(ARMAZEM, bucket, name);
      fs.rmSync(arq, { force: true });
      fs.rmSync(`${arq}.meta`, { force: true });
    }
    return responder(res, 200, r.rows.map((x) => ({ name: x.name, bucket_id: bucket })));
  }

  return responder(res, 404, { message: `rota de storage não imitada: ${rota}` });
}

// ------------------------------------------------------------ arquivos do app

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };

function estatico(req, res, url) {
  if (url.pathname === '/' || url.pathname === '/Rayo') {
    res.writeHead(302, { location: '/Rayo/' });
    return res.end();
  }
  let rel = decodeURIComponent(url.pathname.replace(/^\/Rayo\//, ''));
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  let arq = path.join(DIST, rel);
  if (!arq.startsWith(DIST) || !fs.existsSync(arq)) arq = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TIPOS[path.extname(arq)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(arq));
}

// ------------------------------------------------------------ servidor

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (req.method === 'OPTIONS') return responder(res, 204);
    if (url.pathname.startsWith('/auth/v1')) return await auth(req, res, url);
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url);
    if (url.pathname.startsWith('/storage/v1/')) return await storage(req, res, url);
    return estatico(req, res, url);
  } catch (e) {
    if (process.env.DEBUG) console.error(req.method, req.url, e.message);
    return erroPg(res, e);
  }
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`Rayo local em http://127.0.0.1:${PORTA}/Rayo/ (banco ${pool.options.database})`);
});
