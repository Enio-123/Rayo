import { useEffect, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CalendarDays, Crown, House, Shield, Swords, Trophy, User, Users } from 'lucide-react';
import logo from '../assets/logo-160.webp';
import { useSessao } from '../lib/sessao';
import { nomeDe } from '../lib/pr';
import { Avatar, CaixaErro } from './comum';

interface Item {
  para: string;
  texto: string;
  icone: ReactNode;
  fim?: boolean;
}

export function Casca({ children, erroLogin }: { children: ReactNode; erroLogin: string | null }) {
  const { sessao, eu, ativo, staff } = useSessao();
  const local = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [local.pathname]);

  const publico: Item[] = [
    { para: '/', texto: 'Início', icone: <House size={22} />, fim: true },
    { para: '/lineups', texto: 'Line-ups', icone: <Users size={22} /> },
    { para: '/ranking', texto: 'Ranking', icone: <Crown size={22} /> },
    { para: '/conquistas', texto: 'Conquistas', icone: <Trophy size={22} /> },
  ];
  const membros: Item[] = [
    { para: '/', texto: 'Hoje', icone: <House size={22} />, fim: true },
    { para: '/agenda', texto: 'Agenda', icone: <CalendarDays size={22} /> },
    { para: '/cups', texto: 'Cups', icone: <Swords size={22} /> },
    { para: '/ranking', texto: 'Ranking', icone: <Crown size={22} /> },
  ];

  const inferior: Item[] = ativo
    ? [...membros, { para: '/perfil', texto: 'Perfil', icone: <User size={22} /> }]
    : [...publico, sessao
        ? { para: '/perfil', texto: 'Perfil', icone: <User size={22} /> }
        : { para: '/entrar', texto: 'Entrar', icone: <User size={22} /> }];

  const superior: Item[] = ativo
    ? [...membros, { para: '/lineups', texto: 'Line-ups', icone: null }, { para: '/conquistas', texto: 'Conquistas', icone: null }]
    : publico;

  return (
    <>
      <header className="topo">
        <div className="topo-dentro">
          <NavLink to="/" className="marca" aria-label="Rayo, página inicial">
            <img src={logo} alt="" width={34} height={34} />
            <span>RAYO</span>
          </NavLink>
          <nav className="nav-topo" aria-label="Principal">
            {superior.map((i) => (
              <NavLink key={i.para + i.texto} to={i.para} end={i.fim} className={({ isActive }) => (isActive ? 'ativo' : '')}>
                {i.texto}
              </NavLink>
            ))}
          </nav>
          <div className="topo-acoes">
            {staff && (
              <NavLink to="/staff" className="btn btn-secundario btn-pequeno" aria-label="Painel da staff">
                <Shield size={16} /> Staff
              </NavLink>
            )}
            {sessao && eu ? (
              <NavLink to="/perfil" aria-label="Meu perfil" className="marca">
                <Avatar url={eu.avatar_url} nome={nomeDe(eu)} tamanho={34} />
              </NavLink>
            ) : (
              !sessao && (
                <NavLink to="/entrar" className="btn btn-primario btn-pequeno so-desktop">
                  Entrar
                </NavLink>
              )
            )}
          </div>
        </div>
      </header>
      <main className="conteudo">
        {erroLogin && (
          <div style={{ marginBottom: 16 }}>
            <CaixaErro mensagem={`Não deu pra entrar com o Discord: ${erroLogin}`} />
          </div>
        )}
        {children}
      </main>
      <nav className="nav-inferior" aria-label="Navegação">
        {inferior.map((i) => (
          <NavLink key={i.para + i.texto} to={i.para} end={i.fim} className={({ isActive }) => (isActive ? 'ativo' : '')}>
            {i.icone}
            {i.texto}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
