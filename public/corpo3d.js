// ---------- CORPO 3D ----------
// Malha humana (MakeHuman/MPFB, domínio público CC0) deformada até cada circunferência bater com a fita métrica.
// 1) núcleo de geometria (sem dependências)  2) visualização com Three.js  → window.ATPCorpo
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- leitura do arquivo ----------
  function parse(buf) {
    const dv = new DataView(buf), hl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
    let o = 8 + hl; const rd = (T, n) => { const a = new T(buf, o, n); o += n * T.BYTES_PER_ELEMENT; o = (o + 3) & ~3; return a; };
    const M = { H, fv: rd(Uint16Array, H.nf * 4), ft: rd(Uint16Array, H.nf * 4), uv: rd(Uint16Array, H.nt * 2), arm: rd(Uint8Array, H.nv), sx: {} };
    for (const s of ['M', 'F']) { const S = { b: rd(Int16Array, H.nv * 3) }; for (const k of ['w1', 'w0', 'm1', 'm0']) S[k] = rd(Int16Array, H.nv * 3); M.sx[s] = S; }
    return M;
  }

  // ---------- subdivisão Catmull-Clark (deixa a malha lisa) ----------
  function topology(F, nv, linear) {
    const nf = F.length / 4, map = new Map(), ea = [], eb = [], ef0 = [], ef1 = [], fe = new Uint32Array(F.length);
    for (let f = 0; f < nf; f++) for (let i = 0; i < 4; i++) {
      const a = F[f * 4 + i], b = F[f * 4 + (i + 1) % 4], k = a < b ? a * 65536 + b : b * 65536 + a; let e = map.get(k);
      if (e === undefined) { e = ea.length; map.set(k, e); ea.push(a); eb.push(b); ef0.push(f); ef1.push(-1); } else if (ef1[e] < 0) ef1[e] = f;
      fe[f * 4 + i] = e;
    }
    const ne = ea.length, Q = new Uint32Array(nf * 16); let q = 0;
    for (let f = 0; f < nf; f++) for (let i = 0; i < 4; i++) { Q[q++] = F[f * 4 + i]; Q[q++] = nv + fe[f * 4 + i]; Q[q++] = nv + ne + f; Q[q++] = nv + fe[f * 4 + (i + 3) % 4]; }
    const val = new Uint16Array(nv), bd = new Uint8Array(nv); for (let e = 0; e < ne; e++) { val[ea[e]]++; val[eb[e]]++; if (ef1[e] < 0) { bd[ea[e]] = 1; bd[eb[e]] = 1; } }
    return { nf, ne, nv, F, ea, eb, ef0, ef1, Q, val, bd, n: nv + ne + nf, linear };
  }
  function subdiv(T, P, D) { // P: dados por vértice, D componentes
    const { nf, ne, nv, F, ea, eb, ef0, ef1, val, bd } = T, O = new Float32Array(T.n * D), eo = nv * D, fo = (nv + ne) * D;
    for (let f = 0; f < nf; f++) for (let d = 0; d < D; d++) O[fo + f * D + d] = (P[F[f * 4] * D + d] + P[F[f * 4 + 1] * D + d] + P[F[f * 4 + 2] * D + d] + P[F[f * 4 + 3] * D + d]) / 4;
    for (let e = 0; e < ne; e++) for (let d = 0; d < D; d++) { const m = P[ea[e] * D + d] + P[eb[e] * D + d]; O[eo + e * D + d] = T.linear || ef1[e] < 0 ? m / 2 : (m + O[fo + ef0[e] * D + d] + O[fo + ef1[e] * D + d]) / 4; }
    if (T.linear) { for (let i = 0; i < nv * D; i++) O[i] = P[i]; return O; }
    const R = new Float32Array(nv * D), Fq = new Float32Array(nv * D), fc = new Uint16Array(nv);
    for (let e = 0; e < ne; e++) { const a = ea[e], b = eb[e], bb = ef1[e] < 0; for (let d = 0; d < D; d++) { const m = (P[a * D + d] + P[b * D + d]) / 2; if (!bd[a] || bb) R[a * D + d] += m; if (!bd[b] || bb) R[b * D + d] += m; } }
    for (let f = 0; f < nf; f++) for (let i = 0; i < 4; i++) { const v = F[f * 4 + i]; fc[v]++; for (let d = 0; d < D; d++) Fq[v * D + d] += O[fo + f * D + d]; }
    for (let v = 0; v < nv; v++) for (let d = 0; d < D; d++) { const i = v * D + d;
      if (bd[v]) O[i] = P[i] * 0.75 + R[i] / 2 * 0.25; else { const n = val[v]; O[i] = n ? (Fq[i] / fc[v] + 2 * R[i] / n + (n - 3) * P[i]) / n : P[i]; } }
    return O;
  }

  // ---------- medidas ----------
  // y e t são frações da altura / do segmento; escolhidos onde a fita passa numa avaliação física.
  const LM = { pe: ['t', .868], tx: ['t', .735], cint: ['t', .634], abdo: ['t', .595], quad: ['t', .522],
    cs: ['l', .448], cm: ['l', .385], ci: ['l', .325], su: ['l', .213], to: ['l', .068], br: ['a', .5], ab: ['a', 1.18], pu: ['a', 1.94] };
  const LMF = { tx: ['t', .738], cint: ['t', .645], abdo: ['t', .600], quad: ['t', .502], cs: ['l', .437], cm: ['l', .375], ci: ['l', .315] };

  function pchip(xs, ys) { // interpolação suave sem "barrigas"
    const n = xs.length; if (n === 1) return () => ys[0];
    const h = [], d = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    for (let i = 0; i < n; i++) m[i] = i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
    return x => { if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1]; let i = 0; while (x > xs[i + 1]) i++; const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]; };
  }
  function hullPerim(P) { // perímetro do contorno convexo = o que a fita mede
    P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), L = [], U = [];
    for (const p of P) { while (L.length > 1 && c(L[L.length - 2], L[L.length - 1], p) <= 0) L.pop(); L.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (U.length > 1 && c(U[U.length - 2], U[U.length - 1], p) <= 0) U.pop(); U.push(p); }
    L.pop(); U.pop(); const h = L.concat(U); let s = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length]; s += Math.hypot(a[0] - b[0], a[1] - b[1]); } return { s, h };
  }

  function buildCore(buf) {
    const M = parse(buf), { H } = M, tv = topology(M.fv, H.nv), tt = topology(M.ft, H.nt, true);
    const uv0 = new Float32Array(H.nt * 2); for (let i = 0; i < uv0.length; i++) uv0[i] = M.uv[i] / 65535; const UV = subdiv(tt, uv0, 2);
    const a0 = Float32Array.from(M.arm, v => v / 255), arm = subdiv(tv, a0, 1), N = tv.n;
    // cantos únicos (posição, uv) → malha final
    const key = new Map(), vi = [], ti = [], idx = new Uint32Array(tv.Q.length / 4 * 6); let q = 0;
    for (let f = 0; f < tv.Q.length; f += 4) { const c = []; for (let i = 0; i < 4; i++) { const a = tv.Q[f + i], b = tt.Q[f + i], k = a * 262144 + b; let r = key.get(k); if (r === undefined) { r = vi.length; key.set(k, r); vi.push(a); ti.push(b); } c.push(r); }
      idx[q++] = c[0]; idx[q++] = c[1]; idx[q++] = c[2]; idx[q++] = c[0]; idx[q++] = c[2]; idx[q++] = c[3]; }
    const uv = new Float32Array(ti.length * 2); ti.forEach((t, i) => { uv[i * 2] = UV[t * 2]; uv[i * 2 + 1] = UV[t * 2 + 1]; });
    const tri = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) tri[i] = vi[idx[i]];
    const core = { N, vi: Uint32Array.from(vi), uv, idx, tri, arm, sx: {}, H };
    core.sex = s => core.sx[s] || (core.sx[s] = prepSex(core, M, tv, s));
    return core;
  }

  function prepSex(C, M, tv, s) {
    const S = {}, n3 = C.H.nv * 3, src = M.sx[s];
    for (const k of ['b', 'w1', 'w0', 'm1', 'm0']) { const f = new Float32Array(n3), q = k === 'b' ? C.H.q : C.H.dq[s + k]; for (let i = 0; i < n3; i++) f[i] = src[k][i] * q; S[k] = subdiv(tv, f, 3); }
    const B = S.b, N = C.N, J = C.H.J[s]; S.J = J; S.sexo = s;
    let cy = 1; for (let i = 0; i < N; i++) if (Math.abs(B[i * 3]) < .003 && C.arm[i] < .3 && B[i * 3 + 1] > .35 && B[i * 3 + 1] < cy) cy = B[i * 3 + 1]; S.crotch = cy;
    const leg = S.leg = new Float32Array(N); for (let i = 0; i < N; i++) leg[i] = C.arm[i] > .5 ? 0 : (1 - sstep(cy - .022, cy + .03, B[i * 3 + 1])) * (1 - C.arm[i]);
    S.LM = { ...LM, ...(s === 'F' ? LMF : {}) };
    // eixo do braço (ombro → cotovelo → punho): t em 0..1..2
    const A = [J.shoulder, J.elbow, J.hand]; S.A = A;
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(...v), nz = v => { const l = len(v); return v.map(x => x / l); };
    S.D = [nz(sub(A[1], A[0])), nz(sub(A[2], A[1]))]; S.Ln = [len(sub(A[1], A[0])), len(sub(A[2], A[1]))];
    S.armT = (x, y, z) => { const p = [x - A[0][0], y - A[0][1], z - A[0][2]], d0 = S.D[0], t0 = (p[0] * d0[0] + p[1] * d0[1] + p[2] * d0[2]) / S.Ln[0]; if (t0 < 1) { return t0; } const r = [x - A[1][0], y - A[1][1], z - A[1][2]], d1 = S.D[1]; return 1 + Math.max(0, (r[0] * d1[0] + r[1] * d1[1] + r[2] * d1[2]) / S.Ln[1]); };
    S.armP = t => { const k = t < 1 ? 0 : 1, u = (t - k) * S.Ln[k]; return [A[k][0] + S.D[k][0] * u, A[k][1] + S.D[k][1] * u, A[k][2] + S.D[k][2] * u]; };
    S.armN = t => { const w = sstep(.85, 1.15, t); return nz([0, 1, 2].map(i => lerp(S.D[0][i], S.D[1][i], w))); };
    S.at = new Float32Array(N); for (let i = 0; i < N; i++) if (C.arm[i] > .02) S.at[i] = S.armT(Math.abs(B[i * 3]), B[i * 3 + 1], B[i * 3 + 2]);
    // plano de corte por ponto de medida e triângulos candidatos
    const T = C.tri; S.cut = {};
    const plane = (seg, v, sg) => seg === 'a' ? { p: (q => [q[0] * sg, q[1], q[2]])(S.armP(v)), n: (d => [d[0] * sg, d[1], d[2]])(S.armN(v)), seg, sg, v } : { p: [0, v, 0], n: [0, 1, 0], seg, sg, v };
    S.plane = plane;
    S.cand = pl => { const L = [], [px, py, pz] = pl.p, [nx, ny, nz_] = pl.n, tol = .022; for (let i = 0; i < T.length; i += 3) { let ok = true, lo = 9, hi = -9; for (let j = 0; j < 3 && ok; j++) { const v = T[i + j], x = B[v * 3], y = B[v * 3 + 1], z = B[v * 3 + 2], a = C.arm[v];
      if (pl.seg === 'a' ? (a < .5 || x * pl.sg < 0) : a > .5) ok = false; else if (pl.seg === 'l' && x * pl.sg < 0) ok = false; const d = (x - px) * nx + (y - py) * ny + (z - pz) * nz_; if (d < lo) lo = d; if (d > hi) hi = d; } if (ok && lo < tol && hi > -tol) L.push(i); } return Uint32Array.from(L); };
    S.slice = (V, pl, cand) => { const [px, py, pz] = pl.p, n = pl.n, u = Math.abs(n[0]) < .9 ? [1, 0, 0] : [0, 0, 1], d = u[0] * n[0] + u[1] * n[1] + u[2] * n[2], e1 = nz([u[0] - d * n[0], u[1] - d * n[1], u[2] - d * n[2]]), e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]], P = [];
      const dist = v => (V[v * 3] - px) * n[0] + (V[v * 3 + 1] - py) * n[1] + (V[v * 3 + 2] - pz) * n[2];
      for (const i of cand) { const a = T[i], b = T[i + 1], c = T[i + 2], da = dist(a), db = dist(b), dc = dist(c); if ((da > 0) === (db > 0) && (db > 0) === (dc > 0)) continue;
        for (const [r, s2, dr, ds] of [[a, b, da, db], [b, c, db, dc], [c, a, dc, da]]) if ((dr > 0) !== (ds > 0)) { const t = dr / (dr - ds), x = lerp(V[r * 3], V[s2 * 3], t) - px, y = lerp(V[r * 3 + 1], V[s2 * 3 + 1], t) - py, z = lerp(V[r * 3 + 2], V[s2 * 3 + 2], t) - pz; P.push([x * e1[0] + y * e1[1] + z * e1[2], x * e2[0] + y * e2[1] + z * e2[2]]); } }
      if (P.length < 3) return { s: 0, h: [], e1, e2, p: pl.p }; const r = hullPerim(P); r.e1 = e1; r.e2 = e2; r.p = pl.p; return r; };
    for (const k in S.LM) { const [seg, v] = S.LM[k]; if (seg === 't') { const pl = plane(seg, v, 1); S.cut[k] = { pl, c: S.cand(pl) }; } else for (const [L, sg] of [['D', -1], ['E', 1]]) { const pl = plane(seg, v, sg); S.cut[k + L] = { pl, c: S.cand(pl) }; } }
    // linhas de centro (para engrossar por igual em volta do eixo)
    const ctr = (seg, vs) => { const o = vs.map(v => { const pl = plane(seg, v, 1), r = S.slice(B, pl, S.cand(pl)); if (!r.h.length) return null; let a = 9, b = -9, c = 9, d = -9; for (const [x, y] of r.h) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } const m = (a + b) / 2, k = (c + d) / 2; return [0, 1, 2].map(i => pl.p[i] + r.e1[i] * m + r.e2[i] * k); }); const ok = vs.map((v, i) => [v, o[i]]).filter(x => x[1]); ok.sort((a, b) => a[0] - b[0]); return [0, 1, 2].map(i => pchip(ok.map(x => x[0]), ok.map(x => x[1][i]))); };
    const rg = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
    S.ct = ctr('t', rg(cy + .015, .875, 16)); S.cl = ctr('l', rg(.05, cy - .025, 14)); S.ca = ctr('a', rg(.35, 1.96, 12));
    // tabela de circunferências para estimar o biotipo
    S.grid = [-1, -.5, 0, .5, 1]; S.tab = {}; const need = new Set(); for (const k in S.cut) if (!k.endsWith('E')) for (const i of S.cut[k].c) { need.add(T[i]); need.add(T[i + 1]); need.add(T[i + 2]); } const nd = [...need], V = new Float32Array(N * 3);
    for (const k in S.cut) S.tab[k] = [];
    for (const w of S.grid) for (const m of S.grid) { morph(S, w, m, V, nd); for (const k in S.cut) if (!k.endsWith('E')) S.tab[k].push(S.slice(V, S.cut[k].pl, S.cut[k].c).s); }
    for (const k in S.cut) if (k.endsWith('E')) S.tab[k] = S.tab[k.slice(0, -1) + 'D'];
    return S;
  }
  function morph(S, w, m, O, list) {
    const { b, w1, w0, m1, m0 } = S, W = w > 0 ? w1 : w0, Mo = m > 0 ? m1 : m0, aw = Math.abs(w), am = Math.abs(m), f = i => { O[i] = b[i] + (W[i]) * aw + (Mo[i]) * am; };
    if (list) for (const v of list) { f(v * 3); f(v * 3 + 1); f(v * 3 + 2); } else for (let i = 0; i < b.length; i++) f(i); return O;
  }
  const tabAt = (S, k, w, m) => { const g = S.grid, f = v => clamp((v + 1) * 2, 0, 3.9999), a = f(w), c = f(m), i = a | 0, j = c | 0, u = a - i, v = c - j, t = S.tab[k], q = (x, y) => t[x * 5 + y]; return lerp(lerp(q(i, j), q(i, j + 1), v), lerp(q(i + 1, j), q(i + 1, j + 1), v), u); };

  // ---------- ajuste do corpo às medidas (cm) ----------
  function fit(C, inp) {
    const S = C.sex(inp.sexo === 'M' ? 'M' : 'F'), F = S.sexo === 'F', Hcm = clamp(inp.altura ? (inp.altura > 3 ? inp.altura : inp.altura * 100) : (F ? 163 : 175), 120, 220), per = inp.per || {};
    const want = {}; for (const k in S.cut) { let v = per[k]; if (v == null && k.startsWith('br') && per['bt' + k[2]] != null) v = per['bt' + k[2]] * .95; if (v > 0) want[k] = v / Hcm; }
    for (const k in S.cut) if (want[k] == null && /[DE]$/.test(k)) { const o = k.slice(0, -1) + (k.endsWith('D') ? 'E' : 'D'); if (want[o] != null && per[k] == null) want[k] = want[o]; }
    // biotipo: massa e gordura que melhor explicam as medidas
    const bmi = inp.peso ? inp.peso / (Hcm / 100) ** 2 : null, zb = bmi ? (bmi - 22.5) / 8 : 0, zf = inp.gordura ? (inp.gordura - (F ? 25 : 16)) / 14 : zb * .8;
    const w0 = clamp(.5 * zb + .5 * zf, -1, 1), m0 = clamp(.15 + (zb - zf) * .7, -.6, 1), ks = Object.keys(want).filter(k => k !== 'pe' && !k.startsWith('to') && !k.startsWith('pu'));
    let best = [1e9, w0, m0]; for (let w = -1; w <= 1.001; w += .1) for (let m = -.6; m <= 1.001; m += .1) { let e = ((w - w0) ** 2 + (m - m0) ** 2) * (inp.gordura ? .14 : .04) * (ks.length ? 1 : 100); for (const k of ks) { const r = Math.log(tabAt(S, k, w, m) / want[k]); e += r * r / Math.max(6, ks.length) * 12; } if (e < best[0]) best = [e, w, m]; }
    const [, w, m] = best, V = morph(S, w, m, new Float32Array(C.N * 3)), O = new Float32Array(V.length), f = {}; for (const k in S.cut) f[k] = 1;
    const kn = (seg, side) => Object.keys(S.LM).filter(k => S.LM[k][0] === seg).map(k => [S.LM[k][1], k + side]).filter(x => want[x[1]] != null).sort((a, b) => a[0] - b[0]);
    const mk = () => { const T = kn('t', ''), P = {}; const tx = T.map(x => x[0]), ty = T.map(x => f[x[1]]); P.t = T.length ? pchip([...tx, .905], [...ty, 1]) : () => 1;
      for (const sd of ['D', 'E']) { const L = kn('l', sd), A = kn('a', sd); P['l' + sd] = L.length ? pchip([.03, ...L.map(x => x[0])], [L[0][0] < .1 ? lerp(1, f[L[0][1]], .5) : 1, ...L.map(x => f[x[1]])]) : () => 1; P['a' + sd] = A.length ? pchip([...A.map(x => x[0]), 2.08], [...A.map(x => f[x[1]]), 1]) : () => 1; } return P; };
    const { armP, armN, at, leg, J, ct, cl, ca } = S, arm = C.arm, N = C.N;
    const apply = () => { const P = mk(), hx = J['upper-leg'][0], sj = J.shoulder, tsh = P.t(sj[1]) - 1, thp = P.t(S.crotch + .03) - 1, sx = tsh * sj[0], sz = tsh * (sj[2] - ct[2](sj[1])), lz = thp * (J['upper-leg'][2] - ct[2](S.crotch + .03));
      // coxas não se atravessam: abre o quadril quando a parte de dentro encosta
      let gap = {}; for (const [sd, sg] of [['D', -1], ['E', 1]]) { let mn = 9; for (let i = 0; i < N; i += 1) if (leg[i] > .98 && V[i * 3] * sg > 0 && V[i * 3 + 1] > .2) { const y = V[i * 3 + 1], x = V[i * 3] * sg, cx = cl[0](y), q = cx + (x - cx) * P['l' + sd](y) + thp * hx; if (q < mn) mn = q; } gap[sd] = Math.max(0, .002 - mn); }
      for (let i = 0; i < N; i++) { const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2], a = arm[i], l = leg[i], t = Math.max(0, 1 - a - l), sg = x < 0 ? -1 : 1; let dx = 0, dz = 0, dy = 0;
        if (t > 0) { const k = P.t(y) - 1; dx += t * k * x; dz += t * k * (z - ct[2](y) + (k > 0 ? .042 * Math.exp(-(((y - .6) / .075) ** 2)) : 0)); }
        if (l > 0) { const k = P[sg < 0 ? 'lD' : 'lE'](y) - 1, cx = cl[0](y) * sg, g = gap[sg < 0 ? 'D' : 'E']; dx += l * (k * (x - cx) + (thp * hx + g) * sg); dz += l * (k * (z - cl[2](y)) + lz); }
        if (a > 0) { const T = clamp(at[i], -.4, 2.6), k = P[sg < 0 ? 'aD' : 'aE'](T) - 1, u = clamp(T, .35, 1.96), n = armN(T), c = T < .35 || T > 1.96 ? armP(T) : [ca[0](u), ca[1](u), ca[2](u)]; const qx = x * sg - c[0], qy = y - c[1], qz = z - c[2], d = qx * n[0] + qy * n[1] + qz * n[2];
          dx += a * ((k * (qx - d * n[0]) + sx) * sg); dy += a * k * (qy - d * n[1]); dz += a * (k * (qz - d * n[2]) + sz); }
        O[i * 3] = x + dx; O[i * 3 + 1] = y + dy; O[i * 3 + 2] = z + dz; }
      return { sx, sz, P }; };
    const shift = (pl, k, r) => { if (pl.seg !== 'a') return pl; return { ...pl, p: [pl.p[0] + r.sx * pl.sg, pl.p[1], pl.p[2] + r.sz] }; };
    let r, med = {}; for (let it = 0; it < 6; it++) { r = apply(); let mx = 0; for (const k in want) { const c = S.slice(O, shift(S.cut[k].pl, k, r), S.cut[k].c).s; if (!c) continue; const q = want[k] / c; mx = Math.max(mx, Math.abs(q - 1)); f[k] = clamp(f[k] * q, .45, 2.6); } if (mx < .0015) break; }
    const rings = {}; for (const k in S.cut) { const s = S.slice(O, shift(S.cut[k].pl, k, r), S.cut[k].c); med[k] = s.s * Hcm; rings[k] = s.h.map(([a, b]) => [0, 1, 2].map(i => s.p[i] + s.e1[i] * a + s.e2[i] * b)); }
    // braço não entra no tronco: gira o ombro para fora se precisar
    const rot = {}; for (const [sd, sg] of [['D', -1], ['E', 1]]) { const px = (J.shoulder[0] + r.sx), py = J.shoulder[1]; let ang = 0; const bins = new Float32Array(60), ain = new Float32Array(60).fill(9); for (let i = 0; i < N; i++) { const x = O[i * 3] * sg, y = O[i * 3 + 1]; if (x < 0 || y < .4 || y > .7) continue; const b = ((y - .4) * 200) | 0; if (b < 0 || b > 59) continue; if (arm[i] < .3) bins[b] = Math.max(bins[b], x); else if (arm[i] > .95) ain[b] = Math.min(ain[b], x); }
      for (let b = 0; b < 60; b++) if (ain[b] < 9 && bins[b]) { const y = .4 + b / 200, o = bins[b] + .008 - ain[b]; if (o > 0) ang = Math.max(ang, Math.atan(o / (py - y))); } rot[sd] = [Math.min(ang, .6), px * sg, py, sg]; }
    if (rot.D[0] > .001 || rot.E[0] > .001) { const R = (x, y, sd, a) => { const [an, px, py, sg] = rot[sd], t = an * a * sg, c = Math.cos(t), s = Math.sin(t), X = x - px, Y = y - py; return [px + X * c - Y * s, py + X * s + Y * c]; };
      for (let i = 0; i < N; i++) if (arm[i] > .01) { const [x, y] = R(O[i * 3], O[i * 3 + 1], O[i * 3] < 0 ? 'D' : 'E', arm[i]); O[i * 3] = x; O[i * 3 + 1] = y; }
      for (const k in rings) if (S.cut[k].pl.seg === 'a') rings[k] = rings[k].map(([x, y, z]) => [...R(x, y, k.slice(-1), 1), z]); }
    let mn = 9; for (let i = 0; i < N; i++) if (O[i * 3 + 1] < mn) mn = O[i * 3 + 1];
    const u = Hcm / 100; for (let i = 0; i < O.length; i++) O[i] *= u; for (const k in rings) rings[k] = rings[k].map(p => p.map(v => v * u));
    const def = clamp(1 - ((inp.gordura || (F ? 25 : 16) + zb * 9) - (F ? 16 : 8.5)) / 17, .12, 1) ** 1.6;
    return { pos: O, H: u, med, rings, w, m, def, faltam: Object.keys(S.cut).filter(k => want[k] == null) };
  }
  root.ATPCorpoCore = { buildCore, fit, LM };
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- visualização ----------
(function () {
  if (typeof window === 'undefined') return;
  const K = window.ATPCorpoCore, V = '1', url = f => '/corpo/' + f + '?v=' + V;
  // grupos musculares, na ordem dos códigos gravados em corpo-musculos.png
  const GRUPOS = ['', 'peitoral', 'ombros', 'bíceps', 'tríceps', 'antebraços', 'abdômen', 'trapézio', 'dorsais', 'costas (meio)', 'lombar', 'glúteos', 'quadríceps', 'posteriores de coxa', 'panturrilhas', 'adutores', 'abdutores', 'pescoço'];
  let ready = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function load() {
    return ready || (ready = (async () => {
      const [, buf, relevo, sombra, mus, lisa] = await Promise.all([window.THREE || script('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'),
        fetch(url('corpo.bin')).then(r => { if (!r.ok) throw new Error('corpo ' + r.status); return r.arrayBuffer(); }), image(url('corpo-relevo.jpg')), image(url('corpo-sombra.jpg')), image(url('corpo-musculos.png')), image(url('corpo-pele.jpg'))]);
      const px = im => { const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 1024, 1024); return g.getImageData(0, 0, 1024, 1024).data; };
      const m = px(mus), s = px(sombra), rl = px(relevo), n = 1024 * 1024, id = new Uint8Array(n), roupa = new Uint8Array(n), ao = new Uint8Array(n), rel = new Uint8Array(n);
      for (let i = 0; i < n; i++) { id[i] = Math.round(m[i * 4] / 12); roupa[i] = Math.round(m[i * 4 + 2] / 100); ao[i] = s[i * 4]; rel[i] = rl[i * 4]; }
      return { core: K.buildCore(buf), relevo, lisa, id, roupa, ao, rel };
    })().catch(e => { ready = null; throw e; }));
  }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  // cria um corpo dentro de "el". op: { aoTocar(grupo|null) , giro }
  async function criar(el, op = {}) {
    const R = await load();
    const T3 = window.THREE, C = R.core, W = () => el.clientWidth || 320, Hh = () => el.clientHeight || 460;
    const renderer = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W(), Hh()); renderer.outputEncoding = T3.sRGBEncoding; renderer.toneMapping = T3.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
    el.textContent = ''; const cv = renderer.domElement; el.appendChild(cv); cv.style.display = 'block'; cv.style.touchAction = 'pan-y'; cv.style.cursor = 'grab';
    const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(24, W() / Hh(), .1, 30), grp = new T3.Group(); scene.add(grp);
    const luz = (c, i, x, y, z) => { const l = new T3.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); };
    scene.add(new T3.HemisphereLight(0xdfe3f2, 0x101016, .38)); luz(0xfff4ea, 1.15, 2.4, 2.9, 1.9); luz(0xb9c6ff, .22, -2.8, 1, 1.6); luz(0xa95ee8, 1.3, -2.2, 1.9, -2.4); luz(0xffffff, .7, 2.4, 2.2, -2.2);
    // base: anéis no chão
    const chao = new T3.Group(); scene.add(chao); const anel = (a, b, o) => { const m = new T3.Mesh(new T3.RingGeometry(a, b, 96), new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .002; chao.add(m); };
    anel(.44, .444, .28); anel(.30, .302, .14); const g2 = document.createElement('canvas'); g2.width = g2.height = 128; { const g = g2.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
    const smb = new T3.Mesh(new T3.PlaneGeometry(.8, .8), new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(g2), transparent: true, depthWrite: false })); smb.rotation.x = -Math.PI / 2; smb.position.y = .003; scene.add(smb);
    // geometria
    const geo = new T3.BufferGeometry(), nv = C.vi.length, P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3).fill(1);
    geo.setAttribute('position', new T3.BufferAttribute(P, 3)); geo.setAttribute('normal', new T3.BufferAttribute(Nn, 3)); geo.setAttribute('color', new T3.BufferAttribute(Cc, 3)); geo.setAttribute('uv', new T3.BufferAttribute(C.uv, 2)); geo.setIndex(new T3.BufferAttribute(C.idx, 1));
    const pele = document.createElement('canvas'); pele.width = pele.height = 1024; const pg = pele.getContext('2d'), pd = pg.createImageData(1024, 1024), map = new T3.CanvasTexture(pele); map.encoding = T3.sRGBEncoding; map.anisotropy = 4;
    const tx = im => { const t = new T3.Texture(im); t.anisotropy = 4; t.needsUpdate = true; return t; }, bump = tx(R.relevo), macia = tx(R.lisa);
    const mat = new T3.MeshStandardMaterial({ map, bumpMap: macia, bumpScale: .006, vertexColors: true, roughness: .56, metalness: .02 }), mesh = new T3.Mesh(geo, mat); grp.add(mesh); mesh.visible = false;
    const linha = new T3.LineLoop(new T3.BufferGeometry(), new T3.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95 })); linha.visible = false; grp.add(linha);
    const B = { el, alvo: null, atual: null, fit: null, rotY: op.giro ?? .45, auto: op.auto !== false, vivo: true, op, renderer, scene, cam };

    function normais(pos) { const n = new Float32Array(C.N * 3), t = C.tri; for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; } }
      for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; }
    function poe(pos) { const n = normais(pos), vi = C.vi; for (let i = 0; i < nv; i++) { const v = vi[i] * 3, j = i * 3; P[j] = pos[v]; P[j + 1] = pos[v + 1]; P[j + 2] = pos[v + 2]; Nn[j] = n[v]; Nn[j + 1] = n[v + 1]; Nn[j + 2] = n[v + 2]; } geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; geo.boundingSphere = null; mesh.visible = true; B.atual = pos; }
    function enquadra() { const h = B.fit ? B.fit.H : 1.7, w = W(), hh = Hh(), as = w / hh, larg = .98 * h / 1.7, f = Math.tan(cam.fov / 2 * Math.PI / 180), d = Math.max(h * 1.13 / 2 / f, larg / 2 / f / as); cam.aspect = as; cam.position.set(0, h * .56, d); cam.lookAt(0, h * .485, 0); cam.updateProjectionMatrix(); }
    const pinta = (cor, comRoupa) => { const d = pd.data, { id, roupa, ao, rel } = R, base = hex('#b9b3ba'), osso = cor ? hex('#d9d6df') : hex('#b9b3ba'), sh = hex('#1d1d24'), pal = GRUPOS.map((g, i) => i ? (cor && cor[g] ? hex(cor[g]) : null) : osso), F = B.sexo === 'F';
      for (let i = 0; i < id.length; i++) { let c = pal[id[i]] || (cor ? hex0 : base); if (comRoupa && (roupa[i] === 1 || (F && roupa[i] === 2))) c = sh; const s = .42 + .58 * ao[i] / 255, r = cor ? .72 + .28 * Math.min(1, rel[i] / 190) : 1, k = s * r, j = i * 4; d[j] = c[0] * k; d[j + 1] = c[1] * k; d[j + 2] = c[2] * k; d[j + 3] = 255; }
      pg.putImageData(pd, 0, 0); pg.globalAlpha = .5; pg.drawImage(pele, 1, 0); pg.drawImage(pele, 0, 1); pg.drawImage(pele, -.5, -.5); pg.globalAlpha = 1; map.needsUpdate = true; };
    const hex0 = hex('#8f8d99');

    // medidas → corpo (com transição suave)
    B.corpo = inp => { const novo = K.fit(C, inp), troca = B.sexo != null && B.sexo !== (inp.sexo === 'M' ? 'M' : 'F'); B.sexo = inp.sexo === 'M' ? 'M' : 'F'; B.fit = novo; if (op.modo !== 'musculos') mat.bumpScale = .001 + .0125 * novo.def; if (B._pinta) B._pinta(); B.anel(null);
      const de = B.atual, job = B.job = (B.job || 0) + 1, menos = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; enquadra(); if (!de || troca || menos) { poe(novo.pos); return novo; }
      const t0 = performance.now(), base = de.slice(), tmp = new Float32Array(base.length), passo = () => { if (job !== B.job || !B.vivo) return; const u = Math.min(1, (performance.now() - t0) / 550), e = 1 - Math.pow(1 - u, 3); if (u >= 1) return poe(novo.pos); for (let i = 0; i < tmp.length; i++) tmp[i] = base[i] + (novo.pos[i] - base[i]) * e; poe(tmp); B.atual = tmp; requestAnimationFrame(passo); }; passo(); return novo; };
    // cores por músculo: { 'peitoral': '#ee2b2b', ... }
    B.musculos = cor => { B._pinta = () => pinta(cor || {}, false); mat.bumpMap = bump; mat.bumpScale = .0095; B.faixas(null); B._pinta(); };
    // pele lisa (avaliação)
    B.pele = () => { mat.bumpMap = macia; B._pinta = () => pinta(null, true); B._pinta(); };
    // cores por região medida: fn(chave) → [r,g,b] em 0..1 ou null
    B.faixas = fn => { const S = fn && C.sex(B.sexo || 'F'), vi = C.vi, q = {}; if (!S) { Cc.fill(1); geo.attributes.color.needsUpdate = true; return; }
      const mont = seg => Object.keys(S.LM).filter(k => S.LM[k][0] === seg).map(k => [S.LM[k][1], k]).sort((a, b) => a[0] - b[0]), LT = mont('t'), LL = mont('l'), LA = mont('a');
      const mix = (L, v, sd, lo, hi) => { let out = [0, 0, 0], ws = 0; for (const [p, k] of L) { const c = q[k + sd] === undefined ? (q[k + sd] = fn(k + sd)) : q[k + sd], w = Math.exp(-((v - p) ** 2) / (2 * (L === LA ? .22 : .026) ** 2)); ws += w; const cc = c || [1, 1, 1]; for (let i = 0; i < 3; i++) out[i] += w * cc[i]; } let e = 1; if (v < lo[1]) e = Math.max(0, (v - lo[0]) / (lo[1] - lo[0])); if (v > hi[0]) e = Math.max(0, (hi[1] - v) / (hi[1] - hi[0])); return out.map(o => 1 + ((ws ? o / ws : 1) - 1) * e); };
      const col = new Float32Array(C.N * 3), b = S.b; for (let i = 0; i < C.N; i++) { const x = b[i * 3], y = b[i * 3 + 1], a = C.arm[i], l = S.leg[i], t = Math.max(0, 1 - a - l), sd = x < 0 ? 'D' : 'E'; let c = [0, 0, 0]; const ad = (v, w) => { for (let j = 0; j < 3; j++) c[j] += v[j] * w; };
        if (t > 0) ad(mix(LT, y, '', [.47, .49], [.875, .895]), t); if (l > 0) ad(mix(LL, y, sd, [.035, .06], [.5, .56]), l); if (a > 0) ad(mix(LA, S.at[i], sd, [-.1, .15], [1.96, 2.06]), a); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
      for (let i = 0; i < nv; i++) for (let j = 0; j < 3; j++) Cc[i * 3 + j] = col[vi[i] * 3 + j]; geo.attributes.color.needsUpdate = true; };
    // anel mostrando onde a fita passou
    B.anel = k => { const r = k && B.fit && B.fit.rings[k]; linha.visible = !!(r && r.length); if (!linha.visible) return; const m = [0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / r.length), a = new Float32Array(r.length * 3); r.forEach((p, i) => { for (let j = 0; j < 3; j++) a[i * 3 + j] = m[j] + (p[j] - m[j]) * (1 + (.006 / Math.max(.02, Math.hypot(p[0] - m[0], p[2] - m[2])))); }); linha.geometry.dispose(); linha.geometry = new T3.BufferGeometry(); linha.geometry.setAttribute('position', new T3.BufferAttribute(a, 3)); };
    B.girar = a => { B.auto = false; B.meta = a; };
    B.foto = () => { renderer.render(scene, cam); return cv.toDataURL('image/png'); };
    B.fim = () => { B.vivo = false; ro.disconnect(); geo.dispose(); mat.dispose(); map.dispose(); bump.dispose(); macia.dispose(); renderer.dispose(); };

    // toque: arrasta para girar, toque curto escolhe o músculo
    let drag = null; const ray = new T3.Raycaster();
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, r: B.rotY, t: Date.now() }; B.auto = false; B.meta = null; try { cv.setPointerCapture(e.pointerId); } catch (x) { } cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', e => { if (drag) B.rotY = drag.r + (e.clientX - drag.x) * .011; });
    cv.addEventListener('pointercancel', () => { drag = null; cv.style.cursor = 'grab'; });
    cv.addEventListener('pointerup', e => { const d = drag; drag = null; cv.style.cursor = 'grab'; if (!d || !op.aoTocar || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || Date.now() - d.t > 500) return; const q = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - q.left) / q.width * 2 - 1, y: 1 - (e.clientY - q.top) / q.height * 2 }, cam); const h = ray.intersectObject(mesh)[0]; let g = null; if (h && h.uv) { const x = Math.min(1023, h.uv.x * 1024 | 0), y = Math.min(1023, (1 - h.uv.y) * 1024 | 0); g = GRUPOS[R.id[y * 1024 + x]] || null; } op.aoTocar(g); });
    cv.addEventListener('dblclick', () => { B.auto = !B.auto; });
    const ro = new ResizeObserver(() => { if (!W() || !Hh()) return; renderer.setSize(W(), Hh()); enquadra(); }); ro.observe(el);
    const parado = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; if (parado) B.auto = false;
    const laco = () => { if (!B.vivo) return; if (!el.isConnected) { B.fora = B.fora || Date.now(); if (Date.now() - B.fora > 20000) return B.fim(); return setTimeout(laco, 250); } B.fora = 0; requestAnimationFrame(laco); if (el.offsetParent === null || document.hidden) return; if (B.auto) B.rotY += .0045; if (B.meta != null) { B.rotY += (B.meta - B.rotY) * .12; if (Math.abs(B.meta - B.rotY) < .002) B.meta = null; } grp.rotation.y = B.rotY; renderer.render(scene, cam); };
    B.pele(); enquadra(); laco(); return B;
  }
  window.ATPCorpo = { load, criar, GRUPOS };
})();
