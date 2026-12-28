import { useEffect, useState, type FormEvent } from 'react'
import { api, ErroApp } from '../api'
import { CATEGORIAS_PESSOAIS } from '../api/cadastrosPadrao'
import type { Cadastros, Despesa } from '../lib/tipos'
import { dataBr, hojeIso, lerNumero, reais } from '../lib/formato'

const VAZIA = (): Despesa => ({
  data: hojeIso(), tipo: 'Saída', categoria: '', centroCusto: '', fornecedor: '', descricao: '', valor: 0,
  formaPagamento: '', conta: '', temNota: 'Não informado', notaNumero: '', empresaPessoal: 'Empresa', fixoVariavel: null,
})

export default function Despesas() {
  const [cad, setCad] = useState<Cadastros | null>(null)
  const [d, setD] = useState<Despesa>(VAZIA)
  const [valor, setValor] = useState('')
  const [lista, setLista] = useState<Despesa[]>([])
  const [erros, setErros] = useState<string[]>([])
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [apagar, setApagar] = useState<number | null>(null)

  const recarregar = () => api.despesasRecentes(20).then(setLista).catch(() => {})
  useEffect(() => {
    api.cadastros().then(setCad).catch(() => setErros(['Não foi possível carregar as listas. Confira a internet.']))
    recarregar()
  }, [])

  const mudar = <K extends keyof Despesa>(k: K, v: Despesa[K]) => setD((x) => ({ ...x, [k]: v }))

  function escolherCategoria(nome: string) {
    const cat = cad?.categorias.find((c) => c.nome === nome)
    setD((x) => ({
      ...x,
      categoria: nome,
      fixoVariavel: cat?.fixoVariavel ?? null,
      empresaPessoal: CATEGORIAS_PESSOAIS.has(nome) ? 'Pessoal' : x.empresaPessoal === 'Pessoal' ? 'Empresa' : x.empresaPessoal,
    }))
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setAviso('')
    const v = lerNumero(valor)
    const er: string[] = []
    if (!d.data) er.push('Coloque a data.')
    if (!d.categoria) er.push('Escolha a categoria.')
    if (!(v > 0)) er.push('Coloque o valor.')
    setErros(er)
    if (er.length) return
    setSalvando(true)
    try {
      await api.salvarDespesa({ ...d, valor: v })
      setAviso(d.id ? 'Despesa alterada.' : `Despesa de ${reais(v)} salva.`)
      setD({ ...VAZIA(), data: d.data, formaPagamento: d.formaPagamento, conta: d.conta })
      setValor('')
      recarregar()
    } catch (x) {
      setErros([x instanceof ErroApp ? x.message : 'Não foi possível salvar.'])
    } finally {
      setSalvando(false)
    }
  }

  function editar(x: Despesa) {
    setD(x)
    setValor(String(x.valor).replace('.', ','))
    setAviso('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function excluir(x: Despesa) {
    if (!x.id) return
    if (apagar !== x.id) { setApagar(x.id); return } // 1º toque pede confirmação
    setApagar(null)
    try { await api.excluirDespesa(x.id); recarregar() } catch { setErros(['Não foi possível excluir.']) }
  }

  if (!cad) return <section className="cartao">{erros.length ? <div className="erros">{erros[0]}</div> : <p className="muted">Carregando…</p>}</section>

  return (
    <>
      <form className="cartao" onSubmit={salvar}>
        <h2>{d.id ? 'Alterar despesa' : 'Nova despesa'}</h2>
        <div className="linha2">
          <label className="campo"><span>Data <b>*</b></span>
            <input type="date" value={d.data} onChange={(e) => mudar('data', e.target.value)} />
          </label>
          <label className="campo"><span>Valor (R$) <b>*</b></span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </label>
        </div>
        <label className="campo"><span>Categoria <b>*</b></span>
          <select value={d.categoria} onChange={(e) => escolherCategoria(e.target.value)}>
            <option value="">Escolha…</option>
            {cad.categorias.map((c) => <option key={c.nome}>{c.nome}</option>)}
          </select>
        </label>
        <div className="linha2">
          <label className="campo"><span>Empresa ou pessoal</span>
            <select value={d.empresaPessoal} onChange={(e) => mudar('empresaPessoal', e.target.value as Despesa['empresaPessoal'])}>
              <option>Empresa</option><option>Pessoal</option><option>A confirmar</option>
            </select>
          </label>
          <label className="campo"><span>Tipo</span>
            <select value={d.tipo} onChange={(e) => mudar('tipo', e.target.value as Despesa['tipo'])}>
              <option>Saída</option><option>Entrada</option><option>Investimento</option>
            </select>
          </label>
        </div>
        <label className="campo"><span>Fornecedor / pessoa</span>
          <input type="text" value={d.fornecedor ?? ''} onChange={(e) => mudar('fornecedor', e.target.value)} />
        </label>
        <label className="campo"><span>Descrição / observação</span>
          <input type="text" value={d.descricao ?? ''} onChange={(e) => mudar('descricao', e.target.value)} />
        </label>
        <div className="linha2">
          <label className="campo"><span>Forma de pagamento</span>
            <select value={d.formaPagamento ?? ''} onChange={(e) => mudar('formaPagamento', e.target.value)}>
              <option value="">—</option>{cad.formasPagamento.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <label className="campo"><span>Conta</span>
            <select value={d.conta ?? ''} onChange={(e) => mudar('conta', e.target.value)}>
              <option value="">—</option>{cad.contas.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
        </div>
        <label className="campo"><span>Veículo / centro de custo</span>
          <select value={d.centroCusto ?? ''} onChange={(e) => mudar('centroCusto', e.target.value)}>
            <option value="">—</option>{cad.centrosCusto.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <div className="linha2">
          <label className="campo"><span>Tem nota?</span>
            <select value={d.temNota} onChange={(e) => mudar('temNota', e.target.value as Despesa['temNota'])}>
              <option>Não informado</option><option>Sim</option><option>Não</option>
            </select>
          </label>
          <label className="campo"><span>Nº da nota</span>
            <input type="text" value={d.notaNumero ?? ''} onChange={(e) => mudar('notaNumero', e.target.value)} disabled={d.temNota !== 'Sim'} />
          </label>
        </div>
        <label className="campo"><span>Custo fixo ou variável</span>
          <select value={d.fixoVariavel ?? ''} onChange={(e) => mudar('fixoVariavel', (e.target.value || null) as Despesa['fixoVariavel'])}>
            <option value="">—</option><option>Fixo</option><option>Variável</option>
          </select>
        </label>
        {erros.length > 0 && <div className="erros" role="alert">{erros.map((x) => <p key={x}>{x}</p>)}</div>}
        {aviso && <p className="offline" role="status">{aviso}</p>}
        <button className="botao" disabled={salvando}>{salvando ? 'Salvando…' : d.id ? 'Salvar alteração' : 'Salvar despesa'}</button>
        {d.id && <button type="button" className="botao sec" style={{ marginTop: 10 }} onClick={() => { setD(VAZIA()); setValor('') }}>Cancelar alteração</button>}
      </form>

      <section className="cartao">
        <h2>Últimos lançamentos</h2>
        {lista.length === 0 && <p className="muted">Nenhuma despesa ainda.</p>}
        <ul className="itens">
          {lista.map((x) => (
            <li key={x.id}>
              <div>
                <div>{x.categoria} {x.empresaPessoal !== 'Empresa' && <span className="tag p">{x.empresaPessoal}</span>}</div>
                <div className="muted">{dataBr(x.data)}{x.fornecedor ? ` · ${x.fornecedor}` : ''}{x.descricao ? ` · ${x.descricao}` : ''}</div>
                <div className="acoes">
                  <button className="mini" onClick={() => editar(x)}>Alterar</button>
                  <button className="mini" style={apagar === x.id ? { borderColor: 'var(--alerta)', color: 'var(--alerta)' } : undefined} onClick={() => excluir(x)}>{apagar === x.id ? 'Toque de novo para excluir' : 'Excluir'}</button>
                  {apagar === x.id && <button className="mini" onClick={() => setApagar(null)}>Cancelar</button>}
                </div>
              </div>
              <span className="v">{reais(x.valor)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
