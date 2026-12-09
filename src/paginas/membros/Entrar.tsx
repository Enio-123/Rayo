import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import logo from '../../assets/logo-160.webp';
import { LOGIN_TESTE } from '../../lib/config';
import { mensagemErro } from '../../lib/erros';
import { entrarComDiscord, useSessao } from '../../lib/sessao';
import { supabase } from '../../lib/supabase';
import { Carregando } from '../../ui/comum';

export function Entrar() {
  const { sessao, carregando } = useSessao();
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);

  if (carregando) return <Carregando linhas={2} />;
  if (sessao) return <Navigate to="/" replace />;

  const discord = async () => {
    setIndo(true);
    setErro(null);
    const e = await entrarComDiscord();
    if (e) {
      setErro('Não deu pra abrir o Discord. Tente de novo.');
      setIndo(false);
    }
  };

  return (
    <div className="pagina" style={{ maxWidth: 440, margin: '0 auto' }}>
      <div className="cartao pilha" style={{ padding: 24 }}>
        <img src={logo} alt="" width={64} height={64} />
        <h1 style={{ fontSize: 28 }}>Entrar na Rayo</h1>
        <p className="muted">
          Quem é da org entra com a conta do Discord. No primeiro acesso, a staff libera o seu perfil e coloca você na sua line-up.
        </p>
        <button className="btn btn-discord btn-largo" onClick={() => void discord()} disabled={indo}>
          {indo ? 'Abrindo o Discord…' : 'Entrar com Discord'}
        </button>
        {erro && <p className="msg-erro">{erro}</p>}
        <p className="fraco pequeno">
          A Rayo recebe só o seu nome e a sua foto do Discord. O e-mail fica guardado no sistema de login e não aparece no site.
        </p>
      </div>
      {LOGIN_TESTE && <EntrarTeste />}
    </div>
  );
}

// Só existe no build de teste local: entra com e-mail e senha das contas de teste.
function EntrarTeste() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) setErro(mensagemErro(error));
  };
  return (
    <form className="cartao form" onSubmit={(e) => void enviar(e)} aria-label="Entrada de teste">
      <div className="rotulo">Entrada de teste</div>
      <label className="campo">
        <span>E-mail</span>
        <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
      </label>
      <label className="campo">
        <span>Senha</span>
        <input name="senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      </label>
      {erro && <p className="msg-erro">{erro}</p>}
      <button className="btn btn-secundario" type="submit">
        Entrar (teste)
      </button>
    </form>
  );
}
