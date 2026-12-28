-- App Chácara Mendes: estrutura inicial do banco (Supabase / Postgres).
-- Todos os usuários são administradores e veem tudo (decisão do Matheus, 16/12/2026).

-- Usuários: o login é pelo nome (Raul, Dalton, Renil). Por dentro, o Supabase usa um e-mail
-- interno <usuario>@chacaramendes.app, que ninguém precisa saber.
create table perfis (
  id uuid primary key references auth.users on delete cascade,
  usuario text not null unique check (usuario = lower(usuario)),
  nome text not null,
  -- Hoje todos são 'admin' (veem tudo). Mais para frente os acessos serão limitados por pessoa:
  -- 'paginas' guarda quais telas cada um vê, e 'pagina_inicial' onde o login abre (ex.: Raul -> tarefas).
  papel text not null default 'admin',
  paginas text[],
  pagina_inicial text,
  criado_em timestamptz not null default now()
);

-- Bloqueio: 5 senhas erradas = 15 minutos sem entrar.
create table tentativas_login (
  usuario text primary key,
  falhas int not null default 0,
  bloqueado_ate timestamptz
);

create table categorias (
  nome text primary key,
  fixo_variavel text not null check (fixo_variavel in ('Fixo','Variável')),
  ativa boolean not null default true
);

-- Listas simples: forma_pagamento, conta, centro_custo
create table listas (
  lista text not null,
  valor text not null,
  ordem int not null default 0,
  ativa boolean not null default true,
  primary key (lista, valor)
);

create table precos (
  canal text primary key,
  preco_muda numeric(10,2) not null,
  preco_vaso numeric(10,2) not null,
  atualizado_em timestamptz not null default now()
);

