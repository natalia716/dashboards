// Importa vendas de um export .xlsx da Hubla para o formato da planilha do webhook.
//
// Serve para o período em que o webhook não entregou (regra apontando para o produto antigo,
// integração fora do ar): o export manual preenche o buraco e o painel volta a bater com a Hubla.
//
//   clientes/<cliente>/entrada/vendas-hubla.xlsx   → export da Hubla (tem dado pessoal, fora do git)
//   clientes/<cliente>/vendas-importadas.json      → só o que o painel usa (sem dado pessoal), versionado
//
// O Actions não tem o .xlsx, por isso o JSON é que vai para o repositório: `refresh.js` junta
// essas vendas às da planilha, sem repetir fatura que já chegou pelo webhook.
const fs = require('fs');
const path = require('path');
const { lerXlsx } = require('./xlsx');

const PAGO = /^(paga|pago|paid)$/i;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// "03/10/2026 12:36:46" → "2026-10-03T12:36:46" (a Hubla exporta no fuso de São Paulo)
function dataISO(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const [, d, mes, ano, h = '12', min = '00', seg = '00'] = m;
    return `${ano}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}T${h.padStart(2, '0')}:${min}:${seg}`;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? s : null;
}

const centavos = v => {
  const n = Number(String(v || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  return isFinite(n) ? Math.round(n * 100) : 0;
};

function abaDeVendas(caminho) {
  for (const aba of lerXlsx(caminho)) {
    const l = aba.linhas[0];
    if (l && Object.keys(l).some(k => /status da fatura/i.test(k))) return aba.linhas;
  }
  return [];
}

// Lê o export e devolve as vendas no formato da planilha do webhook (sem nome, e-mail ou telefone).
function importar(dir) {
  const arquivo = path.join(dir, 'entrada', 'vendas-hubla.xlsx');
  if (!fs.existsSync(arquivo)) return null;
  const linhas = abaDeVendas(arquivo);
  if (!linhas.length) return null;

  const colunas = Object.keys(linhas[0]);
  const achar = nome => colunas.find(c => norm(c) === norm(nome)) || null;
  const c = {
    invoice: achar('ID da fatura'), status: achar('Status da fatura'), pago: achar('Data de pagamento'),
    total: achar('Valor total'), produto: achar('ID do produto'), produtoNome: achar('Nome do produto'),
    obId: achar('ID do produto de orderbump'), obNome: achar('Nome do produto de orderbump'),
    src: achar('UTM Origem'), med: achar('UTM Mídia'), camp: achar('UTM Campanha'),
    cont: achar('UTM Conteúdo'), termo: achar('UTM Termo'),
  };
  const g = (r, k) => (k && r[k] != null ? String(r[k]).trim() : '');

  const vendas = [];
  for (const r of linhas) {
    if (!PAGO.test(g(r, c.status))) continue;
    const data = dataISO(g(r, c.pago));
    if (!data) continue;
    const ids = [g(r, c.produto), g(r, c.obId)].filter(Boolean);
    const nomes = [g(r, c.produtoNome), g(r, c.obNome)].filter(Boolean);
    vendas.push({
      invoice_id: g(r, c.invoice),
      status: 'paid',
      sale_date: data,
      total_cents: centavos(g(r, c.total)),
      product_id: g(r, c.produto),
      product_name: g(r, c.produtoNome),
      products_ids: ids.join(' | '),
      products_names: nomes.join(' | '),
      utm_source: g(r, c.src),
      utm_medium: g(r, c.med),
      utm_campaign: g(r, c.camp),
      utm_content: g(r, c.cont),
      utm_term: g(r, c.termo),
    });
  }
  return vendas.filter(v => v.invoice_id);
}

module.exports = { importar };
