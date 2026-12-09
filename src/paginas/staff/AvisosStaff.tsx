import { useState, type FormEvent } from 'react';
import { Pin, PinOff, Trash2 } from 'lucide-react';
import { apagarAviso, criarAviso, fixarAviso, listarAvisos } from '../../lib/api';
import { useBase } from '../../lib/base';
import { rotuloDia } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { useCarga } from '../../lib/usarCarga';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';

export function AvisosStaff() {
  const { lineups, lineupPorId } = useBase();
  const { avisar } = useToast();
  const dados = useCarga(() => listarAvisos(), []);
  const [texto, setTexto] = useState('');
  const [lineup, setLineup] = useState('');
  const [fixado, setFixado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const publicar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return setErro('Escreva o aviso.');
    try {
      await criarAviso(texto.trim(), lineup ? Number(lineup) : null, fixado);
      setTexto('');
      setFixado(false);
      setErro(null);
      avisar('Aviso publicado.');
      await dados.recarregar(true);
    } catch (err) {
      setErro(mensagemErro(err));
    }
  };

  const fazer = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      avisar(ok);
      await dados.recarregar(true);
    } catch (err) {
      avisar(mensagemErro(err), true);
    }
  };

  return (
    <>
      <form className="cartao form" onSubmit={(e) => void publicar(e)}>
        <h2>Novo aviso</h2>
        <label className="campo">
          <span>Aviso</span>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} placeholder="Ex.: Treino de hoje começa 20h30." />
        </label>
        <div className="campos-2">
          <label className="campo">
            <span>Pra quem</span>
            <select value={lineup} onChange={(e) => setLineup(e.target.value)}>
              <option value="">Toda a org</option>
              {lineups.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="check" style={{ alignSelf: 'end' }}>
            <input type="checkbox" checked={fixado} onChange={(e) => setFixado(e.target.checked)} />
            Fixar no topo
          </label>
        </div>
        {erro && <p className="msg-erro" role="alert">{erro}</p>}
        <button className="btn btn-primario" type="submit">
          Publicar
        </button>
      </form>

      <section className="secao" aria-label="Avisos publicados">
        <h2>Publicados</h2>
        {dados.carregando ? (
          <Carregando linhas={2} />
        ) : dados.erro ? (
          <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />
        ) : dados.dados && dados.dados.length > 0 ? (
          <div className="lista">
            {dados.dados.map((a) => (
              <div key={a.id} className="linha" style={{ alignItems: 'flex-start' }}>
                <div className="linha-corpo">
                  <p style={{ whiteSpace: 'pre-wrap' }}>{a.texto}</p>
                  <p className="fraco pequeno" style={{ marginTop: 4 }}>
                    {a.fixado ? 'Fixado · ' : ''}
                    {a.lineup_id ? lineupPorId.get(a.lineup_id)?.nome : 'Toda a org'} · {rotuloDia(a.criado_em)}
                  </p>
                </div>
                <div className="linha-fim">
                  <button className="btn btn-fantasma btn-icone" onClick={() => void fazer(() => fixarAviso(a.id, !a.fixado), a.fixado ? 'Aviso solto.' : 'Aviso fixado.')} aria-label={a.fixado ? 'Soltar aviso' : 'Fixar aviso'}>
                    {a.fixado ? <PinOff size={18} /> : <Pin size={18} />}
                  </button>
                  <button
                    className="btn btn-fantasma btn-icone"
                    onClick={() => window.confirm('Apagar este aviso?') && void fazer(() => apagarAviso(a.id), 'Aviso apagado.')}
                    aria-label="Apagar aviso"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Vazio titulo="Nenhum aviso" texto="Os avisos aparecem na tela Hoje de cada membro." />
        )}
      </section>
    </>
  );
}
