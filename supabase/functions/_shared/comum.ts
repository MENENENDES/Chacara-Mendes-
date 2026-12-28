// Utilidades comuns das funções do servidor (Deno, Supabase Edge Functions).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}

export function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}
export const falha = (erro: string, status = 400) => json({ erro }, status)

export function env(nome: string): string {
  const v = Deno.env.get(nome)
  if (!v) throw new Error(`Falta configurar o segredo ${nome}`)
  return v
}

/** Cliente com a chave de serviço: ignora as regras de acesso. Só no servidor. */
export function admin(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
}

/** Confere o login de quem chamou; devolve o id do usuário. */
export async function usuarioDaRequisicao(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data } = await admin().auth.getUser(token)
  return data.user?.id ?? null
}

/** Data de hoje no fuso de São Paulo, AAAA-MM-DD. */
export function hojeSP(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

export const EMAIL_INTERNO = (usuario: string) => `${usuario}@chacaramendes.app`
