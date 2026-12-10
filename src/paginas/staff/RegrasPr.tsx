import { Fragment, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { listarTemporadas, novaTemporada, salvarPrConfig } from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import type { Divisao, FaixaColocacao, PrConfig } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { Carregando } from '../../ui/comum';
import { useToast } from '../../ui/toast';

export function RegrasPr() {
  const { config } = useBase();
  if (!config) return <Carregando linhas={3} />;
  return (
    <>
      <EditorRegras config={config} />
      <Temporada />
    </>
  );
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

function EditorRegras({ config }: { config: PrConfig }) {
  const { recarregar } = useBase();
  const { avisar } = useToast();
  const [colocacao, setColocacao] = useState(config.colocacao.map((f) => ({ ate: String(f.ate), pontos: String(f.pontos) })));
  const [divisoes, setDivisoes] = useState(config.divisoes.map((d) => ({ nome: d.nome, min: String(d.min), taxa: String(d.taxa) })));
  const [elim, setElim] = useState(String(Number(config.pontos_elim)));
  const [oficial, setOficial] = useState(String(Number(config.peso_oficial)).replace('.', ','));
  const [comunidade, setComunidade] = useState(String(Number(config.peso_comunidade)).replace('.', ','));
  const [margem, setMargem] = useState(String(config.margem_queda));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const col: FaixaColocacao[] = colocacao.map((f) => ({ ate: num(f.ate), pontos: num(f.pontos) }));
    const div: Divisao[] = divisoes.map((d) => ({ nome: d.nome.trim(), min: num(d.min), taxa: num(d.taxa) }));
    if (col.some((f) => !Number.isInteger(f.ate) || Number.isNaN(f.pontos))) return setErro('Preencha todas as linhas de colocação com números.');
    if (div.some((d) => !d.nome || !Number.isInteger(d.min) || !Number.isInteger(d.taxa))) return setErro('Preencha nome, PR mínimo e taxa de todas as divisões.');
    const cfg: PrConfig = {
      colocacao: [...col].sort((a, b) => a.ate - b.ate),
      divisoes: [...div].sort((a, b) => a.min - b.min),
      pontos_elim: num(elim),
      peso_oficial: num(oficial),
      peso_comunidade: num(comunidade),
      margem_queda: num(margem),
    };
    if ([cfg.pontos_elim, cfg.peso_oficial, cfg.peso_comunidade, cfg.margem_queda].some(Number.isNaN)) return setErro('Preencha kill, pesos e margem com números.');
    if (!window.confirm('Salvar as regras novas? Valem pras próximas confirmações, e a divisão de cada membro é recalculada agora.')) return;
    setSalvando(true);
    try {
      await salvarPrConfig(cfg);
      await recarregar();
      avisar('Regras do PR Rayo salvas.');
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="cartao form" onSubmit={(e) => void salvar(e)} noValidate>
      <div>
        <h2>Regras do PR Rayo</h2>
        <p className="muted pequeno" style={{ marginTop: 4 }}>
          Mudanças valem pros resultados confirmados daqui pra frente. O que já foi confirmado não muda.
        </p>
      </div>

      <div className="regras-grade">
        <fieldset className="tabela-edit">
          <legend className="rotulo">Pontos por colocação</legend>
          <div className="tabela-edit-grade cols-2">
            <span className="tabela-edit-cab">Até o lugar</span>
            <span className="tabela-edit-cab">Pontos</span>
            <span />
            {colocacao.map((f, i) => (
              <Fragment key={i}>
                <input className="entrada" type="number" inputMode="numeric" aria-label={`Até o lugar, linha ${i + 1}`} value={f.ate} onChange={(e) => setColocacao((l) => l.map((x, k) => (k === i ? { ...x, ate: e.target.value } : x)))} />
                <input className="entrada" type="number" inputMode="numeric" aria-label={`Pontos, linha ${i + 1}`} value={f.pontos} onChange={(e) => setColocacao((l) => l.map((x, k) => (k === i ? { ...x, pontos: e.target.value } : x)))} />
                <button type="button" className="btn btn-fantasma btn-icone" disabled={colocacao.length <= 1} onClick={() => setColocacao((l) => l.filter((_, k) => k !== i))} aria-label={`Tirar linha ${i + 1}`}>
                  <Trash2 size={18} />
                </button>
              </Fragment>
            ))}
          </div>
          <button type="button" className="btn btn-fantasma btn-pequeno" style={{ justifySelf: 'start' }} onClick={() => setColocacao((l) => [...l, { ate: '', pontos: '' }])}>
            <Plus size={16} /> Linha
          </button>
          <p className="fraco pequeno">Fora da última faixa, a colocação vale 0.</p>
        </fieldset>

        <fieldset className="tabela-edit">
          <legend className="rotulo">Divisões</legend>
          <div className="tabela-edit-grade cols-3">
            <span className="tabela-edit-cab">Nome</span>
            <span className="tabela-edit-cab">PR mínimo</span>
            <span className="tabela-edit-cab">Taxa</span>
            <span />
            {divisoes.map((d, i) => (
              <Fragment key={i}>
                <input className="entrada" aria-label={`Nome da divisão ${i + 1}`} value={d.nome} maxLength={20} onChange={(e) => setDivisoes((l) => l.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)))} />
                <input className="entrada" type="number" inputMode="numeric" aria-label={`PR mínimo da divisão ${i + 1}`} value={d.min} disabled={i === 0} onChange={(e) => setDivisoes((l) => l.map((x, k) => (k === i ? { ...x, min: e.target.value } : x)))} />
                <input className="entrada" type="number" inputMode="numeric" aria-label={`Taxa da divisão ${i + 1}`} value={d.taxa} onChange={(e) => setDivisoes((l) => l.map((x, k) => (k === i ? { ...x, taxa: e.target.value } : x)))} />
                <button type="button" className="btn btn-fantasma btn-icone" disabled={i === 0 || divisoes.length <= 2} onClick={() => setDivisoes((l) => l.filter((_, k) => k !== i))} aria-label={`Tirar divisão ${i + 1}`}>
                  <Trash2 size={18} />
                </button>
              </Fragment>
            ))}
          </div>
          <button type="button" className="btn btn-fantasma btn-pequeno" style={{ justifySelf: 'start' }} disabled={divisoes.length >= 10} onClick={() => setDivisoes((l) => [...l, { nome: '', min: '', taxa: '' }])}>
            <Plus size={16} /> Divisão
          </button>
          <p className="fraco pequeno">A taxa sai de cada partida. A primeira divisão começa em 0.</p>
        </fieldset>
      </div>

      <div className="campos-4">
        <label className="campo">
          <span>Pontos por kill</span>
          <input inputMode="decimal" value={elim} onChange={(e) => setElim(e.target.value)} />
        </label>
        <label className="campo">
          <span>Margem pra cair</span>
          <input type="number" inputMode="numeric" value={margem} onChange={(e) => setMargem(e.target.value)} />
        </label>
        <label className="campo">
          <span>Peso cup oficial</span>
          <input inputMode="decimal" value={oficial} onChange={(e) => setOficial(e.target.value)} />
        </label>
        <label className="campo">
          <span>Peso cup da comunidade</span>
          <input inputMode="decimal" value={comunidade} onChange={(e) => setComunidade(e.target.value)} />
        </label>
      </div>

      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <button className="btn btn-primario" type="submit" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar regras'}
      </button>
    </form>
  );
}

