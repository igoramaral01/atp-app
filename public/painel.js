// ---------- PAINEL DO ALUNO ----------
// Resumo visual do treino: semana, músculos no corpo 3D, volume, constância, cargas, ritmo e medidas.
// Só usa o que já está salvo (planilha, feedbacks, treinos registrados e avaliações). Usa os globais do app.
(function () {
  const COR = { corrida: '#e8702a', academia: '#9b6bf0' }, NOME = { corrida: 'Corrida', academia: 'Academia' };
  const EST = { nada: ['Sem treino recente', '#7d7b88'], ok: ['Recuperado', '#3f9d6b'], meio: ['Recuperando', '#e0a92e'], cheio: ['Cansado', '#e23b2e'] };
  const RAMPA = ['#4a3a6e', '#6b4fae', '#8a66e6', '#b195ff'], CALOR = ['#4d1f1f', '#8a2525', '#cc2f2f', '#ff6a57'];
  const DS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'], DIA = 864e5;
  const st = { per: 'mes', ref: null, de: '', ate: '', tudo: false, met: 'n', musc: 'agora', ex: '', foco: null };
  const p2 = n => String(n).padStart(2, '0'), isoL = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()), dt = iso => new Date(iso + 'T12:00:00');
  const seg = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
  const mais = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const nf = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('pt-BR'), nn = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; };
  const dmy = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7), horas = m => m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + 'h' + (Math.round(m % 60) ? p2(Math.round(m % 60)) : '');
  const media = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : null, soma = (L, f) => L.reduce((a, x) => a + (f(x) || 0), 0);
  const perfil = () => { try { return perfOf(CURATH) || {}; } catch (e) { return {}; } };
  window.sexoAluno = () => (CURATH && CURATH.sexo) || perfil().sexo || 'F';

  // ---------- dados ----------
  let DBM = null; // nome do exercício → músculos
  const musculosDe = e => { if (e.m && e.m.length) return e.m; for (const p of pastas) for (const f of p.fichas || []) for (const x of f.ex || []) if (x.n === e.n && x.m) return x.m; return (DBM && DBM.get(e.n)) || []; };
  const kgSets = e => soma(e.sets, x => /:/.test(String(x.a)) ? 0 : (nn(x.a) || 0) * (nn(x.b) || 0)), maxKg = e => Math.max(0, ...e.sets.map(x => nn(x.b) || 0));
  const ehForca = t => /for[cç]a|fortalec|academ|muscul|pot[eê]ncia|circuito|hipertrof/i.test(String(t || ''));
  function dados() {
    const ses = ((CURATH && CURATH.sessions) || []).filter(s => s && s.data).map(s => { const d = new Date(s.data), ex = (s.ex || []).filter(e => e.sets && e.sets.length); return { ...s, t: d, iso: isoL(d), ex, kg: soma(ex, kgSets), series: soma(ex, e => e.sets.length) }; });
    const usadas = new Set(), atv = [], plano = [];
    for (const o of datedRows()) { const r = o.r; if (!r.t && !r.c) continue; if (['descanso', 'off'].includes(typeKey(r.t))) { if (!(r.ext || []).length && !kmN(r.kmd) && !kmN(r.min)) continue; } else plano.push({ iso: o.iso, r }); // treino extra no dia de descanso também conta
      if (r.s !== '✓') continue; const g = runAgg(r), fi = fichaDe(r.c), acad = !g.km && (!!fi || ehForca(r.t)), s = acad ? ses.find(x => x.iso === o.iso && !usadas.has(x) && (!fi || x.ficha === fi.nome)) || ses.find(x => x.iso === o.iso && !usadas.has(x)) : null; if (s) usadas.add(s);
      const bike = soBike(r), w = acad || bike || g.min ? null : marcaEscrita(r), ps = soma((r.ext || []).filter(e => /ride|bike/i.test(e.tipo || '')), e => e.min); atv.push({ iso: o.iso, bike, mod: acad ? 'academia' : 'corrida', nome: (typeKey(r.t) === 'descanso' ? 'Treino extra' : r.t) || (s && 'Ficha ' + s.ficha) || 'Treino', det: String(r.c || '').split('\n')[0], km: bike ? 0 : g.km || (w && w.km) || 0, kp: g.kp, mp: g.mp, cron: !!s && !g.min, min: g.min || (s && s.min) || (w && Math.abs(w.km - (g.km || w.km)) < .3 && w.min) || 0, ped: kmN(r.min) ? 0 : ps || 0, kg: s ? s.kg : 0, series: s ? s.series : 0, rpe: nn(r.r) || (s && nn(s.rpe)) || null, r, s }); }
    for (const s of ses) if (!usadas.has(s) && s.ex.length) atv.push({ iso: s.iso, mod: 'academia', nome: 'Ficha ' + s.ficha, det: '', km: 0, ped: 0, cron: true, min: s.min || 0, kg: s.kg, series: s.series, rpe: nn(s.rpe), s });
    atv.sort((a, b) => b.iso.localeCompare(a.iso)); ses.sort((a, b) => b.t - a.t); plano.sort((a, b) => a.iso.localeCompare(b.iso)); st.ini = [atv.length && atv[atv.length - 1].iso, plano.length && plano[0].iso, isoL(new Date())].filter(Boolean).sort()[0]; const ag = L => { const m = {}; for (const x of L) (m[x.iso] = m[x.iso] || []).push(x); return m; }; return { ses, atv, plano, porA: ag(atv), porP: ag(plano) };
  }
  // recuperação: faixas médias dos estudos, em horas (ver FONTES). Antes de "de" = cansado; até "ate" = recuperando; depois = recuperado.
  // Cortes pela escala de Borg do treinador: até 12 (muito fácil a relativamente fácil) leve; 13 a 16 (ligeiramente cansativo e cansativo) moderada; 17+ forte.
  // Tiro já é forte a partir de 15 (cansativo). Regra prática, não vem dos artigos.
  const NIV = [{ n: 'leve', de: 0, ate: 24, t: 'até 24 h' }, { n: 'moderada', de: 24, ate: 48, t: '24 a 48 h' }, { n: 'forte', de: 48, ate: 72, t: '48 a 72 h' }];
  const FONTES = [['Corrida: Stanley e colegas, 2013', 'https://link.springer.com/article/10.1007/s40279-013-0083-4'], ['Força: Morán-Navarro e colegas, 2017', 'https://pubmed.ncbi.nlm.nih.gov/28965198/'], ['Força: revisão de 24 estudos, 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11057610/']];
  const nivBorg = v => v < 12.5 ? 0 : v < 16.5 ? 1 : 2, borgDe = a => { const v = a.rpe || (a.r && mid(a.r.p)); return v >= 6 && v <= 20 ? v : null; };
  const ehCorrida = a => { const x = a.r ? (a.r.t || '') + ' ' + (a.r.c || '') : ''; return a.mod === 'corrida' && !a.bike && (!!a.km || /corrid|corrend|rodagem|trote|tiro|fart|tempo run|\d\s*(km|quil)/i.test(x)); };
  function nivCorrida(a) { // tipo do treino + esforço que o aluno marcou (sem ele, o previsto)
    const x = (a.r.t || '') + ' ' + (a.r.c || ''), b = borgDe(a); if (/caminhad/i.test(x) && !/corrid|rodagem|trote|tiro/i.test(x)) return b ? Math.min(1, nivBorg(b)) : 0;
    const tiro = /\btiros?\b|interval|hiit|sprint|\d\s*x\s*\d|simulad|\bprova\b|competi/i.test(x) || /^\s*velocidade/i.test(a.r.t || ''), rit = /fart|ritmad|tempo run|progressiv|res\w*\.?\s*(de\s*)?vel|limiar|long[aã]o|intercalad|ladeira|subida/i.test(x);
    if (!b) return tiro ? 2 : rit ? 1 : 0; return tiro ? (b > 14.5 ? 2 : 1) : rit ? Math.max(1, nivBorg(b)) : nivBorg(b);
  }
  const SUP = ['peitoral', 'dorsais', 'costas (meio)', 'ombros', 'bíceps', 'tríceps'], INF = ['quadríceps', 'posteriores de coxa', 'glúteos', 'panturrilhas'];
  function gruposEscritos(r) { // academia marcada como feita sem registrar as séries: usa a ficha ou o que está escrito
    const f = fichaDe(r.c); if (f) { const m = new Map(); for (const e of f.ex || []) musculosDe(e).forEach((k, i) => m.set(k, m.get(k) || !i)); return [...m]; }
    const x = [r.t, r.c, r.o].join(' '); if (!/acad|for[cç]a|muscul|fortalec/i.test(x)) return []; const full = /full[\s-]*body|corpo (todo|inteiro)/i.test(x);
    return [...(full || /superiores/i.test(x) ? SUP : []), ...(full || /inferiores/i.test(x) ? INF : [])].map(k => [k, true]);
  }
  function musculos(D) {
    const M = {}, g = k => M[k] || (M[k] = { s7: 0, sp: 0, ult: null, ex: {}, de: 0, ate: 0, por: null }), ag = Date.now(), fx = faixa(), fa = isoL(fx.a), fb = isoL(fx.b);
    const pesa = (k, t, niv, tipo) => { const q = g(k), N = NIV[niv], d = +t + N.de * 36e5, a = +t + N.ate * 36e5; if (!q.ult || t > q.ult) q.ult = t; q.de = Math.max(q.de, d); if (a > q.ate) { q.ate = a; q.por = { tipo, niv, t }; } };
    for (const s of D.ses) { const h = (ag - s.t) / 36e5, np = s.iso >= fa && s.iso <= fb; if (h < 0) continue; const b = nn(s.rpe) || (D.atv.find(a => a.s === s) || {}).rpe, nv = b ? nivBorg(b) : 1;
      for (const e of s.ex) musculosDe(e).forEach((k, i) => { const q = g(k), n = e.sets.length * (i ? .5 : 1); pesa(k, s.t, Math.max(0, i ? nv - 1 : nv), 'Força'); if (np) q.sp += n; if (h <= 168) q.s7 += n; if (np || h <= 336) q.ex[e.n] = (q.ex[e.n] || 0) + e.sets.length; }); } // músculo que só ajuda: um nível abaixo
    for (const a of D.atv) { if (!a.r) continue; const t = dt(a.iso), h = (ag - t) / 36e5; if (h < -12 || h > 168) continue;
      if (ehCorrida(a)) { const nv = nivCorrida(a); for (const k of ['panturrilhas', 'quadríceps', 'posteriores de coxa', 'glúteos']) pesa(k, t, nv, /caminhad/i.test(a.r.c || '') && !/corrid|rodagem|trote|tiro/i.test(a.r.c || '') ? 'Caminhada' : 'Corrida'); }
      if (!a.s || !a.s.ex.length) { const b = borgDe(a), nv = b ? nivBorg(b) : 1; for (const [k, pri] of gruposEscritos(a.r)) pesa(k, t, Math.max(0, pri ? nv : nv - 1), 'Força'); } }
    for (const k in M) { const q = M[k], d = q.ult ? (ag - q.ult) / DIA : 99; q.est = d > 7 ? 'nada' : ag < q.de ? 'cheio' : ag < q.ate ? 'meio' : 'ok'; }
    return M;
  }

  // ---------- período escolhido ----------
  const MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'], DSL = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
  const ano2 = d => MES[d.getMonth()] + ' de ' + d.getFullYear(), dmya = d => dmy(isoL(d)) + '/' + d.getFullYear();
  function faixa(n = 0) { // n períodos antes (0 = o escolhido)
    const r = st.ref || new Date(), Y = r.getFullYear(), M = r.getMonth(), D = (y, m, d) => new Date(y, m, d, 12);
    if (st.per === 'dia') { const a = mais(D(Y, M, r.getDate()), -n); return { a, b: a, nome: DSL[(a.getDay() + 6) % 7].replace(/^./, c => c.toUpperCase()) + ', ' + dmya(a) }; }
    if (st.per === 'semana') { const a = mais(seg(r), -7 * n), b = mais(a, 6); return { a, b, nome: dmy(isoL(a)) + ' a ' + dmya(b) }; }
    if (st.per === 'mes') { const a = D(Y, M - n, 1); return { a, b: D(a.getFullYear(), a.getMonth() + 1, 0), nome: ano2(a) }; }
    if (st.per === 'total') { const h = new Date(), a = dt(st.ini || isoL(h)), b = D(h.getFullYear(), h.getMonth(), h.getDate()); return n ? { a: mais(a, -1), b: mais(a, -2), nome: '' } : { a, b, nome: 'Desde ' + dmya(a) }; } // do primeiro treino até hoje; não tem período anterior
    const a = dt(st.de), b = dt(st.ate), k = Math.round((b - a) / DIA) + 1; return { a: mais(a, -k * n), b: mais(b, -k * n), nome: dmya(mais(a, -k * n)) + ' a ' + dmya(mais(b, -k * n)) };
  }
  const em = (L, f = faixa()) => { const a = isoL(f.a), b = isoL(f.b); return L.filter(x => x.iso >= a && x.iso <= b); };
  const PERS = { dia: 'dia', semana: 'semana', mes: 'mês', total: 'total', livre: 'período' };
  function barraPeriodo(D) {
    const f = faixa(), hoje = isoL(new Date()), pri = [D.atv.length ? D.atv[D.atv.length - 1].iso : hoje, D.plano.length ? D.plano[0].iso : hoje].sort()[0], ant = isoL(f.a) > pri, prox = isoL(f.b) < hoje;
    return `<div class="pn-top"><div class="pn-top-l">${seg2('per', st.per, [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['livre', 'Período'], ['total', 'Total']], 'Ver por')}${st.per === 'livre' ? `<div class="pn-de"><label>De <input type="date" data-pnsel="de" value="${st.de}" max="${hoje}"></label><label>até <input type="date" data-pnsel="ate" value="${st.ate}" max="${hoje}"></label></div>` : ''}</div>
      <div class="pn-nav">${st.per === 'total' ? `<b aria-live="polite">${f.nome}</b></div></div>` : `<button type="button" data-pn="anda" data-v="1" ${ant ? '' : 'disabled'} aria-label="${PERS[st.per]} anterior">‹</button><b aria-live="polite">${f.nome}</b><button type="button" data-pn="anda" data-v="-1" ${prox ? '' : 'disabled'} aria-label="Próximo ${PERS[st.per]}">›</button>${prox && st.per !== 'livre' ? '<button type="button" class="hj" data-pn="hoje">Hoje</button>' : ''}</div></div>`}`;
  }

  // ---------- peças ----------
  const card = (cls, tit, sub, corpo, acao = '') => `<section class="card pnl ${cls}"><div class="pnl-h"><div><h3>${tit}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${acao}</div>${corpo}</section>`;
  const seg2 = (nome, val, ops, rot) => `<div class="pnl-seg" role="group" aria-label="${rot}">${ops.map(([k, l]) => `<button type="button" data-pn="${nome}" data-v="${k}" aria-pressed="${String(val) === String(k)}">${l}</button>`).join('')}</div>`;
  const vazio = t => `<div class="pnl-vazio">${t}</div>`;
  const faisca = (L, cor) => { const v = L.map(x => x || 0), mx = Math.max(...v, 1), W = 120, H = 34, x = i => 3 + i * (W - 6) / (v.length - 1), y = q => H - 4 - q / mx * (H - 9), p = v.map((q, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q).toFixed(1)).join(''); return `<svg class="faisca" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${p}L${x(v.length - 1)} ${H}L3 ${H}Z" fill="${cor}" opacity=".12"/><path d="${p}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`; };
  const varia = (a, b, un = '', pct = true) => {
    if (a == null || b == null || !b || ['dia', 'total'].includes(st.per)) return ''; const d = a - b, ref = `${PERS[st.per]} anterior${varia.parc ? ' até este dia' : ''}`; if (Math.abs(d) < .05) return `<i class="vr">igual ao ${ref}</i>`.replace('ao semana', 'à semana');
    const p = Math.round(Math.abs(d) / b * 100), abs = nf(Math.abs(d), 1) + un; return `<i class="vr"><strong>${d > 0 ? '▲' : '▼'} ${pct && p >= 1 && p <= 300 ? p + '%' : abs}</strong> ${pct && p >= 1 && p <= 300 ? `(${d > 0 ? '+' : '−'}${abs}) ` : ''}vs. ${ref}</i>`;
  };
  const teto = v => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); for (const k of [1, 1.5, 2, 3, 4, 5, 6, 8, 10]) if (v <= k * p * 1.0001) return k * p; return v; };

  // gráfico de linha desenhado na largura real do quadro (texto sempre legível)
  function linha(el, pts, op) {
    const W = Math.max(260, el.clientWidth), H = op.alt || 210, L = 46, R = W - 16, T = 18, B = H - 26, vs = pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs), fol = (mx - mn) * .18 || Math.abs(mx) * .05 || 1, lo = op.lo ?? mn - fol, hi = op.hi ?? mx + fol, tks = op.tk || [0, 1, 2, 3].map(i => lo + (hi - lo) * i / 3);
    const t0 = +dt(pts[0].iso), t1 = +dt(pts[pts.length - 1].iso), x = p => t1 === t0 ? (L + R) / 2 : L + (+dt(p.iso) - t0) / (t1 - t0) * (R - L), y = v => op.inv ? T + (v - lo) / (hi - lo) * (B - T) : B - (v - lo) / (hi - lo) * (B - T); let g = '';
    for (const v of tks) { g += `<line x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}" class="gr"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${op.fmt(v)}</text>`; }
    const nt = Math.min(pts.length, W < 420 ? 3 : 6), vis = new Set(); for (let i = 0; i < nt; i++) vis.add(nt === 1 ? 0 : Math.round(i * (pts.length - 1) / (nt - 1))); let ux = -99; [...vis].forEach(i => { const X = x(pts[i]); if (X - ux < 44) return; ux = X; g += `<text x="${X}" y="${H - 6}" text-anchor="${i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${dmy(pts[i].iso)}</text>`; });
    const d = pts.map((p, i) => (i ? 'L' : 'M') + x(p).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(''); if (pts.length > 1) g += `<path d="${d}" fill="none" stroke="${op.cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    pts.forEach((p, i) => { g += `<circle cx="${x(p)}" cy="${y(p.v)}" r="${i === pts.length - 1 ? 5 : pts.length > 24 ? 3 : 4}" fill="${op.cor}" class="pt"/><circle cx="${x(p)}" cy="${y(p.v)}" r="14" fill="transparent" tabindex="0" data-tip="${esc('<b>' + op.fmt(p.v) + (op.un || '') + '</b>' + (op.pre || '') + dmy(p.iso) + (p.tx ? '<br>' + p.tx : ''))}"/>`; });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(op.rot)}">${g}</svg>`;
  }

  // ---------- quadros ----------
  const statusDia = (D, iso) => { const hoje = isoL(new Date()), L = D.porP[iso] || [], at = D.porA[iso] || [], ok = at.length && (!L.length || L.every(x => x.r.s === '✓')), nao = L.some(x => x.r.s === '✗'), c = ok ? 'ok' : at.length ? 'parc' : nao ? 'nao' : L.length ? (iso < hoje ? 'pend' : 'fut') : 'livre', tx = { ok: 'Feito', parc: 'Feito em parte', nao: 'Não fez', pend: 'Sem registro', fut: 'Programado', livre: 'Descanso' }[c];
    return { c, tx, ic: { ok: '✓', nao: '✕', parc: '½', pend: '•', fut: '•', livre: '–' }[c], hoje: iso === hoje, tip: esc('<b>' + tx + '</b>' + DSL[(dt(iso).getDay() + 6) % 7] + ', ' + dmy(iso) + (L.length ? '<br>' + L.map(x => esc(x.r.t || 'Treino')).join(' + ') : at.length ? '<br>' + at.map(x => esc(x.nome)).join(' + ') : '')) }; };
  const taxa = (D, f) => { const P = em(D.plano, f), h = isoL(new Date()), ok = P.filter(x => x.r.s === '✓').length, dev = P.filter(x => x.r.s || x.iso < h).length; return { tot: P.length, ok, dev, pct: dev ? Math.round(ok / dev * 100) : 0, extra: em(D.atv, f).filter(a => !a.r).length }; };
  function qSemana(D) {
    const f = faixa(), T = taxa(D, f), hoje = isoL(new Date()), aberto = em(D.plano, f).filter(x => x.iso >= hoje && !x.r.s).length, falta = T.tot - T.ok - aberto, nMes = (f.b.getFullYear() - f.a.getFullYear()) * 12 + f.b.getMonth() - f.a.getMonth() + 1, bot = (iso, rot, ic, q, cls) => `<li class="${q.c} ${q.hoje ? 'hoje' : ''} ${cls || ''}"><button type="button" data-pn="dia" data-v="${iso}" data-tip="${q.tip}">${rot ? `<small>${rot}</small>` : ''}<span aria-label="${q.tx}">${ic}</span></button></li>`;
    let det = '';
    if (st.per === 'semana') det = `<ul class="pn-dias">${DS.map((n, i) => { const iso = isoL(mais(f.a, i)), q = statusDia(D, iso); return bot(iso, n, q.ic, q); }).join('')}</ul>`;
    else if (st.per === 'mes') { const off = (f.a.getDay() + 6) % 7, n = f.b.getDate(); det = `<div class="pn-mes"><div class="pn-mes-d" aria-hidden="true">${DS.map(d => `<span>${d}</span>`).join('')}</div><ul>${'<li class="fora"></li>'.repeat(off)}${Array.from({ length: n }, (_, i) => { const iso = isoL(mais(f.a, i)), q = statusDia(D, iso); return bot(iso, '', i + 1, q); }).join('')}</ul></div>`; }
    else if (st.per === 'total') det = `<ul class="pn-dias seis">${Array.from({ length: nMes }, (_, i) => { const a = new Date(f.a.getFullYear(), f.a.getMonth() + i, 1, 12), t = taxa(D, { a, b: new Date(a.getFullYear(), a.getMonth() + 1, 0, 12) }); return `<li class="${t.tot ? (t.pct >= 80 ? 'ok' : t.pct >= 40 ? 'parc' : !t.dev ? 'fut' : 'nao') : 'livre'}"><button type="button" data-pn="mes" data-v="${isoL(a)}" data-tip="${esc('<b>' + (t.dev ? t.pct + '% de aderência' : t.tot ? 'Programado' : 'Sem treinos') + '</b>' + ano2(a) + (t.tot ? '<br>' + (t.dev ? 'Fez ' + t.ok + ' de ' + t.dev : t.tot) + ' treinos' : ''))}"><small>${MES[a.getMonth()].slice(0, 3)}${nMes > 12 ? ' ' + String(a.getFullYear()).slice(2) : ''}</small><span>${t.dev ? t.pct + '%' : '–'}</span></button></li>`; }).join('')}</ul>`;
    const sem = new Set(D.atv.map(a => isoL(seg(dt(a.iso))))), s0 = seg(new Date()); let seq = 0, w = sem.has(isoL(s0)) ? s0 : mais(s0, -7); while (sem.has(isoL(w))) { seq++; w = mais(w, -7); }
    const N = 48, tk = Array.from({ length: N }, (_, i) => `<i class="${T.tot && i < Math.round(T.pct / 100 * N) ? 'on' : ''}"></i>`).join(''), nm = { dia: 'Seu dia', semana: 'Sua semana', mes: 'Seu mês', total: 'Desde o começo', livre: 'Seu período' }[st.per];
    return `<section class="card pnl pn-sem ${st.per}"><div class="pn-sem-n"><h3>${nm}</h3>${T.tot ? `<b>${T.ok}<small>/${T.tot}</small></b>` : ''}<span>${T.tot ? [aberto ? aberto + (aberto === 1 ? ' treino pela frente' : ' treinos pela frente') : '', falta ? falta + (falta === 1 ? ' não feito' : ' não feitos') : ''].filter(Boolean).join(' · ') || 'Tudo feito. Boa!' : 'Sem treinos na planilha'}${T.extra ? ' · +' + T.extra + ' extra' : ''}</span></div><div class="pn-sem-m">${T.dev ? `<div class="pn-reg" role="img" aria-label="${T.pct}% de aderência">${tk}</div>` : ''}<div class="pn-reg-l">${T.dev ? `<span><strong>${T.pct}% de aderência</strong> · fez ${T.ok} de ${T.dev} ${T.dev === 1 ? 'treino' : 'treinos'}${aberto ? ' até agora' : ''}</span>` : ''}<span>${seq ? '🔥 ' + seq + (seq === 1 ? ' semana seguida treinando' : ' semanas seguidas treinando') : 'Treine esta semana e comece uma sequência'}</span></div></div>${det}</section>`;
  }
  function qNums(D) {
    const nP = { dia: 14, semana: 8, mes: 8, total: 1, livre: 2 }[st.per], W = Array.from({ length: nP }, (_, i) => em(D.atv, faixa(nP - 1 - i))), u = nP - 1, rp = W.map(L => media(L.filter(a => a.rpe).map(a => a.rpe))), km = W.map(L => soma(L, a => a.km)), kg = W.map(L => soma(L, a => a.kg)), mi = W.map(L => soma(L, a => a.min));
    // período em andamento: compara com o anterior só até o mesmo dia
    const f0 = faixa(), ag = new Date(), parc = !['dia', 'livre', 'total'].includes(st.per) && isoL(f0.b) > isoL(ag) && isoL(f0.a) <= isoL(ag), f1 = faixa(1), Lp = parc ? em(D.atv, { a: f1.a, b: new Date(Math.min(+f1.b, +mais(f1.a, Math.round((new Date(ag.getFullYear(), ag.getMonth(), ag.getDate(), 12) - f0.a) / DIA)))) }) : W[u - 1] || [], A = { rp: media(Lp.filter(a => a.rpe).map(a => a.rpe)), km: soma(Lp, a => a.km), kg: soma(Lp, a => a.kg), mi: soma(Lp, a => a.min), n: Lp.length }; varia.parc = parc;
    const c = (t, v, un, L, cor, vr) => `<section class="card pnl pn-num"><h3>${t}</h3><b>${v}${un ? `<small>${un}</small>` : ''}</b>${vr || '<i class="vr">&nbsp;</i>'}${nP > 2 ? faisca(L, cor) : ''}</section>`, out = [], ton = kg[u] >= 1e4;
    if (rp[u]) out.push(c('Esforço médio', nf(rp[u], 1), 'Borg', rp, '#cfcdd8', varia(rp[u], A.rp, '', false)));
    if (km[u]) out.push(c('Corrida', nf(km[u], 1), 'km', km, COR.corrida, varia(km[u], A.km, ' km')));
    if (kg[u]) out.push(c('Carga levantada', ton ? nf(kg[u] / 1000, 1) : nf(kg[u]), ton ? 't' : 'kg', kg, COR.academia, ton ? varia(kg[u] / 1000, A.kg / 1000, ' t') : varia(kg[u], A.kg, ' kg')));
    if (out.length < 3 && W[u].length) { const n = W.map(L => L.length); out.push(c('Treinos feitos', n[u], '', n, '#cfcdd8', varia(n[u], A.n))); }
    if (!out.length) return ''; // sem dado no período: não mostra quadro vazio
    return `<div class="pn-nums">${out.join('')}</div>`;
  }
  const qCorpo = temNums => `<section class="card pnl pn-corpo ${temNums ? '' : 'cheio'}"><div class="pnl-h"><div><h3>${st.musc === 'agora' ? 'Seus músculos agora' : 'Músculos treinados no período'}</h3><p>${st.musc === 'agora' ? 'Tempo médio de recuperação nos estudos, pelo tipo de treino, esforço e horas de descanso.' : 'Quanto mais claro, mais séries o músculo recebeu.'}</p></div>${seg2('musc', st.musc, [['agora', 'Agora'], ['per', 'No período']], 'Músculos')}</div><div class="pn-corpo-g"><div class="pn-3d carregando" aria-label="Corpo 3D. Arraste para girar e toque num músculo para ver detalhes."></div><div class="pn-info" aria-live="polite"></div></div></section>`;
  function infoMusculo(root, D, M) {
    const el = root.querySelector('.pn-info'); if (!el) return; const k = st.foco, q = k && M[k], tit = s => s.charAt(0).toUpperCase() + s.slice(1);
    const lista = Object.entries(M).filter(([, x]) => x.est !== 'nada').sort((a, b) => b[1].ate - a[1].ate).slice(0, 6);
    if (k) { const e = EST[q ? q.est : 'nada'], ex = q ? Object.entries(q.ex).sort((a, b) => b[1] - a[1]).slice(0, 3) : []; el.innerHTML = `<div class="pn-m"><button type="button" class="x" data-pn="foco" data-v="" aria-label="Fechar">×</button><h4>${tit(k)}</h4><p class="pn-e"><i style="background:${e[1]}"></i>${e[0]}</p><dl><div><dt>Último treino</dt><dd>${q && q.ult ? dmy(isoL(q.ult)) : 'sem registro'}</dd></div>${q && q.por && q.est !== 'nada' ? `<div><dt>O que mais pesou</dt><dd>${q.por.tipo} ${NIV[q.por.niv].n}, ${dmy(isoL(q.por.t))}</dd></div><div><dt>Recuperação média</dt><dd>${NIV[q.por.niv].t}</dd></div>` : ''}${q && q.s7 ? `<div><dt>Séries em 7 dias</dt><dd>${nf(q.s7, 1)}</dd></div>` : ''}${q && q.sp ? `<div><dt>Séries no período</dt><dd>${nf(q.sp, 1)}</dd></div>` : ''}</dl>${ex.length ? `<small>Exercícios: ${ex.map(x => esc(x[0])).join(' · ')}</small>` : ''}</div>`; return; }
    if (st.musc === 'agora') el.innerHTML = `<ul class="pn-leg">${['cheio', 'meio', 'ok', 'nada'].map(e => `<li><i style="background:${EST[e][1]}"></i>${EST[e][0]}</li>`).join('')}</ul>${lista.length ? `<ul class="pn-lm">${lista.map(([n, x]) => `<li><button type="button" data-pn="foco" data-v="${esc(n)}"><i style="background:${EST[x.est][1]}"></i><span>${tit(n)}</span><small>${EST[x.est][0]}</small></button></li>`).join('')}</ul>` : ''}<p class="pn-dica">${lista.length ? 'Toque num músculo do corpo para ver os detalhes.' : 'Faça um treino e os músculos ganham cor aqui.'}</p><details class="pn-fon"><summary>De onde vem essa média?</summary><p>Treino leve: até 24 h. Moderado: 24 a 48 h. Forte, como tiros ou séries até o limite: 48 a 72 h. É uma média, não um exame: sono, alimentação e dor mudam o tempo de cada um.</p><ul>${FONTES.map(x => `<li><a href="${x[1]}" target="_blank" rel="noopener">${x[0]}</a></li>`).join('')}</ul></details>`;
    else { const T = Object.entries(M).filter(([, x]) => x.sp).sort((a, b) => b[1].sp - a[1].sp).slice(0, 6), mx = T.length ? T[0][1].sp : 1; el.innerHTML = `<div class="pn-esc"><span>menos</span>${RAMPA.map(c => `<i style="background:${c}"></i>`).join('')}<span>mais séries</span></div>${T.length ? `<ul class="pn-lm">${T.map(([n, x]) => `<li><button type="button" data-pn="foco" data-v="${esc(n)}"><i style="background:${RAMPA[Math.min(3, Math.floor(x.sp / mx * 3.999))]}"></i><span>${tit(n)}</span><small>${nf(x.sp, 1)} séries</small></button></li>`).join('')}</ul>` : ''}<p class="pn-dica">${T.length ? 'Toque num músculo do corpo para ver os detalhes.' : 'Nenhuma série registrada neste período.'}</p>`; }
  }
  let corpo = null, criando = null;
  async function pintaCorpo(root, D, M) {
    const alvo = () => root.querySelector('.pn-3d'), el = alvo(); if (!el) return; const ped = pintaCorpo.n = (pintaCorpo.n || 0) + 1;
    try {
      if (!corpo || !corpo.vivo) { if (!criando) { const h = document.createElement('div'); h.className = 'corpo-host'; el.appendChild(h); criando = ATPCorpo.criar(h, { modo: 'musculos', giro: .35, aoTocar: g => { st.foco = g; const r = corpo.el.closest('[data-painel]'); if (r) { const X = dados(); infoMusculo(r, X, musculos(X)); } } }).finally(() => { criando = null; }); } corpo = await criando; }
      if (ped !== pintaCorpo.n || !corpo) return; const a = alvo(); if (!a) return; if (corpo.el.parentNode !== a) a.appendChild(corpo.el); a.classList.remove('carregando');
      const av = ((CURATH && CURATH.avals) || []).slice().sort((x, y) => String(x.data).localeCompare(String(y.data))).pop() || {}, pf = perfil(), per = {}; for (const k in av.per || {}) { const v = nn(av.per[k]); if (v) per[k] = v; }
      const chave = JSON.stringify([AID, av.data, per, sexoAluno()]); if (corpo.chave !== chave) { corpo.chave = chave; corpo.corpo({ sexo: sexoAluno(), altura: nn(av.altura) || nn(pf.altura), peso: nn(av.peso) || nn(pf.peso), gordura: nn(av.gordura), per }); }
      const cor = {}, mx = Math.max(1, ...Object.values(M).map(q => q.sp)); for (const g of ATPCorpo.GRUPOS) if (g) { const q = M[g]; cor[g] = st.musc === 'agora' ? EST[q ? q.est : 'nada'][1] : q && q.sp ? RAMPA[Math.min(3, Math.floor(q.sp / mx * 3.999))] : EST.nada[1]; } const cc = JSON.stringify(cor); if (corpo.cores !== cc || corpo.chave2 !== chave) { corpo.cores = cc; corpo.chave2 = chave; corpo.musculos(cor); }
    } catch (e) { console.error(e); const a = alvo(); if (a) { a.classList.remove('carregando'); a.innerHTML = vazio('Não consegui carregar o corpo 3D. Verifique a internet.'); } }
  }
  const METS = [['n', 'Treinos', a => 1, v => nf(v), ''], ['km', 'Km', a => a.km, v => nf(v, 1), ' km'], ['min', 'Tempo', a => a.min, horas, ''], ['kg', 'Carga', a => a.kg, v => v >= 1e4 ? nf(v / 1000, 1) + ' t' : nf(v) + ' kg', '']];
  function qVolume(D) {
    const F = faixa(), dias = Math.round((F.b - F.a) / DIA) + 1, G = [], modo = st.per === 'dia' || dias <= 14 ? 'dia' : dias <= 100 ? 'sem' : 'mes', ms = modo === 'mes';
    if (modo === 'dia') { const ini = st.per === 'dia' ? seg(F.a) : F.a, n = st.per === 'dia' ? 7 : dias; for (let i = 0; i < n; i++) { const d = mais(ini, i); G.push([isoL(d), isoL(d), DS[(d.getDay() + 6) % 7], DSL[(d.getDay() + 6) % 7] + ', ' + dmy(isoL(d))]); } }
    else if (modo === 'sem') for (let a = seg(F.a); a <= F.b; a = mais(a, 7)) { const x = a < F.a ? F.a : a, z = mais(a, 6) > F.b ? F.b : mais(a, 6); G.push([isoL(x), isoL(z), dmy(isoL(x)), 'de ' + dmy(isoL(x)) + ' a ' + dmy(isoL(z))]); }
    else for (let a = new Date(F.a.getFullYear(), F.a.getMonth(), 1, 12); a <= F.b; a = new Date(a.getFullYear(), a.getMonth() + 1, 1, 12)) { const z = new Date(a.getFullYear(), a.getMonth() + 1, 0, 12); G.push([isoL(a < F.a ? F.a : a), isoL(z > F.b ? F.b : z), MES[a.getMonth()].slice(0, 3).toLowerCase(), ano2(a)]); }
    const [, rot, f, fm, un] = METS.find(m => m[0] === st.met), B = G.map(([a, b, l, nome]) => { const L = D.atv.filter(x => x.iso >= a && x.iso <= b), c = soma(L.filter(x => x.mod === 'corrida'), f), g = soma(L.filter(x => x.mod === 'academia'), f); return { a, b, l, nome, c, g, t: c + g }; }), tot = soma(B, b => b.t), mx = teto(Math.max(...B.map(b => b.t), st.met === 'n' ? 4 : 0)), pico = B.reduce((m, b) => b.t > m.t ? b : m, B[0]), dv = st.met === 'n' && mx % 4 ? [0, .5, 1] : [0, .25, .5, .75, 1];
    const temC = B.some(b => b.c), temG = B.some(b => b.g), bar = B.map((b, i) => `<div class="pn-col" tabindex="0" data-tip="${esc('<b>' + fm(b.t) + un + '</b>' + b.nome + (b.c && b.g ? '<br>Corrida ' + fm(b.c) + un + '<br>Academia ' + fm(b.g) + un : ''))}"><div class="pn-pil">${b === pico && b.t ? `<em style="bottom:${b.t / mx * 100}%">${fm(b.t)}</em>` : ''}${b.g ? `<i style="height:${b.g / mx * 100}%;background:${COR.academia}"></i>` : ''}${b.c ? `<i style="height:${b.c / mx * 100}%;background:${COR.corrida}"></i>` : ''}</div><small class="${G.length > 8 && i % 2 !== (G.length - 1) % 2 ? 'alt' : ''}">${b.l}</small></div>`).join('');
    return card('pn-vol', { dia: 'Volume por dia', sem: 'Volume por semana', mes: 'Volume por mês' }[modo], `<strong>${fm(tot)}${un}</strong> ${st.per === 'dia' ? 'na semana deste dia' : 'no período'}${st.met === 'n' ? (tot === 1 ? ' · treino' : ' · treinos') : ''}`, tot ? `<div class="pn-gr"><div class="pn-eixo" aria-hidden="true">${dv.map(q => `<span style="bottom:${q * 100}%">${st.met === 'min' ? horas(mx * q) : st.met === 'kg' && mx >= 1e4 ? nf(mx * q / 1000, 1) + ' t' : nf(mx * q, 1)}</span>`).join('')}</div><div class="pn-cols">${bar}</div></div>${temC && temG ? `<ul class="pn-leg">${['corrida', 'academia'].map(k => `<li><i style="background:${COR[k]}"></i>${NOME[k]}</li>`).join('')}</ul>` : `<ul class="pn-leg"><li><i style="background:${temC ? COR.corrida : COR.academia}"></i>${temC ? NOME.corrida : NOME.academia}</li></ul>`}` : vazio(st.met === 'km' ? 'Nenhum km registrado neste período.' : st.met === 'kg' ? 'Nenhuma carga registrada neste período.' : st.met === 'min' ? 'Nenhum tempo registrado neste período.' : 'Nenhum treino feito neste período.'), seg2('met', st.met, METS.map(m => [m[0], m[1]]), 'Medida'));
  }
  const noPer = (D, L) => em(L);
  function qDias(D) {
    if (st.per === 'dia') return ''; const L = noPer(D, D.atv), c = DS.map((_, i) => L.filter(a => (dt(a.iso).getDay() + 6) % 7 === i).length), mx = Math.max(...c, 1), top = c.indexOf(Math.max(...c)), LG = DSL;
    return card('pn-ds', 'Dias que você mais treina', L.length && c.filter(v => v === mx).length === 1 ? `Seu dia mais forte é <strong>${LG[top]}</strong>` : '', L.length ? `<div class="pn-hb">${DS.map((d, i) => `<div tabindex="0" data-tip="${esc('<b>' + c[i] + (c[i] === 1 ? ' treino' : ' treinos') + '</b>' + LG[i])}"><span>${d}</span><i><u style="width:${c[i] / mx * 100}%" class="${c[i] === mx ? 'top' : ''}"></u></i><b>${c[i]}</b></div>`).join('')}</div>` : vazio('Nenhum treino feito neste período.'));
  }
  function qSeries(D) {
    const M = {}; let n = 0; for (const s of noPer(D, D.ses)) for (const e of s.ex) musculosDe(e).slice(0, 1).forEach(k => { M[k] = (M[k] || 0) + e.sets.length; n += e.sets.length; });
    const L = Object.entries(M).sort((a, b) => b[1] - a[1]), mx = L.length ? L[0][1] : 1; if (!D.ses.length) return '';
    return card('pn-ser', 'Séries por músculo', n ? `<strong>${nf(n)} séries</strong> em ${L.length} grupos` : '', n ? `<div class="pn-hb larg">${L.slice(0, 10).map(([k, v]) => `<div tabindex="0" data-tip="${esc('<b>' + v + ' séries</b>' + k + ' · ' + Math.round(v / n * 100) + '% do total')}"><span>${k.charAt(0).toUpperCase() + k.slice(1)}</span><i><u style="width:${v / mx * 100}%;background:${COR.academia}"></u></i><b>${v}</b></div>`).join('')}</div>` : vazio('Nenhuma série registrada neste período.'));
  }
  function exComCarga(D) { const m = new Map(); for (const s of D.ses.slice().reverse()) for (const e of s.ex) { const v = maxKg(e); if (!v) continue; const L = m.get(e.n) || []; const u = L[L.length - 1]; if (u && u.iso === s.iso) { if (v > u.v) u.v = v; } else L.push({ iso: s.iso, v, tx: e.sets.length + ' séries' }); m.set(e.n, L); } return m; }
  function qCarga(D) {
    const m = exComCarga(D); if (!m.size) return D.ses.length ? card('pn-car', 'Evolução de carga', '', vazio('Quando você registrar o peso das séries, a evolução aparece aqui.')) : ''; const L = [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'pt')); if (!m.has(st.ex)) st.ex = L[0][0]; const P = m.get(st.ex), a = P[0].v, b = P[P.length - 1].v, d = b - a;
    return card('pn-car', 'Evolução de carga', P.length > 1 ? `De <strong>${nf(a, 1)} kg</strong> para <strong>${nf(b, 1)} kg</strong>${d ? ` · ${d > 0 ? '+' : '−'}${nf(Math.abs(d), 1)} kg` : ''}` : `<strong>${nf(b, 1)} kg</strong> no primeiro registro`, `<select class="pn-sel" data-pnsel="ex" aria-label="Exercício">${L.map(([n, q]) => `<option value="${esc(n)}" ${n === st.ex ? 'selected' : ''}>${esc(n)} (${q.length})</option>`).join('')}</select><div class="pn-lin" data-lin="carga"></div>`);
  }
  function qConst(D, larg) {
    const N = larg < 560 ? Math.max(16, Math.floor((larg - 66) / 14)) : 53, fim = new Date(Math.min(Date.now(), Math.max(+faixa().b, +mais(faixa().a, 7 * N - 7)))), s0 = mais(seg(fim), -7 * (N - 1)), hoje = isoL(new Date()), fx = faixa(), fa = isoL(fx.a), fb = isoL(fx.b), por = {}; for (const a of D.atv) (por[a.iso] = por[a.iso] || []).push(a); let cel = '', mes = '', um = -1, ativos = 0;
    for (let w = 0; w < N; w++) { const m = mais(s0, w * 7); if (m.getMonth() !== um) { if (w < N - 2 && (w > 1 || m.getDate() <= 7 || w === 0)) mes += `<span style="grid-column:${w + 1}">${['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][m.getMonth()]}</span>`; um = m.getMonth(); }
      for (let d = 0; d < 7; d++) { const iso = isoL(mais(m, d)); if (iso > hoje) { cel += '<i class="fora"></i>'; continue; } const L = por[iso], dn = iso >= fa && iso <= fb ? 'dn' : ''; if (!L) { cel += `<i class="${dn}"></i>`; continue; } ativos++; const r = Math.max(...L.map(a => a.rpe || 12)), k = r <= 10 ? 0 : r <= 13 ? 1 : r <= 16 ? 2 : 3; cel += `<i class="${dn}" data-pn="dia" data-v="${iso}" style="background:${CALOR[k]}" data-tip="${esc('<b>' + L.map(a => esc(a.nome)).join(' + ') + '</b>' + dmy(iso) + (L.some(a => a.rpe) ? '<br>Esforço ' + r : ''))}"></i>`; } }
    return card('pn-con', 'Constância', `<strong>${ativos} dias ativos</strong> em ${N} semanas · toque num dia para abrir`, `<div class="pn-cal"><div class="pn-cal-d" aria-hidden="true"><span>Seg</span><span></span><span>Qua</span><span></span><span>Sex</span><span></span><span>Dom</span></div><div class="pn-cal-c"><div class="pn-cal-m" style="grid-template-columns:repeat(${N},1fr)" aria-hidden="true">${mes}</div><div class="pn-cal-g" style="grid-template-columns:repeat(${N},1fr)" role="img" aria-label="Mapa de constância: ${ativos} dias com treino">${cel}</div></div></div><div class="pn-esc"><span>esforço leve</span>${CALOR.map(c => `<i style="background:${c}"></i>`).join('')}<span>máximo</span></div>`);
  }
  const ritmos = D => D.atv.filter(a => a.mod === 'corrida' && a.km >= .5 && a.min > 0).map(a => ({ iso: a.iso, v: a.kp && a.mp ? a.mp / a.kp : a.min / a.km, tx: nf(a.km, 1) + ' km' + (a.rpe ? ' · esforço ' + a.rpe : '') })).filter(p => p.v > 2 && p.v < 15).reverse();
  const fr = v => { let m = Math.floor(v), s = Math.round((v - m) * 60); if (s === 60) { m++; s = 0; } return m + ':' + p2(s); };
  function qRitmo(D) { const temRun = D.atv.some(a => a.mod === 'corrida' && a.km); if (!temRun) return ''; const P = noPer(D, ritmos(D)); return card('pn-rit', 'Ritmo da corrida', P.length ? `Média de <strong>${fr(media(P.map(p => p.v)))}/km</strong> · quanto mais alto, mais rápido` : '', P.length ? '<div class="pn-lin" data-lin="ritmo"></div>' : vazio('Envie o print ou o arquivo da corrida com distância e tempo para ver seu ritmo.')); }
  function qMedidas() {
    const A = ((CURATH && CURATH.avals) || []).slice().sort((a, b) => String(a.data).localeCompare(String(b.data))); if (!A.length) return '';
    const it = [['Peso', a => nn(a.peso), ' kg'], ['% Gordura', a => nn(a.gordura), '%'], ['Cintura', a => nn(a.per && a.per.cint), ' cm'], ['Quadril', a => nn(a.per && a.per.quad), ' cm'], ['Tórax', a => nn(a.per && a.per.tx), ' cm'], ['VO₂ máx', a => nn(a.vo2), '']].map(([l, f, u]) => { const P = A.map(f).filter(v => v != null); return P.length ? { l, u, P } : null; }).filter(Boolean).slice(0, 6);
    return card('pn-med', 'Suas medidas', `Última avaliação em ${dmy(A[A.length - 1].data)}/${A[A.length - 1].data.slice(0, 4)}`, `<div class="pn-meds">${it.map(({ l, u, P }) => { const b = P[P.length - 1], d = P.length > 1 ? b - P[0] : null; return `<div><span>${l}</span><b>${nf(b, 1)}<small>${u}</small></b><i class="vr">${d == null ? 'primeira medida' : Math.abs(d) < .05 ? 'igual ao início' : (d > 0 ? '+' : '−') + nf(Math.abs(d), 1) + u + ' desde o início'}</i>${P.length > 1 ? linhaMini(P) : ''}</div>`; }).join('')}</div>`, `<button type="button" class="mini ghost" data-pn="ir" data-v="av">Ver avaliações</button>`);
  }
  const linhaMini = P => { const mn = Math.min(...P), mx = Math.max(...P), W = 120, H = 30, x = i => 4 + i * (W - 8) / (P.length - 1), y = v => mx === mn ? H / 2 : H - 5 - (v - mn) / (mx - mn) * (H - 10); return `<svg class="faisca" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${P.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join('')}" fill="none" stroke="#cfcdd8" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`; };
  function qUltimas(D) {
    const T = em(D.atv), L = st.tudo ? T : T.slice(0, 6); return card('pn-ult', st.per === 'dia' ? 'Treinos do dia' : 'Treinos do período', T.length ? `<strong>${T.length}</strong> ${T.length === 1 ? 'treino feito' : 'treinos feitos'}` : '', L.length ? `<ul class="pn-atv">${L.map(a => { const v = [a.km ? nf(a.km, 1) + ' km' : '', a.min ? horas(a.min) : '', a.km && a.min ? fr(a.min / a.km) + '/km' : '', a.series ? a.series + ' séries' : '', a.kg ? nf(a.kg) + ' kg' : ''].filter(Boolean).slice(0, 3).join(' · '); return `<li><i style="background:${COR[a.mod]}"></i><div><b>${esc(a.nome)}</b><small>${esc([a.det, v].filter(Boolean).join(' · ') || NOME[a.mod])}</small></div><span>${dmy(a.iso)}${a.rpe ? `<small>esforço ${a.rpe}</small>` : ''}</span></li>`; }).join('')}</ul>${T.length > 6 ? `<button type="button" class="pn-mais" data-pn="tudo" data-v="${st.tudo ? '' : '1'}">${st.tudo ? 'Mostrar menos' : 'Ver todos os ' + T.length}</button>` : ''}` : vazio('Nenhum treino feito neste período.'));
  }

  // ---------- corrida: melhores marcas, km por semana e meta ----------
  const DIST = [[1, '1 km'], [3, '3 km'], [5, '5 km'], [10, '10 km'], [21.1, '21 km'], [42.2, '42 km']];
  const soBike = r => { const x = (r.t || '') + ' ' + (r.c || ''); return /\b(bike|bicicleta|spinning|pedal)/i.test(x) && !/corrid|rodagem|trote|tiro|\bcorrer|caminhad/i.test(x); };
  const lerTempo = v => { const m = String(v || '').trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/); return m && +m[3] < 60 ? (+m[1] || 0) * 60 + +m[2] + m[3] / 60 : null; };
  const relogio = min => tempoF(min);
  const ritmoOk = (km, min) => min / km >= 2.3 && min / km <= 15;
  const distDe = km => { const d = DIST.find(([k]) => km >= k * .995 && km <= k * 1.06); return d ? d[0] : null; };
  // Lê o que o treinador escreveu na linha. Só aceita resultado: "5km em 35:44", "RP 37:26" ou o ritmo médio do treino inteiro.
  // Tiros, fartlek, metas e ritmo de um km só ficam de fora.
  function marcaEscrita(r) {
    const c = String(r.c || ''), o = String(r.o || ''), tudo = [r.t, c, o].join(' \n '), T = '(\\d{1,3}:\\d{2}(?::\\d{2})?|\\d{1,3}\\s*min(?:utos)?)(?!\\s*\\/)', K = '(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*(?:km|quil[oô]metros?|kil[oô]metros?)';
    if (/tiro|fart|ritmad|tempo run|interval|vari(ando|a[cç])|\d\s*x\s*\d|bike|bicicl|caminhad|volta|esteira/i.test(tudo)) return null;
    const min = t => /min/i.test(t) ? parseFloat(t) : lerTempo(t), n = v => parseFloat(String(v).replace(',', '.')); let m = o.match(new RegExp(K + '\\s*(?:em|num|no)\\s+(?:um\\s+)?(?:te\\w{1,3}po\\s+(?:de|total de)\\s+)?' + T, 'i')); if (m) return { km: n(m[1]), min: min(m[2]) };
    const ds = [...(c + ' \n ' + o).matchAll(new RegExp(K, 'gi'))].map(x => n(x[1])).filter(x => x >= .9), km = kmN(r.kmd) || (new Set(ds).size === 1 ? ds[0] : null); if (!km) return null;
    m = (c + ' \n ' + o).match(new RegExp('\\b(?:rp|recorde)\\b[^\\d:]{0,25}' + T, 'i')); if (m && !/[uú]ltimo|n[aã]o bat/i.test(o + m[0])) return { km, min: min(m[1]) };
    const ps = [...o.matchAll(/(?:ritmo|pace)[^\d\n]{0,14}(\d{1,2}[:.]\d{2})(?!\s*(?:-|a|\/\s*\d))/gi)]; if (ps.length !== 1 || /[uú]ltimo|alvo|meta|\d\s*°/i.test(o)) return null;
    const p = lerTempo(ps[0][1].replace('.', ':')); return p ? { km, min: p * km, ritmo: ps[0][1].replace('.', ':') } : null;
  }
  function marcas(D) {
    const M = {}, pf = perfil(), usa = (km, min, x) => { const d = distDe(km); if (!d || !min || !ritmoOk(km, min)) return; if (!M[d] || min < M[d].min - 1e-6) M[d] = { d, min, ...x }; };
    for (const a of D.atv) { if (!a.r || a.bike || a.mod !== 'corrida') continue; for (const e of a.r.ext || []) if (!/ride|bike|walk|caminh/i.test(e.tipo || '')) usa(e.km, e.min, { iso: a.iso, de: 'do registro da corrida' }); if (!(a.r.ext || []).length && kmN(a.r.min)) usa(a.km, kmN(a.r.min), { iso: a.iso, de: 'do registro da corrida' }); const w = marcaEscrita(a.r); if (w) { const d = distDe(w.km); usa(w.km, w.ritmo && d ? w.min / w.km * d : w.min, { iso: a.iso, de: w.ritmo ? 'da planilha, pelo ritmo ' + w.ritmo + '/km' : 'da planilha' }); } }
    const auto = { ...M }; for (const [d] of DIST) { const t = lerTempo(pf['mk' + d]); if (t && ritmoOk(d, t) && (!M[d] || t < M[d].min)) M[d] = { d, min: t, iso: pf['mk' + d + 'd'] || '', de: 'informado no perfil' }; }
    const L = D.atv.filter(a => a.km && !a.bike && a.mod === 'corrida').sort((x, y) => y.km - x.km)[0]; return { M, auto, longa: L || null };
  }
  function recCarga(D) { const R = []; for (const [n, L] of exComCarga(D)) { let mx = L[0].v, u = null; for (const p of L.slice(1)) if (p.v > mx) { u = { n, v: p.v, mais: p.v - mx, iso: p.iso }; mx = p.v; } if (u) R.push(u); } return R.sort((a, b) => b.iso.localeCompare(a.iso) || b.mais - a.mais).slice(0, 3); }
  function qMarcas(D) {
    const { M, longa } = marcas(D), corre = D.atv.some(a => a.mod === 'corrida' && a.km), tem = DIST.filter(([d]) => M[d]), falta = DIST.filter(([d]) => !M[d] && d <= 10), rc = recCarga(D); if (!tem.length && !corre && !rc.length) return '';
    const lim = isoL(mais(new Date(), -30)), novo = iso => iso && iso >= lim ? '<em class="pn-novo">Novo</em>' : '', q = (l, v, un, sub, iso) => `<div><span>${l} ${novo(iso)}</span><b>${v}<small>${un}</small></b><i class="vr">${sub}</i></div>`, dl = iso => iso ? dmya(dt(iso)) : '';
    const run = [...tem.map(([d, l]) => q(l, relogio(M[d].min), fr(M[d].min / d) + '/km', [dl(M[d].iso), M[d].de].filter(Boolean).join(' · '), M[d].iso)), longa ? q('Mais longa', nf(longa.km, 1), 'km', dl(longa.iso), longa.iso) : ''].join(''), txt = falta.map(x => x[1]).join(', ').replace(/, ([^,]*)$/, ' e $1');
    return card('pn-mar', 'Melhores marcas', '', `${run ? `<div class="pn-meds">${run}</div>` : ''}${corre && falta.length ? (ROLE === 'coach' ? `<p class="pn-dica">Sem tempo registrado em ${txt}. O aluno preenche em Perfil.</p>` : `<div class="pn-falta"><p>Ainda não tenho seu tempo em ${txt}. Já correu essa distância?</p><button type="button" class="mini ghost" data-pn="ir" data-v="perf">Preencher no perfil</button></div>`) : ''}${rc.length ? `<h4 class="pn-sub">Recordes de carga</h4><ul class="pn-atv">${rc.map(x => `<li><i style="background:${COR.academia}"></i><div><b>${esc(x.n)}</b><small>antes era ${nf(x.v - x.mais, 1)} kg</small></div><span>${nf(x.v, 1)} kg ${novo(x.iso)}<small>${dmy(x.iso)}</small></span></li>`).join('')}</ul>` : ''}`);
  }
  // semanas (segunda a domingo) até o fim do período escolhido
  const semanas = n => { const f = faixa().b, h = new Date(), u = seg(f > h ? h : f); return Array.from({ length: n }, (_, i) => { const a = mais(u, -7 * (n - 1 - i)); return { a, ia: isoL(a), ib: isoL(mais(a, 6)) }; }); };
  function metasSemana() { // meta da planilha (linha RESUMO); sem ela, a do perfil
    const m = {}, por = new Map(datedRows().map(o => [o.r, o.iso])); for (const x of months) x.rows.forEach((r, i) => { if (r.w == null) return; const k = weekStats(x.rows, i).kmPlan; if (!k) return; for (let j = i + 1; x.rows[j] && x.rows[j].w == null && x.rows[j].sum == null; j++) if (por.has(x.rows[j])) { const s = isoL(seg(dt(por.get(x.rows[j])))); m[s] = (m[s] || 0) + k; break; } }); return m;
  }
  function qKmSem(D) {
    const S = semanas(larg < 560 ? 8 : 12), P = metasSemana(), mp = nn(perfil().metaKm) || 0; for (const s of S) { s.km = soma(D.atv.filter(a => a.mod === 'corrida' && a.iso >= s.ia && a.iso <= s.ib), a => a.km); s.meta = P[s.ia] || mp; }
    if (!S.some(s => s.km)) return ''; const u = S[S.length - 1], at = u.ib >= isoL(new Date()), mx = teto(Math.max(...S.map(s => Math.max(s.km, s.meta)))), nome = at ? 'Esta semana' : 'Semana de ' + dmy(u.ia), pc = u.meta ? Math.round(u.km / u.meta * 100) : 0;
    const bar = S.map((s, i) => `<div class="pn-col" tabindex="0" data-tip="${esc('<b>' + nf(s.km, 1) + ' km</b>de ' + dmy(s.ia) + ' a ' + dmy(s.ib) + (s.meta ? '<br>meta ' + nf(s.meta, 1) + ' km' + (s.km >= s.meta ? ' ✓' : '') : ''))}"><div class="pn-pil">${s.meta ? `<s style="bottom:${s.meta / mx * 100}%"></s>` : ''}${s === u && s.km ? `<em style="bottom:${Math.max(s.km, s.meta && s.meta - s.km < mx * .1 ? s.meta : 0) / mx * 100}%">${nf(s.km, 1)}</em>` : ''}${s.km ? `<i style="height:${s.km / mx * 100}%;background:${COR.corrida}"></i>` : ''}</div><small class="${i % 2 !== (S.length - 1) % 2 ? 'alt' : ''}">${dmy(s.ia)}</small></div>`).join('');
    const topo = u.meta ? `<div class="pn-meta"><div role="img" aria-label="${pc}% da meta"><i style="width:${Math.min(100, pc)}%"></i></div><span>${u.km >= u.meta ? 'Meta batida ✓' : at ? 'faltam ' + nf(u.meta - u.km, 1) + ' km' : pc + '% da meta'}</span></div>` : ROLE === 'coach' ? '' : `<div class="pn-falta"><p>Sem meta de km para esta semana.</p><button type="button" class="mini ghost" data-pn="ir" data-v="perf">Definir meta</button></div>`;
    return card('pn-kms', 'Km por semana', `${nome}: <strong>${nf(u.km, 1)}${u.meta ? ' de ' + nf(u.meta, 1) : ''} km</strong>`, `${topo}<div class="pn-gr"><div class="pn-eixo" aria-hidden="true">${[0, .5, 1].map(q => `<span style="bottom:${q * 100}%">${nf(mx * q, 1)}</span>`).join('')}</div><div class="pn-cols">${bar}</div></div>${S.some(s => s.meta) ? `<ul class="pn-leg"><li><i style="background:${COR.corrida}"></i>Km corridos</li><li><i class="tr"></i>Meta</li></ul>` : ''}`);
  }
  // motivação: tempo dedicado à saúde e km corridos no período escolhido
  const TMAX = 360; // sessão esquecida aberta não vira hora de treino
  const tempoDe = L => { const v = a => a.min > 0 && (!a.cron || a.min <= TMAX) ? a.min : 0, t = { acad: soma(L.filter(a => a.mod === 'academia'), v), cor: soma(L.filter(a => a.mod === 'corrida' && a.km), v), out: soma(L, a => a.ped) + soma(L.filter(a => a.mod === 'corrida' && !a.km), v), km: soma(L.filter(a => a.mod === 'corrida'), a => a.km) }; t.tot = t.acad + t.cor + t.out; t.sem = L.filter(a => !v(a) && !a.ped).length; t.n = L.length; return t; };
  const hm = m => { const t = Math.round(m), h = Math.floor(t / 60), r = t % 60; return h ? h + 'h' + (r ? p2(r) : '') : r + ' min'; };
  function qTempo(D) {
    const f = faixa(), h = isoL(new Date()), at = isoL(f.a) <= h && isoL(f.b) >= h, t = tempoDe(em(D.atv)); if (!t.tot && !t.km) return '';
    const mm = MES[f.a.getMonth()].toLowerCase(), per = { dia: at ? 'Hoje' : 'Neste dia', semana: at ? 'Esta semana' : 'Nessa semana', mes: at ? 'Este mês' : 'Em ' + mm, total: f.nome, livre: 'Nesse período' }[st.per], km = `<strong>${nf(t.km, 1)} km</strong>`;
    const frase = t.tot ? `${per} você dedicou ${t.sem ? 'pelo menos ' : ''}<strong>${hm(t.tot)}</strong> à saúde${t.km ? ` e correu ${km}` : ''}.` : `${per} você correu ${km}.`, P = [['Academia', t.acad, COR.academia], ['Corrida', t.cor, COR.corrida], ['Outros', t.out, '#cfcdd8']].filter(x => x[1]);
    let sem = ''; if (at && !['dia', 'semana'].includes(st.per)) { const a = seg(new Date()), w = tempoDe(em(D.atv, { a, b: mais(a, 6) })), x = [w.tot ? hm(w.tot) + ' de treino' : '', w.km ? nf(w.km, 1) + ' km' : ''].filter(Boolean); if (x.length) sem = `Só nesta semana: ${x.join(' e ')}.`; }
    const nota = t.tot && t.sem ? `Tempo de ${t.n - t.sem} dos ${t.n} treinos: ${t.sem === 1 ? 'o outro não tem' : 'os outros ' + t.sem + ' não têm'} tempo registrado.` : '';
    return `<section class="card pnl pn-tmp"><p class="fr">${frase}</p>${P.length > 1 ? `<div class="pn-div" aria-hidden="true">${P.map(x => `<i style="flex:${x[1]};background:${x[2]}"></i>`).join('')}</div>` : ''}${P.length ? `<ul class="pn-leg">${P.map(x => `<li><i style="background:${x[2]}"></i>${x[0]} ${hm(x[1])}</li>`).join('')}</ul>` : ''}${sem || nota ? `<p class="pn-dica">${[sem, nota].filter(Boolean).join(' ')}</p>` : ''}${nota && ROLE === 'athlete' ? '<button type="button" class="mini ghost" data-pn="tempo" style="margin-top:10px">Completar o tempo</button>' : ''}</section>`;
  }
  // esforço percebido, escala de Borg de 6 a 20
  const borg = v => v < 8.5 ? 'muito fácil' : v < 10.5 ? 'fácil' : v < 12.5 ? 'relativamente fácil' : v < 14.5 ? 'ligeiramente cansativo' : v < 16.5 ? 'cansativo' : v < 18.5 ? 'muito cansativo' : 'exaustivo';
  const esfSem = D => semanas(larg < 560 ? 8 : 12).map(s => { const L = D.atv.filter(a => a.iso >= s.ia && a.iso <= s.ib && a.rpe >= 6 && a.rpe <= 20), pv = L.map(a => a.r && mid(a.r.p)).filter(v => v >= 6 && v <= 20); return { iso: s.ia, ib: s.ib, v: media(L.map(a => a.rpe)), n: L.length, pv: media(pv) }; });
  function qEsforco(D) {
    const S = esfSem(D), T = S.filter(s => s.n); if (!T.length) return ''; const u = S[S.length - 1], x = u.n ? u : T[T.length - 1], nome = x === u && u.ib >= isoL(new Date()) ? 'Esta semana' : 'Semana de ' + dmy(x.iso);
    return card('pn-esf', 'Esforço médio da semana', `${nome}: <strong>${nf(x.v, 1)}</strong> · ${borg(x.v)}${x.pv ? ` · previsto ${nf(x.pv, 1)}` : ''}`, '<div class="pn-lin" data-lin="esforco"></div><p class="pn-dica">Escala de Borg: 6 é muito fácil, 20 é exaustivo.</p>');
  }
  window.ATPMarcas = { DIST, lerTempo, ritmoOk, auto: () => marcas(dados()).auto, relogio, marcaEscrita };

  // ---------- tela ----------
  const pares = L => { const q = L.filter(Boolean); return q.length === 1 ? q[0].replace('class="card pnl ', 'class="card pnl cheio ') : q.join(''); };
  let larg = 0;
  function render(root) {
    if (!root || !CURATH || !root.offsetParent) return; if (!DBM) { DBM = new Map(); fetch('/exercicios.json').then(r => r.json()).then(L => { L.forEach(x => DBM.set(x.n, x.m)); render(root); }).catch(() => { }); }
    const D = dados(); if (st.aluno !== AID) { st.aluno = AID; st.ref = null; st.foco = null; st.ex = ''; const f = faixa(); if (st.per !== 'livre' && !em(D.atv, f).length && !em(D.plano, f).length && D.atv.length) st.ref = dt(D.atv[0].iso); } // sem nada no mês atual: abre no último mês com treino
    const M = musculos(D); larg = root.clientWidth; const nums = qNums(D), semSexo = !CURATH.sexo && !perfil().sexo;
    if (corpo && corpo.el.parentNode) corpo.el.remove();
    root.innerHTML = `${barraPeriodo(D)}${semSexo ? `<div class="pn-sexo"><span>Qual corpo usar no painel?</span>${seg2('sexo', '', [['F', 'Feminino'], ['M', 'Masculino']], 'Corpo do painel')}</div>` : ''}
      <div class="pn-g">${qTempo(D)}${qSemana(D)}${nums}${qCorpo(!!nums)}${pares([qKmSem(D), qEsforco(D)])}${qMarcas(D)}${qVolume(D)}${qDias(D)}${pares([qSeries(D), qCarga(D)])}${qConst(D, larg - 36)}${pares([qRitmo(D), qMedidas()])}${qUltimas(D)}</div>`;
    infoMusculo(root, D, M); linhas(root, D); pintaCorpo(root, D, M);
  }
  function linhas(root, D) {
    const c = root.querySelector('[data-lin="carga"]'); if (c) { const P = exComCarga(D).get(st.ex) || []; if (P.length) linha(c, P, { cor: COR.academia, fmt: v => nf(v, 1), un: ' kg', rot: 'Maior carga por treino em ' + st.ex }); }
    const e = root.querySelector('[data-lin="esforco"]'); if (e) linha(e, esfSem(D).filter(s => s.n).map(s => ({ iso: s.iso, v: s.v, tx: borg(s.v) + (s.pv ? '<br>previsto ' + nf(s.pv, 1) : '') + '<br>' + s.n + (s.n === 1 ? ' treino' : ' treinos') })), { cor: '#cfcdd8', fmt: v => nf(v, 1), lo: 6, hi: 20, tk: [6, 9, 13, 17, 20], pre: 'semana de ', rot: 'Esforço médio por semana, escala de Borg' });
    const r = root.querySelector('[data-lin="ritmo"]'); if (r) linha(r, noPer(D, ritmos(D)), { cor: COR.corrida, fmt: fr, un: '/km', inv: true, rot: 'Ritmo médio por corrida' });
  }
  const abertos = () => [...document.querySelectorAll('[data-painel]')].filter(e => e.offsetParent);
  window.renderPainel = () => abertos().forEach(render);
  document.addEventListener('click', e => {
    const t = e.target.closest('.tabs [data-t]'); if (t && (t.dataset.t === 'a-painel' || t.dataset.t === 'painel')) return setTimeout(renderPainel, 0);
    if (e.target.closest('#m-aluno,#m-coach')) setTimeout(renderPainel, 0);
    const b = e.target.closest('[data-pn]'); if (!b) return; const root = b.closest('[data-painel]'), k = b.dataset.pn, v = b.dataset.v;
    if (k === 'ir' && v === 'perf') { const s = root.closest('section'); s.querySelector('.tabs [data-t="a-perf"]').click(); setTimeout(() => { const m = document.getElementById('pf-marcas'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); return; }
    if (k === 'ir') { const s = root.closest('section'); s.querySelector('.tabs [data-t="' + (s.id === 'coach' ? 'av' : 'a-av') + '"]').click(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (k === 'tempo') { const a = em(dados().atv).find(a => a.r && !(a.min > 0) && !a.ped); if (!a) return; DAYISO = a.iso; FBROW = a.r; EDITROW = a.r.id; root.closest('section').querySelector('.tabs [data-t="hoje"]').click(); renderAluno(); document.getElementById('f-min').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; } // abre o treino mais recente sem tempo
    if (k === 'foco') { st.foco = v || null; const D = dados(); infoMusculo(root, D, musculos(D)); return; }
    if (k === 'sexo') { const doc = FS.collection('athletes').doc(AID); if (ROLE === 'coach') { CURATH.sexo = v; doc.update({ sexo: v }).catch(() => { }); } else { const p = { ...perfil(), sexo: v }; CURATH.perfil = p; CURATH.fb = CURATH.fb || {}; CURATH.fb._perfil = p; doc.update({ 'fb._perfil': p }).catch(() => { }); } return render(root); }
    if (k === 'anda') { const f = faixa(+v); if (st.per === 'livre') { st.de = isoL(f.a); st.ate = isoL(f.b) > isoL(new Date()) ? isoL(new Date()) : isoL(f.b); } else st.ref = f.a; }
    else if (k === 'hoje') st.ref = null; else if (k === 'dia') { st.per = 'dia'; st.ref = dt(v); } else if (k === 'mes') { st.per = 'mes'; st.ref = dt(v); }
    else if (k === 'per' && v === 'livre') { const f = faixa(), h = new Date(); st.de = isoL(f.a); st.ate = isoL(f.b > h ? h : f.b); st.per = v; } else if (k === 'per') { if (st.per === 'livre') st.ref = st.ate ? dt(st.ate) : null; st.per = v; } else st[k] = v;
    if (k === 'musc') st.foco = null; if (['per', 'anda', 'hoje', 'dia', 'mes'].includes(k)) st.tudo = false; const y = window.scrollY; render(root); window.scrollTo(0, y); const n = root.querySelector(`[data-pn="${k}"][data-v="${v}"]`); if (n) n.focus({ preventScroll: true });
  });
  document.addEventListener('change', e => { const q = e.target.dataset && e.target.dataset.pnsel; if (q === 'de' || q === 'ate') { if (!e.target.value) return; st[q] = e.target.value; if (st.de > st.ate) { if (q === 'de') st.ate = st.de; else st.de = st.ate; } const y = scrollY; render(e.target.closest('[data-painel]')); scrollTo(0, y); return; } if (q === 'ex') { st.ex = e.target.value; const r = e.target.closest('[data-painel]'), y = window.scrollY; const D = dados(), c = r.querySelector('.pn-car'); c.outerHTML = qCarga(D); linhas(r, D); window.scrollTo(0, y); r.querySelector('[data-pnsel="ex"]').focus({ preventScroll: true }); } });
  let rz = null; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const a = abertos()[0]; if (a && Math.abs(a.clientWidth - larg) > 8) renderPainel(); }, 180); });
  const _ra = window.renderAll; window.renderAll = function () { _ra.apply(this, arguments); renderPainel(); };

  // ---------- dica ao passar o mouse, tocar ou focar ----------
  const tip = document.createElement('div'); tip.className = 'pn-tip'; tip.hidden = true; document.body.appendChild(tip);
  const some = () => { tip.hidden = true; };
  const mostra = el => { tip.innerHTML = el.dataset.tip; tip.hidden = false; const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8; if (el.classList.contains('pn-col')) { const p = el.querySelector('.pn-pil i'); if (p) y = Math.max(r.top, p.getBoundingClientRect().top - h - 26); } if (y < 8) y = r.bottom + 8; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px'; tip.style.top = y + 'px'; };
  document.addEventListener('pointerover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); t ? mostra(t) : some(); }); document.addEventListener('focusin', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) mostra(t); }); document.addEventListener('focusout', some); addEventListener('scroll', some, { passive: true });
})();
