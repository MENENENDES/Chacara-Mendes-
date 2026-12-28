import { useState, type FormEvent } from 'react'
import { api, ErroApp, type Usuario } from '../api'

export default function Entrar({ aoEntrar }: { aoEntrar: (u: Usuario) => void }) {
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      aoEntrar(await api.entrar(usuario.trim(), senha))
    } catch (x) {
      setErro(x instanceof ErroApp ? x.message : navigator.onLine ? 'Não foi possível entrar.' : 'Sem internet para entrar.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="app">
      <form className="entrar cartao" onSubmit={enviar}>
        <div className="logo" aria-hidden>🌹</div>
        <h1>Chácara Mendes</h1>
        {api.modo === 'demo' && <p className="demo">Demonstração: qualquer nome de usuário, senha <b>demo</b>.</p>}
        <label className="campo">
          <span>Usuário</span>
          <input type="text" autoComplete="username" autoCapitalize="none" value={usuario} onChange={(e) => setUsuario(e.target.value)} required />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </label>
        {erro && <div className="erros" role="alert"><p>{erro}</p></div>}
        <button className="botao" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  )
}
