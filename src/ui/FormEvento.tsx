import { useState, type FormEvent } from 'react';
import { apagarEvento, apagarSerieDesde, atualizarEvento, criarEventos, type NovoEvento } from '../lib/api';
import { useBase } from '../lib/base';
import { juntarDataHora, separarDataHora } from '../lib/datas';
import { mensagemErro } from '../lib/erros';
import { ehCup, FORMATOS, TIPOS_EVENTO } from '../lib/rotulos';
import type { Evento, Formato, TipoEvento } from '../lib/tipos';
import { Folha } from './comum';
import { useToast } from './toast';

interface Props {
  aberta: boolean;
  evento?: Evento | null;
  tipoInicial?: TipoEvento;
  aoFechar: () => void;
  aoSalvar: () => void;
}

export function FormEvento({ aberta, evento, tipoInicial = 'treino', aoFechar, aoSalvar }: Props) {
  return (
    <Folha aberta={aberta} titulo={evento ? 'Editar evento' : 'Novo evento'} aoFechar={aoFechar}>
      {aberta && <Corpo evento={evento ?? null} tipoInicial={tipoInicial} aoFechar={aoFechar} aoSalvar={aoSalvar} />}
    </Folha>
  );
}

function Corpo({ evento, tipoInicial, aoFechar, aoSalvar }: { evento: Evento | null; tipoInicial: TipoEvento; aoFechar: () => void; aoSalvar: () => void }) {
  const { lineups } = useBase();
  const { avisar } = useToast();
  const ini = evento ? separarDataHora(evento.inicio) : { data: separarDataHora(new Date().toISOString()).data, hora: '20:00' };
  const fimIni = evento?.fim ? separarDataHora(evento.fim).hora : '';
  const [tipo, setTipo] = useState<TipoEvento>(evento?.tipo ?? tipoInicial);
  const [titulo, setTitulo] = useState(evento?.titulo ?? '');
  const [data, setData] = useState(ini.data);
  const [hora, setHora] = useState(ini.hora);
  const [fim, setFim] = useState(fimIni);
  const [lineup, setLineup] = useState<string>(evento?.lineup_id ? String(evento.lineup_id) : '');
  const [formato, setFormato] = useState<Formato>(evento?.formato ?? 'trio');
  const [quedas, setQuedas] = useState<string>(evento?.quedas ? String(evento.quedas) : '');
  const [link, setLink] = useState(evento?.link ?? '');
  const [descricao, setDescricao] = useState(evento?.descricao ?? '');
  const [semanas, setSemanas] = useState('1');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const cup = ehCup(tipo);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const t = titulo.trim();
    if (t.length < 2) return setErro('Dê um título de pelo menos 2 letras.');
    if (!data || !hora) return setErro('Escolha o dia e a hora.');
    if (link && !/^https:\/\//.test(link.trim())) return setErro('O link precisa começar com https://');
    const q = quedas ? Number(quedas) : null;
    if (cup && q != null && (!Number.isInteger(q) || q < 1 || q > 30)) return setErro('Quedas: de 1 a 30.');
    const inicio = juntarDataHora(data, hora);
    let fimIso: string | null = null;
    if (fim) {
      const f = new Date(juntarDataHora(data, fim));
      if (f <= new Date(inicio)) f.setDate(f.getDate() + 1);
      fimIso = f.toISOString();
    }
    const base: NovoEvento = {
      tipo,
      titulo: t,
      inicio,
      fim: fimIso,
      lineup_id: lineup ? Number(lineup) : null,
      formato: cup ? formato : null,
      quedas: cup ? q : null,
      link: link.trim() || null,
      descricao: descricao.trim() || null,
    };
    setSalvando(true);
    try {
      if (evento) {
        await atualizarEvento(evento.id, base);
        avisar('Evento atualizado.');
      } else {
        const n = Number(semanas);
        if (n > 1) {
          const serie = crypto.randomUUID();
          const lista: NovoEvento[] = [];
          for (let i = 0; i < n; i++) {
            const d1 = new Date(inicio);
            d1.setDate(d1.getDate() + 7 * i);
            const d2 = fimIso ? new Date(fimIso) : null;
            d2?.setDate(d2.getDate() + 7 * i);
            lista.push({ ...base, inicio: d1.toISOString(), fim: d2 ? d2.toISOString() : null, serie_id: serie });
          }
          await criarEventos(lista);
          avisar(`${n} eventos criados, um por semana.`);
        } else {
          await criarEventos([base]);
          avisar('Evento criado.');
        }
      }
      aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const apagar = async (serie: boolean) => {
    if (!evento) return;
    const msg = serie ? 'Apagar este e os próximos eventos da série?' : 'Apagar este evento? As presenças e equipes dele também saem.';
    if (!window.confirm(msg)) return;
    setSalvando(true);
    try {
      if (serie && evento.serie_id) await apagarSerieDesde(evento.serie_id, evento.inicio);
      else await apagarEvento(evento.id);
      avisar('Apagado.');
      aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void salvar(e)} noValidate>
      <label className="campo">
        <span>Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoEvento)}>
          {Object.entries(TIPOS_EVENTO).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>Título</span>
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} placeholder={cup ? 'Ex.: Victory Cup' : 'Ex.: Treino de rotação'} required />
      </label>
      <div className="campos-2">
        <label className="campo">
          <span>Dia</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
        </label>
        <label className="campo">
          <span>Começa</span>
          <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
        </label>
      </div>
      <div className="campos-2">
        <label className="campo">
          <span>Termina</span>
          <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} />
          <small>Opcional</small>
        </label>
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
      </div>
      {cup && (
        <div className="campos-2">
          <label className="campo">
            <span>Formato</span>
            <select value={formato} onChange={(e) => setFormato(e.target.value as Formato)}>
              {Object.entries(FORMATOS).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Quedas</span>
            <input type="number" inputMode="numeric" min={1} max={30} value={quedas} onChange={(e) => setQuedas(e.target.value)} placeholder="Ex.: 10" />
          </label>
        </div>
      )}
      <label className="campo">
        <span>Link</span>
        <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
        <small>Página da cup, sala ou chamada. Opcional.</small>
      </label>
      <label className="campo">
        <span>Detalhes</span>
        <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} placeholder="Opcional" />
      </label>
      {!evento && (
        <label className="campo">
          <span>Repetir</span>
          <select value={semanas} onChange={(e) => setSemanas(e.target.value)}>
            <option value="1">Não repetir</option>
            {[2, 3, 4, 6, 8, 12].map((n) => (
              <option key={n} value={n}>
                Toda semana, {n} vezes
              </option>
            ))}
          </select>
        </label>
      )}
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <div className="folha-acoes">
        {evento && (
          <>
            <button type="button" className="btn btn-perigo" onClick={() => void apagar(false)} disabled={salvando}>
              Apagar
            </button>
            {evento.serie_id && (
              <button type="button" className="btn btn-perigo" onClick={() => void apagar(true)} disabled={salvando}>
                Apagar este e os próximos
              </button>
            )}
          </>
        )}
        <button type="submit" className="btn btn-primario" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}
