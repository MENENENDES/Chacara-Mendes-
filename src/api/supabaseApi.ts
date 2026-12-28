// Modo real: Supabase (banco + login) e funções do servidor (login com bloqueio, emissão no Bling).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Api, DadosPainel, Usuario } from './api'
import { ErroApp, comCopia, limparGuardados } from './api'
import type { Cadastros, Canal, Cliente, Despesa, PedidoNota, ResultadoNota } from '../lib/tipos'

type Linha = Record<string, unknown>

function despesaDoBanco(r: Linha): Despesa {
  return {
    id: r.id as number,
    data: r.data as string,
    tipo: r.tipo as Despesa['tipo'],
    categoria: r.categoria as string,
    centroCusto: r.centro_custo as string | null,
    fornecedor: r.fornecedor as string | null,
    descricao: r.descricao as string | null,
    valor: Number(r.valor),
    formaPagamento: r.forma_pagamento as string | null,
    conta: r.conta as string | null,
    temNota: r.tem_nota as Despesa['temNota'],
    notaNumero: r.nota_numero as string | null,
    empresaPessoal: r.empresa_pessoal as Despesa['empresaPessoal'],
    fixoVariavel: r.fixo_variavel as Despesa['fixoVariavel'],
    origem: r.origem as string,
  }
}

function despesaParaBanco(d: Despesa) {
  return {
    data: d.data,
    tipo: d.tipo,
    categoria: d.categoria,
    centro_custo: d.centroCusto || null,
    fornecedor: d.fornecedor || null,
    descricao: d.descricao || null,
    valor: d.valor,
    forma_pagamento: d.formaPagamento || null,
    conta: d.conta || null,
    tem_nota: d.temNota,
    nota_numero: d.notaNumero || null,
    empresa_pessoal: d.empresaPessoal,
    fixo_variavel: d.fixoVariavel || null,
  }
}

async function erroDaFuncao(e: unknown): Promise<never> {
  // supabase-js põe a resposta em e.context
  const ctx = (e as { context?: Response }).context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const j = await ctx.json()
      if (j?.erro) throw new ErroApp(j.erro)
    } catch (x) {
      if (x instanceof ErroApp) throw x
    }
  }
  if (e instanceof TypeError) throw new ErroApp('Sem internet. Tente de novo quando a conexão voltar.')
  throw new ErroApp('Não foi possível concluir. Tente de novo em instantes.')
}

