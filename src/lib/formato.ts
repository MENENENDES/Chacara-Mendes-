const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
export const reais = (n: number) => brl.format(n)
export const reais0 = (n: number) => brl0.format(n)
export const num = (n: number) => n.toLocaleString('pt-BR')
export function hojeIso() {
  const d = new Date()
  const off = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - off).toISOString().slice(0, 10)
}
export const dataBr = (iso: string) => iso.split('-').reverse().join('/')
/** "1.234,56" ou "1234.56" -> 1234.56 */
export function lerNumero(s: string): number {
  const t = s.trim().replace(/[R$\s]/g, '')
  if (!t) return 0
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t)
  return Number.isFinite(n) ? n : NaN
}
