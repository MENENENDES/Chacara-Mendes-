"""Monta public/painel.html: o mesmo painel de hoje (Despesas, Vendas e Balanço), com NÚMEROS DE EXEMPLO.
Dados reais só entram depois da aprovação do Matheus (28/12/2026).
Uso: python3 -I scripts/painel_exemplo.py /mnt/project-files/painel/template_offline.html public/painel.html"""
import sys, json, random
random.seed(2027)
tpl, saida = sys.argv[1], sys.argv[2]
CATS = [('Folha de pagamento', 'Fixo', 'Empresa', 30000), ('Insumos e materiais de produção', 'Variável', 'Empresa', 12000),
        ('Combustível', 'Variável', 'Empresa', 5000), ('Encargos e impostos', 'Fixo', 'Empresa', 6000),
        ('Manutenção de veículos e máquinas', 'Variável', 'Empresa', 3500), ('Energia e água', 'Fixo', 'Empresa', 1800),
        ('Arrendamento', 'Fixo', 'Empresa', 2500), ('Porta-enxerto (cavalo) e limpeza', 'Variável', 'Empresa', 4000),
        ('Box Ceaflor', 'Fixo', 'Empresa', 900), ('Contabilidade e sistemas', 'Fixo', 'Empresa', 700),
        ('Mercado e alimentação (pessoal)', 'Variável', 'Pessoal', 2500), ('Saúde e farmácia (pessoal)', 'Variável', 'Pessoal', 600),
        ('Transporte e viagens (pessoal)', 'Variável', 'Pessoal', 900)]
FORN = ['Fornecedor A', 'Fornecedor B', 'Posto Exemplo', 'Loja Exemplo', 'Mercado Exemplo', 'Oficina Exemplo']
gastos, n = [], 0
for m in range(1, 13):
    for cat, fx, ep, base in CATS:
        partes = random.randint(1, 4)
        for _ in range(partes):
            n += 1
            d = random.randint(1, 28)
            gastos.append(dict(id=n, data=f'2026-{m:02d}-{d:02d}', mes=f'2026-{m:02d}', tipo='Saída', categoria=cat, centro='',
                               fornecedor=random.choice(FORN), descricao='Lançamento de exemplo',
                               valor=round(base / partes * random.uniform(0.6, 1.4), 2), nota='Não informado', ep=ep, fixo=fx,
                               origem='Exemplo'))
CANAIS = ['CD Ceaflor Holambra', 'Produção – revendedor que escolhe', 'Produção – produtor que revende']
PRECO = {CANAIS[0]: (7.5, 25), CANAIS[1]: (7, 25), CANAIS[2]: (6, 21)}
CLIENTES = [(f'Cliente exemplo {i}', CANAIS[i % 3]) for i in range(1, 16)]
vagg, vcli, vmes = {}, {}, {}
for m in range(1, 13):
    mes = f'2026-{m:02d}'
    for cli, canal in CLIENTES:
        for prod, idx, faixa in (('001 Muda em saquinho', 0, (100, 1500)), ('002 Roseira em vaso pote 20', 1, (0, 60))):
            q = random.randint(*faixa) // 10 * 10 if idx == 0 else random.randint(*faixa)
            if not q: continue
            v = round(q * PRECO[canal][idx], 2)
            est = 'Recebido' if m < 12 or random.random() < .6 else 'A receber'
            a = vagg.setdefault((mes, canal, prod, est), [0, 0, 0.0]); a[0] += 1; a[1] += q; a[2] += v
            vcli[(mes, cli, canal)] = vcli.get((mes, cli, canal), 0) + v
            vmes[mes] = vmes.get(mes, 0) + v
vendas_agg = [dict(mes=k[0], canal=k[1], produto=k[2], estado=k[3], n=a[0], qtd=a[1], valor=round(a[2], 2)) for k, a in sorted(vagg.items())]
vendas_cli = [dict(mes=k[0], cliente=k[1], canal=k[2], valor=round(v, 2)) for k, v in sorted(vcli.items())]
vendas = [dict(mes=k, vendas=round(v, 2)) for k, v in sorted(vmes.items())]
esc = lambda x: json.dumps(x, ensure_ascii=False).replace('</', '<\\/')
t = open(tpl).read()
t = (t.replace('__GASTOS__', esc(gastos)).replace('__VENDAS__', esc(vendas)).replace('__VAGG__', esc(vendas_agg))
      .replace('__VCLI__', esc(vendas_cli)).replace('__DATA__', 'DADOS DE EXEMPLO (números fictícios)'))
t = t.replace('<body>', '<body><p style="margin:0 auto 12px;max-width:1240px;padding:8px 12px;border-radius:8px;background:#3b2f0b;color:#fde68a;font-size:14px">Números de exemplo. Os dados reais entram depois da sua aprovação.</p>', 1)
import re
t = re.sub(r'<p class="cm-aviso" id="aviso">[^<]*</p>', '', t)  # aviso fala dos dados reais
open(saida, 'w').write(t)
print('ok', saida, len(t), 'vendas', round(sum(vmes.values())), 'gastos', round(sum(g['valor'] for g in gastos)))
