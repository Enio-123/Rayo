import { useSearchParams } from 'react-router-dom';
import { Segmento } from '../../ui/comum';
import { Resultados } from './Resultados';
import { MembrosStaff } from './MembrosStaff';
import { AvisosStaff } from './AvisosStaff';
import { ConquistasStaff } from './ConquistasStaff';
import { LineupsStaff } from './LineupsStaff';
import { RegrasPr } from './RegrasPr';
import { X1Staff } from './X1Staff';

type Aba = 'resultados' | 'x1' | 'membros' | 'avisos' | 'conquistas' | 'lineups' | 'pr';

const ABAS: { valor: Aba; texto: string }[] = [
  { valor: 'resultados', texto: 'Resultados' },
  { valor: 'x1', texto: 'X1' },
  { valor: 'membros', texto: 'Membros' },
  { valor: 'avisos', texto: 'Avisos' },
  { valor: 'conquistas', texto: 'Conquistas' },
  { valor: 'lineups', texto: 'Line-ups' },
  { valor: 'pr', texto: 'PR Rayo' },
];

export function Painel() {
  const [params, setParams] = useSearchParams();
  const aba = (ABAS.find((a) => a.valor === params.get('aba'))?.valor ?? 'resultados') as Aba;
  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Painel da staff</h1>
          <p>Confirme as cups, lance os x1, libere membros e ajuste as regras.</p>
        </div>
      </div>
      <Segmento<Aba> rotulo="Seção do painel" opcoes={ABAS} valor={aba} aoMudar={(v) => setParams({ aba: v })} grade />
      {aba === 'resultados' && <Resultados />}
      {aba === 'x1' && <X1Staff />}
      {aba === 'membros' && <MembrosStaff />}
      {aba === 'avisos' && <AvisosStaff />}
      {aba === 'conquistas' && <ConquistasStaff />}
      {aba === 'lineups' && <LineupsStaff />}
      {aba === 'pr' && <RegrasPr />}
    </div>
  );
}
