// Envia na hora o aviso de dor do aluno. Variável na Vercel: FIREBASE_SA (JSON da conta de serviço do Firebase).
// Sem ela responde 503 e o aviso sai pela tarefa agendada do GitHub (mais lenta). O texto vem do banco, nunca do pedido.
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { getAuth } = require('firebase-admin/auth');
const { avisaDor } = require('./_dor');
module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  let sa = null; try { sa = JSON.parse(process.env.FIREBASE_SA || '') } catch (e) { }
  const ok = !!(sa && sa.project_id && sa.private_key);
  if (req.method === 'GET') return res.json({ envio_na_hora: ok, detalhe: ok ? 'Configurado' : process.env.FIREBASE_SA ? 'FIREBASE_SA não é um JSON válido' : 'Falta FIREBASE_SA na Vercel' });
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido' });
  if (!ok) return res.status(503).json({ erro: 'Envio na hora não configurado' });
  try {
    if (!getApps().length) initializeApp({ credential: cert(sa) });
    let uid; try { uid = (await getAuth().verifyIdToken(String(req.headers.authorization || '').replace(/^Bearer /, ''))).uid } catch (e) { return res.status(401).json({ erro: 'Entre de novo no app' }) }
    const db = getFirestore(), u = await db.collection('users').doc(uid).get(), id = u.exists && u.data().athleteId;
    if (!id) return res.status(403).json({ erro: 'Conta sem aluno' });
    const d = await db.collection('athletes').doc(id).get(); if (!d.exists) return res.status(404).json({ erro: 'Aluno não encontrado' });
    return res.json({ ok: true, enviados: await avisaDor({ db, msg: getMessaging(), id, a: d.data() }) });
  } catch (e) { console.error('alerta', e.message); return res.status(502).json({ erro: 'Não consegui enviar' }) }
};
