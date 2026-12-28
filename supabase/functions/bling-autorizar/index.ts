// Liga o app à conta Bling (OAuth). Abrir uma vez: GET ?iniciar=1 -> tela do Bling -> volta aqui com ?code=.
import { BLING_AUTORIZAR_URL, trocarToken } from '../_shared/bling.ts'
import { admin, env } from '../_shared/comum.ts'

const pagina = (msg: string) =>
  new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:18px system-ui;padding:24px;background:#0b1324;color:#eaf1fb"><h1>Bling</h1><p>${msg}</p></body>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const estado = env('BLING_ESTADO') // texto secreto, evita que outra pessoa use este endereço
  if (url.searchParams.get('iniciar') === estado) {
    const ir = new URL(BLING_AUTORIZAR_URL)
    ir.searchParams.set('response_type', 'code')
    ir.searchParams.set('client_id', env('BLING_CLIENT_ID'))
    ir.searchParams.set('state', estado)
    return Response.redirect(ir.toString(), 302)
  }
  const code = url.searchParams.get('code')
  if (!code || url.searchParams.get('state') !== estado) return pagina('Endereço inválido.')
  try {
    await trocarToken(admin(), { grant_type: 'authorization_code', code })
    return pagina('Pronto! O app está ligado ao Bling. Pode fechar esta página.')
  } catch (x) {
    return pagina('Não deu certo: ' + (x instanceof Error ? x.message : String(x)))
  }
})
