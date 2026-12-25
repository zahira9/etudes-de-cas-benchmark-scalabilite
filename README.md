# Études de cas — Benchmark REST et scalabilité (gestion hôtelière)

Deux études de cas fondées sur des **mesures réelles** des services réalisés dans les TP
précédents (REST, SOAP, GraphQL, RestTemplate/WebClient, Resilience4j, test de charge).

📄 **[Étude 204 — Benchmark des Web Services REST](docs/ETUDE-CAS-204-benchmark-rest.md)**
📄 **[Étude 182 — Scalabilité, cas de la gestion hôtelière](docs/ETUDE-CAS-182-scalabilite-hotel.md)**

## Aperçu des mesures

![Benchmark](docs/screenshots/benchmark-protocoles.png)

| Protocole | Débit moyen (200 req, 8 en parallèle) | Passages |
|---|---|---|
| REST | 431 req/s | 353 / 509 |
| SOAP | 373 req/s | 383 / 363 |
| GraphQL | 284 req/s | 261 / 307 |

## Reproduire

```powershell
# 1. services sous test
java -jar ../tp20-21-clients-rest/service-voiture/target/service-voiture.jar   # 8185
java -jar ../tp15-graphql/target/tp15-graphql.jar                             # 8099
java -jar ../tp13-soap/target/tp13-soap.jar                                   # 8100

# 2. mesures (2 passages)
node scripts/benchmark.mjs
node scripts/fusion.mjs
```

## Méthode

- charges identiques : 50 requêtes séquentielles, puis 200 à 8 en parallèle
- **deux passages** : l'écart entre passages révèle la variabilité (0 % à 71 %)
- rapport complet dans `resultats-run1.json`, `resultats-run2.json`, `resultats-fusion.json`

## Enseignements principaux

- en séquentiel, la mesure est dominée par le bruit (JIT, GC) : **ne pas conclure**
- en charge, REST et SOAP sont proches ; GraphQL paie l'analyse du document
- un **seul** appel ne montre rien : le gain apparaît avec l'agrégation (×6 avec WebClient)
- un invariant métier (pas de double réservation) prime sur le débit