export function criarSupabaseApi(url: string, chavePublica: string): Api {
  const sb: SupabaseClient = createClient(url, chavePublica, {
    auth: { persistSession: true, autoRefreshToken: true },
  })

  async function usuarioAtual(): Promise<Usuario | null> {
    const { data } = await sb.auth.getSession()
    const u = data.session?.user
    if (!u) return null
    const meta = u.user_metadata as { usuario?: string; nome?: string }
    return { usuario: meta.usuario ?? '', nome: meta.nome ?? meta.usuario ?? '' }
  }

  return {
    modo: 'real',
    sessao: usuarioAtual,

    async entrar(usuario, senha) {
      const { data, error } = await sb.functions.invoke('entrar', { body: { usuario, senha } })
      if (error) await erroDaFuncao(error)
      const { access_token, refresh_token } = data as { access_token: string; refresh_token: string }
      const r = await sb.auth.setSession({ access_token, refresh_token })
      if (r.error) throw new ErroApp('Não foi possível entrar.')
      return (await usuarioAtual())!
    },

    async sair() {
      await sb.auth.signOut()
      limparGuardados()
    },

    cadastros: () =>
      comCopia('cadastros', async (): Promise<Cadastros> => {
        const [cat, cad, pre] = await Promise.all([
          sb.from('categorias').select('nome, fixo_variavel').eq('ativa', true).order('nome'),
          sb.from('listas').select('lista, valor').eq('ativa', true).order('ordem'),
          sb.from('precos').select('canal, preco_muda, preco_vaso'),
        ])
        for (const r of [cat, cad, pre]) if (r.error) throw r.error
        const lista = (n: string) => (cad.data ?? []).filter((x) => x.lista === n).map((x) => x.valor as string)
        return {
          categorias: (cat.data ?? []).map((c) => ({ nome: c.nome, fixoVariavel: c.fixo_variavel })),
          formasPagamento: lista('forma_pagamento'),
          contas: lista('conta'),
          centrosCusto: lista('centro_custo'),
          precos: (pre.data ?? []).map((p) => ({ canal: p.canal as Canal, precoMuda: Number(p.preco_muda), precoVaso: Number(p.preco_vaso) })),
        }
      }),

    clientes: () =>
      comCopia('clientes', async (): Promise<Cliente[]> => {
        const { data, error } = await sb
          .from('clientes')
          .select('id, nome, documento, cidade, canal_padrao, preco_muda, preco_vaso, bling_id')
          .eq('ativo', true)
          .order('nome')
        if (error) throw error
        return (data ?? []).map((c) => ({
          id: c.id, nome: c.nome, documento: c.documento, cidade: c.cidade, canalPadrao: c.canal_padrao,
          precoMuda: c.preco_muda == null ? null : Number(c.preco_muda),
          precoVaso: c.preco_vaso == null ? null : Number(c.preco_vaso),
          blingId: c.bling_id,
        }))
      }),

    async vendasDoCliente(id) {
      const { data, error } = await sb.from('vendas').select('data, documento').eq('cliente_id', id)
      if (error) throw error
      return (data ?? []) as { data: string; documento: 'NF-e' | 'NFC-e' | 'Sem nota' | null }[]
    },

    async emitirNota(p: PedidoNota): Promise<ResultadoNota> {
      const { data, error } = await sb.functions.invoke('emitir-nota', { body: p })
      if (error) await erroDaFuncao(error)
      return data as ResultadoNota
    },

    async despesasRecentes(n) {
      const { data, error } = await sb.from('despesas').select('*').order('data', { ascending: false }).order('id', { ascending: false }).limit(n)
      if (error) throw error
      return (data ?? []).map(despesaDoBanco)
    },

    async salvarDespesa(d) {
      const linha = despesaParaBanco(d)
      const r = d.id ? await sb.from('despesas').update(linha).eq('id', d.id) : await sb.from('despesas').insert({ ...linha, origem: 'App' })
      if (r.error) throw new ErroApp('Não foi possível salvar. Confira a internet e tente de novo.')
    },

    async excluirDespesa(id) {
      const r = await sb.from('despesas').delete().eq('id', id)
      if (r.error) throw new ErroApp('Não foi possível excluir.')
    },

    async lerFotoDespesa(foto, categorias) {
      const base64 = await paraBase64(foto)
      const { data, error } = await sb.functions.invoke('ler-despesa', { body: { base64, tipo: foto.type || 'image/jpeg', categorias } })
      if (error) await erroDaFuncao(error)
      return data
    },

    painel: (ano) =>
      comCopia('painel-' + ano, async (): Promise<DadosPainel> => {
        const [m, c, cl] = await Promise.all([
          sb.from('painel_meses').select('*').eq('ano', ano),
          sb.from('painel_categorias').select('*').eq('ano', ano),
          sb.from('painel_clientes').select('*').eq('ano', ano).order('total', { ascending: false }).limit(15),
        ])
        for (const r of [m, c, cl]) if (r.error) throw r.error
        return {
          ano,
          meses: (m.data ?? []).map((r) => ({
            mes: r.mes, vendasComNota: Number(r.vendas_com_nota), vendasSemNota: Number(r.vendas_sem_nota),
            despesasEmpresa: Number(r.despesas_empresa), despesasPessoal: Number(r.despesas_pessoal),
          })),
          categorias: (c.data ?? []).map((r) => ({ mes: r.mes, categoria: r.categoria, empresaPessoal: r.empresa_pessoal, valor: Number(r.valor) })),
          clientes: (cl.data ?? []).map((r) => ({ cliente: r.cliente, total: Number(r.total) })),
          atualizadoEm: new Date().toISOString(),
        }
      }),
  }
}

function paraBase64(b: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => falha(r.error)
    r.readAsDataURL(b)
  })
}
