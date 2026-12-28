# App Chácara Mendes

Aplicativo interno da Chácara Mendes (uso próprio, não comercial). Versão 1:

- **Login** por nome de usuário (Raul, Dalton, Renil). Logins e senhas são criados e trocados só pelo Matheus, pedindo ao Claude; o app não tem tela de troca de senha. Depois de 5 senhas erradas o login fica bloqueado por 15 minutos.
- **Notas**: cliente, caixas e vasos (+ caixinha "Adicionar informações": desconto, anotações, canal, preço, forma de pagamento, vencimento, e-mail ao cliente). Confirmação "É isso mesmo?", em vermelho com o motivo quando: mais de 100 caixas, mais de 100 vasos, desconto acima de 15%, primeira nota do cliente ou cliente que já tem nota hoje. Emite a NF-e no Bling, salva o PDF como `CLIENTE DD-MM` na pasta do mês no Drive (Notas > ano > `1.Janeiro`…`12.Dezembro`) e registra a venda.
- **Despesas**: os mesmos campos da planilha de gastos (aba Lançamentos).
- **Painel**: vendas e despesas por mês, categorias, maiores clientes, filtro Empresa / Pessoal.
- Instalável no celular e no computador; sem internet mostra a última versão aberta (lançar exige internet).

Plano completo: https://claude.ai/artifact/G7nSMVkBEwL2c24XgQaFTy

## Como está montado (tudo em planos gratuitos)

| Parte | Onde | Pasta |
| --- | --- | --- |
| Site (React + Vite, PWA) | Vercel ou Netlify | `src/` |
| Banco, logins e funções do servidor | Supabase | `supabase/` |
| Ligação com o Bling (API v3, OAuth) | função `emitir-nota` | `supabase/functions/` |
| PDF no Google Drive | Apps Script na conta Google da chácara | `apps-script/Codigo.gs` |
| Importação de 2026 | script Python, gera SQL fora do Git | `scripts/importar_2026.py` |

Sem as variáveis do Supabase o site abre em **modo demonstração** (dados de exemplo, senha `demo`).

## Rodar no computador

```bash
npm install
npm run dev          # modo demonstração
npm run testar       # regras da tela de notas
npm run build        # versão para publicar
```

## Colocar no ar (uma vez)

1. **Supabase**: criar o projeto (região São Paulo). Rodar `supabase/migrations/*.sql` no SQL Editor (ou `supabase db push`).
2. **Funções**: `supabase functions deploy entrar emitir-nota bling-autorizar sincronizar-clientes`.
   Segredos (`supabase secrets set ...`, nunca no Git):
   - `BLING_CLIENT_ID`, `BLING_CLIENT_SECRET` – do aplicativo criado no Bling (Central de Extensões > Área do integrador). URL de retorno: `https://<projeto>.supabase.co/functions/v1/bling-autorizar`.
   - `BLING_ESTADO` – texto secreto qualquer. Para ligar o Bling, abrir `https://<projeto>.supabase.co/functions/v1/bling-autorizar?iniciar=<BLING_ESTADO>` e aceitar.
   - `DRIVE_SCRIPT_URL`, `DRIVE_SCRIPT_SEGREDO` – do Apps Script (instruções no topo de `apps-script/Codigo.gs`).
3. **Usuários**: criar no Supabase (Authentication > Add user) com e-mail interno `<usuario>@chacaramendes.app`, senha, e metadado `{"usuario":"raul","nome":"Raul"}`; depois uma linha em `perfis`.
4. **Clientes**: importar 2026 (`scripts/importar_2026.py`) e chamar a função `sincronizar-clientes` para ligar cada cliente ao contato do Bling.
5. **Site**: na Vercel/Netlify, importar este repositório, build `npm run build`, pasta `dist`, variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_CHAVE_PUBLICA` (chave pública/anon).

## Regras que valem

- Caixa = 10 mudas do código 001; a nota é por unidade. Vaso = código 002 (pote 20).
- Preços por canal ficam na tabela `precos`; um cliente pode ter preço próprio (`clientes.preco_muda/preco_vaso`).
- As regras da tela de notas estão em `src/lib/regras.ts` e há uma cópia em `supabase/functions/_shared/regras.ts` (o teste confere que as duas são iguais).
- A planilha do Drive passa a ser só cópia; os lançamentos de 2027 são feitos pelo app.
