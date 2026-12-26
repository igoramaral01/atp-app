// Leitura de prints de corrida (Strava, ASICS Runkeeper, Garmin, Nike...) com o Claude.
// Variável na Vercel: GEMINI_API_KEY (Google AI Studio, tem cota gratuita) ou ANTHROPIC_API_KEY.
// Sem nenhuma, responde 503 e o app usa o leitor do próprio celular.
const Anthropic = require('@anthropic-ai/sdk');

const N = t => ({ type: [t, 'null'] });
const ATIV = {
  type: 'object', additionalProperties: false,
  required: ['app', 'tipo', 'km', 'tempo_seg', 'pace_seg_km', 'fc_media', 'kcal', 'elevacao_m', 'data', 'tiros'],
  properties: {
    app: { type: 'string' }, tipo: { type: 'string', enum: ['corrida', 'caminhada', 'bike', 'academia', 'outro'] },
    km: N('number'), tempo_seg: N('integer'), pace_seg_km: N('integer'),
    fc_media: N('integer'), kcal: N('integer'), elevacao_m: N('integer'),
    data: N('string'),
    tiros: {
      anyOf: [{ type: 'null' }, {
        type: 'object', additionalProperties: false, required: ['n', 'km', 'paces_seg_km'],
        properties: { n: { type: 'integer' }, km: { type: 'number' }, paces_seg_km: { type: 'array', items: { type: 'integer' } } }
      }]
    }
  }
};
const SCHEMA = { type: 'object', additionalProperties: false, required: ['atividades'], properties: { atividades: { type: 'array', items: ATIV } } };
const PROMPT = () => `Estes são prints de atividades físicas (apps como Strava, ASICS Runkeeper, Garmin, Nike Run Club, Apple Fitness, Samsung Health, esteira), em português ou inglês.
Vários prints podem ser da MESMA atividade (telas diferentes, ou pedaços de uma tela longa): junte tudo em um item só. Se forem atividades DIFERENTES (outra data, outro horário ou outros totais), devolva um item para cada uma, sem pular nenhuma. Se nenhuma imagem for de atividade física, devolva a lista vazia.
Em cada item, extraia os números da ATIVIDADE INTEIRA, nunca de uma parcial, volta ou tiro:
- tipo: corrida, caminhada, bike, academia ou outro.
- km: distância total em km (converta milhas: ×1.609). Use o número exatamente como aparece (ex.: 5,02 → 5.02).
- tempo_seg: tempo total em segundos (tempo em movimento se houver os dois; "Duration"/"Tempo"/"Moving time"). Ex.: 27:36 → 1656; 1:02:10 → 3730; 27m 36s → 1656; 1h 2m → 3720. Não confunda com o relógio do celular no topo da tela nem com o horário em que o treino começou.
- pace_seg_km: ritmo médio em segundos por km (ex.: 5:30 /km → 330). Se o app mostrar /mi, converta para /km.
- fc_media: frequência cardíaca média (bpm), kcal: calorias, elevacao_m: ganho de elevação em metros.
- data: data da atividade no formato AAAA-MM-DD se aparecer (hoje é ${new Date().toISOString().slice(0, 10)}; "hoje" e "ontem" contam; sem ano escrito, use o mais recente que não fique no futuro).
- tiros: se houver uma tabela de intervalos/tiros/splits com várias repetições da mesma distância curta de trabalho (ex.: 7 × 0,30 km), informe n (quantidade), km (distância de cada tiro) e paces_seg_km (ritmo de cada tiro, em s/km, na ordem). Ignore os trechos de recuperação/descanso. Se não houver, null.
- app: nome do aplicativo, se der para reconhecer ("" se não).
Use null para qualquer valor que não esteja visível. Não invente nem calcule valores que não aparecem, exceto as conversões de unidade pedidas.`;

const JSON_HINT = `\nResponda SOMENTE com um JSON neste formato (sem texto antes ou depois):
{"atividades":[{"app":"","tipo":"corrida","km":null,"tempo_seg":null,"pace_seg_km":null,"fc_media":null,"kcal":null,"elevacao_m":null,"data":null,"tiros":null}]}
onde tiros, quando existir, é {"n":7,"km":0.3,"paces_seg_km":[240,238]}.`;

