import { useEffect, useMemo, useRef, useState } from 'react'
import { api, ErroApp } from '../api'
import type { Cadastros, Canal, Cliente, PedidoNota, ResultadoNota, UnidadeDesconto, Venda } from '../lib/tipos'
import { CANAIS } from '../lib/tipos'
import { avisos as calcAvisos, calcular, erros as calcErros, pastaMes } from '../lib/regras'
import { hojeIso, lerNumero, num, reais } from '../lib/formato'

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function Contador({ rotulo, valor, mudar }: { rotulo: string; valor: string; mudar: (v: string) => void }) {
  const n = Number(valor) || 0
  return (
    <label className="campo">
      <span>{rotulo}</span>
      <div className="contador">
        <button type="button" aria-label={`Menos ${rotulo.toLowerCase()}`} onClick={() => mudar(String(Math.max(0, n - 1)))}>−</button>
        <input inputMode="numeric" pattern="[0-9]*" value={valor} placeholder="0"
          onChange={(e) => mudar(e.target.value.replace(/\D/g, ''))} onFocus={(e) => e.target.select()} />
        <button type="button" aria-label={`Mais ${rotulo.toLowerCase()}`} onClick={() => mudar(String(n + 1))}>+</button>
      </div>
    </label>
  )
}

export default function Notas() {
  const [cad, setCad] = useState<Cadastros | null>(null)
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [erroCarga, setErroCarga] = useState('')

  const [busca, setBusca] = useState('')
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [abrirLista, setAbrirLista] = useState(false)
  const [caixas, setCaixas] = useState('')
  const [vasos, setVasos] = useState('')
  const [extras, setExtras] = useState(false)
  const [desconto, setDesconto] = useState('')
  const [unidade, setUnidade] = useState<UnidadeDesconto>('REAL')
  const [anotacoes, setAnotacoes] = useState('')
  const [canal, setCanal] = useState<Canal | ''>('')
  const [precoMuda, setPrecoMuda] = useState('')
  const [precoVaso, setPrecoVaso] = useState('')
  const [forma, setForma] = useState('')
  const [vencimento, setVencimento] = useState('')
  const [email, setEmail] = useState(false)

  const [mostrarErros, setMostrarErros] = useState(false)
  const [confirmar, setConfirmar] = useState<{ vermelho: string[]; lembretes: string[] } | null>(null)
  const [historico, setHistorico] = useState<Pick<Venda, 'data' | 'documento'>[]>([])
  const [emitindo, setEmitindo] = useState(false)
  const [erroEmissao, setErroEmissao] = useState('')
  const [resultado, setResultado] = useState<ResultadoNota | null>(null)
  const buscaRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([api.cadastros(), api.clientes()])
      .then(([c, cl]) => { setCad(c); setClientes(cl) })
      .catch(() => setErroCarga('Não foi possível carregar os clientes. Confira a internet.'))
  }, [])

  useEffect(() => {
    if (cliente) api.vendasDoCliente(cliente.id).then(setHistorico).catch(() => setHistorico([]))
    else setHistorico([])
  }, [cliente])

  const encontrados = useMemo(() => {
    const t = semAcento(busca.trim())
    if (!t) return clientes.slice(0, 30)
    return clientes.filter((c) => semAcento(c.nome).includes(t)).slice(0, 30)
  }, [busca, clientes])

  const pedido: Partial<PedidoNota> = {
    clienteId: cliente?.id,
    caixas: Number(caixas) || 0,
    vasos: Number(vasos) || 0,
    ...(extras && {
      desconto: desconto ? lerNumero(desconto) : undefined,
      unidadeDesconto: unidade,
      anotacoes: anotacoes.trim() || undefined,
      canal: canal || undefined,
      precoMuda: precoMuda ? lerNumero(precoMuda) : undefined,
      precoVaso: precoVaso ? lerNumero(precoVaso) : undefined,
      formaPagamento: forma || undefined,
      vencimento: vencimento || undefined,
      enviarEmail: email,
    }),
  }
  const calc = cad ? calcular(cad, cliente, pedido) : null
  const listaErros = calc ? calcErros(cliente, pedido, calc) : []
  if (extras && desconto && Number.isNaN(lerNumero(desconto))) listaErros.push('Desconto inválido.')
  if (extras && precoMuda && Number.isNaN(lerNumero(precoMuda))) listaErros.push('Preço da muda inválido.')
  if (extras && precoVaso && Number.isNaN(lerNumero(precoVaso))) listaErros.push('Preço do vaso inválido.')

  function escolher(c: Cliente) {
    setCliente(c)
    setBusca(c.nome)
    setAbrirLista(false)
    setCanal('')
    setPrecoMuda('')
    setPrecoVaso('')
  }

  function solicitar() {
    setMostrarErros(true)
    setErroEmissao('')
    if (!calc || listaErros.length) return
    setConfirmar(calcAvisos(cliente, pedido, calc, historico, hojeIso()))
  }

  async function emitir() {
    if (!calc || !cliente) return
    setEmitindo(true)
    setErroEmissao('')
    try {
      const r = await api.emitirNota({ ...(pedido as PedidoNota), clienteId: cliente.id })
      setResultado(r)
      setConfirmar(null)
    } catch (e) {
      setErroEmissao(e instanceof ErroApp ? e.message : 'A nota não foi emitida. Tente de novo.')
    } finally {
      setEmitindo(false)
    }
  }

  function novaNota() {
    setResultado(null); setCliente(null); setBusca(''); setCaixas(''); setVasos(''); setExtras(false)
    setDesconto(''); setAnotacoes(''); setCanal(''); setPrecoMuda(''); setPrecoVaso(''); setForma(''); setVencimento(''); setEmail(false)
    setMostrarErros(false)
    setTimeout(() => buscaRef.current?.focus(), 0)
  }

  if (resultado)
    return (
      <section className="cartao ok">
        <p className="muted">Nota emitida</p>
        <p className="num">Nº {resultado.numero}</p>
        <p>Total {reais(resultado.total)}</p>
        {!resultado.aviso && <p className="muted">PDF salvo no Drive como <b>{resultado.pdfNome}</b>, na pasta Notas &gt; {hojeIso().slice(0, 4)} &gt; {pastaMes(hojeIso())}.</p>}
        {resultado.aviso && <div className="erros"><p>{resultado.aviso}</p></div>}
        {resultado.pdfUrl && <p><a href={resultado.pdfUrl} target="_blank" rel="noreferrer">Abrir o PDF</a></p>}
        <button className="botao" onClick={novaNota}>Nova nota</button>
      </section>
    )

  return (
    <section className="cartao">
      <h2>Nova nota</h2>
      {erroCarga && <div className="erros"><p>{erroCarga}</p></div>}

      <div className="campo">
        <span>Cliente <b>*</b></span>
        <input ref={buscaRef} type="text" placeholder="Digite o nome do cliente" value={busca} autoComplete="off"
          role="combobox" aria-expanded={abrirLista} aria-controls="lista-clientes"
          onFocus={() => setAbrirLista(true)}
          onChange={(e) => { setBusca(e.target.value); setCliente(null); setAbrirLista(true) }} />
        {abrirLista && !cliente && (
          <ul className="lista-clientes" id="lista-clientes" role="listbox">
            {encontrados.length === 0 && <li className="muted" style={{ padding: 12 }}>Nenhum cliente com esse nome.</li>}
            {encontrados.map((c) => (
              <li key={c.id}>
                <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => escolher(c)}>
                  <span>{c.nome}</span><small>{c.cidade ?? ''}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="linha2">
        <Contador rotulo="Caixas" valor={caixas} mudar={setCaixas} />
        <Contador rotulo="Vasos" valor={vasos} mudar={setVasos} />
      </div>

      <label className="marcar">
        <input type="checkbox" checked={extras} onChange={(e) => setExtras(e.target.checked)} />
        Adicionar informações
      </label>

      {extras && cad && (
        <div className="extras">
          <div className="linha2">
            <label className="campo"><span>Desconto</span>
              <input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0" />
            </label>
            <label className="campo"><span>Em</span>
              <select value={unidade} onChange={(e) => setUnidade(e.target.value as UnidadeDesconto)}>
                <option value="REAL">R$</option><option value="PERCENTUAL">%</option>
              </select>
            </label>
          </div>
          <label className="campo"><span>Anotações (vão na observação da nota)</span>
            <textarea value={anotacoes} onChange={(e) => setAnotacoes(e.target.value)} />
          </label>
          <label className="campo"><span>Canal</span>
            <select value={canal || calc?.canal} onChange={(e) => { setCanal(e.target.value as Canal); setPrecoMuda(''); setPrecoVaso('') }}>
              {CANAIS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className="linha2">
            <label className="campo"><span>Preço da muda (R$)</span>
              <input inputMode="decimal" value={precoMuda} placeholder={calc ? calc.precoMuda.toFixed(2).replace('.', ',') : ''} onChange={(e) => setPrecoMuda(e.target.value)} />
            </label>
            <label className="campo"><span>Preço do vaso (R$)</span>
              <input inputMode="decimal" value={precoVaso} placeholder={calc ? calc.precoVaso.toFixed(2).replace('.', ',') : ''} onChange={(e) => setPrecoVaso(e.target.value)} />
            </label>
          </div>
          <div className="linha2">
            <label className="campo"><span>Forma de pagamento</span>
              <select value={forma} onChange={(e) => setForma(e.target.value)}>
                <option value="">—</option>{cad.formasPagamento.map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
            <label className="campo"><span>Vencimento</span>
              <input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
            </label>
          </div>
          <label className="marcar">
            <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} />
            Enviar a nota por e-mail ao cliente
          </label>
        </div>
      )}

      {calc && (
        <div className="total"><span>{calc.mudas > 0 && `${num(calc.mudas)} mudas`}{calc.mudas > 0 && pedido.vasos ? ' + ' : ''}{pedido.vasos ? `${pedido.vasos} vasos` : ''}{!calc.mudas && !pedido.vasos && 'Total'}</span><b>{reais(calc.total)}</b></div>
      )}
      {mostrarErros && listaErros.length > 0 && (
        <div className="erros" role="alert">{listaErros.map((e) => <p key={e}>{e}</p>)}</div>
      )}
      <button className="botao" onClick={solicitar} disabled={!cad}>Solicitar nota</button>

      {confirmar && calc && cliente && (
        <div className="fundo" role="dialog" aria-modal="true" aria-labelledby="pergunta">
          <div className={'janela' + (confirmar.vermelho.length ? ' alerta' : '')}>
            <p id="pergunta" className="pergunta">É isso mesmo?</p>
            {confirmar.vermelho.length > 0 && (
              <ul className="motivos">{confirmar.vermelho.map((a) => <li key={a}>{a}</li>)}</ul>
            )}
            {confirmar.lembretes.length > 0 && <p className="lembrete">{confirmar.lembretes.join(' ')}</p>}
            <table className="resumo"><tbody>
              <tr><td>Cliente</td><td>{cliente.nome}</td></tr>
              {(pedido.caixas ?? 0) > 0 && <tr><td>{pedido.caixas} caixas ({num(calc.mudas)} mudas × {reais(calc.precoMuda)})</td><td>{reais(calc.mudas * calc.precoMuda)}</td></tr>}
              {(pedido.vasos ?? 0) > 0 && <tr><td>{pedido.vasos} vasos × {reais(calc.precoVaso)}</td><td>{reais((pedido.vasos ?? 0) * calc.precoVaso)}</td></tr>}
              {calc.desconto > 0 && <tr><td>Desconto</td><td>− {reais(calc.desconto)}</td></tr>}
              <tr className="tot"><td>Total</td><td>{reais(calc.total)}</td></tr>
            </tbody></table>
            <p className="muted">Canal: {calc.canal}{pedido.formaPagamento ? ` · ${pedido.formaPagamento}` : ''}{pedido.enviarEmail ? ' · envia e-mail ao cliente' : ''}</p>
            {erroEmissao && <div className="erros" role="alert"><p>{erroEmissao}</p></div>}
            <div className="botoes">
              <button className="botao sec" onClick={() => setConfirmar(null)} disabled={emitindo}>Voltar</button>
              <button className={'botao ' + (confirmar.vermelho.length ? 'vermelho' : 'verde')} onClick={emitir} disabled={emitindo}>
                {emitindo ? 'Emitindo…' : 'Sim, emitir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
