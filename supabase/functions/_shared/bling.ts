// Acesso à API v3 do Bling com o token guardado no banco (renova sozinho).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { env } from './comum.ts'

export const BLING_API = 'https://api.bling.com.br/Api/v3'
export const BLING_TOKEN_URL = 'https://api.bling.com.br/Api/v3/oauth/token'
export const BLING_AUTORIZAR_URL = 'https://www.bling.com.br/Api/v3/oauth/authorize'

export class ErroBling extends Error {
  constructor(msg: string, public status = 0, public detalhe?: unknown) { super(msg) }
}

function basic() {
  return 'Basic ' + btoa(`${env('BLING_CLIENT_ID')}:${env('BLING_CLIENT_SECRET')}`)
}

export async function trocarToken(db: SupabaseClient, params: Record<string, string>) {
  const r = await fetch(BLING_TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: basic(), 'Content-Type': 'application/x-www-form-urlencoded', Accept: '1.0' },
    body: new URLSearchParams(params),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) throw new ErroBling('O Bling recusou a autorização. Autorize o app de novo no Bling.', r.status, j)
  const linha = {
    id: 1,
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expira_em: new Date(Date.now() + (Number(j.expires_in) || 3600) * 1000).toISOString(),
    atualizado_em: new Date().toISOString(),
  }
  const { error } = await db.from('bling_tokens').upsert(linha)
  if (error) throw error
  return linha.access_token as string
}

async function token(db: SupabaseClient): Promise<string> {
  const { data } = await db.from('bling_tokens').select('*').eq('id', 1).maybeSingle()
  if (!data) throw new ErroBling('O app ainda não foi autorizado no Bling.')
  if (new Date(data.expira_em).getTime() - Date.now() > 5 * 60000) return data.access_token
  return trocarToken(db, { grant_type: 'refresh_token', refresh_token: data.refresh_token })
}

/** Chamada à API do Bling. Repete quando o Bling pede para esperar (429). */
export async function bling<T = unknown>(db: SupabaseClient, metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const r = await fetch(BLING_API + caminho, {
      method: metodo,
      headers: { Authorization: `Bearer ${await token(db)}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 600 * (tentativa + 1))); continue }
    const texto = await r.text()
    const j = texto ? JSON.parse(texto) : {}
    if (!r.ok) {
      const e = j?.error
      const campos = Array.isArray(e?.fields) ? e.fields.map((f: { msg?: string }) => f.msg).filter(Boolean).join(' ') : ''
      throw new ErroBling(`Bling: ${e?.description ?? e?.message ?? 'erro ' + r.status}${campos ? ' ' + campos : ''}`, r.status, j)
    }
    return j as T
  }
  throw new ErroBling('O Bling está ocupado. Tente de novo em um minuto.', 429)
}
