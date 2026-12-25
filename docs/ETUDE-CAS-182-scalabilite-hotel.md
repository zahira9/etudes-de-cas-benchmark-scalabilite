# Étude de cas — Scalabilité et performance des APIs modernes : cas de la gestion d'hôtel (lab 182)

**Cours :** Architecture Microservices — dimensionnement d'un système réel

**Sujet :** une plateforme de **gestion hôtelière** (réservations, chambres, tarifs,
disponibilités) doit absorber un pic saisonnier. Quelle architecture tient, et à quel
prix ? Cette étude s'appuie sur les mesures des TP 19 à 27 (Eureka, RestTemplate et
WebClient, Resilience4j, test de charge).

> Le lab (182) est protégé par connexion ; ce document s'appuie sur son intitulé :
> **« Étude de Cas : Analyse Scalabilité/Performance des APIs Modernes à travers un Cas
> Réel de Gestion d'Hôtel »**.

---

## 1. Le contexte et la charge

Scénario : **Hôtel « Atlas »**, 120 chambres, réservation en ligne.

| Pic | Caractéristique |
|---|---|
| Juillet-août | **40 réservations/minute** en pointe (≈ 0,7 req/s moyenne, **pics à 15 req/s**) |
| Lecture | 60 vues de disponibilité pour 1 réservation créée |
| Contraintes | **aucune double réservation** d'une chambre pour un même séjour |

L'écrasante majorité du trafic est donc de la **lecture de disponibilité** ; l'écriture
(réservation) est rare mais **critique** (elle ne doit jamais corrompre les données).

## 2. Ce que montrent nos mesures

| Constat (source) | Mesure | Conséquence pour l'hôtel |
|---|---|---|
| REST vs SOAP vs GraphQL (TP 204) | REST 431 req/s, GraphQL 284 req/s à c=8 | la lecture de disponibilité passe en **REST + cache** |
| RestTemplate vs WebClient (TP 20/21) | 6 appels lents : **1 992 ms vs 333 ms** | l'agrégation de disponibilités (chambres + tarifs + options) doit être **réactive** |
| Resilience4j (TP 26) | circuit ouvert après 10 échecs (90 %) | si le service de tarifs tombe, on affiche un tarif **dégradé**, jamais une erreur 500 |
| Verrou optimiste + retry (TP 27) | 200 réservations à 32 threads : **147 conflits** sans retry, ~20 avec | sans retrait, **73 % des réservations échouent** en pic |
| Eureka + Gateway (TP 19) | load balancing 5/5 sur 2 instances | on peut **doubler la capacité** sans reconfigurer les clients |

## 3. Architecture cible

```
             clients (web, mobile, OTA)
                        │
                    ┌───▼─────────────────────────┐
                    │ API Gateway (lb://)          │  ← point d'entree unique
                    └───┬──────────────┬──────────┘
          ┌─────────────▼───┐   ┌──────▼────────────┐
          │ service-dispo   │   │ service-tarifs    │
          │ (lecture, 3 pod)│   │ (lecture, cache)  │
          └────────┬────────┘   └───────────────────┘
                   │ WebClient (agreg, non bloquant)
          ┌────────▼────────┐
          │ service-reserv. │  ← ecriture rare, critique
          │ @Version + retry│
          └────────┬────────┘
                   │
              base transactionnelle
```

| Décision | Justification (mesurée) |
|---|---|
| **CQRS léger** (lecture / écriture séparées) | 60 lectures pour 1 écriture (TP 26/27) |
| WebClient pour l'agrégation | gain ×6 sur des appels parallèles (TP 20/21) |
| Circuit breaker sur tarifs | dégradation contrôlée plutôt qu'erreur (TP 26) |
| `@Version` + retry sur réservation | l'invariant compte plus que le débit (TP 27) |
| Eureka + Gateway | ajout d'instances sans reconfiguration (TP 19) |
| **Cache HTTP** sur disponibilités | une réponse identique pendant 60 s est acceptable |

## 4. Dimensionnement chiffré

Hypothèse : pointe à **15 req/s** de lecture, réponse < 100 ms.

* 1 instance REST mesurée ≈ **430 req/s** à 8 connexions → **très large** pour 15 req/s ;
  le vrai coût n'est pas le débit mais la **base de données** et les appels d'agrégation ;
* l'agrégation séquentielle de 6 services = **1,99 s** (mesure TP 21) : inacceptable →
  WebClient ramène à **333 ms** ;
* avec un cache de 60 s sur la disponibilité, seuls **5 %** des requêtes atteignent la
  base.

Conclusion : **2 instances** de `service-dispo` suffisent, avec un cache et un circuit
breaker. Ce n'est pas la capacité CPU qui limite, c'est **la coordination entre services**.

## 5. Le point dur : la double réservation

C'est le risque métier majeur, et c'est exactement ce que le TP 27 a mesuré :

* sous 32 threads, **147 virements sur 200 échouent** sans reprise ;
* avec 5 essais, il en reste ~20 — **insuffisant pour un système de réservation** si l'on
  ne distingue pas « échec technique » et « chambre indisponible ».

La bonne réponse métier n'est pas « réessayer plus » mais **réserver en une seule
opération atomique** côté base (contrainte d'unicité `(chambre, date)` ou
`SELECT … FOR UPDATE` sur le créneau), puis utiliser le retry **uniquement** pour les
conflits techniques. Une réservation refusée doit renvoyer **409 avec une raison claire**.

## 6. Coûts et compromis

| Choix | Bénéfice | Coût |
|---|---|---|
| microservices (4 services) | scalabilité ciblée sur la lecture | 4 JVM, réseau, complexité d'exploitation |
| Gateway + Eureka | découplage, ajout d'instances | 2 processus d'infrastructure à maintenir |
| Circuit breaker | disponibilité perçue | comportement dégradé à surveiller |
| CQRS | lecture très scalable | cohérence à terme à expliquer |

Pour un hôtel de 120 chambres, **un monolithe bien fait** suffirait largement ; le découpage
se justifie si l'établissement grandit (chaîne, channel manager, revenue management).

## 7. Ce que ce cas enseigne

1. **Mesurer avant de scaler** : le débit d'un service REST dépasse largement le besoin ;
   le goulot est ailleurs (agrégation, base, coordination).
2. **La résilience est un choix produit** : une réponse dégradée vaut mieux qu'une erreur,
   à condition de la rendre visible.
3. **L'invariant prime sur le débit** : un système rapide qui double-réserve est inutile.

## 8. Limites

Aucun test n'a dépassé 8 (agrégation) ou 32 (concurrence) threads, et la topologie
complète n'a pas été déployée sur plusieurs machines. Les chiffres sont des **ordres de
grandeur comparables entre eux**, pas des capacités de production.