import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ErroApp, type LeituraFoto } from '../api'
import { reduzirFoto } from '../lib/foto'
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
  // Lançar por foto
  const [foto, setFoto] = useState<string | null>(null)
  const [lendo, setLendo] = useState(false)
  const [leitura, setLeitura] = useState<LeituraFoto | null>(null)
  const entradaCamera = useRef<HTMLInputElement>(null)
  const entradaGaleria = useRef<HTMLInputElement>(null)
  const [ampliada, setAmpliada] = useState(false)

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

  function limparFoto() {
    if (foto) URL.revokeObjectURL(foto)
    setFoto(null)
    setAmpliada(false)
    setLeitura(null)
  }

  async function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return
    limparFoto()
    setErros([])
    setAviso('')
    setFoto(URL.createObjectURL(arquivo))
    setLendo(true)
    try {
      // Se o aparelho não conseguir reduzir (formato estranho), manda a foto como veio.
      const reduzida = await reduzirFoto(arquivo).catch(() => arquivo)
      const l = await api.lerFotoDespesa(reduzida, cad?.categorias.map((c) => c.nome) ?? [])
      const c = l.campos
      const cat = c.categoria && cad?.categorias.find((x) => x.nome === c.categoria)
      setD({
        ...VAZIA(),
        data: c.data ?? '',
        fornecedor: c.fornecedor ?? '',
        descricao: c.descricao ?? '',
        categoria: cat ? cat.nome : '',
        fixoVariavel: cat ? cat.fixoVariavel : null,
        empresaPessoal: c.empresaPessoal ?? (cat && CATEGORIAS_PESSOAIS.has(cat.nome) ? 'Pessoal' : 'Empresa'),
        formaPagamento: c.formaPagamento && cad?.formasPagamento.includes(c.formaPagamento) ? c.formaPagamento : '',
        temNota: c.temNota ?? 'Não informado',
        notaNumero: c.notaNumero ?? '',
      })
      setValor(c.valor ? c.valor.toFixed(2).replace('.', ',') : '')
      setLeitura(l)
    } catch (x) {
      setErros([x instanceof ErroApp ? x.message : 'Não foi possível ler a foto. Preencha à mão.'])
    } finally {
      setLendo(false)
      for (const r of [entradaCamera, entradaGaleria]) if (r.current) r.current.value = ''
    }
  }

  // Depois da foto: o que ainda falta preencher (fica em amarelo até a pessoa completar).
  const faltas: [string, boolean][] = leitura
    ? [
        ['Data', !d.data],
        ['Valor', !(lerNumero(valor) > 0)],
        ['Categoria', !d.categoria],
        ['Fornecedor', !d.fornecedor],
        ['Forma de pagamento', !d.formaPagamento],
        ['Conta', !d.conta],
        ['Tem nota?', d.temNota === 'Não informado'],
      ]
    : []
  const falta = (nome: string) => faltas.some(([n, f]) => n === nome && f)
  const faltando = faltas.filter(([, f]) => f).map(([n]) => n)
  const cls = (nome: string) => 'campo' + (falta(nome) ? ' falta' : '')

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
      limparFoto()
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
        {!d.id && (
          <div className="foto-bloco">
            {/* Android: com "capture" abre direto a câmera; sem ele, deixa escolher da galeria. */}
            <input ref={entradaCamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => escolherFoto(e.target.files?.[0])} />
            <input ref={entradaGaleria} type="file" accept="image/*" hidden onChange={(e) => escolherFoto(e.target.files?.[0])} />
            <p className="foto-titulo">Lançar por foto (cupom, nota ou recibo)</p>
            <div className="linha2">
              <button type="button" className="botao sec" disabled={lendo} onClick={() => entradaCamera.current?.click()}>📷 Tirar foto</button>
              <button type="button" className="botao sec" disabled={lendo} onClick={() => entradaGaleria.current?.click()}>🖼️ Da galeria</button>
            </div>
            {foto && (
              <div className="foto-resumo">
                <button type="button" className="foto-mini" onClick={() => setAmpliada(true)} aria-label="Ver a foto grande"><img src={foto} alt="Foto do comprovante" /><span>ver grande</span></button>
                <div>
                  {lendo && <p className="muted">Lendo os dados da foto…</p>}
                  {leitura && (faltando.length
                    ? <p><b>Confira os campos.</b> Ficou faltando: {faltando.join(', ')}. Os campos em amarelo são os que faltam.</p>
                    : <p><b>Tudo preenchido.</b> Confira os campos antes de salvar.</p>)}
                  {leitura?.observacao && <p className="muted">{leitura.observacao}</p>}
                  {leitura && api.modo === 'demo' && <p className="demo-aviso">Demonstração: estes dados são de exemplo, não os da sua foto. A leitura de verdade funciona no app instalado.</p>}
                  {!lendo && <button type="button" className="mini" onClick={() => { limparFoto(); setD(VAZIA()); setValor('') }}>Descartar foto</button>}
                </div>
              </div>
            )}
          </div>
        )}
        <div className="linha2">
          <label className={cls('Data')}><span>Data <b>*</b></span>
            <input type="date" value={d.data} onChange={(e) => mudar('data', e.target.value)} />
          </label>
          <label className={cls('Valor')}><span>Valor (R$) <b>*</b></span>
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </label>
        </div>
        <label className={cls('Categoria')}><span>Categoria <b>*</b></span>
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
        <label className={cls('Fornecedor')}><span>Fornecedor / pessoa</span>
          <input type="text" value={d.fornecedor ?? ''} onChange={(e) => mudar('fornecedor', e.target.value)} />
        </label>
        <label className="campo"><span>Descrição / observação</span>
          <input type="text" value={d.descricao ?? ''} onChange={(e) => mudar('descricao', e.target.value)} />
        </label>
        <div className="linha2">
          <label className={cls('Forma de pagamento')}><span>Forma de pagamento</span>
            <select value={d.formaPagamento ?? ''} onChange={(e) => mudar('formaPagamento', e.target.value)}>
              <option value="">—</option>{cad.formasPagamento.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <label className={cls('Conta')}><span>Conta</span>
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
          <label className={cls('Tem nota?')}><span>Tem nota?</span>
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
        {d.id && <button type="button" className="botao sec" style={{ marginTop: 10 }} onClick={() => { setD(VAZIA()); setValor(''); limparFoto() }}>Cancelar alteração</button>}
      </form>
      {ampliada && foto && (
        <div className="fundo" style={{ placeItems: "center" }} role="dialog" aria-modal="true" onClick={() => setAmpliada(false)}>
          <div className="foto-grande"><img src={foto} alt="Foto do comprovante" /><button type="button" className="botao sec">Fechar</button></div>
        </div>
      )}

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
