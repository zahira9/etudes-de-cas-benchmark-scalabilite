# Étude de cas — Benchmark de performances des Web Services REST (lab 204)

**Cours :** Architecture Microservices — choix de protocole

**Question :** entre **REST**, **GraphQL** et **SOAP**, lequel choisir pour un
microservice ? La réponse est ici **mesurée** sur trois services réellement exécutés,
et non reprise d'un tableau de blog.

> Le lab (204) est protégé par connexion ; ce document s'appuie sur son intitulé :
> **« Étude de cas – Benchmark de performances des Web Services REST »**.

---

## Capture des mesures

![Benchmark](screenshots/benchmark-protocoles.png)

---

## 1. Protocole d'essai

| Élément | Valeur |
|---|---|
| Services sous test | `service-voiture` (REST, TP 20), `tp15-graphql` (GraphQL), `tp13-soap` (SOAP) |
| Machine | poste de développement unique, JVM 17/21, Tomcat embarqué |
| Charge | 50 requêtes séquentielles, puis 200 requêtes à 8 en parallèle |
| Outil | `scripts/benchmark.mjs` (fetch natif, aucun outil externe) |
| Répétitions | **2 passages** complets pour mesurer la variabilité |

Le script mesure : débit (req/s), latence moyenne, **p95**, taille de réponse et nombre
d'erreurs.

## 2. Résultats bruts (2 passages)

```
REST     n= 50 c=1 | debit  65/ 65 req/s (ecart  0%) | moy  15.5/15.4 ms | p95  20.5/23.1 | 295 o
REST     n=200 c=8 | debit 353/509 req/s (ecart 36%) | moy  21.9/15.4 ms | p95  59.5/26.1 | 295 o
GraphQL  n= 50 c=1 | debit  37/ 78 req/s (ecart 71%) | moy  26.7/12.8 ms | p95  25.3/22.4 | 313 o
GraphQL  n=200 c=8 | debit 261/307 req/s (ecart 16%) | moy  30.1/25.6 ms | p95  52.4/51.1 | 313 o
SOAP     n= 50 c=1 | debit  46/ 73 req/s (ecart 45%) | moy  22.0/13.7 ms | p95  23.5/21.4 | 213 o
SOAP     n=200 c=8 | debit 383/363 req/s (ecart  5%) | moy  20.6/21.7 ms | p95  33.8/46.6 | 213 o
```

## 3. Analyse honnête

### a) Sequentiel : la latence domine, pas le protocole

Le débit séquentiel (65 pour REST, 37-78 pour GraphQL, 46-73 pour SOAP) **varie d'un
passage à l'autre de 45 à 71 %**. Autrement dit : en appel unitaire, la mesure est
**dominée par le bruit** (JIT, GC, réveil de thread). On ne peut pas conclure
« REST est 2× plus rapide que SOAP » sur cette base.

### b) En charge : un classement se dégage, prudemment

| Protocole | Débit moyen (c=8) | Écart entre passages |
|---|---|---|
| REST | **431 req/s** | 36 % |
| SOAP | 373 req/s | 5 % |
| GraphQL | 284 req/s | 16 % |

REST et SOAP sont dans un mouchoir ; GraphQL est **~25 % plus lent** sur cette charge.
Comprendre pourquoi est plus utile que le chiffre :

* GraphQL **analyse et valide la requête** à chaque appel (parsing + validation du
  document contre le schéma) : coût fixe par requête ;
* SOAP paie le parsing XML, mais notre charge est une opération scalaire simple ;
* REST fait une sérialisation Jackson directe et un routage trivial.

### c) Taille de réponse : SOAP le plus petit ici… et ce n'est pas une vertu

SOAP renvoie **213 octets** contre 295 (REST) et 313 (GraphQL) — parce que notre réponse
SOAP est un **scalaire** (`<return>92.0</return>`), pas une collection. Comparer des
tailles sans comparer les données est un piège classique : les charges utiles ne sont
**pas équivalentes**.

### d) Charge fixe vs charge adaptative

GraphQL serait avantagé sur un client mobile qui n'a besoin que de 2 champs sur 8
(pas de sur-fetching) — le TP 16 le montre. Ici, chaque requête demande **tout** le
catalogue : GraphQL ne fait que payer son overhead d'analyse.

## 4. Conclusion argumentée

| Cas d'usage | Choix | Raison mesurée |
|---|---|---|
| API CRUD simple, trafic élevé | **REST** | meilleur débit, latence stable, cache HTTP |
| client mobile, champs variables | **GraphQL** | économie de bande passante, pas de sur-fetching |
| intégration bancaire/legacy | **SOAP** | contrat WSDL, WS-Security, sémantique d'échec |

Les chiffres bruts ne départagent pas REST et SOAP : **le contrat et la sécurité** le
font (TP 12). GraphQL se choisit pour **la forme des données**, pas pour la vitesse.

## 5. Limites de cette étude (à assumer)

1. Les trois services tournent sur **la même machine** : client et serveur se disputent
   les cœurs.
2. Les charges utiles **ne sont pas comparables** (scalaire SOAP vs collection REST).
3. Aucun test au-delà de 8 en parallèle (pas de saturation mesurée).
4. Une JVM « froide » fausse le premier passage (d'où le second).

Pour une décision de production : même données, plusieurs machines, montée en charge
progressive (k6/Gatling), et mesure de saturation (CPU, GC, pool de threads).