/**
 * Chácara Mendes – ponte do app com o Google Drive.
 * Roda na conta Google da chácara. Recebe o PDF da nota e salva em
 * Notas > ANO > "1.Janeiro" ... "12.Dezembro" (cria a pasta se não existir).
 *
 * Configuração (Projeto > Configurações > Propriedades do script):
 *   SEGREDO         texto longo e secreto (o mesmo do segredo DRIVE_SCRIPT_SEGREDO no Supabase)
 *   PASTA_NOTAS_ID  id da pasta "Notas" (FDS > Notas) — a parte final do link da pasta
 * Implantar > Nova implantação > App da Web: Executar como "Eu", Quem pode acessar "Qualquer pessoa".
 */
function doPost(e) {
  try {
    var p = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    if (!p.segredo || p.segredo !== props.getProperty('SEGREDO')) return resposta({ erro: 'não autorizado' });
    if (p.acao === 'salvarNota') return resposta(salvarNota(p, props.getProperty('PASTA_NOTAS_ID')));
    return resposta({ erro: 'ação desconhecida' });
  } catch (err) {
    return resposta({ erro: String(err) });
  }
}

function salvarNota(p, pastaNotasId) {
  var raiz = DriveApp.getFolderById(pastaNotasId);
  var pastaAno = subpasta(raiz, String(p.ano));
  var pastaMes = subpasta(pastaAno, String(p.mes));
  var nome = String(p.nome);
  var existentes = pastaMes.getFilesByName(nome);
  if (existentes.hasNext()) {
    // Já existe um PDF com esse nome (2ª nota do cliente no dia): acrescenta (2), (3)...
    var base = nome.replace(/\.pdf$/i, ''), n = 2;
    while (pastaMes.getFilesByName(base + ' (' + n + ').pdf').hasNext()) n++;
    nome = base + ' (' + n + ').pdf';
  }
  var blob = Utilities.newBlob(Utilities.base64Decode(p.base64), 'application/pdf', nome);
  var arquivo = pastaMes.createFile(blob);
  return { id: arquivo.getId(), url: arquivo.getUrl(), nome: nome };
}

function subpasta(pai, nome) {
  var it = pai.getFoldersByName(nome);
  return it.hasNext() ? it.next() : pai.createFolder(nome);
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
