// Login por nome de usuário, com bloqueio de 15 minutos depois de 5 senhas erradas.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { CORS, EMAIL_INTERNO, admin, env, falha, json } from '../_shared/comum.ts'

const MAX_FALHAS = 5
const BLOQUEIO_MIN = 15

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  let usuario = '', senha = ''
  try {
    const b = await req.json()
    usuario = String(b.usuario ?? '').trim().toLowerCase()
    senha = String(b.senha ?? '')
  } catch { /* corpo inválido */ }
  if (!/^[a-z0-9._-]{2,30}$/.test(usuario) || !senha) return falha('Usuário ou senha errados.', 401)

  const db = admin()
  const { data: t } = await db.from('tentativas_login').select('*').eq('usuario', usuario).maybeSingle()
  if (t?.bloqueado_ate && new Date(t.bloqueado_ate) > new Date()) {
    const min = Math.ceil((new Date(t.bloqueado_ate).getTime() - Date.now()) / 60000)
    return falha(`Login bloqueado por excesso de tentativas. Tente de novo em ${min} min.`, 429)
  }

  const anon = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { auth: { persistSession: false } })
  const { data, error } = await anon.auth.signInWithPassword({ email: EMAIL_INTERNO(usuario), password: senha })

  if (error || !data.session) {
    const falhas = (t?.falhas ?? 0) + 1
    const bloqueia = falhas >= MAX_FALHAS
    await db.from('tentativas_login').upsert({
      usuario,
      falhas: bloqueia ? 0 : falhas,
      bloqueado_ate: bloqueia ? new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString() : null,
    })
    return falha(bloqueia ? `Senha errada 5 vezes. Login bloqueado por ${BLOQUEIO_MIN} minutos.` : 'Usuário ou senha errados.', 401)
  }

  if (t) await db.from('tentativas_login').delete().eq('usuario', usuario)
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
})
