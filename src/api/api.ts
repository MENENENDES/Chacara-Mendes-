import type { Cadastros, Cliente, Despesa, PedidoNota, ResultadoNota, Venda } from '../lib/tipos'

export interface LinhaMes {
  mes: number // 1..12
  vendasComNota: number
  vendasSemNota: number
  despesasEmpresa: number
  despesasPessoal: number
}
export interface LinhaCategoria {
  mes: number
  categoria: string
  empresaPessoal: string
  valor: number
}
export interface LinhaCliente {
  cliente: string
  total: number
}
export interface DadosPainel {
  ano: number
  meses: LinhaMes[]
  categorias: LinhaCategoria[]
  clientes: LinhaCliente[]
  atualizadoEm: string
  /** true quando veio da cópia guardada no aparelho (sem internet). */
  offline?: boolean
}

/** O que a leitura da foto de um cupom, nota ou recibo conseguiu preencher. */
export interface LeituraFoto {
  campos: Partial<Pick<Despesa, 'data' | 'valor' | 'fornecedor' | 'descricao' | 'categoria' | 'formaPagamento' | 'temNota' | 'notaNumero' | 'empresaPessoal'>>
  /** Observação de quem leu, ex.: "letra de mão, valor pouco nítido". */
  observacao?: string
}

export interface Usuario {
  usuario: string
  nome: string
}

export interface Api {
  modo: 'demo' | 'real'
  sessao(): Promise<Usuario | null>
  entrar(usuario: string, senha: string): Promise<Usuario>
  sair(): Promise<void>
  cadastros(): Promise<Cadastros>
  clientes(): Promise<Cliente[]>
  vendasDoCliente(clienteId: number): Promise<Pick<Venda, 'data' | 'documento'>[]>
  emitirNota(p: PedidoNota): Promise<ResultadoNota>
  despesasRecentes(limite: number): Promise<Despesa[]>
  salvarDespesa(d: Despesa): Promise<void>
  excluirDespesa(id: number): Promise<void>
  /** Lê a foto (já reduzida, JPEG) e devolve os campos que conseguiu entender. */
  lerFotoDespesa(foto: Blob, categorias: string[]): Promise<LeituraFoto>
  painel(ano: number): Promise<DadosPainel>
}

/** Erro com mensagem pronta para mostrar na tela. */
export class ErroApp extends Error {}

// --- cópia local para leitura sem internet ---------------------------------
const PREFIXO = 'chm:'
export function guardar<T>(chave: string, valor: T) {
  try {
    localStorage.setItem(PREFIXO + chave, JSON.stringify(valor))
  } catch {
    /* cheio ou bloqueado: segue sem cópia */
  }
}
export function lerGuardado<T>(chave: string): T | null {
  try {
    const s = localStorage.getItem(PREFIXO + chave)
    return s ? (JSON.parse(s) as T) : null
  } catch {
    return null
  }
}
export function limparGuardados() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIXO)) localStorage.removeItem(k)
}

/** Tenta buscar; sem internet, devolve a última cópia guardada. */
export async function comCopia<T>(chave: string, buscar: () => Promise<T>): Promise<T & { offline?: boolean }> {
  try {
    const v = await buscar()
    guardar(chave, v)
    return v as T & { offline?: boolean }
  } catch (e) {
    const g = lerGuardado<T>(chave)
    if (g && !navigator.onLine) return Object.assign(g as object, { offline: true }) as T & { offline?: boolean }
    if (g && e instanceof TypeError) return Object.assign(g as object, { offline: true }) as T & { offline?: boolean }
    throw e
  }
}
