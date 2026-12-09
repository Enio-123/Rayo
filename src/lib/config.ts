// Chave publicável do Supabase: feita pra ficar no app. As regras de acesso ficam no banco (RLS).
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://zsynyzsaoewqxdbrkpvk.supabase.co';
export const SUPABASE_KEY: string =
  import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_ysxg92qSTZKvRFR9Rjh-Pw_BSsxEhVV';
// Entrada por e-mail só existe no build de teste local (npm run build:teste).
export const LOGIN_TESTE = import.meta.env.VITE_LOGIN_TESTE === '1';
