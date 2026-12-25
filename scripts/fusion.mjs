import { readFileSync, writeFileSync } from 'node:fs';
const r1 = JSON.parse(readFileSync('resultats-run1.json'));
const r2 = JSON.parse(readFileSync('resultats-run2.json'));
const fusion = r1.map((a, i) => {
  const b = r2[i];
  const moy = (a.debit + b.debit) / 2;
  return {
    protocole: a.nom, total: a.total, concurrence: a.concurrence,
    debitRun1: a.debit, debitRun2: b.debit, debitMoyen: Math.round(moy),
    ecartPct: Math.round((Math.abs(a.debit - b.debit) / moy) * 100),
    p95Run1: a.p95, p95Run2: b.p95,
    moyenneRun1: a.moyenne, moyenneRun2: b.moyenne,
    taille: a.taille, erreurs: a.erreurs + b.erreurs,
  };
});
writeFileSync('resultats-fusion.json', JSON.stringify(fusion, null, 2));
for (const f of fusion) {
  console.log(`${f.protocole} | n=${f.total} c=${f.concurrence} | debit ${f.debitRun1}/${f.debitRun2} (moy ${f.debitMoyen}, ecart ${f.ecartPct}%) | p95 ${f.p95Run1}/${f.p95Run2} | taille ${f.taille} | erreurs ${f.erreurs}`);
}