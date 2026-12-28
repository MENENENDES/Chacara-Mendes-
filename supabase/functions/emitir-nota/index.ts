// Emite a NF-e no Bling a partir da tela de notas, salva o PDF no Drive e registra a venda.
import { CORS, admin, env, falha, hojeSP, json, usuarioDaRequisicao } from '../_shared/comum.ts'
import { ErroBling, bling } from '../_shared/bling.ts'
import { MUDAS_POR_CAIXA, calcular, erros, nomePdf, pastaMes } from '../_shared/regras.ts'
import type { Cadastros, Canal, Cliente, PedidoNota } from '../_shared/tipos.ts'

// Produtos no Bling (conferidos em 28/12/2026).
const PRODUTO_MUDA = { id: 16250316115, codigo: '001', descricao: 'MUDA DE ROSEIRA EM SAQUINHO' }
const PRODUTO_VASO = { id: 16250907728, codigo: '002', descricao: 'ROSEIRA EM VASO POTE 20' }

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

async function salvarNoDrive(nome: string, data: string, pdf: Uint8Array) {
  const url = Deno.env.get('DRIVE_SCRIPT_URL')
  if (!url) return null
  let bin = ''
  for (let i = 0; i < pdf.length; i += 0x8000) bin += String.fromCharCode(...pdf.subarray(i, i + 0x8000))
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' }, // Apps Script aceita texto sem pré-checagem
    body: JSON.stringify({ acao: 'salvarNota', segredo: env('DRIVE_SCRIPT_SEGREDO'), ano: data.slice(0, 4), mes: pastaMes(data), nome: nome + '.pdf', base64: btoa(bin) }),
    redirect: 'follow',
  })
  const j = await r.json().catch(() => null)
  if (!j?.id) throw new Error(j?.erro ?? 'Drive não respondeu')
  return j as { id: string; url: string }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const usuario = await usuarioDaRequisicao(req)
  if (!usuario) return falha('Entre de novo no app.', 401)

  const db = admin()
  let p: PedidoNota
  try { p = await req.json() } catch { return falha('Pedido inválido.') }

  // 1. Confere tudo de novo no servidor, com os preços do banco.
  const [{ data: cRow }, { data: precos }] = await Promise.all([
    db.from('clientes').select('*').eq('id', p.clienteId).maybeSingle(),
    db.from('precos').select('*'),
  ])
  if (!cRow) return falha('Cliente não encontrado.')
  const cliente: Cliente = {
    id: cRow.id, nome: cRow.nome, blingId: cRow.bling_id, canalPadrao: cRow.canal_padrao,
    precoMuda: cRow.preco_muda == null ? null : Number(cRow.preco_muda),
    precoVaso: cRow.preco_vaso == null ? null : Number(cRow.preco_vaso),
  }
  const cad = { precos: (precos ?? []).map((x) => ({ canal: x.canal as Canal, precoMuda: Number(x.preco_muda), precoVaso: Number(x.preco_vaso) })) } as Cadastros
  const c = calcular(cad, cliente, p)
  const e = erros(cliente, p, c)
  if (e.length) return falha(e.join(' '))

  // 2. Evita nota em dobro (duplo toque no botão ou internet que caiu no meio).
  const doisMin = new Date(Date.now() - 2 * 60000).toISOString()
  const { data: recentes } = await db.from('emissoes').select('id, pedido, situacao').gte('criado_em', doisMin).neq('situacao', 'erro')
  if ((recentes ?? []).some((r) => r.pedido?.clienteId === p.clienteId && r.pedido?.caixas === p.caixas && r.pedido?.vasos === p.vasos))
    return falha('Essa mesma nota foi pedida há menos de 2 minutos. Confira no Bling antes de pedir de novo.', 409)

  const hoje = hojeSP()
  const { data: em } = await db.from('emissoes').insert({ pedido: p, criado_por: usuario }).select('id').single()
  const marcar = (dados: Record<string, unknown>) => db.from('emissoes').update(dados).eq('id', em!.id)

  try {
    // 3. Pedido de venda no Bling.
    const itens = []
    if (c.mudas > 0) itens.push({ produto: { id: PRODUTO_MUDA.id }, codigo: PRODUTO_MUDA.codigo, descricao: PRODUTO_MUDA.descricao, unidade: 'UN', quantidade: c.mudas, valor: c.precoMuda })
    if ((p.vasos ?? 0) > 0) itens.push({ produto: { id: PRODUTO_VASO.id }, codigo: PRODUTO_VASO.codigo, descricao: PRODUTO_VASO.descricao, unidade: 'UN', quantidade: p.vasos, valor: c.precoVaso })
    const internas = [p.formaPagamento && `Pagamento: ${p.formaPagamento}`, p.vencimento && `Vencimento: ${p.vencimento}`, `Canal: ${c.canal}`, 'Emitida pelo app'].filter(Boolean).join(' · ')
    const pedido = await bling<{ data: { id: number } }>(db, 'POST', '/pedidos/vendas', {
      contato: { id: cliente.blingId },
      data: hoje, dataSaida: hoje, dataPrevista: hoje,
      itens,
      parcelas: [],
      ...(c.desconto > 0 && { desconto: { valor: c.desconto, unidade: 'REAL' } }),
      ...(p.anotacoes && { observacoes: p.anotacoes }),
      observacoesInternas: internas,
    })
    const pedidoId = pedido.data.id
    await marcar({ situacao: 'pedido', pedido_bling_id: pedidoId })

    // 4. Gera a NF-e do pedido e manda para a Sefaz.
    const gerada = await bling<{ data: { idNotaFiscal?: number; id?: number } }>(db, 'POST', `/pedidos/vendas/${pedidoId}/gerar-nfe`)
    const notaId = gerada.data.idNotaFiscal ?? gerada.data.id
    if (!notaId) throw new ErroBling('O Bling não devolveu a nota gerada.')
    await marcar({ situacao: 'nfe', nota_bling_id: notaId })
    await bling(db, 'POST', `/nfe/${notaId}/enviar${p.enviarEmail ? '?enviarEmail=true' : '?enviarEmail=false'}`)

    // 5. Espera a autorização (situação 5 = autorizada, 6 = emitida DANFE).
    type Nota = { data: { numero: string; situacao: number; linkPDF?: string; linkDanfe?: string; valorNota?: number } }
    let nota: Nota['data'] | null = null
    for (let i = 0; i < 10; i++) {
      nota = (await bling<Nota>(db, 'GET', `/nfe/${notaId}`)).data
      if ([5, 6].includes(nota.situacao) || [4, 9].includes(nota.situacao)) break
      await espera(1500)
    }
    if (!nota || ![5, 6].includes(nota.situacao)) {
      const msg = nota && [4, 9].includes(nota.situacao) ? 'A Sefaz rejeitou a nota. Veja o motivo no Bling.' : 'A nota foi enviada, mas a autorização ainda não voltou. Confira no Bling em alguns minutos.'
      await marcar({ situacao: 'erro', erro: msg, nota_numero: nota?.numero ?? null })
      return falha(msg, 502)
    }
    await marcar({ situacao: 'autorizada', nota_numero: nota.numero })

    // 6. Venda no banco (vale mesmo se o Drive falhar).
    const nome = nomePdf(cliente.nome, hoje)
    const { data: venda } = await db.from('vendas').insert({
      data: hoje, cliente_id: cliente.id, cliente_nome: cliente.nome, caixas: p.caixas ?? 0, vasos: p.vasos ?? 0,
      preco_muda: c.precoMuda, preco_vaso: c.precoVaso, desconto: c.desconto, total: c.total, canal: c.canal,
      forma_pagamento: p.formaPagamento ?? null, vencimento: p.vencimento ?? null, documento: 'NF-e',
      nota_numero: nota.numero, nota_bling_id: notaId, pedido_bling_id: pedidoId, anotacoes: p.anotacoes ?? null,
      origem: 'App', criado_por: usuario,
    }).select('id').single()

    // 7. PDF na pasta do mês no Drive.
    let pdfUrl: string | null = null
    let aviso: string | undefined
    try {
      const link = nota.linkPDF ?? nota.linkDanfe
      if (link) {
        const pdf = new Uint8Array(await (await fetch(link)).arrayBuffer())
        const salvo = await salvarNoDrive(nome, hoje, pdf)
        if (salvo) {
          pdfUrl = salvo.url
          await db.from('vendas').update({ pdf_drive_id: salvo.id }).eq('id', venda!.id)
        }
      }
    } catch (x) {
      aviso = 'A nota foi emitida, mas o PDF não foi salvo no Drive. Baixe pelo Bling.'
      console.error('drive', x)
    }
    await marcar({ situacao: 'concluida' })
    return json({ numero: nota.numero, total: c.total, pdfNome: nome + '.pdf', pdfUrl, aviso })
  } catch (x) {
    const msg = x instanceof ErroBling ? x.message : 'Erro inesperado. Confira no Bling se a nota saiu antes de tentar de novo.'
    console.error(x)
    await marcar({ situacao: 'erro', erro: x instanceof Error ? x.message : String(x) })
    return falha(msg, 502)
  }
})
