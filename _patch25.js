const fs = require('fs');
const rep = (p, pairs) => {
  const bruto = fs.readFileSync(p, 'utf8');
  const crlf = bruto.includes('\r\n');
  let s = crlf ? bruto.replace(/\r\n/g, '\n') : bruto;
  for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error(p + ' missing: ' + a.slice(0, 80)); s = s.replace(a, () => b); }
  fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s);
};

/* ---------- refresh.js: limitar a campanha de cada evento também pela data final ---------- */
rep('refresh.js', [
  ['async function fetchCampaigns(filtro = CAMP_FILTER, desde = SINCE) {',
   'async function fetchCampaigns(filtro = CAMP_FILTER, desde = SINCE, ate = null) {'],

  [`  const campaigns = allCampaigns.filter(c => filtro.test(c.name) && (!c.start || c.start >= desde));`,
   `  // \`ate\` fecha a janela de criação: edições seguidas do mesmo lançamento costumam repetir a
  // sigla no nome (WORKSHOP → WORKSHOP-2), e é a data de início que separa uma da outra
  const campaigns = allCampaigns.filter(c => filtro.test(c.name)
    && (!c.start || c.start >= desde)
    && (!ate || !c.start || c.start <= ate));`],

  [`  for (const ev of EVENTOS) {
    const r = await fetchCampaigns(new RegExp(ev.filtroCampanha, 'i'), ev.campanhaDesde || ev.desde || SINCE);
    for (const c of r.campaigns) campaigns.push({ ...c, evento: ev.id });
    if (!since || r.since < since) since = r.since;
  }`,
`  const jaUsada = new Set(); // uma campanha pertence ao primeiro evento que a reivindica
  for (const ev of EVENTOS) {
    const r = await fetchCampaigns(new RegExp(ev.filtroCampanha, 'i'), ev.campanhaDesde || ev.desde || SINCE, ev.campanhaAte || null);
    for (const c of r.campaigns) {
      if (jaUsada.has(c.id)) continue;
      jaUsada.add(c.id);
      campaigns.push({ ...c, evento: ev.id });
    }
    if (!since || r.since < since) since = r.since;
  }`],
]);

/* ---------- config: Workshop 3 ---------- */
const cfgP = 'clientes/paulo-cobra/config.json';
const cfg = JSON.parse(fs.readFileSync(cfgP, 'utf8'));
const ws2 = cfg.eventos.find(e => e.id === 'ws2');
if (!ws2) throw new Error('ws2 não encontrado no config');
ws2.campanhaAte = '2026-11-27'; // o que subiu a partir de 28/11 é a edição seguinte
if (!cfg.eventos.some(e => e.id === 'ws3')) {
  cfg.eventos.push({
    id: 'ws3',
    nome: 'Workshop 3',
    filtroCampanha: 'WORKSHOP|WORKSOP', // a campanha nova é [VENDAS][WORKSHOP-2]…; a data é que separa das anteriores
    campanhaDesde: '2026-11-28',
    desde: '2026-11-28',
    ate: '2026-12-05',
  });
}
cfg.eventoPadrao = 'ws3';
fs.writeFileSync(cfgP, JSON.stringify(cfg, null, 2) + '\n');

console.log('ok');
