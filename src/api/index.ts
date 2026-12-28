import type { Api } from './api'
import { criarDemoApi } from './demoApi'
import { criarSupabaseApi } from './supabaseApi'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_CHAVE_PUBLICA as string | undefined

/** Sem as chaves do Supabase o app abre em modo demonstração. */
export const api: Api = url && chave ? criarSupabaseApi(url, chave) : criarDemoApi()
export * from './api'
