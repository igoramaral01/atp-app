// Aviso de dor/incômodo do aluno -> notificação urgente no celular do treinador.
// Usado na hora (api/alerta.js) e como reserva pelos lembretes do GitHub (scripts/lembretes.mjs).
module.exports.avisaDor = async function avisaDor({ db, msg, id, a }) {
  const ref = db.collection('meta').doc('alertas'), ja = ((await ref.get()).data() || {})[id] || [];
  const novos = Object.entries((a.fb && a.fb._dor) || {}).filter(([k, x]) => x && x.txt && !x.visto && !ja.includes(k) && Date.now() - x.em < 48 * 36e5).sort((x, y) => x[1].em - y[1].em);
  if (!novos.length) return 0;
  const mc = await db.collection('meta').doc('coach').get(), cu = mc.exists && mc.data().uid ? await db.collection('users').doc(mc.data().uid).get() : null;
  const tokens = (cu && cu.exists && cu.data().push && cu.data().push.tokens) || []; if (!tokens.length) return 0;
  const nome = String(a.nome || 'Aluno').split(' ')[0], tag = 'dor-' + novos[novos.length - 1][0];
  const r = await msg.sendEachForMulticast({ tokens, notification: { title: `🔴 URGENTE: ${nome} está sentindo algo`, body: novos.map(([, x]) => String(x.txt).slice(0, 160)).join('\n') },
    webpush: { headers: { Urgency: 'high' }, fcmOptions: { link: 'https://atp-app-two.vercel.app/' }, notification: { icon: '/img/icon-192.png', tag, requireInteraction: true } } });
  if (r.successCount) await ref.set({ [id]: [...ja, ...novos.map(x => x[0])].slice(-30) }, { merge: true });
  return r.successCount;
};