create table clientes (
  id bigint generated always as identity primary key,
  nome text not null,
  documento text,
  cidade text,
  canal_padrao text references precos(canal),
  preco_muda numeric(10,2),
  preco_vaso numeric(10,2),
  bling_id bigint unique,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on clientes (lower(nome));

create table vendas (
  id bigint generated always as identity primary key,
  data date not null,
  cliente_id bigint references clientes(id),
  cliente_nome text not null,
  caixas int not null default 0,
  vasos int not null default 0,
  outros text,                      -- ex.: manacá, nas vendas antigas
  preco_muda numeric(10,2),
  preco_vaso numeric(10,2),
  desconto numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  canal text,
  forma_pagamento text,
  vencimento date,
  documento text check (documento in ('NF-e','NFC-e','Sem nota')),
  nota_numero text,
  nota_bling_id bigint,
  pedido_bling_id bigint,
  pdf_drive_id text,
  anotacoes text,
  origem text not null default 'App',
  criado_por uuid references auth.users default auth.uid(),
  criado_em timestamptz not null default now()
);
create index on vendas (data);
create index on vendas (cliente_id, data);

create table despesas (
  id bigint generated always as identity primary key,
  data date not null,
  tipo text not null default 'Saída' check (tipo in ('Saída','Entrada','Investimento')),
  categoria text not null references categorias(nome) on update cascade,
  centro_custo text,
  fornecedor text,
  descricao text,
  valor numeric(12,2) not null check (valor > 0),
  forma_pagamento text,
  conta text,
  tem_nota text not null default 'Não informado' check (tem_nota in ('Sim','Não','Não informado')),
  nota_numero text,
  empresa_pessoal text not null default 'Empresa' check (empresa_pessoal in ('Empresa','Pessoal','A confirmar')),
  fixo_variavel text check (fixo_variavel in ('Fixo','Variável')),
  origem text not null default 'App',
  criado_por uuid references auth.users default auth.uid(),
  criado_em timestamptz not null default now(),
  alterado_em timestamptz
);
create index on despesas (data);

create function marcar_alteracao() returns trigger language plpgsql as $$
begin new.alterado_em := now(); return new; end $$;
create trigger despesas_alteracao before update on despesas for each row execute function marcar_alteracao();

-- Tokens do Bling: só as funções do servidor leem (nenhuma regra de acesso para o app).
create table bling_tokens (
  id int primary key default 1 check (id = 1),
  access_token text not null,
  refresh_token text not null,
  expira_em timestamptz not null,
  atualizado_em timestamptz not null default now()
);

-- Registro de cada pedido de nota (para não emitir em dobro e para achar erros).
create table emissoes (
  id bigint generated always as identity primary key,
  pedido jsonb not null,
  situacao text not null default 'iniciada',  -- iniciada | pedido | nfe | autorizada | concluida | erro
  pedido_bling_id bigint,
  nota_bling_id bigint,
  nota_numero text,
  erro text,
  criado_por uuid references auth.users,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- acesso
alter table perfis enable row level security;
alter table tentativas_login enable row level security;
alter table categorias enable row level security;
alter table listas enable row level security;
alter table precos enable row level security;
alter table clientes enable row level security;
alter table vendas enable row level security;
alter table despesas enable row level security;
alter table bling_tokens enable row level security;
alter table emissoes enable row level security;

create policy "logados leem" on perfis for select to authenticated using (true);
create policy "logados leem" on categorias for select to authenticated using (true);
create policy "logados leem" on listas for select to authenticated using (true);
create policy "logados leem" on precos for select to authenticated using (true);
create policy "logados leem" on clientes for select to authenticated using (true);
create policy "logados leem" on vendas for select to authenticated using (true);
create policy "logados leem" on emissoes for select to authenticated using (true);
create policy "logados usam" on despesas for all to authenticated using (true) with check (true);
-- vendas com nota só entram pela função emitir-nota (chave de serviço).

-- ---------------------------------------------------------------- painel
create view painel_meses with (security_invoker = true) as
with v as (
  select extract(year from data)::int ano, extract(month from data)::int mes,
         sum(total) filter (where documento in ('NF-e','NFC-e')) com_nota,
         sum(total) filter (where documento is distinct from 'NF-e' and documento is distinct from 'NFC-e') sem_nota
  from vendas group by 1, 2
), d as (
  select extract(year from data)::int ano, extract(month from data)::int mes,
         sum(valor) filter (where empresa_pessoal = 'Empresa') empresa,
         sum(valor) filter (where empresa_pessoal <> 'Empresa') pessoal
  from despesas where tipo = 'Saída' group by 1, 2
)
select coalesce(v.ano, d.ano) ano, coalesce(v.mes, d.mes) mes,
       coalesce(v.com_nota, 0) vendas_com_nota, coalesce(v.sem_nota, 0) vendas_sem_nota,
       coalesce(d.empresa, 0) despesas_empresa, coalesce(d.pessoal, 0) despesas_pessoal
from v full join d on v.ano = d.ano and v.mes = d.mes;

create view painel_categorias with (security_invoker = true) as
select extract(year from data)::int ano, extract(month from data)::int mes, categoria,
       case when empresa_pessoal = 'Empresa' then 'Empresa' else 'Pessoal' end empresa_pessoal,
       sum(valor) valor
from despesas where tipo = 'Saída' group by 1, 2, 3, 4;

create view painel_clientes with (security_invoker = true) as
select extract(year from data)::int ano, cliente_nome cliente, sum(total) total
from vendas where total > 0 group by 1, 2;

-- ---------------------------------------------------------------- dados iniciais
insert into precos (canal, preco_muda, preco_vaso) values
  ('CD Ceaflor Holambra', 7.50, 25.00),
  ('Produção – revendedor que escolhe', 7.00, 25.00),
  ('Produção – produtor que revende', 6.00, 21.00);

insert into categorias (nome, fixo_variavel) values
  ('Alimentação', 'Variável'),
  ('Animais (ração e cuidados)', 'Variável'),
  ('Aporte / empréstimo', 'Variável'),
  ('Arrendamento', 'Fixo'),
  ('Benefícios de funcionários', 'Variável'),
  ('Box Ceaflor', 'Fixo'),
  ('Casa (contas, gás e serviços)', 'Variável'),
  ('Combustível', 'Variável'),
  ('Comissões', 'Variável'),
  ('Contabilidade e sistemas', 'Fixo'),
  ('Despesas pessoais dos sócios', 'Variável'),
  ('Encargos e impostos', 'Fixo'),
  ('Energia e água', 'Fixo'),
  ('Financiamento / custeio', 'Fixo'),
  ('Financiamento trator', 'Fixo'),
  ('Folha de pagamento', 'Fixo'),
  ('Insumos e materiais de produção', 'Variável'),
  ('Lazer, educação e compras (pessoal)', 'Variável'),
  ('Manutenção de veículos e máquinas', 'Variável'),
  ('Mercado e alimentação (pessoal)', 'Variável'),
  ('Mão de obra terceirizada', 'Variável'),
  ('Obras, instalações e materiais', 'Variável'),
  ('Outras despesas pessoais', 'Variável'),
  ('Outras receitas', 'Variável'),
  ('Outros (classificar)', 'Variável'),
  ('Pedágio e estacionamento', 'Variável'),
  ('Porta-enxerto (cavalo) e limpeza', 'Variável'),
  ('Saúde e farmácia (pessoal)', 'Variável'),
  ('Seguros, IPVA e taxas', 'Fixo'),
  ('Sítio Primavera (obras e manutenção)', 'Variável'),
  ('Transporte e viagens (pessoal)', 'Variável');

insert into listas (lista, valor, ordem) values
  ('forma_pagamento', 'Dinheiro', 0),
  ('forma_pagamento', 'Pix', 1),
  ('forma_pagamento', 'Cartão de débito', 2),
  ('forma_pagamento', 'Cartão de crédito', 3),
  ('forma_pagamento', 'Boleto', 4),
  ('forma_pagamento', 'Transferência', 5),
  ('forma_pagamento', 'Cheque', 6),
  ('conta', 'Caixa (dinheiro)', 0),
  ('conta', 'Banco 1', 1),
  ('conta', 'Banco 2', 2),
  ('conta', 'Banco 3', 3),
  ('centro_custo', 'Strada Prata', 0),
  ('centro_custo', 'Strada Marrom', 1),
  ('centro_custo', 'Strada Cinza', 2),
  ('centro_custo', 'Fiorino', 3),
  ('centro_custo', 'Ecosport', 4),
  ('centro_custo', 'Gol', 5),
  ('centro_custo', 'Caminhão', 6),
  ('centro_custo', 'Trator', 7),
  ('centro_custo', 'Pulverizador', 8),
  ('centro_custo', 'Roçadeira', 9),
  ('centro_custo', 'Walmet', 10),
  ('centro_custo', 'Fazenda Sta Olímpia', 11);
