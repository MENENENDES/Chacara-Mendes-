// Tipos compartilhados pelo app da Chácara Mendes.

export const CANAIS = [
  'CD Ceaflor Holambra',
  'Produção – revendedor que escolhe',
  'Produção – produtor que revende',
] as const
export type Canal = (typeof CANAIS)[number]

/** Preço por unidade (muda) e por vaso, por canal. */
export interface TabelaPreco {
  canal: Canal
  precoMuda: number
  precoVaso: number
}

export interface Cliente {
  id: number
  nome: string
  documento?: string | null
  cidade?: string | null
  canalPadrao?: Canal | null
  /** Preço próprio do cliente, por muda (opcional). */
  precoMuda?: number | null
  precoVaso?: number | null
  /** id do contato no Bling; sem ele não dá para emitir NF-e. */
  blingId?: number | null
}

export type UnidadeDesconto = 'REAL' | 'PERCENTUAL'

export interface PedidoNota {
  clienteId: number
  caixas: number
  vasos: number
  // Campos da caixinha "Adicionar informações"
  desconto?: number
  unidadeDesconto?: UnidadeDesconto
  anotacoes?: string
  canal?: Canal
  precoMuda?: number
  precoVaso?: number
  formaPagamento?: string
  vencimento?: string // AAAA-MM-DD
  enviarEmail?: boolean
}

export interface Venda {
  id: number
  data: string // AAAA-MM-DD
  clienteId: number | null
  clienteNome: string
  caixas: number
  vasos: number
  precoMuda: number
  precoVaso: number
  desconto: number
  total: number
  canal: string | null
  formaPagamento: string | null
  documento: 'NF-e' | 'NFC-e' | 'Sem nota' | null
  notaNumero: string | null
  anotacoes: string | null
  origem: string
}

export interface Despesa {
  id?: number
  data: string
  tipo: 'Saída' | 'Entrada' | 'Investimento'
  categoria: string
  centroCusto?: string | null
  fornecedor?: string | null
  descricao?: string | null
  valor: number
  formaPagamento?: string | null
  conta?: string | null
  temNota: 'Sim' | 'Não' | 'Não informado'
  notaNumero?: string | null
  empresaPessoal: 'Empresa' | 'Pessoal' | 'A confirmar'
  fixoVariavel?: 'Fixo' | 'Variável' | null
  origem?: string
}

export interface Categoria {
  nome: string
  fixoVariavel: 'Fixo' | 'Variável'
}

export interface Cadastros {
  categorias: Categoria[]
  formasPagamento: string[]
  contas: string[]
  centrosCusto: string[]
  precos: TabelaPreco[]
}

export interface ResultadoNota {
  numero: string
  total: number
  pdfNome: string
  pdfUrl?: string | null
  /** Ex.: nota emitida mas o PDF não foi para o Drive. */
  aviso?: string
}
