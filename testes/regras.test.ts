import assert from 'node:assert/strict'
import { test } from 'node:test'
import { avisos, calcular, erros, nomePdf, pastaMes } from '../src/lib/regras.ts'
import { CADASTROS_PADRAO as cad } from '../src/api/cadastrosPadrao.ts'

const cli = { id: 1, nome: 'Jacomar', blingId: 9, canalPadrao: 'CD Ceaflor Holambra' as const }

test('12 caixas no Ceaflor = R$ 900', () => {
  const c = calcular(cad, cli, { caixas: 12, vasos: 0 })
  assert.equal(c.mudas, 120); assert.equal(c.total, 900)
})
test('canal produtor e desconto %', () => {
  const c = calcular(cad, cli, { caixas: 10, vasos: 2, canal: 'Produção – produtor que revende', desconto: 10, unidadeDesconto: 'PERCENTUAL' })
  assert.equal(c.bruto, 642); assert.equal(c.desconto, 64.2); assert.equal(c.total, 577.8)
})
test('preço próprio do cliente vence a tabela', () => {
  const c = calcular(cad, { ...cli, precoMuda: 6.5 }, { caixas: 1 })
  assert.equal(c.total, 65)
})
test('sem quantidade e sem cliente dá erro', () => {
  const c = calcular(cad, null, {})
  assert.deepEqual(erros(null, {}, c), ['Escolha o cliente.', 'Coloque a quantidade de caixas ou vasos.'])
  assert.match(erros({ ...cli, blingId: null }, { caixas: 1 }, calcular(cad, cli, { caixas: 1 }))[0], /Bling/)
})
test('avisos: 101 caixas, cliente novo, repetida hoje', () => {
  const p = { caixas: 101 }
  const c = calcular(cad, cli, p)
  assert.deepEqual(avisos(cli, p, c, [], '2027-01-05'), { vermelho: ['Mais de 100 caixas (101).'], lembretes: ['Primeira nota para Jacomar.'] })
  assert.deepEqual(avisos(cli, { caixas: 100 }, calcular(cad, cli, { caixas: 100 }), [{ data: '2027-01-05', documento: 'NF-e' }], '2027-01-05'), { vermelho: [], lembretes: ['Jacomar já tem nota emitida hoje.'] })
  assert.deepEqual(avisos(cli, { caixas: 5 }, calcular(cad, cli, { caixas: 5 }), [{ data: '2027-01-02', documento: 'NF-e' }], '2027-01-05'), { vermelho: [], lembretes: [] })
})
test('desconto acima de 15% avisa', () => {
  const p = { caixas: 10, desconto: 200 }
  assert.match(avisos(cli, p, calcular(cad, cli, p), [{ data: '2027-01-01', documento: 'NF-e' }], '2027-01-05').lembretes[0], /Desconto de 27%/)
})
test('nome do PDF e pasta do mês', () => {
  assert.equal(nomePdf('Jacomar', '2027-01-05'), 'JACOMAR 05-01')
  assert.equal(pastaMes('2027-01-05'), '1.Janeiro'); assert.equal(pastaMes('2027-12-05'), '12.Dezembro')
})
import { readFileSync } from 'node:fs'
test('cópia das regras no servidor está igual à do app', () => {
  const norm = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/from '\.\/tipos(\.ts)?'/g, "from './tipos'")
  assert.equal(norm('../supabase/functions/_shared/regras.ts'), norm('../src/lib/regras.ts'))
  assert.equal(norm('../supabase/functions/_shared/tipos.ts'), norm('../src/lib/tipos.ts'))
})
