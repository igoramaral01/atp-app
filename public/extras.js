// ATP · funções extras do aluno: Relatório semanal (+PDF), Strava / arquivo GPX-TCX e lembretes (push).
// Usa as variáveis globais do app (months, datedRows, CURATH, AID, ROLE, FS, FV...).
(function () {
  // Chave pública "Web Push" do Firebase (Configurações do projeto → Cloud Messaging → Certificados push da Web).
  const VAPID = 'BCeYsMH_cxAgAA69tTJqRs1Y1gskp2QypbyINtdDWar1j4E247Cb7D4v7_3kO_UHh2nFqzDuvog5OVDE9tZl39U';
  const RUN = /run|walk|hike|corrida|caminhada/i;
  const SRC = s => s === 'strava' ? 'Strava' : s === 'print' ? 'Print' : 'Arquivo';
  const pad = n => String(n).padStart(2, '0');
  const isoOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x };
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x };
  const dm = d => pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
  const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null };
  const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  const f1 = v => v == null ? '–' : (Math.round(v * 10) / 10).toLocaleString('pt-BR');
  const isAth = () => typeof ROLE !== 'undefined' && ROLE === 'athlete';
  const doc = () => FS.collection('athletes').doc(AID);
  const pace = (km, min) => { if (!km || !min) return null; const q = Math.round(min / km * 60); return Math.floor(q / 60) + ':' + pad(q % 60) + '/km' };

  // ---------------- RELATÓRIO SEMANAL ----------------
  let WK = null; // segunda-feira da semana escolhida
  function relData(mon) {
    const ini = isoOf(mon), fim = isoOf(addD(mon, 6));
    const all = datedRows(), dias = all.filter(o => o.iso >= ini && o.iso <= fim);
    const treinos = dias.filter(o => o.r.t && typeKey(o.r.t) !== 'descanso');
    const feitos = treinos.filter(o => o.r.s === '✓'), nao = treinos.filter(o => o.r.s === '✗');
    let kmD = 0, kmAny = false; dias.forEach(o => { const k = kmN(o.r.kmd); if (k != null && o.r.kmd !== '') { kmD += k; kmAny = true } });
    // km planejado: soma das linhas de resumo das semanas da planilha que têm dias nesta semana
    let kmP = null; const set = new Set(dias.map(o => o.r));
    for (const m of months) { let h = -1; const hs = new Set(); m.rows.forEach((r, i) => { if (r.w != null) h = i; else if (set.has(r) && h >= 0) hs.add(h) });
      hs.forEach(h => { const st = weekStats(m.rows, h); if (st.kmPlan != null) kmP = (kmP || 0) + st.kmPlan }) }
    const pPlan = avg(treinos.map(o => mid(o.r.p)).filter(Boolean)), pReal = avg(feitos.map(o => num(o.r.r)).filter(v => v != null));
    const ss = (typeof sessoes === 'function' ? sessoes() : []).filter(s => s.iso >= ini && s.iso <= fim);
    const vol = ss.reduce((t, s) => t + s.ex.reduce((u, e) => u + e.sets.reduce((w, x) => w + (num(x.b) || 0) * (num(x.a) || 0), 0), 0), 0);
    const porDia = DIAS.map((n, i) => { const iso = isoOf(addD(mon, i)); const ds = dias.filter(o => o.iso === iso); return { n, iso, rows: ds, km: ds.reduce((t, o) => t + (kmN(o.r.kmd) || 0), 0) } });
    const ext = dias.flatMap(o => (o.r.ext || []).map(x => ({ ...x, iso: o.iso })));
    const longo = ext.filter(x => RUN.test(x.tipo || 'run')).sort((a, b) => b.km - a.km)[0] || null;
    const tipos = {}; treinos.forEach(o => { const k = canonType(o.r.t); tipos[k] = tipos[k] || { n: 0, f: 0, c: typeColor(o.r.t) }; tipos[k].n++; if (o.r.s === '✓') tipos[k].f++ });
    return { ini, fim, dias, treinos, feitos, nao, kmD: kmAny ? kmD : null, kmP, pPlan, pReal, ss, vol, porDia, ext, longo, tipos,
      ader: treinos.length ? Math.round(feitos.length / treinos.length * 100) : null, temDados: dias.length > 0 || ss.length > 0 };
  }
  function ring(p, c) { const r = 34, L = 2 * Math.PI * r, v = p == null ? 0 : p / 100;
    return `<svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true"><circle cx="42" cy="42" r="${r}" fill="none" stroke="#2a2a30" stroke-width="9"/><circle cx="42" cy="42" r="${r}" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${L * v} ${L}" transform="rotate(-90 42 42)"/><text x="42" y="48" text-anchor="middle" fill="#f2f2f2" font-size="18" font-weight="800" font-family="Archivo">${p == null ? '–' : p + '%'}</text></svg>` }
  function frase(D) {
    if (!D.treinos.length) return 'Semana sem treinos planejados.';
    const a = D.ader; let t = a >= 90 ? 'Semana excelente! Você cumpriu praticamente tudo o que foi planejado.' : a >= 70 ? 'Boa semana! A maior parte do plano foi cumprida.' : a >= 40 ? 'Semana parcial. Vamos buscar mais regularidade na próxima.' : 'Semana com poucos treinos feitos. Converse com seu treinador se algo atrapalhou.';
    if (D.kmP && D.kmD != null) { const r = D.kmD / D.kmP; t += r >= .95 ? ' Volume de corrida dentro da meta.' : r > 1.15 ? ' Você correu acima do planejado: atenção à recuperação.' : ' Volume de corrida abaixo da meta.' }
    if (D.pPlan && D.pReal) { const d = D.pReal - D.pPlan; if (Math.abs(d) >= 1.5) t += d > 0 ? ' O esforço sentido ficou acima do previsto.' : ' O esforço sentido ficou abaixo do previsto.' }
    return t }
  function renderRel() {
    const R = document.getElementById('rel-root'); if (!R || typeof datedRows !== 'function') return;
    if (!WK) { WK = monday(new Date()); if (!relData(WK).temDados) WK = addD(WK, -7) }
    const D = relData(WK), nome = (CURATH && CURATH.nome) || 'Aluno', mx = Math.max(1, ...D.porDia.map(d => d.km));
    const bars = D.porDia.map(d => { const h = Math.round(d.km / mx * 90); const st = d.rows.find(o => o.r.t && typeKey(o.r.t) !== 'descanso'); const c = !st ? '#2a2a30' : st.r.s === '✓' ? '#3fd93a' : st.r.s === '✗' ? '#ee2b2b' : '#9a9aa3';
      return `<div class="rb"><span class="rv">${d.km ? f1(d.km) : ''}</span><i style="height:${Math.max(h, 3)}px;background:${c}"></i><b>${d.n}</b><small>${d.iso.slice(8)}</small></div>` }).join('');
    const linhas = D.porDia.map(d => d.rows.map(o => { const r = o.r, ds = typeKey(r.t) === 'descanso';
      const pill = ds ? '<span class="pill" style="background:#2a2a30">DESCANSO</span>' : r.s === '✓' ? '<span class="pill p-ok">FEITO</span>' : r.s === '✗' ? '<span class="pill p-no">NÃO FEZ</span>' : '<span class="pill" style="background:#2a2a30;color:#9a9aa3">PENDENTE</span>';
      const ex = (r.ext || []).map(x => `<div class="ob">⌚ ${esc(SRC(x.src))}: ${f1(x.km)} km · ${Math.round(x.min)} min${pace(x.km, x.min) ? ' · ' + pace(x.km, x.min) : ''}${x.fc ? ' · FC ' + Math.round(x.fc) : ''}${x.kcal ? ' · ' + Math.round(x.kcal) + ' kcal' : ''}${x.alt ? ' · ↑' + Math.round(x.alt) + ' m' : ''}${x.tiros ? ' · tiros ' + x.tiros.n + '×' + f1(x.tiros.km) + ' km' + (x.tiros.media ? ' a ' + fmtT(x.tiros.media) + '/km' : '') : ''} <button class="mini ghost" data-rmext="${esc(r.id)}|${esc(x.id)}" style="padding:2px 8px;font-size:11px">remover</button></div>`).join('');
      return `<div class="rrow"><div class="dt">${d.iso.slice(8)}/${d.iso.slice(5, 7)}<small>${d.n}</small></div><div style="min-width:0"><b>${esc(r.t || '—')}</b><div class="ct">${esc(String(r.c || '').split('\n')[0])}</div>${kmN(r.kmd) ? `<div class="ob">📏 ${f1(kmN(r.kmd))} km${r.r ? ' · esforço ' + esc(r.r) : ''}</div>` : r.r ? `<div class="ob">Esforço ${esc(r.r)}</div>` : ''}${kmN(r.min) ? `<div class="ob">⏱ ${tempoF(kmN(r.min))} no total</div>` : ''}${ex}${r.o ? `<div class="ob">💬 ${esc(r.o)}</div>` : ''}</div>${pill}</div>` }).join('')).join('');
    const tp = Object.entries(D.tipos).map(([k, v]) => `<span class="tchip"><i style="background:${v.c}"></i>${esc(k)} ${v.f}/${v.n}</span>`).join('');
    R.innerHTML = `<div class="relnav"><button class="btn" data-rw="-1" aria-label="Semana anterior">‹</button><div><div class="eyebrow">Relatório semanal</div><b>${dm(WK)} a ${dm(addD(WK, 6))}</b></div><button class="btn" data-rw="1" aria-label="Próxima semana">›</button></div>
      <div class="relhero"><div>${ring(D.ader, '#3fd93a')}</div><div><h2 style="margin:0">${esc(nome.split(' ')[0])}, ${D.feitos.length} de ${D.treinos.length} treinos</h2><p style="color:var(--mute);margin:6px 0 0">${esc(frase(D))}</p></div></div>
      <div class="relk"><div><small>KM PERCORRIDO</small><b>${f1(D.kmD)}</b><span>${D.kmP ? 'meta ' + f1(D.kmP) + ' km' : 'sem meta'}</span></div>
        <div><small>ESFORÇO MÉDIO</small><b>${f1(D.pReal)}</b><span>${D.pPlan ? 'previsto ' + f1(D.pPlan) : '—'}</span></div>
        <div><small>ACADEMIA</small><b>${D.ss.length}</b><span>${D.ss.length ? Math.round(D.ss.reduce((t, s) => t + (s.min || 0), 0)) + ' min · ' + Math.round(D.vol).toLocaleString('pt-BR') + ' kg' : 'sessões'}</span></div>
        <div><small>MAIS LONGO</small><b>${D.longo ? f1(D.longo.km) : (Math.max(0, ...D.porDia.map(d => d.km)) ? f1(Math.max(...D.porDia.map(d => d.km))) : '–')}</b><span>${D.longo && pace(D.longo.km, D.longo.min) ? pace(D.longo.km, D.longo.min) : 'km'}</span></div></div>
      ${D.kmP ? `<div class="relbar"><i style="width:${Math.min(100, Math.round((D.kmD || 0) / D.kmP * 100))}%"></i></div>` : ''}
      ${(() => { const M = CURATH && CURATH.macros, a = M && window.macroTxt(M.treino), b = M && window.macroTxt(M.desc); return a || b ? `<div class="card" style="margin-top:14px"><div class="eyebrow">Metas de macros</div>${a ? `<div style="margin-top:6px"><b>Dia de treino:</b> ${esc(a)}</div>` : ''}${b ? `<div style="margin-top:4px"><b>Dia de descanso:</b> ${esc(b)}</div>` : ''}${M.obs ? `<div style="font-size:12px;color:var(--mute);margin-top:6px">${esc(M.obs)}</div>` : ''}</div>` : '' })()}
      <div class="card" style="margin-top:14px"><div class="eyebrow">KM por dia</div><div class="rbars">${bars}</div>${tp ? `<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px">${tp}</div>` : ''}</div>
      <div class="rcard" style="margin-top:14px">${linhas || '<div class="empty">Sem dias desta semana na planilha.</div>'}</div>
      <button class="big" id="rel-pdf" style="display:block;margin:16px 0">Baixar relatório em PDF</button>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rw]'); if (b && WK) { WK = addD(WK, 7 * +b.dataset.rw); renderRel(); return }
    if (e.target.closest('#rel-pdf')) pdfRel();
  });

  async function imgData(src) { try { const r = await fetch(src); const b = await r.blob(); return await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b) }) } catch (e) { return null } }
  async function pdfRel() {
    if (!window.jspdf) return alert('Não consegui carregar o gerador de PDF. Verifique a internet e tente de novo.');
    const D = relData(WK), nome = (CURATH && CURATH.nome) || 'Aluno';
    const { jsPDF } = window.jspdf, P = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210;
    const BG = [11, 11, 13], RED = [238, 43, 43], GRN = [63, 217, 58], MUT = [120, 120, 130], LINE = [225, 225, 230];
    // cabeçalho
    P.setFillColor(...BG); P.rect(0, 0, W, 46, 'F'); P.setFillColor(...RED); P.rect(0, 46, W, 1.6, 'F');
    const logo = await imgData('/img/icon-192.png'); if (logo) P.addImage(logo, 'PNG', 14, 10, 24, 24);
    P.setTextColor(255, 255, 255); P.setFont('helvetica', 'bold'); P.setFontSize(9); P.text('ATP · AMARAL TRAINING PERFORMANCE', 44, 15);
    P.setFontSize(20); P.text('Relatório semanal', 44, 25);
    P.setFont('helvetica', 'normal'); P.setFontSize(11); P.text(nome + '  ·  ' + dm(WK) + ' a ' + dm(addD(WK, 6)) + '/' + addD(WK, 6).getFullYear(), 44, 33);
    P.setFontSize(8); P.setTextColor(170, 170, 178); P.text('Gerado em ' + new Date().toLocaleDateString('pt-BR'), 44, 39);
    // resumo
    let y = 58; P.setTextColor(20, 20, 24); P.setFont('helvetica', 'bold'); P.setFontSize(12); P.text('Resumo', 14, y);
    P.setFont('helvetica', 'normal'); P.setFontSize(10); P.setTextColor(60, 60, 68); const fr = P.splitTextToSize(frase(D), W - 28); P.text(fr, 14, y + 6); y += 8 + fr.length * 4.6;
    const K = [['TREINOS FEITOS', D.feitos.length + ' / ' + D.treinos.length, D.ader == null ? '' : D.ader + '% de aderência'],
      ['KM PERCORRIDO', f1(D.kmD), D.kmP ? 'meta ' + f1(D.kmP) + ' km' : 'sem meta definida'],
      ['ESFORÇO MÉDIO', f1(D.pReal), D.pPlan ? 'previsto ' + f1(D.pPlan) : ''],
      ['ACADEMIA', String(D.ss.length), D.ss.length ? Math.round(D.vol).toLocaleString('pt-BR') + ' kg de volume' : 'sessões']];
    const bw = (W - 28 - 9) / 4; K.forEach((k, i) => { const x = 14 + i * (bw + 3); P.setFillColor(245, 245, 247); P.roundedRect(x, y, bw, 26, 2, 2, 'F'); P.setFillColor(...(i === 0 ? GRN : RED)); P.rect(x, y, 1.4, 26, 'F');
      P.setFontSize(7); P.setTextColor(...MUT); P.setFont('helvetica', 'bold'); P.text(k[0], x + 4, y + 6); P.setFontSize(17); P.setTextColor(20, 20, 24); P.text(k[1], x + 4, y + 16);
      P.setFont('helvetica', 'normal'); P.setFontSize(7.5); P.setTextColor(...MUT); P.text(k[2], x + 4, y + 22) }); y += 32;
    if (D.kmP) { P.setFillColor(...LINE); P.roundedRect(14, y, W - 28, 3, 1.5, 1.5, 'F'); const r = Math.min(1, (D.kmD || 0) / D.kmP); if (r > 0) { P.setFillColor(...GRN); P.roundedRect(14, y, (W - 28) * r, 3, 1.5, 1.5, 'F') }
      P.setFontSize(8); P.setTextColor(...MUT); P.text(Math.round((D.kmD || 0) / D.kmP * 100) + '% da meta de km', W - 14, y + 7.5, { align: 'right' }); y += 13 }
    { const M = CURATH && CURATH.macros, a = M && window.macroTxt(M.treino), b = M && window.macroTxt(M.desc);
      if (a || b) { const L = [a ? 'Dia de treino:  ' + a : '', b ? 'Dia de descanso:  ' + b : '', M.obs ? String(M.obs) : ''].filter(Boolean);
        P.setFont('helvetica', 'bold'); P.setFontSize(12); P.setTextColor(20, 20, 24); P.text('Metas de macros', 14, y); y += 5;
        P.setFont('helvetica', 'normal'); P.setFontSize(9.5); P.setTextColor(60, 60, 68); L.forEach(t => { const s2 = P.splitTextToSize(t, W - 28); P.text(s2, 14, y + 4); y += s2.length * 4.6 }); y += 6 } }
    // gráfico km por dia
    P.setFont('helvetica', 'bold'); P.setFontSize(12); P.setTextColor(20, 20, 24); P.text('Quilômetros por dia', 14, y); y += 4;
    const cH = 38, mx = Math.max(1, ...D.porDia.map(d => d.km)), cw = (W - 28) / 7; P.setDrawColor(...LINE); P.line(14, y + cH, W - 14, y + cH);
    D.porDia.forEach((d, i) => { const st = d.rows.find(o => o.r.t && typeKey(o.r.t) !== 'descanso'); const c = !st ? [200, 200, 205] : st.r.s === '✓' ? GRN : st.r.s === '✗' ? RED : [160, 160, 168];
      const h = d.km / mx * (cH - 8), x = 14 + i * cw + cw * .25; P.setFillColor(...c); if (d.km) P.rect(x, y + cH - h, cw * .5, h, 'F'); else P.rect(x, y + cH - .8, cw * .5, .8, 'F');
      P.setFontSize(8); P.setTextColor(40, 40, 46); if (d.km) P.text(f1(d.km), x + cw * .25, y + cH - h - 1.5, { align: 'center' });
      P.setTextColor(...MUT); P.text(d.n + ' ' + d.iso.slice(8), x + cw * .25, y + cH + 5, { align: 'center' }) });
    y += cH + 12;
    // legenda
    [['Feito', GRN], ['Não fez', RED], ['Pendente', [160, 160, 168]]].forEach((l, i) => { P.setFillColor(...l[1]); P.rect(14 + i * 28, y - 3, 3, 3, 'F'); P.setFontSize(8); P.setTextColor(...MUT); P.text(l[0], 19 + i * 28, y - .4) }); y += 6;
    // tabela dos dias
    const head = () => { P.setFillColor(...BG); P.rect(14, y, W - 28, 7, 'F'); P.setTextColor(255, 255, 255); P.setFont('helvetica', 'bold'); P.setFontSize(8);
      [['DIA', 16], ['TREINO', 34], ['KM', 128], ['ESFORÇO', 142], ['STATUS', 162]].forEach(c => P.text(c[0], c[1], y + 4.8)); y += 7 };
    const novaPag = () => { P.addPage(); y = 16 };
    head();
    D.porDia.forEach(d => d.rows.forEach(o => { const r = o.r, ds = typeKey(r.t) === 'descanso';
      P.setFont('helvetica', 'normal'); P.setFontSize(9); let desc = P.splitTextToSize((r.t ? r.t + ' — ' : '') + String(r.c || '').replace(/\n/g, ' · '), 88); if (desc.length > 6) { desc = desc.slice(0, 6); desc[5] = desc[5].replace(/\s*\S*$/, '') + '…' }
      const extra = []; (r.ext || []).forEach(x => extra.push(SRC(x.src) + ': ' + [x.km ? f1(x.km) + ' km' : '', x.min > 0 ? Math.round(x.min) + ' min' : '', pace(x.km, x.min) || '', x.fc ? 'FC ' + Math.round(x.fc) : ''].filter(Boolean).join(' · ')));
      if (kmN(r.min)) extra.push('Tempo total: ' + tempoF(kmN(r.min))); if (r.o) extra.push('Comentário: ' + r.o); P.setFontSize(7.5); const ex = extra.flatMap(t => P.splitTextToSize(t, 88)).slice(0, 6);
      const h = Math.max(9, 4 + desc.length * 4 + ex.length * 3.4); if (y + h > 280) { novaPag(); head() }
      P.setDrawColor(...LINE); P.line(14, y + h, W - 14, y + h);
      P.setFont('helvetica', 'bold'); P.setFontSize(9); P.setTextColor(20, 20, 24); P.text(d.n + ' ' + d.iso.slice(8) + '/' + d.iso.slice(5, 7), 16, y + 5);
      P.setFont('helvetica', 'normal'); P.text(desc, 34, y + 5); if (ex.length) { P.setFontSize(7.5); P.setTextColor(...MUT); P.text(ex, 34, y + 5 + desc.length * 4) }
      P.setFontSize(9); P.setTextColor(20, 20, 24); P.text(kmN(r.kmd) ? f1(kmN(r.kmd)) : '–', 128, y + 5); P.text(r.r ? String(r.r) : (r.p ? 'prev. ' + r.p : '–'), 142, y + 5);
      const st = ds ? ['Descanso', MUT] : r.s === '✓' ? ['Feito', GRN] : r.s === '✗' ? ['Não fez', RED] : ['Pendente', MUT];
      P.setFillColor(...st[1]); P.roundedRect(162, y + 1.6, 30, 5, 1.2, 1.2, 'F'); P.setTextColor(255, 255, 255); P.setFont('helvetica', 'bold'); P.setFontSize(7.5); P.text(st[0].toUpperCase(), 177, y + 5.1, { align: 'center' });
      y += h }));
    // academia
    if (D.ss.length) { y += 8; if (y > 250) novaPag(); P.setFont('helvetica', 'bold'); P.setFontSize(12); P.setTextColor(20, 20, 24); P.text('Treinos de academia', 14, y); y += 6;
      D.ss.slice().reverse().forEach(s => { const lin = s.ex.filter(e => e.sets.length).map(e => { const mxk = Math.max(0, ...e.sets.map(x => num(x.b) || 0)); return e.n + ': ' + e.sets.length + ' séries' + (mxk ? ' · até ' + mxk + ' kg' : '') });
        const L = lin.flatMap(t => P.splitTextToSize(t, W - 34)); if (y + 8 + L.length * 4 > 282) novaPag();
        P.setFont('helvetica', 'bold'); P.setFontSize(9.5); P.setTextColor(20, 20, 24); P.text('Ficha ' + s.ficha + '  ·  ' + fmtBR(s.iso) + '  ·  ' + (s.min || 0) + ' min' + (s.rpe ? '  ·  esforço ' + s.rpe : ''), 14, y);
        P.setFont('helvetica', 'normal'); P.setFontSize(8.5); P.setTextColor(70, 70, 78); P.text(L, 18, y + 5); y += 8 + L.length * 4 }) }
    // rodapé
    const n = P.getNumberOfPages(); for (let i = 1; i <= n; i++) { P.setPage(i); P.setFontSize(7.5); P.setTextColor(...MUT); P.text('ATP · Amaral Training Performance — relatório gerado pelo app', 14, 290); P.text(i + '/' + n, W - 14, 290, { align: 'right' }) }
    P.save('Relatorio-ATP-' + nome.split(' ')[0] + '-' + D.ini + '.pdf');
  }

  // ---------------- IMPORTAÇÃO (Strava e arquivos) ----------------
  const somaK = L => (L || []).filter(x => RUN.test(x.tipo || 'run')).reduce((t, x) => t + (x.km || 0), 0), somaM = L => (L || []).reduce((t, x) => t + (x.min || 0), 0), dec = (v, n) => String(Math.round(v * n) / n);
  const quase = (a, b, tol) => !a || !b || Math.abs(a - b) / Math.max(a, b) <= tol; // mesma atividade vinda de dois lugares
  const mesma = (a, b) => (a.km && b.km || a.min && b.min) && quase(a.km, b.km, .03) && quase(a.min, b.min, .05);
  // modo 'soma' = outra atividade do mesmo dia; 'troca' = corrige o que já estava lá. Nada que já existe some sem o aluno escolher "trocar".
  function aplicarAtividades(acts) {
    const rows = datedRows(); let n = 0, sem = 0; const mud = new Set();
    for (const a of acts) {
      const iso = String(a.data).slice(0, 10), treino = o => o.iso === iso && o.r.t && typeKey(o.r.t) !== 'descanso'; const o = a.rowId ? rows.find(o => o.r.id === a.rowId) : rows.find(o => (o.r.ext || []).some(x => String(x.id) === String(a.id))) || rows.find(o => treino(o) && (o.r.ext || []).some(x => mesma(x, a))) || rows.find(o => treino(o) && !(o.r.ext || []).length) || rows.find(treino) || rows.find(o => o.iso === iso);
      if (!o) { sem++; continue }
      const r = o.r, antes = r.ext || [], kA = kmN(r.kmd) || 0, mA = kmN(r.min) || 0;
      const novo = { id: a.id, src: a.src, tipo: a.tipo || '', nome: String(a.nome || '').slice(0, 60), km: a.km || 0, min: a.min || 0, fc: a.fc || null, kcal: a.kcal || null, alt: a.alt || null, tiros: a.tiros || null };
      const i = antes.findIndex(x => String(x.id) === String(a.id) || (a.modo !== 'soma' && mesma(x, a))), g = i >= 0 ? antes[i] : null;
      if (g) for (const k of ['km', 'min', 'fc', 'kcal', 'alt', 'tiros']) if (!novo[k] && a.modo !== 'troca') novo[k] = g[k] || novo[k]; // o que uma fonte não trouxe fica da outra
      const L = a.modo === 'troca' ? [novo] : g ? antes.map((x, q) => q === i ? novo : x) : [...antes, novo], k1 = somaK(L), m1 = somaM(L);
      const kX = Math.max(0, kA - somaK(antes)), mX = mA ? Math.max(0, mA - somaM(antes)) : 0; // parte digitada à mão, além dos prints
      const fica = (A, X, novoT, folga) => a.modo === 'troca' ? novoT || A : a.modo === 'soma' || antes.length ? (X > folga ? X : 0) + novoT : Math.max(novoT, A > novoT * 1.05 ? A : 0);
      const k2 = fica(kA, kX, k1, .05), m2 = mA ? fica(mA, mX, m1, .05) : m1;
      r.ext = L; if (k2) r.kmd = dec(k2, 100); r.min = Math.abs(m2 - m1) > .02 ? dec(m2, 1000) : '';
      if (a.src === 'print' || !r.s) r.s = '✓'; n++; mud.add(r) }
    const ps = [...mud].map(r => athFb(r)); if (mud.size) renderAll(); return { n, sem, salvo: Promise.all(ps).then(L => L.includes(false) ? false : L.includes('fila') ? 'fila' : true) };
  }
  window.__aplicar = aplicarAtividades;
  async function syncStrava(manual) {
    const st = CURATH && CURATH.strava; if (!isAth() || !st || !st.rt) return;
    if (!manual && st.ult && Date.now() - st.ult < 30 * 60e3) return; // no máximo a cada 30 min
    setMsg('st-msg','Sincronizando…');
    try {
      const after = Math.floor((Date.now() - 21 * 864e5) / 1000);
      const r = await fetch('/api/strava?a=acts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rt: st.rt, after }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'erro');
      const res = aplicarAtividades(j.acts.map(a => ({ ...a, src: 'strava' })));
      const ns = { ...st, rt: j.rt, ult: Date.now() }; CURATH.strava = ns; await doc().update({ strava: ns });
      setMsg('st-msg', res.n ? res.n + ' atividade(s) nova(s) importada(s).' : 'Tudo em dia. Nenhuma atividade nova.');
    } catch (e) { setMsg('st-msg', 'Não consegui sincronizar: ' + e.message) }
    renderCfg();
  }
  function parseArquivo(txt, nome) {
    const x = new DOMParser().parseFromString(txt, 'application/xml'); const pts = [];
    x.querySelectorAll('trkpt').forEach(p => { const t = p.querySelector('time'); pts.push({ la: +p.getAttribute('lat'), lo: +p.getAttribute('lon'), t: t && new Date(t.textContent) }) });
    let dist = null; if (!pts.length) { x.querySelectorAll('Trackpoint').forEach(p => { const la = p.querySelector('LatitudeDegrees'), lo = p.querySelector('LongitudeDegrees'), t = p.querySelector('Time'), d = p.querySelector('DistanceMeters'); if (t) pts.push({ la: la ? +la.textContent : null, lo: lo ? +lo.textContent : null, t: new Date(t.textContent), d: d ? +d.textContent : null }) }) ;
      const ds = pts.map(p => p.d).filter(v => v != null); if (ds.length) dist = Math.max(...ds) }
    const tp = pts.filter(p => p.t && !isNaN(p.t)); if (tp.length < 2) throw new Error('arquivo sem pontos com horário');
    if (dist == null) { dist = 0; const R = 6371e3, rad = v => v * Math.PI / 180; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (a.la == null || b.la == null) continue; const dl = rad(b.la - a.la), dn = rad(b.lo - a.lo); const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.la)) * Math.cos(rad(b.la)) * Math.sin(dn / 2) ** 2; dist += 2 * R * Math.asin(Math.sqrt(h)) } }
    const t0 = tp[0].t, t1 = tp[tp.length - 1].t; const tipoTag = x.querySelector('type, Activity'); const tipo = tipoTag ? (tipoTag.getAttribute('Sport') || tipoTag.textContent || 'run') : 'run';
    return { id: 'f' + t0.getTime(), src: 'arquivo', tipo: /bik|cycl|ride/i.test(tipo) ? 'Ride' : 'Run', nome, data: isoOf(t0), km: Math.round(dist / 10) / 100, min: Math.round((t1 - t0) / 60) / 1000 };
  }

  // ---------------- LEMBRETES (push) ----------------
  const HORAS = [[12, 'Meio-dia (12h)'], [18, 'Fim de tarde (18h)'], [22, 'Noite (22h) · lembrar do feedback']], PADRAO = [12, 18, 22];
  async function ativarPush() {
    const say = t => setMsg('pu-msg', t);
    if (!VAPID) return say('Os lembretes ainda estão sendo configurados pelo treinador.');
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), inst = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (ios && !inst) return say('No iPhone: toque em Compartilhar → "Adicionar à Tela de Início", abra o ATP pelo ícone e ative aqui.');
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await firebase.messaging.isSupported())) return say('Este navegador não aceita notificações. Use o Chrome (Android) ou o app na Tela de Início (iPhone).');
    if (await Notification.requestPermission() !== 'granted') return say('Permissão negada. Libere as notificações do ATP nas configurações do celular.');
    try {
      const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      const tk = await firebase.messaging().getToken({ vapidKey: VAPID, serviceWorkerRegistration: reg });
      const horas = [...document.querySelectorAll('[data-hora]:checked')].map(i => +i.dataset.hora);
      const p = (CURATH.push = { tokens: [...new Set([...((CURATH.push && CURATH.push.tokens) || []), tk])].slice(-5), horas: horas.length ? horas : PADRAO, tz: 'America/Sao_Paulo' });
      await salvarPush(p); say('Lembretes ativados ✓ Você vai receber o treino do dia às ' + p.horas.map(h => h + 'h').join(', ') + '.'); renderCfg();
    } catch (e) { say('Não consegui ativar: ' + e.message) }
  }
  // grava no campo de feedback (sempre liberado para o aluno) e, se as regras permitirem, também em "push"
  async function salvarPush(p) { const q = { tokens: p.tokens, horas: p.horas, tz: p.tz || 'America/Sao_Paulo', em: Date.now() };
    await doc().update({ 'fb._push': q }); try { await doc().update({ push: q }) } catch (e) { } }
  async function salvarHoras() { if (!CURATH.push) return; CURATH.push.horas = [...document.querySelectorAll('[data-hora]:checked')].map(i => +i.dataset.hora); await salvarPush(CURATH.push); setMsg('pu-msg', 'Horários salvos ✓') }

  const MSG={};
  // ---------------- LEITURA DE PRINTS (OCR no próprio celular) ----------------
  const tsec = t => { const p = String(t).split(':').map(Number); if (p.some(isNaN)) return null; return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : null };
  const fmtT = s => { if (s == null) return ''; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(x) };
  const tempoPadrao = t => String(t).replace(/(\d{1,2})\s*['’′´`]\s*(\d{2})(?!\d)\s*['’′´`"”″]{0,2}/g, '$1:$2').replace(/(\d{1,2})\s*h\s*(\d{2})(?!\s*m|\d)/gi, '$1:$2:00').replace(/(\d{1,2})\s*h(?:rs?|oras?)?\s*(\d{1,2})\s*m(?:in)?\w*(?:\s*(\d{1,2})\s*s(?:eg)?\w*)?/gi, (x, h, m, s) => h + ':' + pad(m) + ':' + pad(s || 0)).replace(/(?<![\d:])(\d{1,3})\s*m(?:in)?\s*(\d{1,2})\s*s(?:eg)?\w*/gi, (x, m, s) => m > 59 ? Math.floor(m / 60) + ':' + pad(m % 60) + ':' + pad(s) : m + ':' + pad(s)).replace(/(?<![\d:.,])(\d{1,3})\s*min(?:utos)?\b(?!\s*\/)/gi, (x, m) => m > 59 ? Math.floor(m / 60) + ':' + pad(m % 60) + ':00' : m + ':00').replace(/(\d)\s*(?:quil[oôó]metros?|kilometers?|kilometres?)\b/gi, '$1 km').replace(/(\d)\s*(?:milhas?|miles?)\b/gi, '$1 mi');
  function lerGenerico(txt) {
    const t = String(txt).replace(/[|]/g, ' ').replace(/(\d)\s*[,.]\s*(\d)/g, '$1,$2'), low = t.toLowerCase(), o = {};
    // ritmo: tempo seguido de /km
    const pc = [...low.matchAll(/(\d{1,2}:\d{2})\s*(?:min)?\s*\/\s*km/g)].map(m => tsec(m[1])).filter(v => v >= 150 && v <= 1200);
    if (pc.length) o.pace = pc[0];
    // distância
    let km = [...low.matchAll(/(\d{1,3}(?:,\d{1,2})?)\s*(km|mi)\b(?!\s*\/|\/)/g)].map(m => { const v = parseFloat(m[1].replace(',', '.')); return m[2] === 'mi' ? v * 1.609 : v }).filter(v => v > 0.2 && v < 300);
    if (!km.length) { const m = low.match(/dist[âa]ncia[^\d]{0,20}(\d{1,3},\d{1,2})/) || low.match(/(\d{1,3},\d{1,2})\s*(?:\n|\s)\s*(?:dist[âa]ncia|distance)/); if (m) km = [parseFloat(m[1].replace(',', '.'))] }
    if (!o.pace) { const m = low.match(/(\d{1,2}:\d{2})\s*(?:\n|\s)\s*(?:ritmo|pace)/) || low.match(/(?:ritmo|pace)[^\d\n]{0,25}\n?\s*(\d{1,2}:\d{2})(?!:)/); if (m && tsec(m[1]) >= 150 && tsec(m[1]) <= 1200) o.pace = tsec(m[1]) }
    if (km.length) o.km = Math.max(...km); // sempre a distância total (ignora parciais e tiros)
    // tempo: maior duração que não seja ritmo nem horário do relógio do celular
    const tm = [...low.matchAll(/(?<![\d:])(\d{1,2}:\d{2}(?::\d{2})?)(?![\d:])(?!\s*(?:min)?\s*\/\s*km)/g)].map(m => ({ s: tsec(m[1]), i: m.index }));
    const lab = low.search(/tempo|dura[çc][ãa]o|moving|elapsed|time/);
    let cand = tm.filter(x => x.s >= 120 && x.s <= 6 * 3600 && x.s !== o.pace);
    if (lab >= 0) { const near = cand.filter(x => Math.abs(x.i - lab) < 60); if (near.length) cand = near }
    if (cand.length) o.seg = Math.max(...cand.map(x => x.s));
    const fc = low.match(/(\d{2,3})\s*bpm/) || low.match(/(?:fc|frequ[êe]ncia card[íi]aca|heart rate)[^\d]{0,25}(\d{2,3})/); if (fc && +fc[1] >= 60 && +fc[1] <= 220) o.fc = +fc[1];
    const kc = low.match(/(\d[\d.]{1,5})\s*(?:kcal|cal\b|calorias)/) || low.match(/calorias[^\d]{0,20}(\d{2,4})/); if (kc) o.kcal = parseInt(kc[1].replace('.', ''));
    const el = low.match(/(?:eleva[çc][ãa]o|ganho|elev\.?)[^\d]{0,25}(\d{1,4})\s*m\b/) || low.match(/(\d{1,4})\s*m\b[^\n]{0,15}(?:eleva|ganho)/); if (el) o.alt = +el[1];
    if (km.length > 1 && o.seg && o.pace) { const der = o.seg / o.pace, k = km.find(v => Math.abs(v - der) / der < .05); if (k) o.km = k }
    fechaConta(o); if (o.km && o.seg) o.pace = o.seg / o.km; // ritmo médio do treino todo, não o do tiro
    if (!o.km && o.pace && o.seg) o.km = Math.round(o.seg / o.pace * 100) / 100;
    if (!o.seg && o.pace && o.km) o.seg = o.pace * o.km;
    if (!o.pace && o.km && o.seg) o.pace = o.seg / o.km;
    return o;
  }

  const MES = { jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
  function lerData(low) {
    let m = low.match(/\b(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[a-zç]*\.?\s*(\d{1,2}),?\s*(20\d\d)/);
    if (m) return m[3] + '-' + pad(MES[m[1]]) + '-' + pad(m[2]);
    m = low.match(/(\d{1,2})\s*(?:de\s*)?(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[a-zç]*\.?\s*(?:de\s*)?(20\d\d)/);
    if (m) return m[3] + '-' + pad(MES[m[2]]) + '-' + pad(m[1]);
    m = low.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/); if (m) return m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    return null;
  }
  // Resumo em linha (Runkeeper web/app e similares): uma linha com os rótulos e logo abaixo os valores na mesma ordem.
  function lerResumo(lines) {
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i].toLowerCase();
      if (/intervals|interval|splits|parciais|kilometers\s*$/.test(L) && !/duration|dura[çc]/.test(L)) continue;
      const pos = { km: L.search(/\b(km|dist[âa]ncia|distance|mi)\b/), dur: L.search(/duration|dura[çc][ãa]o|tempo|\btime\b/), pace: L.search(/pace|ritmo/), cal: L.search(/calor/) };
      if (Object.values(pos).filter(v => v >= 0).length < 2) continue;
      for (let j = i + 1; j <= i + 3 && j < lines.length; j++) {
        const V = lines[j].replace(/\(\s*\d{1,2}\s*\)/g, ' ');
        const toks = [...V.matchAll(/\d{1,2}:\d{2}(?::\d{2})?|\d+[.,]\d+|\d+/g)].map(m => m[0]);
        const dec = toks.filter(t => /[.,]/.test(t)), times = toks.filter(t => t.includes(':'));
        if (!dec.length && !times.length) continue;
        const o = { resumo: true };
        if (pos.km >= 0 && dec.length) { const v = parseFloat(dec[0].replace(',', '.')); if (v > 0 && v < 400) o.km = /\bmi\b/.test(L) && !/\bkm\b/.test(L) ? v * 1.609 : v }
        const ord = ['dur', 'pace'].filter(k => pos[k] >= 0).sort((a, b) => pos[a] - pos[b]);
        ord.forEach((k, n) => { const t = times[n]; if (t) { if (k === 'dur') o.seg = tsec(t); else o.pace = tsec(t) } });
        if (pos.km >= 0 && !o.km) { const ints = toks.filter(t => /^\d{2,5}$/.test(t)); if (ints.length) o.kmBruto = +ints[0] } // ponto decimal perdido na leitura
        if (o.seg && o.pace) { const der = o.seg / o.pace, cs = [o.km, o.kmBruto, o.kmBruto / 10, o.kmBruto / 100, o.kmBruto / 1000].filter(v => v > 0);
          const best = cs.sort((a, b) => Math.abs(a - der) - Math.abs(b - der))[0]; o.km = best && Math.abs(best - der) / der < 0.06 ? best : Math.round(der * 100) / 100 }
        else if (!o.km && o.kmBruto) o.km = o.kmBruto >= 100 ? o.kmBruto / 100 : o.kmBruto;
        delete o.kmBruto;
        if (pos.cal >= 0) { const last = toks.filter(t => /^\d{2,4}$/.test(t)).pop(); if (last) o.kcal = +last }
        if (o.km || o.seg) return o;
      }
    }
    return null;
  }
  // Blocos "número + nome" (Strava, Garmin, Nike, Runkeeper, Apple): casa a linha dos nomes com a dos números, acima ou abaixo
  const NOMES = [['pace', /min\s*\/\s*km|ritmo|pace/], ['km', /dist[âaã]ncia|distance|quil[oôó]metros?|kil?ometers?|(?<![\/\d,.]\s?)\bkm\b/], ['dur', /tempo|dura[çc][ãa]o|duration|\btime\b/], ['x', /calorias?|quilocalorias|\bk?cal\b|\bfc\b|freq|card[íi]aca|bpm|eleva|\belev|ganho|subida|passos|cad[êe]ncia|steps|heart/]];
  function lerPares(lines) {
    const rot = l => { l = l.toLowerCase(); if (/parcia|splits|voltas|\blaps?\b|interval/.test(l)) return []; const L = []; for (const [k, re] of NOMES) for (const m of l.matchAll(new RegExp(re.source, 'g'))) L.push([m.index, k, m.index + m[0].length]);
      L.sort((a, b) => a[0] - b[0]); return L.filter((x, i) => !i || x[0] > L[i - 1][2] + 2 || (x[1] !== L[i - 1][1] && !/ganho|freq|fc/.test(l.slice(L[i - 1][0], L[i - 1][2])))).map(x => x[1]) };
    const val = l => [...l.toLowerCase().matchAll(/\d{1,2}:\d{2}(?::\d{2})?|\d+(?:[.,]\d+)?/g)].map(m => m[0]);
    const casa = (R, V) => { if (!R.length || R.length !== V.length || !R.some(k => k !== 'x')) return null; const o = {};
      for (let i = 0; i < R.length; i++) { const v = V[i], t = v.includes(':'), sg = t ? tsec(v) : null;
        if (R[i] === 'km') { if (t) return null; o.km = parseFloat(v.replace(',', '.')); if (!/[.,]/.test(v)) o.inteiro = true } else if (R[i] === 'dur') { if (!t) return null; o.seg = sg } else if (R[i] === 'pace') { if (!t || sg < 120 || sg > 1800) return null; o.pace = sg } else if (t) return null }
      return o };
    const lados = [-1, 1].map(d => { const o = {}; let n = 0; lines.forEach((l, i) => { const c = casa(rot(l), val(lines[i + d] || '')); if (c && !val(l).length) { for (const k in c) if (o[k] == null) o[k] = c[k], n++ } }); return { o, n } });
    const { o, n } = lados[0].n > lados[1].n ? lados[0] : lados[1]; return n > 1 && (o.km || o.seg) ? fechaConta(o) : null;
  }
  // distância × ritmo = tempo. Se não fecha, tenta a vírgula perdida na leitura (470 → 4,70); se nem assim, avisa o aluno
  function fechaConta(o) {
    if (o.km && o.seg && o.pace) { const der = o.seg / o.pace, k = [o.km, o.km / 10, o.km / 100].find(v => Math.abs(v - der) / der < .05); if (k) o.km = Math.round(k * 100) / 100; else o.duvida = true }
    else if (o.km && o.seg && o.seg / o.km < 140) { delete o.seg; if (o.inteiro) o.duvida = true } // era o ritmo, não o tempo: melhor pedir ao aluno
    if (!o.seg && o.km && o.pace) { o.seg = Math.round(o.km * o.pace); o.calc = true } if (!o.km && o.seg && o.pace) o.km = Math.round(o.seg / o.pace * 100) / 100;
    delete o.inteiro; return o;
  }
  // Tabela de tiros (Intervals/Splits): várias linhas com a mesma distância curta.
  function lerTiros(txt, low) {
    if (!/interval|splits|parciais|tiros|voltas|laps/.test(low)) return null;
    const ds = [...low.matchAll(/(\d+[.,]\d+)\s*km\b(?!\s*\/)/g)].map(m => parseFloat(m[1].replace(',', '.')));
    if (ds.length < 3) return null;
    const cnt = {}; ds.forEach(v => cnt[v] = (cnt[v] || 0) + 1); const [dist, n] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    if (n < 3 || +dist > 2) return null;
    const ts = [...low.matchAll(/(?<![\d:])(\d{1,2}:\d{2})(?![\d:])/g)].map(m => tsec(m[1]));
    const tc = {}; ts.forEach(v => tc[v] = (tc[v] || 0) + 1);
    const rep = Object.keys(tc).filter(k => tc[k] >= 3).map(Number); // duração fixa da recuperação (ex.: 3:00)
    const cand = ts.filter(v => v >= 150 && v <= 720 && !rep.some(r => Math.abs(r - v) <= 2));
    const work = cand.slice().sort((a, b) => a - b).slice(0, +n); const set = work.slice();
    const paces = cand.filter(v => { const i = set.indexOf(v); if (i >= 0) { set.splice(i, 1); return true } return false });
    return { n: +n, km: +dist, paces, media: paces.length ? paces.reduce((a, b) => a + b, 0) / paces.length : null };
  }
  function lerTexto(txt) {
    txt = tempoPadrao(txt); txt = txt.replace(/^\s*[^\n]*/, l => /km|dist|ritmo|pace/i.test(l) ? l : ' '); // tira o relógio do topo da tela
    const lines = String(txt).split('\n').map(l => l.trim()).filter(Boolean), low = String(txt).toLowerCase();
    const R = lerPares(lines) || lerResumo(lines), T = lerTiros(txt, low), D = lerData(low);
    let o = R || {};
    if (!R) { // sem resumo em linha: leitura genérica, ignorando as distâncias dos tiros
      const g = lerGenerico(T ? txt.replace(/\d+[.,]\d+\s*km\b(?!\s*\/)/gi, ' ') : txt);
      o = T ? { fc: g.fc, kcal: g.kcal, alt: g.alt } : g;
    } else { const g = lerGenerico(txt); if (!o.fc) o.fc = g.fc; if (!o.alt) o.alt = g.alt; if (!o.kcal) o.kcal = g.kcal }
    if (o.km && o.seg && !o.pace) o.pace = o.seg / o.km; if (o.alt && o.alt > (o.km || 5) * 120) delete o.alt;
    if (T) o.tiros = T; if (D) o.data = D;
    return o;
  }
  window.__lerTexto = lerTexto;
  // remover uma atividade importada (print/arquivo) de um dia
  window.removerExt = function (rowId, extId) {
    for (const m of months) for (const r of m.rows) if (r.id === rowId && r.ext) {
      const kX = Math.max(0, (kmN(r.kmd) || 0) - somaK(r.ext)), mA = kmN(r.min) || 0, mX = mA ? Math.max(0, mA - somaM(r.ext)) : 0;
      r.ext = r.ext.filter(x => String(x.id) !== String(extId)); const km = somaK(r.ext) + (kX > .05 ? kX : 0), mn = mX > .05 ? somaM(r.ext) + mX : 0;
      r.kmd = km ? dec(km, 100) : ''; r.min = mn ? dec(mn, 1000) : ''; if (!r.ext.length) r.ext = null;
      if (isAth()) athFb(r); else if (typeof save === 'function') save(); renderAll(); return true }
    return false };
  document.addEventListener('click', e => { const b = e.target.closest('[data-rmext]'); if (!b) return; const [rid, xid] = b.dataset.rmext.split('|');
    if (confirm('Remover esta atividade importada? Os km do dia serão recalculados.')) removerExt(rid, xid) });
  let TESS = null;
  const loadTess = () => TESS || (TESS = new Promise((ok, no) => { if (window.Tesseract) return ok(window.Tesseract); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = () => ok(window.Tesseract); s.onerror = () => { TESS = null; no(new Error('sem internet para carregar o leitor')) }; document.head.appendChild(s) }));
  async function prepImg(file, larg) { // aumenta contraste e tamanho para ler melhor (inclusive prints em modo escuro)
    const url = URL.createObjectURL(file), im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url });
    const sc = larg ? Math.min(2, larg / im.width) : Math.min(2, 2000 / Math.max(im.width, im.height)) || 1, c = document.createElement('canvas'); c.width = im.width * sc; c.height = im.height * sc;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height), a = d.data; let sum = 0;
    for (let i = 0; i < a.length; i += 4) { const y = .3 * a[i] + .59 * a[i + 1] + .11 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = y; sum += y }
    if (sum / (a.length / 4) < 120) for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 255 - a[i]; // fundo escuro → inverte
    g.putImageData(d, 0, 0); return { c, thumb: url };
  }
  function diasRecentes() { const hoje = isoOf(new Date()), ini = isoOf(addD(new Date(), -120));
    return datedRows().filter(o => o.iso >= ini && o.iso <= hoje && (o.r.t || o.r.c)).reverse() }
  // leitura com IA no servidor (/api/print). Se não estiver disponível, cai no leitor do celular (Tesseract).
  // print longo (tela rolada) vai em pedaços: reduzido inteiro, os números ficariam ilegíveis
  async function pedacos(file) { const url = URL.createObjectURL(file), im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('não consegui abrir a imagem')); im.src = url });
    const W = im.naturalWidth, H = im.naturalHeight, alt = W * 2.3, n = Math.min(5, Math.max(1, Math.ceil((H - W * .2) / (alt - W * .2)))), h = n === 1 ? H : (H + (n - 1) * W * .2) / n, out = [];
    for (let i = 0; i < n; i++) { const y = i * (h - W * .2), sc = Math.min(1, 1700 / Math.max(W, h)), c = document.createElement('canvas'); c.width = Math.round(W * sc); c.height = Math.round(h * sc); c.getContext('2d').drawImage(im, 0, y, W, h, 0, 0, c.width, c.height); out.push(c.toDataURL('image/jpeg', .85)) }
    URL.revokeObjectURL(url); return out }
  const TIPOS = { corrida: 'Run', caminhada: 'Walk', bike: 'Ride', academia: 'Workout', outro: 'Workout' };
  function daIA(d) { const o = { tipo: TIPOS[d.tipo] || 'Run' };
    if (d.km > 0 && d.km < 400) o.km = d.km; if (d.tempo_seg > 0 && d.tempo_seg < 86400) o.seg = d.tempo_seg; if (d.pace_seg_km > 0) o.pace = d.pace_seg_km;
    if (d.duvida) o.duvida = true; if (o.km && o.seg && o.pace && Math.abs(o.seg / o.km - o.pace) / o.pace > .05) o.duvida = true; // os três números do print têm de fechar entre si
    if (!o.km && o.seg && o.pace) o.km = Math.round(o.seg / o.pace * 100) / 100; if (!o.seg && o.km && o.pace) { o.seg = Math.round(o.km * o.pace); o.calc = true }
    if (d.fc_media >= 40 && d.fc_media <= 230) o.fc = d.fc_media; if (d.kcal > 0) o.kcal = d.kcal; if (d.elevacao_m >= 0 && d.elevacao_m != null) o.alt = d.elevacao_m;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) o.data = d.data;
    if (d.tiros && d.tiros.n >= 2 && d.tiros.km > 0) { const P = (d.tiros.paces_seg_km || []).filter(v => v > 60 && v < 1500); o.tiros = { n: d.tiros.n, km: d.tiros.km, paces: P, media: P.length ? P.reduce((a, b) => a + b, 0) / P.length : null } }
    return o }
  function juntar(L) { const out = []; for (const o of L) { const j = out.find(x => (!x.data || !o.data || x.data === o.data) && ((x.km && o.km || x.seg && o.seg) ? quase(x.km, o.km, .02) && quase(x.seg, o.seg, .03) : !(x.km || x.seg) || !(o.km || o.seg))); if (j) { for (const k in o) if (j[k] == null) j[k] = o[k] } else out.push({ ...o }) } return out }
  async function lerComIA(files, diz) {
    const imgs = []; for (const f of files) imgs.push(...await pedacos(f)); const lotes = []; let lote = [], tam = 0; // o servidor aceita até 4,5 MB por envio
    for (const u of imgs) { if (lote.length && (lote.length >= 8 || tam + u.length > 38e5)) { lotes.push(lote); lote = []; tam = 0 } lote.push(u); tam += u.length } if (lote.length) lotes.push(lote);
    const L = []; for (let i = 0; i < lotes.length; i++) { if (lotes.length > 1) diz(`Lendo os prints… parte ${i + 1} de ${lotes.length}`);
      for (let t = 0; ; t++) { const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 60000);
        try { const r = await fetch('/api/print', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ imgs: lotes[i] }), signal: ctl.signal });
          const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) { const e = new Error(j.erro || 'falha na leitura'); e.status = r.status; throw e }
          const d = j.dados || {}; L.push(...(Array.isArray(d.atividades) ? d.atividades : d.e_atividade === false ? [] : [d]).map(daIA)); break }
        catch (e) { if (t || e.status === 503 || e.status === 403 || e.name === 'AbortError') throw e; await new Promise(k => setTimeout(k, e.status === 429 ? 4000 : 1200)) } finally { clearTimeout(to) } } }
    return juntar(L) }
  async function lerNoCelular(fs, diz) { diz('Carregando leitor…'); const T = await loadTess(), tx = [];
    // número muito grande (Nike) ou muito pequeno se perde num tamanho só: se faltar km ou tempo, lê de novo em outros tamanhos
    for (let i = 0; i < fs.length; i++) { let melhor = null; for (const larg of [0, 500, 1500]) { const { c } = await prepImg(fs[i], larg);
      const r = await Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('a leitura demorou demais')), 90000)), T.recognize(c, 'por+eng', { logger: x => { if (x.status === 'recognizing text') diz(`Lendo print ${i + 1} de ${fs.length}… ${Math.round(x.progress * 100)}%`) } })]).catch(e => { if (melhor == null) throw e; return null }); if (!r) break;
      const o = lerTexto(r.data.text), nt = (o.km ? 2 : 0) + (o.seg ? 2 : 0) - (o.duvida ? 1 : 0) - (o.calc ? 1 : 0); if (!melhor || nt > melhor.nt) melhor = { nt, t: r.data.text }; if (nt >= 4 || o.tiros) break }
      tx.push(melhor.t) }
    window.__ocrTxt = tx.join('\n'); return porTexto(tx) }
  function porTexto(tx) { const L = tx.map(lerTexto), cheias = juntar(L.filter(o => o.km && o.seg)); if (cheias.length > 1) return cheias; const o = lerTexto(tx.join('\n')); return o.km || o.seg || o.tiros ? [{ ...o, ...(cheias[0] ? { km: cheias[0].km, seg: cheias[0].seg, pace: cheias[0].pace } : {}) }] : [] }
  window.__print = { daIA, juntar, porTexto, pedacos, prepImg };
  function openPrint() {
    const old = document.getElementById('pr-m'); if (old) old.remove();
    const ds = diasRecentes(), hoje = isoOf(new Date()), desc = o => typeKey(o.r.t) === 'descanso', fr = (typeof FBROW !== 'undefined' && FBROW) || null, def = ((fr && ds.find(o => o.r.id === fr.id)) || ds.find(o => o.iso === hoje && !desc(o) && !(o.r.ext || []).length) || ds.find(o => o.iso === hoje && !desc(o)) || ds.find(o => !desc(o)) || ds[0] || { r: {} }).r;
    const m = document.createElement('div'); m.id = 'pr-m'; m.className = 'prm'; let AT = [{}], lendo = false; const base = Date.now();
    m.innerHTML = `<div class="prb" role="dialog" aria-modal="true" aria-label="Enviar print do treino"><div class="eyebrow">Print do treino</div><h2 style="margin:4px 0 8px">Anexar print</h2>
      <p style="color:var(--mute);font-size:14px;margin:0 0 10px">Envie a tela de resumo da atividade, com distância e tempo. Pode mandar vários prints de uma vez.</p>
      <label class="btn b-ok" style="display:inline-block;cursor:pointer">📷 Escolher print(s)<input type="file" id="pr-f" accept="image/*" multiple hidden></label>
      <div id="pr-th" class="prth"></div><div id="pr-st" role="status" style="font-size:14px;color:var(--mute);margin:10px 0"></div><div id="pr-l"></div>
      <p style="font-size:12px;color:var(--mute)">Confira os números antes de salvar e corrija se algum vier errado.</p>
      <div class="row" style="margin-top:8px"><button class="btn b-ok" id="pr-ok">Salvar no treino</button><button class="btn" id="pr-x">Cancelar</button></div></div>`;
    document.body.appendChild(m); const $ = id => document.getElementById(id), diz = (t, c) => { $('pr-st').textContent = t; $('pr-st').style.color = c || '' }, br = v => String(Math.round(v * 100) / 100).replace('.', ',');
    const linhaDe = id => (ds.find(o => o.r.id === id) || {}).r, el = i => m.querySelector(`.prat[data-i="${i}"]`);
    function desenha() {
      $('pr-l').innerHTML = AT.map((o, i) => `<div class="prat" data-i="${i}">${AT.length > 1 ? `<h3>Atividade ${i + 1}<button type="button" class="mini ghost" data-tira="${i}">tirar</button></h3>` : ''}<div class="prg">
        <label>Dia do treino<select data-k="dia">${ds.map(d => `<option value="${esc(d.r.id)}" data-iso="${d.iso}">${d.iso.slice(8)}/${d.iso.slice(5, 7)} · ${desc(d) ? 'Descanso (treino extra)' : esc(d.r.t || 'Treino')}${(d.r.ext || []).length ? ' · já tem print' : ''}</option>`).join('') || '<option value="">Nenhum treino nos últimos meses</option>'}</select></label>
        <label class="cheia">Distância (km)<input data-k="km" inputmode="decimal" placeholder="Ex.: 5,02"></label><div class="cheia" style="font-size:12px;color:var(--mute)">Tempo<div class="hms" data-k="t">${HMS}</div></div>
        <label>Ritmo médio (/km)<input data-k="p" placeholder="automático" readonly tabindex="-1"></label><label>FC média (bpm)<input data-k="fc" inputmode="numeric"></label><label>Calorias<input data-k="kc" inputmode="numeric"></label><label>Elevação (m)<input data-k="el" inputmode="numeric"></label></div>
        ${o.tiros ? `<p style="font-size:13px;margin:10px 0 0"><b>Tiros:</b> ${o.tiros.n} × ${br(o.tiros.km)} km${o.tiros.media ? ' · ritmo médio ' + fmtT(o.tiros.media) + '/km' : ''}</p>` : ''}<p class="prav" hidden></p><div class="prja"></div></div>`).join('');
      AT.forEach((o, i) => { const e = el(i), g = k => e.querySelector(`[data-k="${k}"]`), op = o.dia ? { r: { id: o.dia } } : o.data ? ds.find(d => d.iso === o.data && d.r.id === def.id) || ds.find(d => d.iso === o.data && !desc(d)) || ds.find(d => d.iso === o.data) : null; o.semDia = !!o.data && !op; o.dia = op ? op.r.id : def.id || '';
        g('dia').value = o.dia; if (o.km) g('km').value = br(o.km); porHms(g('t'), o.seg); if (o.fc) g('fc').value = Math.round(o.fc); if (o.kcal) g('kc').value = Math.round(o.kcal); if (o.alt) g('el').value = Math.round(o.alt); confere(i) }) }
    // relê a tela para a memória, mostra o ritmo, os avisos e pergunta o que fazer se o dia já tem registro
    function confere(i) { const o = AT[i], e = el(i), g = k => e.querySelector(`[data-k="${k}"]`), int = k => { const v = g(k).value.replace(/[^\d]/g, ''); return v ? +v : null };
      o.dia = g('dia').value; o.km = kmN(g('km').value) || null; o.seg = lerHms(g('t')); o.fc = int('fc'); o.kcal = int('kc'); o.alt = int('el'); g('p').value = o.km && o.seg ? fmtT(o.seg / o.km) + '/km' : '';
      const rit = o.km && o.seg ? o.seg / o.km : null, av = [o.semDia ? `O print é de ${o.data.slice(8)}/${o.data.slice(5, 7)}, mas não achei treino nesse dia. Confira o dia.` : '', o.duvida ? 'Não tive certeza desses números. Compare com o print.' : '', o.calc ? 'O tempo não aparece no print: calculei pelo ritmo.' : '', rit && o.tipo !== 'Ride' && (rit < 140 || rit > 1500) ? 'Esse ritmo não parece certo. Confira a distância e o tempo.' : ''].filter(Boolean);
      const p = e.querySelector('.prav'); p.hidden = !av.length; p.textContent = av.join(' ');
      const r = linhaDe(o.dia), J = e.querySelector('.prja'), outro = AT.slice(0, i).some(x => x.dia === o.dia); if (!r || outro) { J.innerHTML = ''; o.modo = 'soma'; return }
      const A = runAgg(r), kA = A.km, mA = A.min; if (!kA && !mA) { J.innerHTML = ''; o.modo = 'troca'; return }
      const rp = (r.ext || []).find(x => mesma(x, { km: o.km, min: o.seg ? o.seg / 60 : 0 })); if (rp && (o.km || o.seg)) { if (!o.escolheu) o.modo = 'igual'; J.innerHTML = `Esse print parece já estar neste treino (<b>${[rp.km ? br(rp.km) + ' km' : '', rp.min ? fmtT(rp.min * 60) : ''].filter(Boolean).join(' · ')}</b>).<div><button type="button" data-modo="igual" aria-pressed="${o.modo !== 'soma'}">É o mesmo<br><b>não somar</b></button><button type="button" data-modo="soma" aria-pressed="${o.modo === 'soma'}">É outro treino<br><b>somar</b></button></div>`; return }
      const igual = mesma({ km: kA, min: mA }, { km: o.km, min: o.seg ? o.seg / 60 : 0 }) || (kA && o.km && quase(kA, o.km, .03)) || !(r.ext || []).length; if (!o.escolheu || o.modo === 'igual') o.modo = igual ? 'troca' : 'soma'; const tx = (k, s) => [k ? br(k) + ' km' : '', s ? fmtT(s) : ''].filter(Boolean).join(' · ');
      J.innerHTML = `Esse treino já tem <b>${tx(kA, mA * 60)}</b>.<div><button type="button" data-modo="soma" aria-pressed="${o.modo === 'soma'}">Somar<br><b>${tx(kA + (o.km || 0), mA * 60 + (o.seg || 0))}</b></button><button type="button" data-modo="troca" aria-pressed="${o.modo === 'troca'}">Trocar por<br><b>${tx(o.km || kA, o.seg || mA * 60)}</b></button></div>` }
    const todos = () => AT.forEach((_, i) => confere(i));
    desenha(); $('pr-l').addEventListener('input', e => { const o = AT[+e.target.closest('.prat').dataset.i]; o.duvida = o.calc = false; if (e.target.dataset.k === 'dia') { o.semDia = false; o.escolheu = false } avisou = false; todos() });
    $('pr-l').addEventListener('click', e => { const t = e.target.closest('[data-tira]'), q = e.target.closest('[data-modo]'); if (t) { AT.splice(+t.dataset.tira, 1); desenha() } if (q) { const o = AT[+q.closest('.prat').dataset.i]; o.modo = q.dataset.modo; o.escolheu = true; todos() } });
    let avisou = false; $('pr-x').onclick = () => m.remove(); m.onclick = e => { if (e.target === m && !AT.some(o => o.km || o.seg) && !lendo) m.remove() }; // toque fora não descarta números já lidos
    $('pr-f').onchange = async e => {
      const fs = [...e.target.files]; if (!fs.length || lendo) return; e.target.value = ''; lendo = true; avisou = false; $('pr-ok').disabled = true; $('pr-th').innerHTML = '';
      fs.forEach((f, i) => $('pr-th').insertAdjacentHTML('beforeend', `<img src="${URL.createObjectURL(f)}" alt="print ${i + 1}">`));
      let L = null, via = 'IA', erro = ''; diz(fs.length > 1 ? 'Lendo os prints…' : 'Lendo o print…');
      try { L = await lerComIA(fs, diz) } catch (er) { console.warn('IA:', er.message) }
      if (!L) { via = 'celular'; try { L = await lerNoCelular(fs, diz) } catch (er) { L = []; erro = er.message } }
      lendo = false; if (!document.body.contains(m)) return; $('pr-ok').disabled = false; const bons = L.filter(o => o.km || o.seg), so = L.find(o => o.tiros);
      AT = bons.length ? bons : [so || {}]; desenha(); const falta = bons.some(o => !o.km || !o.seg);
      if (bons.length) diz((bons.length > 1 ? `Achei ${bons.length} atividades. Confira os números de cada uma` : 'Pronto! Confira os números') + (via === 'celular' ? ' com atenção (leitura feita no celular)' : '') + '.' + (falta ? ' Faltou a distância ou o tempo: preencha o campo vazio.' : ''), falta ? '#e0a92e' : 'var(--green)');
      else diz(so ? 'Li os tiros, mas falta o resumo do treino. Envie também o print com a distância e o tempo totais, ou preencha abaixo.' : erro ? 'Não consegui ler (' + erro + '). Preencha a distância e o tempo abaixo.' : 'Não achei a distância e o tempo nesse print. Envie a tela de resumo da atividade ou preencha abaixo.', '#e0a92e') };
    $('pr-ok').onclick = async () => { todos(); const V = AT.filter(o => o.km || o.seg);
      if (!V.length) return diz('Preencha a distância e o tempo.', 'var(--red)'); if (V.some(o => !o.dia)) return diz('Escolha o dia do treino.', 'var(--red)');
      if (!avisou && V.some(o => (!o.km && !/Workout/.test(o.tipo || '')) || !o.seg)) { avisou = true; return diz('Falta ' + (V.some(o => !o.seg) ? 'o tempo' : 'a distância') + '. Preencha, ou toque em Salvar de novo para enviar assim.', '#e0a92e') }
      const du = V.find(o => o.duvida || (o.km && o.seg && o.tipo !== 'Ride' && (o.seg / o.km < 140 || o.seg / o.km > 1500))); if (du && !du.conferiu) { du.conferiu = true; return diz('Não tive certeza desses números. Compare com o print e toque em Salvar de novo se estiverem certos.', '#e0a92e') }
      const b = $('pr-ok'); b.disabled = true; b.textContent = 'Salvando…';
      const r = aplicarAtividades(V.map((o, i) => { const iso = (ds.find(d => d.r.id === o.dia) || {}).iso; return { id: 'p' + base + '-' + i, rowId: o.dia, src: 'print', tipo: o.tipo || 'Run', nome: 'Print', data: iso, modo: o.salvo ? 'igual' : o.modo, km: o.km || 0, min: o.seg ? Math.round(o.seg / 60 * 1000) / 1000 : 0, fc: o.fc, kcal: o.kcal, alt: o.alt, tiros: o.tiros || null } }));
      if (r.n < V.length) { b.disabled = false; b.textContent = 'Salvar no treino'; return diz('Não achei esse treino na planilha. Escolha outro dia.', 'var(--red)') }
      V.forEach(o => o.salvo = true); const okk = await r.salvo; // se precisar tentar de novo, não soma duas vezes
      if (!okk) { b.disabled = false; b.textContent = 'Tentar salvar de novo'; return diz('Não consegui enviar ao treinador. Os números continuam aqui: toque para tentar de novo.', 'var(--red)') }
      m.remove(); setMsg('fi-msg', ''); V.forEach(o => fbDoPrint(o.dia)); const kT = V.reduce((t, o) => t + (o.km || 0), 0);
      if (typeof flash === 'function') flash(okk === 'fila' ? 'Salvo no aparelho. Envia quando a internet voltar.' : 'Treino salvo ✓ ' + (kT ? br(kT) + ' km' : '')) };
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-print-open]')) openPrint() });
const setMsg=(id,t)=>{MSG[id]=t;const m=document.getElementById(id);if(m)m.textContent=t};
  // ---------------- TELA "CONEXÕES" ----------------
  function renderCfg() {
    const R = document.getElementById('cfg-root'); if (!R || !CURATH) return;
    const st = CURATH.strava, pu = CURATH.push || (CURATH.fb && CURATH.fb._push), ath = isAth(), hs = (pu && pu.horas) || PADRAO;
    R.innerHTML = `<div class="card"><div class="eyebrow" style="color:#fc4c02">Print do Strava / ASICS Runkeeper</div>
      <p>Terminou o treino? Tire um print da tela de resumo da atividade e envie aqui. O app lê distância, tempo, ritmo, frequência cardíaca e calorias e lança no treino do dia.</p>
      ${ath ? '<button class="btn b-ok" data-print-open style="background:#fc4c02;border-color:#fc4c02">📷 Enviar print</button>' : '<p style="color:var(--mute)">O aluno envia pelo app dele.</p>'}</div>
      ${st && st.rt ? `<div class="card" style="margin-top:14px"><div class="eyebrow">Strava conectado</div><p>Conta ${esc(st.nome || '')}. Última sincronização: ${st.ult ? new Date(st.ult).toLocaleString('pt-BR') : 'ainda não'}</p>${ath ? '<div class="row"><button class="btn" id="st-sync">Sincronizar</button><button class="btn" id="st-off">Desconectar</button></div>' : ''}<div id="st-msg" style="font-size:13px;color:var(--mute);margin-top:8px">${esc(MSG['st-msg']||'')}</div></div>` : ''}
      <div class="card" style="margin-top:14px"><div class="eyebrow">Arquivo GPX / TCX (Garmin, Runkeeper e outros)</div>
      <p>Exporte a atividade em arquivo <b>GPX</b> ou <b>TCX</b> e envie aqui: o app lê distância, tempo e data e lança no treino do dia.</p>
      <p style="color:var(--mute);font-size:13px">Opcional: mais preciso que o print. No Runkeeper: site runkeeper.com → atividade → ⚙ → "Exportar GPX".</p>
      ${ath ? '<label class="btn" style="display:inline-block;cursor:pointer">Escolher arquivo(s)<input type="file" id="fi-gpx" accept=".gpx,.tcx,application/gpx+xml" multiple hidden></label>' : ''}
      <div id="fi-msg" style="font-size:13px;color:var(--mute);margin-top:8px">${esc(MSG['fi-msg']||'')}</div></div>
      <div class="card" style="margin-top:14px"><div class="eyebrow">Lembretes no celular</div>
      <p>${pu && pu.tokens && pu.tokens.length ? 'Lembretes <b>ativados</b>. Você recebe o treino do dia nos horários abaixo (só nos dias com treino e enquanto não marcar como feito).' : 'Receba no celular o treino do dia e um lembrete para enviar o feedback.'}</p>
      ${HORAS.map(([h, l]) => `<label style="display:block;margin:6px 0"><input type="checkbox" data-hora="${h}" ${hs.includes(h) ? 'checked' : ''} ${ath ? '' : 'disabled'}> ${l}</label>`).join('')}
      ${ath ? (pu && pu.tokens && pu.tokens.length ? '<button class="btn" id="pu-save">Salvar horários</button> <button class="btn" id="pu-on">Ativar neste aparelho</button>' : '<button class="btn b-ok" id="pu-on">Ativar lembretes</button>') : ''}
      <div id="pu-msg" style="font-size:13px;color:var(--mute);margin-top:8px">${esc(MSG['pu-msg']||'')}</div></div>`;
  }
  document.addEventListener('click', async e => {
    const id = e.target.id;
    if (id === 'st-on') location.href = '/api/strava?a=start';
    if (id === 'st-sync') syncStrava(true);
    if (id === 'st-off' && confirm('Desconectar o Strava? As atividades já importadas continuam no app.')) { CURATH.strava = null; await doc().update({ strava: FV.delete() }); renderCfg() }
    if (id === 'pu-on') ativarPush();
    if (id === 'pu-go') { const b = document.querySelector('#aluno .tabs [data-t="a-cfg"]'); b && b.click(); setTimeout(ativarPush, 200) }
    if (id === 'pu-save') salvarHoras();
  });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'fi-gpx') return; const acts = [], erros = [];
    for (const f of e.target.files) { try { acts.push(parseArquivo(await f.text(), f.name)) } catch (er) { erros.push(f.name + ' (' + er.message + ')') } }
    const r = aplicarAtividades(acts);
    setMsg('fi-msg', (r.n ? r.n + ' atividade(s) lançada(s) no treino do dia. ' : '') + (r.sem ? r.sem + ' sem dia correspondente na planilha. ' : '') + (erros.length ? 'Não li: ' + erros.join(', ') : '') || 'Nada novo para importar.');
    e.target.value = '';
  });


  // ---------------- NOTIFICAÇÕES DO TREINADOR ----------------
  let CPUSH = null, CPUSH_OK = false;
  async function carregaCoach() { if (CPUSH_OK || typeof AUTH === 'undefined' || !AUTH.currentUser) return; CPUSH_OK = true;
    try { const d = await FS.collection('users').doc(AUTH.currentUser.uid).get(); CPUSH = (d.exists && d.data().push) || null } catch (e) { } renderCoachPush() }
  function renderCoachPush() {
    if (typeof ROLE === 'undefined' || ROLE !== 'coach') return; const al = document.getElementById('h-alunos'); if (!al) return;
    let c = document.getElementById('cp-card'); if (!c) { c = document.createElement('div'); c.className = 'card'; c.id = 'cp-card'; al.closest('.card').after(c) }
    const on = CPUSH && CPUSH.tokens && CPUSH.tokens.length, hs = (CPUSH && CPUSH.horas) || [12], fbk = !CPUSH || CPUSH.feedback !== false;
    c.innerHTML = `<h3>🔔 Notificações no celular</h3><p style="font-size:13px;color:var(--mute);margin:4px 0 8px">${on ? '<b style="color:var(--green)">Ativadas</b> neste(s) aparelho(s).' : 'Receba no seu celular o que os alunos estão fazendo.'}</p>
      <label style="display:block;margin:6px 0"><input type="checkbox" id="cp-fb" ${fbk ? 'checked' : ''}> Quando um aluno enviar o feedback do treino (feito/não feito, esforço, km)</label>
      <label style="display:block;margin:6px 0"><input type="checkbox" data-chora="12" ${hs.includes(12) ? 'checked' : ''}> Resumo do dia às 12h (treinos de hoje de cada aluno)</label>
      <label style="display:block;margin:6px 0"><input type="checkbox" data-chora="22" ${hs.includes(22) ? 'checked' : ''}> Resumo às 22h (quem treinou e quem ficou pendente)</label>
      <div class="row" style="margin-top:8px">${on ? '<button class="btn" id="cp-save">Salvar</button> ' : ''}<button class="btn b-ok" id="cp-on">${on ? 'Ativar neste aparelho' : 'Ativar notificações'}</button></div>
      <div id="cp-msg" style="font-size:13px;color:var(--mute);margin-top:8px">${esc(MSG['cp-msg'] || '')}</div>`;
  }
  async function obterToken(say) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), inst = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (ios && !inst) { say('No iPhone: toque em Compartilhar → "Adicionar à Tela de Início", abra o ATP pelo ícone e ative aqui.'); return null }
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await firebase.messaging.isSupported())) { say('Este navegador não aceita notificações. Use o Chrome (Android/computador) ou o app na Tela de Início (iPhone).'); return null }
    if (await Notification.requestPermission() !== 'granted') { say('Permissão negada. Libere as notificações do ATP nas configurações do aparelho.'); return null }
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    return await firebase.messaging().getToken({ vapidKey: VAPID, serviceWorkerRegistration: reg });
  }
  const coachPrefs = () => ({ horas: [...document.querySelectorAll('[data-chora]:checked')].map(i => +i.dataset.chora), feedback: document.getElementById('cp-fb').checked });
  async function salvarCoach(tk) { const say = t => setMsg('cp-msg', t);
    const p = Object.assign({ tokens: (CPUSH && CPUSH.tokens) || [], tz: 'America/Sao_Paulo' }, coachPrefs()); if (tk) p.tokens = [...new Set([...p.tokens, tk])].slice(-5);
    await FS.collection('users').doc(AUTH.currentUser.uid).set({ role: 'coach', email: AUTH.currentUser.email || '', push: p }, { merge: true }); CPUSH = p; renderCoachPush(); say(tk ? 'Notificações ativadas ✓' : 'Preferências salvas ✓') }
  document.addEventListener('click', async e => {
    if (e.target.id === 'cp-save') { try { await salvarCoach(null) } catch (er) { setMsg('cp-msg', 'Não consegui salvar: ' + er.message) } }
    if (e.target.id === 'cp-on') { const say = t => setMsg('cp-msg', t); try { const tk = await obterToken(say); if (tk) await salvarCoach(tk) } catch (er) { say('Não consegui ativar: ' + er.message) } }
  });
  // retorno do Strava (#strava=...)
  let PEND = null;
  if (location.hash.startsWith('#strava=')) { const v = decodeURIComponent(location.hash.slice(8)); history.replaceState(null, '', location.pathname + location.search);
    if (v === 'erro') PEND = 'erro'; else try { PEND = JSON.parse(atob(v)) } catch (e) { PEND = 'erro' } }
  let synced = false;
  // ---------------- DOR OU INCÔMODO: aluno avisa, treinador recebe como urgente ----------------
  const dores = a => Object.entries((a && a.fb && a.fb._dor) || {}).filter(([, x]) => x && x.txt).sort((x, y) => y[1].em - x[1].em);
  const quando = t => { const d = new Date(t), h = pad(d.getHours()) + ':' + pad(d.getMinutes()); return isoOf(d) === isoOf(new Date()) ? 'hoje às ' + h : pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' às ' + h };
  const PEND_DOR = 'atp-dor-pend';
  // pede o envio na hora; se falhar, tenta de novo ao abrir o app, e a tarefa agendada cobre o resto
  let avisando = false;
  async function avisaCoach() { if (avisando || !isAth() || !navigator.onLine || !AUTH.currentUser) return; let p = null; try { p = localStorage.getItem(PEND_DOR) } catch (e) { } if (!p) return; avisando = true;
    try { const r = await fetch('/api/alerta', { method: 'POST', headers: { authorization: 'Bearer ' + await AUTH.currentUser.getIdToken() } }); if (r.ok || r.status === 503) localStorage.removeItem(PEND_DOR) } catch (e) { } finally { avisando = false } }
  function renderDor() { const el = document.getElementById('a-dor'); if (!el) return;
    if (!document.getElementById('dor-tx')) el.innerHTML = '<div class="dor"><label for="dor-tx">Sentindo alguma dor ou incômodo?</label><textarea id="dor-tx" rows="1" maxlength="300" placeholder="Ex.: dor no joelho direito ao correr"></textarea><button type="button" class="btn b-ok" id="dor-go" hidden>Avisar meu treinador</button><div id="dor-st" role="status"></div></div>';
    const L = dores(CURATH).filter(([, x]) => Date.now() - x.em < 864e5).slice(0, 2);
    document.getElementById('dor-st').innerHTML = L.map(([, x]) => `<p>${x.visto ? '✓ Seu treinador viu' : '✓ Aviso registrado'} (${quando(x.em)}): <b>${esc(x.txt)}</b></p>`).join('') + (L.length ? '<p>Dor forte, dor no peito, falta de ar ou tontura: pare o treino e procure atendimento médico.</p>' : '') }
  document.addEventListener('input', e => { if (e.target.id === 'dor-tx') document.getElementById('dor-go').hidden = !e.target.value.trim() });
  let DORC = null, vistosDor = null; // treinador: avisos de todos os alunos, ao vivo
  function renderDorCoach() { const el = document.getElementById('c-dor'); if (!el || !DORC) return;
    el.innerHTML = DORC.map(x => `<div class="dorc"><div><small>URGENTE</small><b>${esc(x.nome)}</b> · ${quando(x.em)}<p>${esc(x.txt)}</p></div><div class="row"><button type="button" class="btn" data-dor-abre="${esc(x.id)}">Abrir planilha</button><button type="button" class="btn b-ok" data-dor-visto="${esc(x.id)}|${esc(x.k)}">Marcar como visto</button></div></div>`).join('') }
  let ouvindo = false;
  function ouveDor() { if (ouvindo || typeof ROLE === 'undefined' || ROLE !== 'coach') return; ouvindo = true;
    FS.collection('athletes').onSnapshot(q => { const T = [];
      q.docs.forEach(d => { const v = d.data(), a = ATHS.find(z => z.id === d.id); if (a) { a.fb = a.fb || {}; a.fb._dor = (v.fb && v.fb._dor) || {} } for (const [k, x] of dores(v)) if (!x.visto) T.push({ id: d.id, k, nome: v.nome || 'Aluno', em: x.em, txt: x.txt }) });
      DORC = T.sort((a, b) => b.em - a.em); const novo = vistosDor && DORC.find(x => !vistosDor.has(x.id + x.k)); vistosDor = new Set([...(vistosDor || []), ...DORC.map(x => x.id + x.k)]); renderDorCoach();
      if (novo) { if (typeof beep === 'function') beep(); if (document.visibilityState === 'visible' && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.showNotification('🔴 URGENTE: ' + novo.nome.split(' ')[0] + ' está sentindo algo', { body: novo.txt, icon: '/img/icon-192.png', tag: 'dor-' + novo.k })).catch(() => { }) }
    }, () => { ouvindo = false }) }
  document.addEventListener('click', async e => {
    if (e.target.id === 'dor-go') { const t = document.getElementById('dor-tx'), txt = t.value.trim(), b = e.target; if (!txt) return; if (!isAth()) return flash('Só o aluno envia este aviso.');
      b.disabled = true; const em = Date.now(), k = 'd' + em.toString(36), x = { em, txt }; try { localStorage.setItem(PEND_DOR, k) } catch (er) { }
      let falhou = false; const p = doc().update({ ['fb._dor.' + k]: x }).then(() => { avisaCoach(); return true }).catch(() => { falhou = true; return false });
      const ok = await Promise.race([p, new Promise(r => setTimeout(() => r('fila'), navigator.onLine ? 9000 : 300))]); b.disabled = false;
      if (falhou || !ok) return flash('Não consegui enviar. Tente de novo ou fale direto com seu treinador.');
      CURATH.fb = CURATH.fb || {}; (CURATH.fb._dor = CURATH.fb._dor || {})[k] = x; t.value = ''; b.hidden = true; renderDor(); flash(ok === 'fila' ? 'Sem internet: o aviso sai quando a conexão voltar.' : 'Aviso enviado ao seu treinador ✓'); return }
    const v = e.target.closest('[data-dor-visto]'), ab = e.target.closest('[data-dor-abre]');
    if (v) { const [id, k] = v.dataset.dorVisto.split('|'); v.disabled = true; try { await FS.collection('athletes').doc(id).update({ ['fb._dor.' + k + '.visto']: Date.now() }); DORC = DORC.filter(x => !(x.id === id && x.k === k)); renderDorCoach() } catch (er) { v.disabled = false; flash('Não consegui salvar. Tente de novo.') } }
    if (ab) { const c = document.querySelector(`#h-alunos [data-aid="${CSS.escape(ab.dataset.dorAbre)}"]`); if (c) c.click(); goTab('plan') } });
  window.addEventListener('online', () => setTimeout(avisaCoach, 4000));
  window.renderExtras = function () {
    if (!CURATH) return; renderDor(); ouveDor(); avisaCoach();
    if (!CURATH.push && CURATH.fb && CURATH.fb._push) CURATH.push = { ...CURATH.fb._push };
    if (PEND && isAth() && AID) { const p = PEND; PEND = null;
      if (p === 'erro') alert('A conexão com o Strava foi cancelada ou falhou.');
      else { CURATH.strava = { rt: p.rt, nome: p.nome || '', id: p.id || null, ult: 0 }; doc().update({ strava: CURATH.strava }).then(() => { syncStrava(true) }) }
      setTimeout(() => { const b = document.querySelector('#aluno .tabs [data-t="a-cfg"]'); b && b.click() }, 300) }
    renderRel(); renderCfg(); carregaCoach(); renderCoachPush();
    { const pu = CURATH.push, H = document.getElementById('hoje'); let bn = document.getElementById('pu-banner');
      const need = isAth() && !(pu && pu.tokens && pu.tokens.length);
      if (need && H && !bn) { bn = document.createElement('div'); bn.id = 'pu-banner'; bn.className = 'card'; bn.style.cssText = 'margin-bottom:12px;display:flex;gap:10px;align-items:center;justify-content:space-between;border-color:var(--green)';
        bn.innerHTML = '<div><b>🔔 Lembretes do treino</b><div style="font-size:13px;color:var(--mute)">Receba no celular o treino do dia (12h, 18h e 22h).</div></div><button class="btn b-ok" id="pu-go">Ativar</button>'; H.prepend(bn) }
      if (!need && bn) bn.remove() }
    if (!synced && isAth()) { synced = true; setTimeout(() => syncStrava(false), 1500) }
  };
  try { if (CURATH) window.renderExtras() } catch (e) { }
})();
