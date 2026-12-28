import { useEffect, useMemo, useState } from 'react'
import { api, type DadosPainel } from '../api'
import { MESES } from '../lib/regras'
import { reais0 } from '../lib/formato'

type Visao = 'Tudo' | 'Empresa' | 'Pessoal'
const curto = (n: number) => (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mi' : Math.round(n / 1000) + ' mil')

function GraficoMeses({ d, visao, mesSel }: { d: DadosPainel; visao: Visao; mesSel: number }) {
  const W = 680, H = 240, mE = 44, mB = 22, mT = 8
  const linhas = Array.from({ length: 12 }, (_, i) => d.meses.find((m) => m.mes === i + 1) ?? { mes: i + 1, vendasComNota: 0, vendasSemNota: 0, despesasEmpresa: 0, despesasPessoal: 0 })
  const desp = (m: (typeof linhas)[0]) => [visao !== 'Pessoal' ? m.despesasEmpresa : 0, visao !== 'Empresa' ? m.despesasPessoal : 0]
  const max = Math.max(1, ...linhas.map((m) => Math.max(m.vendasComNota + m.vendasSemNota, desp(m)[0] + desp(m)[1])))
  const y = (v: number) => H - mB - (v / max) * (H - mB - mT)
  const passo = (W - mE) / 12, larg = passo * 0.32
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Vendas e despesas por mês">
      {marcas.map((v) => (
        <g key={v}>
          <line x1={mE} x2={W} y1={y(v)} y2={y(v)} stroke="#24314d" />
          <text x={mE - 6} y={y(v) + 4} textAnchor="end">{curto(v)}</text>
        </g>
      ))}
      {linhas.map((m, i) => {
        const x = mE + i * passo + passo * 0.14
        const vend = m.vendasComNota + m.vendasSemNota
        const [de, dp] = desp(m)
        const apagado = mesSel && mesSel !== m.mes ? 0.3 : 1
        return (
          <g key={m.mes} opacity={apagado}>
            <rect x={x} y={y(vend)} width={larg} height={H - mB - y(vend)} rx={3} fill="var(--venda)"><title>{`${MESES[i]}: vendas ${reais0(vend)}`}</title></rect>
            <rect x={x + larg + 2} y={y(de)} width={larg} height={H - mB - y(de)} rx={3} fill="var(--gasto)"><title>{`${MESES[i]}: despesas empresa ${reais0(de)}`}</title></rect>
            {dp > 0 && <rect x={x + larg + 2} y={y(de + dp)} width={larg} height={y(de) - y(de + dp)} rx={3} fill="var(--pessoal)"><title>{`${MESES[i]}: pessoais ${reais0(dp)}`}</title></rect>}
            <text x={x + larg + 1} y={H - 6} textAnchor="middle">{MESES[i].slice(0, 3)}</text>
          </g>
        )
      })}
    </svg>
  )
}

export default function Painel() {
  const anoAtual = new Date().getFullYear()
  const [ano, setAno] = useState(anoAtual)
  const [mes, setMes] = useState(0)
  const [visao, setVisao] = useState<Visao>('Tudo')
  const [d, setD] = useState<DadosPainel | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    setErro('')
    api.painel(ano).then(setD).catch(() => setErro('Não foi possível carregar o painel.'))
  }, [ano])

  const k = useMemo(() => {
    if (!d) return null
    const ms = d.meses.filter((m) => !mes || m.mes === mes)
    const s = (f: (m: (typeof ms)[0]) => number) => ms.reduce((a, m) => a + f(m), 0)
    const vendas = s((m) => m.vendasComNota + m.vendasSemNota)
    const emp = s((m) => m.despesasEmpresa)
    const pes = s((m) => m.despesasPessoal)
    return { vendas, emp, pes, resultado: vendas - emp }
  }, [d, mes])

  const categorias = useMemo(() => {
    if (!d) return []
    const soma = new Map<string, { valor: number; ep: string }>()
    for (const c of d.categorias) {
      if (mes && c.mes !== mes) continue
      if (visao !== 'Tudo' && c.empresaPessoal !== visao) continue
      const x = soma.get(c.categoria) ?? { valor: 0, ep: c.empresaPessoal }
      x.valor += c.valor
      soma.set(c.categoria, x)
    }
    return [...soma.entries()].map(([nome, v]) => ({ nome, ...v })).sort((a, b) => b.valor - a.valor).slice(0, 12)
  }, [d, mes, visao])

  if (erro) return <div className="erros">{erro}</div>
  if (!d || !k) return <p className="muted">Carregando…</p>
  const maxCat = Math.max(1, ...categorias.map((c) => c.valor))
  const maxCli = Math.max(1, ...d.clientes.map((c) => c.total))

  return (
    <>
      {d.offline && <p className="offline">Sem internet: mostrando a última cópia guardada no aparelho.</p>}
      <div className="filtros">
        <select value={ano} onChange={(e) => setAno(Number(e.target.value))} aria-label="Ano">
          {[anoAtual, anoAtual - 1, anoAtual - 2].map((a) => <option key={a}>{a}</option>)}
        </select>
        <select value={mes} onChange={(e) => setMes(Number(e.target.value))} aria-label="Mês">
          <option value={0}>Ano todo</option>
          {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select value={visao} onChange={(e) => setVisao(e.target.value as Visao)} aria-label="Empresa ou pessoal">
          <option>Tudo</option><option>Empresa</option><option>Pessoal</option>
        </select>
      </div>
      <div className="kpis">
        <div className="kpi v"><span>Vendas</span><b>{reais0(k.vendas)}</b></div>
        <div className="kpi g"><span>Despesas da empresa</span><b>{reais0(k.emp)}</b></div>
        <div className="kpi"><span>Resultado da empresa</span><b style={{ color: k.resultado >= 0 ? 'var(--venda)' : 'var(--gasto)' }}>{reais0(k.resultado)}</b></div>
        <div className="kpi p"><span>Gastos pessoais</span><b>{reais0(k.pes)}</b></div>
      </div>
      <section className="cartao">
        <h2>Vendas e despesas por mês</h2>
        <div className="legenda">
          <span><i style={{ background: 'var(--venda)' }} />Vendas</span>
          {visao !== 'Pessoal' && <span><i style={{ background: 'var(--gasto)' }} />Despesas da empresa</span>}
          {visao !== 'Empresa' && <span><i style={{ background: 'var(--pessoal)' }} />Pessoais</span>}
        </div>
        <GraficoMeses d={d} visao={visao} mesSel={mes} />
      </section>
      <section className="cartao">
        <h2>Onde o dinheiro foi{mes ? ` em ${MESES[mes - 1].toLowerCase()}` : ''}</h2>
        {categorias.length === 0 && <p className="muted">Nada lançado nesse período.</p>}
        <ul className="itens barras">
          {categorias.map((c) => (
            <li key={c.nome}>
              <div className="rot"><span>{c.nome}</span><b>{reais0(c.valor)}</b></div>
              <div className="trilho"><div className="cheio" style={{ width: `${(c.valor / maxCat) * 100}%`, background: c.ep === 'Pessoal' ? 'var(--pessoal)' : 'var(--gasto)' }} /></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="cartao">
        <h2>Maiores clientes de {ano}</h2>
        <ul className="itens barras">
          {d.clientes.map((c) => (
            <li key={c.cliente}>
              <div className="rot"><span>{c.cliente}</span><b>{reais0(c.total)}</b></div>
              <div className="trilho"><div className="cheio" style={{ width: `${(c.total / maxCli) * 100}%`, background: 'var(--venda)' }} /></div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
