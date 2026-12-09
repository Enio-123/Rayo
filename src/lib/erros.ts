// Traduz erros do Supabase/Postgres para frases curtas em português.
interface ErroLike {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

export function mensagemErro(e: unknown): string {
  if (!e) return 'Algo deu errado. Tente de novo.';
  const err = e as ErroLike;
  const msg = err.message ?? String(e);
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return 'Sem conexão. Confira a internet e tente de novo.';
  if (err.code === '23505' || /duplicate key/i.test(msg)) {
    if (/nick/i.test(msg + (err.details ?? ''))) return 'Esse nick já está em uso por outro membro.';
    if (/lineups_nome/i.test(msg)) return 'Já existe uma line-up com esse nome.';
    return 'Isso já existe.';
  }
  if (/row-level security|permission denied/i.test(msg)) return 'Você não tem permissão pra fazer isso.';
  if (err.code === '23514' || /check constraint/i.test(msg)) return 'Algum campo está fora do formato aceito.';
  if (err.code === '22P02') return 'Algum valor está em formato inválido.';
  if (/JWT expired|invalid JWT/i.test(msg)) return 'Sua sessão expirou. Entre de novo.';
  // Mensagens das funções do banco já vêm em português.
  if (/[áàâãéêíóôõúç]|^[A-ZÁÉÍÓÚ][^.]*\.$/.test(msg)) return msg;
  return 'Algo deu errado. Tente de novo.';
}