// O modelo às vezes devolve "5,02 km" ou "27:36" em vez de número: nada disso pode se perder.
const numero = v => { if (typeof v === 'number') return isFinite(v) ? v : null; const m = String(v ?? '').replace(/(\d)\s+(?=\d)/g, '$1').match(/\d+(?:[.,]\d+)*/); if (!m) return null; let t = m[0]; if (/,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if ((t.match(/[.,]/g) || []).length > 1) t = t.replace(/[.,](?=.*[.,])/g, ''); const n = parseFloat(t); return isFinite(n) ? n : null };
const inteiro = v => { if (typeof v === 'string' && /^\s*\d{1,3}([.,]\d{3})+\b/.test(v)) v = v.replace(/[.,]/g, ''); const n = numero(v); return n == null ? null : Math.round(n) };
const segundos = v => {
  if (typeof v === 'number') return isFinite(v) && v > 0 ? Math.round(v) : null;
  const t = String(v ?? '').toLowerCase().trim(); if (!t) return null;
  let m = t.match(/(\d{1,2}):(\d{2}):(\d{2})/); if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  m = t.match(/(\d{1,3})[:'’](\d{2})/); if (m) return +m[1] * 60 + +m[2];
  m = t.match(/^(?:(\d+)\s*h(?:oras?)?)?\s*(?:(\d+)\s*m(?:in\w*)?)?\s*(?:(\d+)\s*s(?:eg\w*)?)?\.?$/); if (m && (m[1] || m[2] || m[3])) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  return /^\d+(\.\d+)?$/.test(t) ? Math.round(+t) : null;
};
function normaliza(d) {
  const L = Array.isArray(d) ? d : Array.isArray(d && d.atividades) ? d.atividades : d && d.e_atividade !== false ? [d] : [];
  const pos = v => v > 0 ? v : null;
  return L.filter(x => x && typeof x === 'object').map(x => ({
    app: String(x.app || '').slice(0, 40), tipo: ['corrida', 'caminhada', 'bike', 'academia', 'outro'].includes(x.tipo) ? x.tipo : 'corrida',
    km: pos(numero(x.km)), tempo_seg: pos(segundos(x.tempo_seg)), pace_seg_km: pos(segundos(x.pace_seg_km)), fc_media: pos(inteiro(x.fc_media)), kcal: pos(inteiro(x.kcal)), elevacao_m: inteiro(x.elevacao_m),
    data: /^\d{4}-\d{2}-\d{2}/.test(x.data || '') ? x.data.slice(0, 10) : null,
    tiros: x.tiros && inteiro(x.tiros.n) >= 2 && numero(x.tiros.km) > 0 ? { n: inteiro(x.tiros.n), km: numero(x.tiros.km), paces_seg_km: (x.tiros.paces_seg_km || []).map(segundos).filter(Boolean) } : null,
    ...(x.duvida === true ? { duvida: true } : {})
  })).filter(x => x.km || x.tempo_seg || x.tiros || x.kcal);
}
const resposta = d => { const atividades = normaliza(d); return { e_atividade: atividades.length > 0, ...(atividades[0] || {}), atividades } }; // campos soltos: versão antiga do app ainda aberta no celular

// Modelos em ordem de preferência: se um está lotado, sem cota ou foi desativado, o próximo assume.
const MODELOS = () => [...new Set([process.env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest'].filter(Boolean))];
const API = 'https://generativelanguage.googleapis.com/v1beta/models';
// se o Google trocar todos os nomes de novo, pergunta quais existem hoje
async function descobre(key) {
  try { const j = await (await fetch(API + '?pageSize=200', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) })).json();
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', '')).filter(n => /flash/.test(n) && !/image|tts|audio|live|embed|robot|computer|omni/.test(n)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })) } catch (e) { return [] }
}
// Prova real: distância × ritmo tem de dar o tempo. Se não fecha ou falta número, outro modelo lê de novo.
const fecha = x => (x.tipo === 'academia' && x.tempo_seg) || !!(x.km && x.tempo_seg && x.pace_seg_km && Math.abs(x.tempo_seg / x.km - x.pace_seg_km) / x.pace_seg_km <= .05);
const pontos = L => L.reduce((t, x) => t + (fecha(x) ? 3 : (x.km ? 1 : 0) + (x.tempo_seg ? 1 : 0)), 0);
const igual = (a, b, k) => a[k] == null || b[k] == null ? a[k] == b[k] : Math.abs(a[k] - b[k]) <= Math.max(a[k], b[k]) * .01;
function compara(A, B) { // duas leituras: fica a melhor; onde discordam sem prova real, o aluno é avisado para conferir
  const [M, O] = pontos(B) > pontos(A) ? [B, A] : [A, B];
  M.forEach((x, i) => { const y = O[i]; if (!fecha(x) && (M.length !== O.length || !y || !igual(x, y, 'km') || !igual(x, y, 'tempo_seg'))) x.duvida = true }); return M }
async function viaGemini(imgs) {
  const key = process.env.GEMINI_API_KEY, fim = Date.now() + 48000;
  const parts = imgs.map(u => { const m = u.match(/^data:(image\/\w+);base64,(.+)$/); return { inline_data: { mime_type: m[1], data: m[2] } } });
  parts.push({ text: PROMPT() + JSON_HINT });
  let erro = null, primeira = null, fila = MODELOS(), procurou = false; const falha = (msg, code) => { erro = new Error(msg); erro.code = code };
  const vezes = {};
  while (fila.length) {
    const model = fila.shift(), n = vezes[model] = (vezes[model] || 0) + 1, resta = fim - Date.now(); if (resta < (primeira ? 25000 : 3000)) break;
    if (n > 1) await new Promise(ok => setTimeout(ok, 800));
    const deNovo = () => { if (n < 2) fila.push(model) }; // vai para o fim da fila
    let r, j;
    try {
      r = await fetch(API + '/' + encodeURIComponent(model) + ':generateContent', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(Math.min(n > 1 ? 20000 : 11000, resta)),
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } })
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { falha('sem resposta do leitor', 502); deNovo(); continue }
    if (r.status >= 500) { falha('leitor ocupado (' + r.status + ')', 502); deNovo(); continue }
    if (!r.ok) { falha(r.status === 429 ? 'limite' : r.status === 404 ? 'modelo ' + model + ' não existe mais' : (j.error && j.error.message) || ('Gemini ' + r.status), r.status === 429 ? 429 : 502);
      if (!fila.length && !procurou && !primeira) { procurou = true; fila = (await descobre(key)).filter(m => !vezes[m]).slice(0, 3) } continue }
    const txt = ((j.candidates || [])[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    const m = txt.match(/[[{][\s\S]*[\]}]/);
    let L; try { L = normaliza(JSON.parse(m[0])) } catch (e) { falha('resposta sem JSON', 422); deNovo(); continue }
    console.log('print lido por', model, L.length, 'atividade(s)', L.every(fecha) ? 'conta fecha' : 'sem prova');
    if (primeira) return compara(primeira, L);
    if (L.length && L.every(fecha)) return L; primeira = L;
  }
  if (primeira) return primeira;
  throw erro || new Error('sem resposta do leitor');
}
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'GET') { // diagnóstico: abra /api/print no navegador
    const out = { gemini_configurado: !!process.env.GEMINI_API_KEY, claude_configurado: !!process.env.ANTHROPIC_API_KEY };
    if (process.env.GEMINI_API_KEY) {
      const M = await Promise.all(MODELOS().map(async model => {
        try { const r = await fetch(API + '/' + encodeURIComponent(model) + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ contents: [{ parts: [{ text: 'Responda só: ok' }] }] }) });
          const j = await r.json().catch(() => ({})); return [model, r.ok ? 'OK' : r.status + ': ' + String((j.error && j.error.message) || '').slice(0, 120)] } catch (e) { return [model, 'sem resposta'] } }));
      out.modelos = Object.fromEntries(M); out.disponiveis = await descobre(process.env.GEMINI_API_KEY);
      const bom = M.find(x => x[1] === 'OK'); out.teste_gemini = bom ? 'OK, funcionando (modelo ' + bom[0] + ')' : 'ERRO: nenhum modelo respondeu agora';
    } else out.teste_gemini = 'Chave GEMINI_API_KEY não encontrada. Confira o nome e faça Redeploy.';
    return res.json(out);
  }
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  if (!process.env.ANTHROPIC_API_KEY && !process.env.GEMINI_API_KEY) return res.status(503).json({ erro: 'Leitura com IA não configurada.' });
  const host = req.headers['x-forwarded-host'] || req.headers.host, orig = req.headers.origin || '';
  if (orig && !orig.endsWith('//' + host)) return res.status(403).json({ erro: 'Origem não permitida' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const imgs = (Array.isArray(b.imgs) ? b.imgs : []).filter(s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(s)).slice(0, 12);
    if (!imgs.length) return res.status(400).json({ erro: 'Nenhuma imagem recebida' });
    if (process.env.GEMINI_API_KEY) {
      try { return res.json({ ok: true, dados: resposta(await viaGemini(imgs)) }) }
      catch (e) { if (process.env.ANTHROPIC_API_KEY) console.warn('Gemini falhou, usando o Claude:', e.message); else if (e.code === 429) return res.status(429).json({ erro: 'Muitas leituras agora. Tente em 1 minuto.' }); return res.status(e.code || 500).json({ erro: 'Não consegui ler: ' + e.message }) }
    }
    const client = new Anthropic();
    const content = imgs.map(u => { const m = u.match(/^data:(image\/\w+);base64,(.+)$/); return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } });
    content.push({ type: 'text', text: PROMPT() });
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5', max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content }]
    });
    if (r.stop_reason === 'refusal') return res.status(422).json({ erro: 'Não consegui ler este print.' });
    const txt = r.content.filter(c => c.type === 'text').map(c => c.text).join('');
    return res.json({ ok: true, dados: resposta(JSON.parse(txt)) });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ erro: 'Muitas leituras agora. Tente em 1 minuto.' });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ erro: 'Serviço de leitura indisponível (' + (e.status || '') + ').' });
    return res.status(500).json({ erro: String(e.message || e) });
  }
};
module.exports.normaliza = normaliza; module.exports.viaGemini = viaGemini;
