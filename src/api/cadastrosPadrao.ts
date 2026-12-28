import type { Cadastros } from '../lib/tipos'

// Listas iguais às da planilha de 2027 (aba Cadastros). No modo real elas vêm do banco.
export const CADASTROS_PADRAO: Cadastros = {
  categorias: [
    ['Alimentação', 'Variável'], ['Animais (ração e cuidados)', 'Variável'], ['Aporte / empréstimo', 'Variável'],
    ['Arrendamento', 'Fixo'], ['Benefícios de funcionários', 'Variável'], ['Box Ceaflor', 'Fixo'],
    ['Casa (contas, gás e serviços)', 'Variável'], ['Combustível', 'Variável'], ['Comissões', 'Variável'],
    ['Contabilidade e sistemas', 'Fixo'], ['Despesas pessoais dos sócios', 'Variável'], ['Encargos e impostos', 'Fixo'],
    ['Energia e água', 'Fixo'], ['Financiamento / custeio', 'Fixo'], ['Financiamento trator', 'Fixo'],
    ['Folha de pagamento', 'Fixo'], ['Insumos e materiais de produção', 'Variável'],
    ['Lazer, educação e compras (pessoal)', 'Variável'], ['Manutenção de veículos e máquinas', 'Variável'],
    ['Mercado e alimentação (pessoal)', 'Variável'], ['Mão de obra terceirizada', 'Variável'],
    ['Obras, instalações e materiais', 'Variável'], ['Outras despesas pessoais', 'Variável'], ['Outras receitas', 'Variável'],
    ['Outros (classificar)', 'Variável'], ['Pedágio e estacionamento', 'Variável'],
    ['Porta-enxerto (cavalo) e limpeza', 'Variável'], ['Saúde e farmácia (pessoal)', 'Variável'],
    ['Seguros, IPVA e taxas', 'Fixo'], ['Sítio Primavera (obras e manutenção)', 'Variável'],
    ['Transporte e viagens (pessoal)', 'Variável'],
  ].map(([nome, fv]) => ({ nome, fixoVariavel: fv as 'Fixo' | 'Variável' })),
  formasPagamento: ['Dinheiro', 'Pix', 'Cartão de débito', 'Cartão de crédito', 'Boleto', 'Transferência', 'Cheque'],
  contas: ['Caixa (dinheiro)', 'Banco 1', 'Banco 2', 'Banco 3'],
  centrosCusto: ['Strada Prata', 'Strada Marrom', 'Strada Cinza', 'Fiorino', 'Ecosport', 'Gol', 'Caminhão', 'Trator', 'Pulverizador', 'Roçadeira', 'Walmet', 'Fazenda Sta Olímpia'],
  precos: [
    { canal: 'CD Ceaflor Holambra', precoMuda: 7.5, precoVaso: 25 },
    { canal: 'Produção – revendedor que escolhe', precoMuda: 7, precoVaso: 25 },
    { canal: 'Produção – produtor que revende', precoMuda: 6, precoVaso: 21 },
  ],
}

/** Categorias que normalmente são gasto pessoal (sugere "Pessoal" ao escolher). */
export const CATEGORIAS_PESSOAIS = new Set([
  'Animais (ração e cuidados)', 'Casa (contas, gás e serviços)', 'Despesas pessoais dos sócios',
  'Lazer, educação e compras (pessoal)', 'Mercado e alimentação (pessoal)', 'Outras despesas pessoais',
  'Saúde e farmácia (pessoal)', 'Sítio Primavera (obras e manutenção)', 'Transporte e viagens (pessoal)',
])
