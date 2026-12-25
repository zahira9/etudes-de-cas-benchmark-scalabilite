// Banc d'essai des trois protocoles implementes dans les TP precedents.
// Meme machine, memes donnees : seules les differences de protocole apparaissent.
const CIBLES = {
  REST: () => fetch('http://localhost:8185/api/voitures').then(async (r) => ({ taille: Buffer.byteLength(await r.text()), ok: r.ok })),
  GraphQL: () => fetch('http://localhost:8099/graphql', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '{ livres { titre annee auteur { nom } } }' }),
  }).then(async (r) => ({ taille: Buffer.byteLength(await r.text()), ok: r.ok })),
  SOAP: () => fetch('http://localhost:8100/services/convertisseur', {
    method: 'POST', headers: { 'Content-Type': 'text/xml' },
    body: '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tns="http://mlia.uca.ma/soap"><soap:Body><tns:convertir><montant>1000</montant><deviseSource>MAD</deviseSource><deviseCible>EUR</deviseCible></tns:convertir></soap:Body></soap:Envelope>',
  }).then(async (r) => ({ taille: Buffer.byteLength(await r.text()), ok: r.ok })),
};

function percentile(tab, p) {
  if (!tab.length) return 0;
  const tri = [...tab].sort((a, b) => a - b);
  return tri[Math.min(tri.length - 1, Math.floor(tri.length * p))];
}

async function mesurer(nom, appeler, total, concurrence) {
  const latences = [];
  let taille = 0;
  let erreurs = 0;
  let index = 0;
  const t0 = performance.now();
  async function ouvrier() {
    while (true) {
      const i = index++;
      if (i >= total) return;
      const s = performance.now();
      try {
        const r = await appeler();
        if (!r.ok) erreurs++;
        taille = r.taille;
      } catch { erreurs++; }
      latences.push(performance.now() - s);
    }
  }
  await Promise.all(Array.from({ length: concurrence }, ouvrier));
  const duree = performance.now() - t0;
  return {
    nom, total, concurrence, dureeMs: Math.round(duree),
    debit: Math.round((total / duree) * 1000),
    moyenne: +(latences.reduce((a, b) => a + b, 0) / latences.length).toFixed(1),
    p95: +percentile(latences, 0.95).toFixed(1),
    taille, erreurs,
  };
}

const resultats = [];
for (const nom of Object.keys(CIBLES)) {
  for (const [total, concurrence] of [[50, 1], [200, 8]]) {
    resultats.push(await mesurer(nom, CIBLES[nom], total, concurrence));
  }
}
console.table(resultats);
import { writeFileSync } from 'node:fs';
writeFileSync('resultats.json', JSON.stringify(resultats, null, 2));