// Recria o banco local "rayo_local" do zero para os testes de ponta a ponta:
// imitação mínima do Supabase + todas as migrações + as contas de teste + o código de dono.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '../..');
const BANCO = process.env.PGDATABASE ?? 'rayo_local';
export const CODIGO_DONO_LOCAL = 'RAYO-LOCAL-2026';
const conexao = { host: process.env.PGHOST ?? '/tmp/pgrayo', port: Number(process.env.PGPORT ?? 5433), user: process.env.PGUSER ?? 'postgres' };

export async function preparar() {
  const admin = new pg.Client({ ...conexao, database: 'postgres' });
  await admin.connect();
  await admin.query(`drop database if exists ${BANCO} with (force)`);
  await admin.query(`create database ${BANCO}`);
  await admin.end();

  const c = new pg.Client({ ...conexao, database: BANCO });
  await c.connect();
  await c.query(fs.readFileSync(path.join(raiz, 'supabase/tests/supabase-local.sql'), 'utf8'));
  const pasta = path.join(raiz, 'supabase/migrations');
  for (const f of fs.readdirSync(pasta).filter((x) => x.endsWith('.sql')).sort()) {
    await c.query(fs.readFileSync(path.join(pasta, f), 'utf8'));
  }
  const contas = JSON.parse(fs.readFileSync(path.join(aqui, 'contas.json'), 'utf8'));
  for (const conta of contas) {
    await c.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [conta.id, conta.email, JSON.stringify(conta.meta ?? {})]);
  }
  await c.query("insert into privado.config values ('codigo_dono', extensions.crypt($1, extensions.gen_salt('bf', 6)))", [CODIGO_DONO_LOCAL]);
  await c.end();
  fs.rmSync(path.join(aqui, '.armazenamento'), { recursive: true, force: true });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await preparar();
  console.log(`Banco ${BANCO} pronto (código de dono local: ${CODIGO_DONO_LOCAL}).`);
}
