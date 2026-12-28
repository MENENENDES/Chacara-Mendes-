// Modo demonstração: dados de exemplo no próprio aparelho, nada vai para o Bling.
import type { Api, DadosPainel, Usuario } from './api'
import { ErroApp } from './api'
import { CADASTROS_PADRAO } from './cadastrosPadrao'
import type { Cliente, Despesa, Venda } from '../lib/tipos'
import { calcular, nomePdf } from '../lib/regras'
import { hojeIso } from '../lib/formato'

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

const CLIENTES: Cliente[] = [
  { id: 1, nome: 'Floricultura Exemplo', cidade: 'Holambra/SP', canalPadrao: 'CD Ceaflor Holambra', blingId: 1 },
  { id: 2, nome: 'Garden Modelo', cidade: 'Campinas/SP', canalPadrao: 'CD Ceaflor Holambra', blingId: 2 },
  { id: 3, nome: 'Viveiro Teste', cidade: 'Atibaia/SP', canalPadrao: 'Produção – revendedor que escolhe', blingId: 3 },
  { id: 4, nome: 'Produtor Amostra', cidade: 'Holambra/SP', canalPadrao: 'Produção – produtor que revende', blingId: 4 },
  { id: 5, nome: 'Cliente Sem Bling', cidade: 'Jaguariúna/SP', canalPadrao: 'CD Ceaflor Holambra', blingId: null },
]

const vendas: Venda[] = [
  { id: 1, data: '2027-01-02', clienteId: 1, clienteNome: 'Floricultura Exemplo', caixas: 10, vasos: 0, precoMuda: 7.5, precoVaso: 25, desconto: 0, total: 750, canal: 'CD Ceaflor Holambra', formaPagamento: 'Pix', documento: 'NF-e', notaNumero: '845', anotacoes: null, origem: 'demo' },
]
let despesas: Despesa[] = [
  { id: 1, data: '2027-01-02', tipo: 'Saída', categoria: 'Combustível', centroCusto: 'Fiorino', fornecedor: 'Posto exemplo', descricao: 'Ida ao Ceaflor', valor: 250, formaPagamento: 'Pix', conta: 'Banco 1', temNota: 'Sim', empresaPessoal: 'Empresa', fixoVariavel: 'Variável', origem: 'demo' },
]
let proxNota = 846

// Painel de exemplo: números inventados, só para mostrar o desenho.
function painelExemplo(ano: number): DadosPainel {
  const base = [92, 61, 118, 134, 160, 142, 50, 175, 168, 181, 176, 150]
  const meses = base.map((v, i) => ({
    mes: i + 1,
    vendasComNota: v * 180,
    vendasSemNota: v * 820,
    despesasEmpresa: 62000 + ((i * 7919) % 21000),
    despesasPessoal: 8000 + ((i * 3571) % 6000),
  }))
  const cats = ['Folha de pagamento', 'Insumos e materiais de produção', 'Combustível', 'Porta-enxerto (cavalo) e limpeza', 'Energia e água', 'Manutenção de veículos e máquinas']
  const categorias = meses.flatMap((m) =>
    cats.map((c, j) => ({ mes: m.mes, categoria: c, empresaPessoal: 'Empresa', valor: Math.round((m.despesasEmpresa * [0.38, 0.2, 0.12, 0.1, 0.06, 0.05][j]) / 10) * 10 })),
  ).concat(meses.map((m) => ({ mes: m.mes, categoria: 'Saúde e farmácia (pessoal)', empresaPessoal: 'Pessoal', valor: m.despesasPessoal })))
  const clientes = ['Floricultura Exemplo', 'Garden Modelo', 'Viveiro Teste', 'Produtor Amostra', 'Cliente E', 'Cliente F', 'Cliente G', 'Cliente H'].map((c, i) => ({ cliente: c, total: Math.round(260000 / (i + 1.4)) }))
  return { ano, meses, categorias, clientes, atualizadoEm: new Date().toISOString() }
}

