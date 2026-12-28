// Lê a foto de um cupom, nota ou recibo e devolve os campos da despesa que conseguiu entender.
// Usa a API do Gemini (Google). Segredos: GEMINI_CHAVE; opcional GEMINI_MODELO (padrão gemini-3.5-flash-lite).
// Plano gratuito escolhido pelo Matheus em 28/12/2026. Falta só o segredo GEMINI_CHAVE no Supabase.
import { CORS, env, falha, json, usuarioDaRequisicao } from '../_shared/comum.ts'

const PROMPT = (categorias: string[]) => `Você lê comprovantes de despesas de uma chácara de mudas de rosas no Brasil
(cupom fiscal, nota, recibo escrito à mão, comprovante de Pix ou de cartão).
Devolva só o que estiver escrito na imagem. Se não der para ler um campo com segurança, deixe-o vazio (null). Não invente.
- data: data da compra, AAAA-MM-DD.
- valor: valor TOTAL pago, número com ponto decimal.
- fornecedor: nome da loja, posto ou pessoa que recebeu.
- descricao: resumo curto do que foi comprado (ex.: "Diesel S10 45 L", "Adubo 50 kg").
- categoria: escolha UMA desta lista, só se tiver certeza: ${categorias.join(' | ')}.
- formaPagamento: uma de Dinheiro | Pix | Cartão de débito | Cartão de crédito | Boleto | Transferência | Cheque, se estiver escrito.
- temNota: "Sim" se for documento fiscal (NF-e, NFC-e, cupom fiscal com chave de acesso), "Não" se for recibo simples.
- notaNumero: número do documento fiscal, se houver.
- observacao: uma frase curta em português sobre o que ficou ilegível ou duvidoso.`

const ESQUEMA = {
  type: 'object',
  properties: {
    data: { type: 'string', nullable: true },
    valor: { type: 'number', nullable: true },
    fornecedor: { type: 'string', nullable: true },
    descricao: { type: 'string', nullable: true },
    categoria: { type: 'string', nullable: true },
    formaPagamento: { type: 'string', nullable: true },
    temNota: { type: 'string', enum: ['Sim', 'Não'], nullable: true },
    notaNumero: { type: 'string', nullable: true },
    observacao: { type: 'string', nullable: true },
  },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (!(await usuarioDaRequisicao(req))) return falha('Entre de novo no app.', 401)
  let b: { base64?: string; tipo?: string; categorias?: string[] }
  try { b = await req.json() } catch { return falha('Foto inválida.') }
  if (!b.base64 || b.base64.length > 8_000_000) return falha('Foto inválida ou grande demais.')

  const modelo = Deno.env.get('GEMINI_MODELO') ?? 'gemini-3.5-flash-lite'
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_CHAVE') },
    body: JSON.stringify({
      contents: [{ parts: [{ text: PROMPT(b.categorias ?? []) }, { inline_data: { mime_type: b.tipo ?? 'image/jpeg', data: b.base64 } }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: ESQUEMA },
    }),
  })
  if (r.status === 429) return falha('Limite de leituras do dia atingido. Preencha à mão ou tente mais tarde.', 429)
  const j = await r.json().catch(() => null)
  const texto = j?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!r.ok || !texto) { console.error(r.status, j); return falha('Não foi possível ler a foto. Preencha à mão.', 502) }

  const c = JSON.parse(texto)
  const campos: Record<string, unknown> = {}
  if (typeof c.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.data)) campos.data = c.data
  if (typeof c.valor === 'number' && c.valor > 0) campos.valor = Math.round(c.valor * 100) / 100
  for (const k of ['fornecedor', 'descricao', 'formaPagamento', 'notaNumero'] as const) if (c[k]) campos[k] = String(c[k]).slice(0, 200)
  if (c.categoria && (b.categorias ?? []).includes(c.categoria)) campos.categoria = c.categoria
  if (c.temNota === 'Sim' || c.temNota === 'Não') campos.temNota = c.temNota
  return json({ campos, observacao: c.observacao ?? undefined })
})