function Temporada() {
  const { recarregar } = useBase();
  const { avisar } = useToast();
  const temporadas = useCarga(() => listarTemporadas(), []);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const atual = temporadas.dados?.find((t) => !t.fim);

  const virar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (nome.trim().length < 2) return setErro('Dê um nome pra temporada nova.');
    if (!window.confirm(`Fechar ${atual?.nome ?? 'a temporada atual'} e começar ${nome.trim()}? O top 3 vai pro hall da fama, o maior Elo do x1 vira campeão x1 da temporada e todo mundo volta pra metade do PR. Não dá pra desfazer.`)) return;
    try {
      await novaTemporada(nome.trim());
      setNome('');
      avisar('Temporada nova começou.');
      await temporadas.recarregar(true);
      await recarregar();
    } catch (err) {
      setErro(mensagemErro(err));
    }
  };

  return (
    <form className="cartao form" onSubmit={(e) => void virar(e)}>
      <div>
        <h2>Temporada</h2>
        <p className="muted pequeno" style={{ marginTop: 4 }}>
          {atual ? `${atual.nome}, desde ${fmtDataCurta(atual.inicio)}.` : 'Carregando…'} Use quando começar uma temporada nova do Fortnite.
        </p>
      </div>
      <label className="campo">
        <span>Nome da temporada nova</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder="Ex.: Temporada 2" />
      </label>
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <button className="btn btn-perigo" type="submit">
        Começar temporada nova
      </button>
    </form>
  );
}