export function criarDemoApi(): Api {
  let usuario: Usuario | null = null
  try { usuario = JSON.parse(sessionStorage.getItem('demo-usuario') ?? 'null') } catch { /* sem armazenamento */ }
  const falhas: Record<string, { n: number; ate: number }> = {}
  let leituras = 0
  return {
    modo: 'demo',
    async sessao() {
      return usuario
    },
    async entrar(u, s) {
      await espera(300)
      const chave = u.trim().toLowerCase()
      const f = falhas[chave] ?? { n: 0, ate: 0 }
      if (f.ate > Date.now()) throw new ErroApp('Login bloqueado por 15 minutos depois de 5 senhas erradas.')
      // Na demonstração qualquer usuário entra com a senha "demo".
      if (!chave || s !== 'demo') {
        f.n += 1
        if (f.n >= 5) { f.ate = Date.now() + 15 * 60000; f.n = 0 }
        falhas[chave] = f
        throw new ErroApp('Usuário ou senha errados.')
      }
      usuario = { usuario: chave, nome: u.trim().replace(/^./, (c) => c.toUpperCase()) }
      try { sessionStorage.setItem('demo-usuario', JSON.stringify(usuario)) } catch { /* sem armazenamento */ }
      return usuario
    },
    async sair() {
      usuario = null
      try { sessionStorage.removeItem('demo-usuario') } catch { /* sem armazenamento */ }
    },
    async cadastros() {
      return CADASTROS_PADRAO
    },
    async clientes() {
      return CLIENTES
    },
    async vendasDoCliente(id) {
      return vendas.filter((v) => v.clienteId === id)
    },
    async emitirNota(p) {
      await espera(1200)
      const cliente = CLIENTES.find((c) => c.id === p.clienteId)
      if (!cliente?.blingId) throw new ErroApp('Esse cliente não tem cadastro no Bling.')
      const c = calcular(CADASTROS_PADRAO, cliente, p)
      const hoje = hojeIso()
      const numero = String(proxNota++)
      vendas.push({ id: vendas.length + 1, data: hoje, clienteId: cliente.id, clienteNome: cliente.nome, caixas: p.caixas, vasos: p.vasos, precoMuda: c.precoMuda, precoVaso: c.precoVaso, desconto: c.desconto, total: c.total, canal: c.canal, formaPagamento: p.formaPagamento ?? null, documento: 'NF-e', notaNumero: numero, anotacoes: p.anotacoes ?? null, origem: 'demo' })
      return { numero, total: c.total, pdfNome: nomePdf(cliente.nome, hoje) + '.pdf', pdfUrl: null }
    },
    async despesasRecentes(n) {
      return [...despesas].sort((a, b) => b.data.localeCompare(a.data) || (b.id ?? 0) - (a.id ?? 0)).slice(0, n)
    },
    async salvarDespesa(d) {
      await espera(300)
      if (d.id) despesas = despesas.map((x) => (x.id === d.id ? d : x))
      else despesas.push({ ...d, id: Math.max(0, ...despesas.map((x) => x.id ?? 0)) + 1, origem: 'demo' })
    },
    async excluirDespesa(id) {
      despesas = despesas.filter((x) => x.id !== id)
    },
    async lerFotoDespesa() {
      // Demonstração: não lê a foto de verdade. Alterna dois exemplos para mostrar
      // como ficam os campos lidos e os que faltaram.
      await espera(1500)
      leituras++
      if (leituras % 2 === 1)
        return {
          campos: { data: hojeIso(), valor: 287.4, fornecedor: 'Posto Exemplo Ltda', descricao: 'Diesel S10 – 45,2 L', categoria: 'Combustível', temNota: 'Sim', notaNumero: '48213' },
          observacao: 'Cupom impresso. Não deu para ver a forma de pagamento.',
        }
      return {
        campos: { valor: 150, fornecedor: 'João (recibo à mão)', descricao: 'Limpeza de cavalos', temNota: 'Não' },
        observacao: 'Recibo escrito à mão: a data não está legível e a categoria precisa ser escolhida.',
      }
    },
    async painel(ano) {
      await espera(300)
      return painelExemplo(ano)
    },
  }
}
