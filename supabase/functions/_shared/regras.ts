// Regras de negócio da tela de notas: preço, total e avisos de confirmação.
import type { Cadastros, Canal, Cliente, PedidoNota, Venda } from './tipos.ts'

export const MUDAS_POR_CAIXA = 10
export const LIMITE_CAIXAS = 100 // Matheus, 28/12/2026
export const LIMITE_VASOS = 100 // Matheus, 28/12/2026
export const LIMITE_DESCONTO_PCT = 15
export const CANAL_PADRAO: Canal = 'CD Ceaflor Holambra'

export interface Calculo {
  canal: Canal
  mudas: number
  precoMuda: number
  precoVaso: number
  bruto: number
  desconto: number // em R$
  descontoPct: number
  total: number
}

const arred = (n: number) => Math.round(n * 100) / 100

/** Preço sugerido: preço próprio do cliente > tabela do canal. */
export function precoSugerido(cad: Cadastros, cliente: Cliente | null, canal: Canal) {
  const tab = cad.precos.find((p) => p.canal === canal) ?? cad.precos[0]
  return {
    precoMuda: cliente?.precoMuda ?? tab?.precoMuda ?? 0,
    precoVaso: cliente?.precoVaso ?? tab?.precoVaso ?? 0,
  }
}

export function calcular(cad: Cadastros, cliente: Cliente | null, p: Partial<PedidoNota>): Calculo {
  const canal = p.canal ?? cliente?.canalPadrao ?? CANAL_PADRAO
  const sug = precoSugerido(cad, cliente, canal)
  const precoMuda = p.precoMuda ?? sug.precoMuda
  const precoVaso = p.precoVaso ?? sug.precoVaso
  const caixas = Math.max(0, Math.floor(p.caixas ?? 0))
  const vasos = Math.max(0, Math.floor(p.vasos ?? 0))
  const mudas = caixas * MUDAS_POR_CAIXA
  const bruto = arred(mudas * precoMuda + vasos * precoVaso)
  const d = Math.max(0, p.desconto ?? 0)
  const desconto = arred(p.unidadeDesconto === 'PERCENTUAL' ? (bruto * d) / 100 : d)
  const descontoPct = bruto > 0 ? (desconto / bruto) * 100 : 0
  return { canal, mudas, precoMuda, precoVaso, bruto, desconto, descontoPct, total: arred(bruto - desconto) }
}

/** Erros que impedem de pedir a nota. */
export function erros(cliente: Cliente | null, p: Partial<PedidoNota>, c: Calculo): string[] {
  const e: string[] = []
  if (!cliente) e.push('Escolha o cliente.')
  else if (!cliente.blingId) e.push('Esse cliente não tem cadastro no Bling. Cadastre no Bling antes de emitir.')
  if ((p.caixas ?? 0) <= 0 && (p.vasos ?? 0) <= 0) e.push('Coloque a quantidade de caixas ou vasos.')
  if (c.total <= 0 && c.bruto > 0) e.push('O desconto não pode ser igual ou maior que o total.')
  if ((p.caixas ?? 0) > 0 && c.precoMuda <= 0) e.push('Preço da muda está zerado.')
  if ((p.vasos ?? 0) > 0 && c.precoVaso <= 0) e.push('Preço do vaso está zerado.')
  return e
}

/** Situações fora do comum: deixam a confirmação em vermelho, com o motivo. */
export function avisos(
  cliente: Cliente | null,
  p: Partial<PedidoNota>,
  c: Calculo,
  vendasDoCliente: Pick<Venda, 'data' | 'documento'>[],
  hoje: string,
): string[] {
  const a: string[] = []
  if ((p.caixas ?? 0) > LIMITE_CAIXAS) a.push(`Mais de ${LIMITE_CAIXAS} caixas (${p.caixas}).`)
  if ((p.vasos ?? 0) > LIMITE_VASOS) a.push(`Mais de ${LIMITE_VASOS} vasos (${p.vasos}).`)
  if (c.descontoPct > LIMITE_DESCONTO_PCT)
    a.push(`Desconto de ${c.descontoPct.toFixed(0)}%, acima de ${LIMITE_DESCONTO_PCT}%.`)
  if (cliente) {
    const comNota = vendasDoCliente.filter((v) => v.documento === 'NF-e')
    if (comNota.length === 0) a.push(`Primeira nota para ${cliente.nome}.`)
    if (comNota.some((v) => v.data === hoje)) a.push(`${cliente.nome} já tem nota emitida hoje.`)
  }
  return a
}

/** Nome do PDF: "NOME DO CLIENTE DD-MM". */
export function nomePdf(cliente: string, dataIso: string) {
  const [, m, d] = dataIso.split('-')
  return `${cliente.toLocaleUpperCase('pt-BR').trim()} ${d}-${m}`
}

/** Pasta do mês no Drive: "1.Janeiro" ... "12.Dezembro" (sem zero na frente). */
export const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
export function pastaMes(dataIso: string) {
  const m = Number(dataIso.slice(5, 7))
  return `${m}.${MESES[m - 1]}`
}
