import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProvedorBase } from './lib/base';
import { ProvedorSessao, useSessao } from './lib/sessao';
import { supabase } from './lib/supabase';
import { Casca } from './ui/Casca';
import { Carregando, Vazio } from './ui/comum';
import { ProvedorToast } from './ui/toast';
import { Inicio } from './paginas/publico/Inicio';
import { Lineups } from './paginas/publico/Lineups';
import { Ranking } from './paginas/publico/Ranking';
import { Conquistas } from './paginas/publico/Conquistas';
import { X1 } from './paginas/publico/X1';
import { Entrar } from './paginas/membros/Entrar';
import { Hoje } from './paginas/membros/Hoje';
import { Agenda } from './paginas/membros/Agenda';
import { Cups } from './paginas/membros/Cups';
import { DiaDeCup } from './paginas/membros/DiaDeCup';
import { Perfil } from './paginas/membros/Perfil';
import { TorneioX1 } from './paginas/membros/TorneioX1';
import { Painel } from './paginas/staff/Painel';

/** Limpa o ?code= do retorno do Discord e mostra erro de login, se houver. */
function useRetornoDoLogin() {
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const descricao = url.searchParams.get('error_description');
    if (descricao) setErro(descricao.replace(/\+/g, ' '));
    if (url.searchParams.has('code') || url.searchParams.has('error')) {
      supabase.auth.getSession().finally(() => {
        window.history.replaceState(null, '', url.pathname + url.hash);
      });
    }
  }, []);
  return erro;
}

function SoAtivos({ children }: { children: React.ReactNode }) {
  const { sessao, eu, carregando, ativo } = useSessao();
  if (carregando) return <Carregando />;
  if (!sessao) return <Navigate to="/entrar" replace />;
  if (!ativo) {
    return (
      <Vazio
        titulo={eu?.status === 'inativo' ? 'Seu acesso está pausado' : 'Seu acesso ainda não foi liberado'}
        texto="A staff da Rayo libera o acesso dos membros. Enquanto isso, deixe seu nick e sua função preenchidos no perfil."
        acao={<a className="btn btn-secundario" href="#/perfil">Abrir meu perfil</a>}
      />
    );
  }
  return <>{children}</>;
}

function SoStaff({ children }: { children: React.ReactNode }) {
  const { carregando, staff, sessao } = useSessao();
  if (carregando) return <Carregando />;
  if (!sessao) return <Navigate to="/entrar" replace />;
  if (!staff) return <Vazio titulo="Área da staff" texto="Só a staff e o dono da Rayo abrem esse painel." />;
  return <>{children}</>;
}

function SoComLogin({ children }: { children: React.ReactNode }) {
  const { sessao, carregando } = useSessao();
  if (carregando) return <Carregando />;
  if (!sessao) return <Navigate to="/entrar" replace />;
  return <>{children}</>;
}

function PaginaInicial() {
  const { ativo, carregando } = useSessao();
  if (carregando) return <Carregando />;
  return ativo ? <Hoje /> : <Inicio />;
}

function Rotas() {
  const erroLogin = useRetornoDoLogin();
  return (
    <Casca erroLogin={erroLogin}>
      <Routes>
        <Route path="/" element={<PaginaInicial />} />
        <Route path="/inicio" element={<Inicio />} />
        <Route path="/lineups" element={<Lineups />} />
        <Route path="/ranking" element={<Ranking />} />
        <Route path="/x1" element={<X1 />} />
        <Route path="/conquistas" element={<Conquistas />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/agenda" element={<SoAtivos><Agenda /></SoAtivos>} />
        <Route path="/cups" element={<SoAtivos><Cups /></SoAtivos>} />
        <Route path="/cups/:id" element={<SoAtivos><DiaDeCup /></SoAtivos>} />
        <Route path="/x1/torneio/:id" element={<SoAtivos><TorneioX1 /></SoAtivos>} />
        <Route path="/perfil" element={<SoComLogin><Perfil /></SoComLogin>} />
        <Route path="/staff" element={<SoStaff><Painel /></SoStaff>} />
        <Route path="*" element={<Vazio titulo="Página não encontrada" acao={<a className="btn btn-secundario" href="#/">Voltar ao início</a>} />} />
      </Routes>
    </Casca>
  );
}

export function App() {
  return (
    <ProvedorToast>
      <ProvedorSessao>
        <ProvedorBase>
          <HashRouter>
            <Rotas />
          </HashRouter>
        </ProvedorBase>
      </ProvedorSessao>
    </ProvedorToast>
  );
}
