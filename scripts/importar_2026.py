#!/usr/bin/env python3
"""Gera o SQL de importação de 2026 (clientes, vendas, despesas) a partir das planilhas.

Uso: python3 -I scripts/importar_2026.py PLANILHA_VENDAS PLANILHA_FINANCEIRA SAIDA.sql
Os dados ficam fora do repositório (o SQL é gerado na pasta do projeto, não no Git).
"""
import sys, datetime, openpyxl

vendas_xlsx, fin_xlsx, saida = sys.argv[1:4]
q = lambda v: 'null' if v in (None, '') else "'" + str(v).replace("'", "''") + "'"
n = lambda v: 'null' if v in (None, '') else repr(round(float(v), 2))
d = lambda v: q(v.date().isoformat() if isinstance(v, datetime.datetime) else v)
CANAIS = {'CD Ceaflor Holambra', 'Produção – revendedor que escolhe', 'Produção – produtor que revende'}

out = ['begin;']
wb = openpyxl.load_workbook(vendas_xlsx, data_only=True, read_only=True)

# Clientes (canal padrão vem da planilha; o id do Bling entra depois, ao sincronizar).
nomes = set()
for r in list(wb['Clientes'].iter_rows(values_only=True))[1:]:
    nome = (r[0] or '').strip()
    if not nome or nome.lower() in nomes: continue
    nomes.add(nome.lower())
    canal = r[3] if r[3] in CANAIS else None
    out.append(f"insert into clientes (nome, documento, cidade, canal_padrao) values ({q(nome)}, {q(r[1])}, {q(r[2])}, {q(canal)});")

# Vendas: uma linha por produto na planilha.
# Tabela de preço da aba Cadastros (usada quando a linha não tem preço cobrado).
TAB = {}
cad = list(wb['Cadastros'].iter_rows(values_only=True))
canais = cad[1][10:13]
for r in cad[2:5]:
    for c, v in zip(canais, r[10:13]):
        if r[9] and c: TAB[(r[9], c)] = v
num = lambda v: isinstance(v, (int, float))
tot = 0; nv = 0
for r in list(wb['Vendas'].iter_rows(values_only=True))[1:]:
    data, cliente, canal, produto, qtd, preco, desc = r[0], r[2], r[4], r[6] or '', r[7] or 0, r[10] or 0, r[11] or 0
    if not data or not cliente: continue
    if not num(qtd): qtd = 0
    if not num(desc): desc = 0
    if not num(preco): preco = TAB.get((produto, canal)) or 0
    total = round(float(r[12]), 2) if num(r[12]) else round(float(qtd) * float(preco) - float(desc), 2)
    doc = r[19] if r[19] in ('NF-e', 'NFC-e') else 'Sem nota'
    caixas = vasos = 0; outros = None; pm = pv = None
    if produto.startswith('001'): caixas = int(round(float(qtd) / 10)); pm = preco
    elif produto.startswith('002'): vasos = int(qtd); pv = preco
    elif qtd: outros = f'{qtd} {produto}'.strip()
    else: outros = 'Só o valor (nota)'
    if produto.startswith('001') and caixas * 10 != float(qtd): outros = f'{qtd} mudas'
    tot += total; nv += 1
    out.append(
        "insert into vendas (data, cliente_id, cliente_nome, caixas, vasos, outros, preco_muda, preco_vaso, desconto, total, canal, forma_pagamento, documento, nota_numero, anotacoes, origem) values "
        f"({d(data)}, (select id from clientes where lower(nome) = lower({q(cliente.strip())}) limit 1), {q(cliente.strip())}, {caixas}, {vasos}, {q(outros)}, {n(pm)}, {n(pv)}, {n(desc or 0)}, {total}, {q(canal)}, {q(r[13])}, {q(doc)}, {q(r[20])}, {q(r[22])}, 'Planilha 2026');"
    )

# Despesas (aba Lançamentos).
wb = openpyxl.load_workbook(fin_xlsx, data_only=True, read_only=True)
nd = 0; totd = 0
# Categorias de 2026 que não estão na lista de 2027 entram como inativas (só para o histórico).
cats = {}
for r in list(wb['Lançamentos'].iter_rows(values_only=True))[1:]:
    if r[3]: cats.setdefault(r[3], r[15] if r[15] in ('Fixo', 'Variável') else 'Variável')
for c, fv in cats.items():
    out.append(f"insert into categorias (nome, fixo_variavel, ativa) values ({q(c)}, {q(fv)}, false) on conflict (nome) do nothing;")
for r in list(wb['Lançamentos'].iter_rows(values_only=True))[1:]:
    data, tipo, cat, valor = r[0], r[2], r[3], r[7]
    if not data or not cat or valor in (None, '') or float(valor) <= 0: continue
    ep = r[12] if r[12] in ('Empresa', 'Pessoal', 'A confirmar') else 'A confirmar'
    tn = r[10] if r[10] in ('Sim', 'Não') else 'Não informado'
    fv = r[15] if r[15] in ('Fixo', 'Variável') else None
    nd += 1; totd += float(valor)
    out.append(
        "insert into despesas (data, tipo, categoria, centro_custo, fornecedor, descricao, valor, forma_pagamento, conta, tem_nota, nota_numero, empresa_pessoal, fixo_variavel, origem) values "
        f"({d(data)}, {q(tipo or 'Saída')}, {q(cat)}, {q(r[4])}, {q(r[5])}, {q(r[6])}, {n(valor)}, {q(r[8])}, {q(r[9])}, {q(tn)}, {q(r[11])}, {q(ep)}, {q(fv)}, {q('Planilha 2026: ' + (r[13] or ''))});"
    )
out.append('commit;')
open(saida, 'w').write('\n'.join(out) + '\n')
print(f'clientes {len(nomes)}, vendas {nv} (R$ {tot:,.2f}), despesas {nd} (R$ {totd:,.2f})')
