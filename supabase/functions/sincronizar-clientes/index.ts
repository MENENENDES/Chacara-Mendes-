// Copia os contatos do Bling para a tabela de clientes (nome, documento, cidade, id do Bling).
// Mantém canal e preços próprios já definidos no app.
import { CORS, admin, falha, json, usuarioDaRequisicao } from '../_shared/comum.ts'
import { bling } from '../_shared/bling.ts'

type Contato = { id: number; nome: string; numeroDocumento?: string; situacao?: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (!(await usuarioDaRequisicao(req))) return falha('Entre de novo no app.', 401)
  const db = admin()
  const todos: Contato[] = []
  for (let pagina = 1; pagina < 50; pagina++) {
    const r = await bling<{ data: Contato[] }>(db, 'GET', `/contatos?pagina=${pagina}&limite=100`)
    todos.push(...r.data)
    if (r.data.length < 100) break
  }
  let novos = 0, atualizados = 0
  for (const c of todos) {
    let { data: existe } = await db.from('clientes').select('id').eq('bling_id', c.id).maybeSingle()
    if (!existe) {
      // Cliente importado da planilha sem id do Bling: casa pelo CPF/CNPJ ou pelo nome igual.
      const doc = (c.numeroDocumento ?? '').replace(/\D/g, '')
      const { data: semId } = await db.from('clientes').select('id, nome, documento').is('bling_id', null)
      const achado = (semId ?? []).find((x) => (doc && (x.documento ?? '').replace(/\D/g, '') === doc) || x.nome.trim().toLowerCase() === c.nome.trim().toLowerCase())
      if (achado) {
        await db.from('clientes').update({ bling_id: c.id, documento: c.numeroDocumento || achado.documento }).eq('id', achado.id)
        atualizados++
        continue
      }
    }
    if (existe) {
      await db.from('clientes').update({ documento: c.numeroDocumento || null, ativo: c.situacao !== 'I' }).eq('id', existe.id)
      atualizados++
    } else {
      await db.from('clientes').insert({ nome: c.nome.trim(), documento: c.numeroDocumento || null, bling_id: c.id, ativo: c.situacao !== 'I' })
      novos++
    }
  }
  return json({ total: todos.length, novos, atualizados })
})
