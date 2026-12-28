import { useEffect, useState } from 'react'
import { api, type Usuario } from './api'
import Entrar from './paginas/Entrar'
import Notas from './paginas/Notas'
import Despesas from './paginas/Despesas'
import Painel from './paginas/Painel'

type Aba = 'notas' | 'despesas' | 'painel'
const ABAS: [Aba, string][] = [['notas', 'Notas'], ['despesas', 'Despesas'], ['painel', 'Painel']]

export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined)
  const [aba, setAba] = useState<Aba>(() => { try { return (localStorage.getItem('chm-aba') as Aba) || 'notas' } catch { return 'notas' } })

  useEffect(() => {
    api.sessao().then(setUsuario).catch(() => setUsuario(null))
  }, [])
  useEffect(() => { try { localStorage.setItem('chm-aba', aba) } catch { /* sem armazenamento */ } }, [aba])

  if (usuario === undefined) return null
  if (!usuario) return <Entrar aoEntrar={setUsuario} />

  return (
    <div className="app">
      <header className="topo">
        <div>
          <h1>Chácara Mendes</h1>
          <small>Olá, {usuario.nome}</small>
        </div>
        <button className="mini" onClick={async () => { await api.sair(); setUsuario(null) }}>Sair</button>
      </header>
      {api.modo === 'demo' && (
        <p className="demo">Modo demonstração: dados de exemplo, nenhuma nota é enviada ao Bling.</p>
      )}
      {aba === 'notas' && <Notas />}
      {aba === 'despesas' && <Despesas />}
      {aba === 'painel' && <Painel />}
      <nav className="abas">
        {ABAS.map(([id, nome]) => (
          <button key={id} aria-current={aba === id ? 'page' : undefined} onClick={() => setAba(id)}>{nome}</button>
        ))}
      </nav>
    </div>
  )
}
