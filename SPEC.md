# git-blinder-mcp — Spécification

> Un MCP local. Plusieurs périmètres. Plusieurs agents en parallèle. Chacun ne voit que sa fenêtre.

**Version** 0.2 · **Date** 2026-08-08 · **Statut** Spec initiale — politique git (approche C) validée

---

## 1. Intention

Donner à un agent un accès GitHub **borné**, sans lui donner le token, et sans lui montrer ce qui existe hors de son cadre.

git-blinder-mcp est un programme local qui :

1. s’authentifie auprès de GitHub avec **un token** ;
2. expose **un MCP** ;
3. laisse l’opérateur définir **plusieurs périmètres** (outils + chemins) ;
4. permet à **plusieurs agents de travailler en même temps**, chacun collé à un périmètre.

L’agent ne doit jamais tenir le token GitHub. Il ne doit jamais découvrir, par erreur ou par sondage, ce qui est hors périmètre.

---

## 2. Scénario cible

```
Token GitHub: git_pat-1234…

                    ┌─────────────────────────────────────┐
                    │         git-blinder-mcp (1 process)         │
 Agent A ──conn A──►│  périmètre 1                         │──► GitHub
                    │  read  repo/infra/**                 │
                    │  write repo/infra/aws/**             │
                    │                                     │
 Agent B ──conn B──►│  périmètre 2                         │
                    │  write repo/apps/landing/**          │
                    └─────────────────────────────────────┘
```

- Agent A travaille sur `infra1234` (branche qui **intersecte** son `read` ; le contenu hors `repo/infra/**` lui reste invisible).
- Agent B travaille sur `landingABCD` (idem pour `repo/apps/landing/**`).
- Les deux voient aussi la branche par défaut du dépôt (ancre Git), toujours path-filtrée.
- Les deux passent par **le même process MCP**, **en parallèle**, sans mélange.

---

## 3. Concepts

### 3.1 Token

Un secret GitHub (PAT ou équivalent) détenu uniquement par git-blinder-mcp. Il définit le plafond absolu de ce que le process peut faire.

### 3.2 Périmètre

Une fenêtre découpée dans ce plafond. Un périmètre déclare :

| Champ | Rôle |
|---|---|
| `id` | Identifiant stable (`infra`, `landing`, …) |
| `repo` | Dépôt cible (`owner/name`) |
| `tools` | Sous-ensemble d’outils GitHub autorisés |
| `read` | Globs de chemins lisibles |
| `write` | Globs de chemins modifiables |

`read` et `write` sont **indépendants**. Écrire n’implique pas lire. Lire n’implique pas écrire.

Exemple :

```yaml
perimeters:
  infra:
    repo: acme/platform
    tools: [get_file, put_file, list_branches, …]
    read:
      - "repo/infra/**"
    write:
      - "repo/infra/aws/**"

  landing:
    repo: acme/platform
    tools: [get_file, put_file, list_branches, …]
    read:
      - "repo/apps/landing/**"
    write:
      - "repo/apps/landing/**"
```

### 3.3 Connexion MCP (= binding agent ↔ périmètre)

Dans la v1 de git-blinder-mcp, **une connexion MCP = un périmètre**.

Notre programme ouvre / annonce une connexion par périmètre. L’agent qui s’y branche n’a aucun moyen de « changer » de périmètre : le binding est fixé à l’établissement de la connexion.

### 3.4 Session d’exécution

Le contexte runtime d’un agent sur une connexion : périmètre résolu, outils exposés, règles de chemins, filtre de branches. Plusieurs sessions coexistent dans le même process.

---

## 4. Architecture

### 4.1 Couches (règle structurante)

```
┌──────────────────────────────────────────────┐
│  CLI / bootstrap                             │  crée, liste, affine les périmètres
├──────────────────────────────────────────────┤
│  Transport / Session binding                 │  « qui est ce client ? »
│  (isolée, swappable)                         │
├──────────────────────────────────────────────┤
│  Core (pur)                                  │  décide Allow / Deny / Invisible
│  - normalisation chemins                     │
│  - matching globs                            │
│  - table outils                              │
│  - filtre branches                           │
│  - filtre résultats                          │
├──────────────────────────────────────────────┤
│  Upstream GitHub                             │  token + appels API / MCP amont
└──────────────────────────────────────────────┘
```

**Règle :** le Core ne sait pas *comment* le périmètre a été choisi. Il reçoit `(perimeter, tool, args)` et rend un verdict. Zéro I/O réseau dans le Core.

C’est cette coupure qui permet de changer de modèle de binding sans refactoriser le moteur.

### 4.2 Binding v1 — Option B (connexion = périmètre)

```
Client MCP ──► Connexion C_infra ──► Session(perimeter=infra)
Client MCP ──► Connexion C_landing ──► Session(perimeter=landing)
```

Avantages :
- isolation simple à raisonner ;
- compatible avec la plupart des clients MCP (stdio / HTTP) ;
- pas de credential de périmètre à injecter dans chaque call.

### 4.3 Binding futur — Option A (multiplex)

Même process, éventuellement moins de connexions :

```
Client MCP ──► Connexion partagée ──► chaque call porte perimeter_id / session_token
                                      ──► Core(perimeter, …)
```

Plus complexe (auth par call, risque de leak si mal fait), potentiellement plus efficace à l’échelle.

**Exigence produit :** passer de B à A = changer surtout la couche Transport / Session. Le Core et l’Upstream restent.

### 4.4 Process model

| Élément | Cardinalité |
|---|---|
| Process git-blinder-mcp | 1 par token (local) |
| Token GitHub | 1 par process |
| Périmètres | N |
| Connexions MCP actives | N (une par périmètre utilisé) |
| Agents | N, en parallèle |

---

## 5. CLI

Objectif : **très simple**. Pas d’UI requise en v1.

### 5.1 Commandes minimales

```bash
# Authentifier / enregistrer le token (stockage local sécurisé)
git-blinder auth set --token "$GITHUB_TOKEN"

# Démarrer le MCP local
git-blinder serve

# Créer un périmètre
git-blinder perimeter create infra \
  --repo acme/platform \
  --read 'repo/infra/**' \
  --write 'repo/infra/aws/**'

# Affiner
git-blinder perimeter grant infra --tool get_file
git-blinder perimeter grant infra --read 'repo/infra/docs/**'
git-blinder perimeter revoke infra --write 'repo/infra/aws/legacy/**'

# Inspecter
git-blinder perimeter show infra
git-blinder check infra --path repo/infra/aws/main.tf
# → readable | writable | invisible

# Brancher un agent (affiche comment se connecter)
git-blinder connect infra
# → endpoint / commande client pour la connexion du périmètre infra
```

### 5.2 Création de périmètre — deux temps

1. **Plafond outils** : à partir de ce que le token peut réellement faire, l’opérateur sélectionne les outils exposés.
2. **Affinage paths** : globs `read` / `write` (et exclusions `!…`).

Un outil non sélectionné n’apparaît jamais dans `tools/list` pour ce périmètre.

### 5.3 Configuration

Source de vérité versionnable (YAML ou équivalent) pour les périmètres. Le token **n’y figure pas** — il vit hors du fichier (env / keychain / fichier local ignoré par git).

---

## 6. Modèle de sécurité du périmètre

### 6.1 Absence, pas refus (lecture)

Hors périmètre en lecture :

- l’outil non autorisé → « unknown tool », pas « forbidden » ;
- le chemin non lisible → « not found », pas « access denied » ;
- la branche hors filtre → absente de la liste.

Un refus explicite en lecture apprend à l’agent où sonder. L’absence, non.

### 6.2 Refus explicite (écriture)

Écriture hors `write` → erreur claire. L’agent doit savoir qu’il a échoué, sinon il enchaîne sur du sable.

### 6.3 Tout ou rien

Si un appel touche plusieurs chemins (ex. push multi-fichiers) et qu’**un seul** sort du `write`, l’appel entier est rejeté **avant** GitHub. Aucune écriture partielle.

### 6.4 Deny-by-default sur les outils

Un outil n’est exposable que si git-blinder-mcp sait :

- extraire les chemins d’entrée pertinents, **et**
- filtrer / borner la sortie.

Sinon : non listé, non appelable.

### 6.5 Normalisation des chemins

Avant tout matching, normalisation stricte. Tout chemin non normalisable est rejeté.

Au minimum :

1. décodage URL (une passe ; reste suspect ⇒ rejet) ;
2. rejet null / contrôles ;
3. Unicode NFC ;
4. résolution `.` / `..` (sortie racine ⇒ rejet) ;
5. rejet chemins absolus et séparateurs Windows ;
6. effondrement `//` ;
7. comparaison **sensible à la casse**.

Cette logique est unique, pure, et appelée par tous les chemins de code.

---

## 7. Politique Git — Approche C (validée)

Principe : **ne pas cacher Git — le borner. Ne pas tout montrer — ancrer + n’exposer que ce qui intersecte le périmètre.**

Deux couches distinctes :

1. **Visibilité des refs** (quelles branches / PR apparaissent dans les listes)
2. **Filtrage du contenu** (quoi est lisible / modifiable une fois la ref ouverte) — toujours actif

### 7.1 Visibilité des branches (intersecting + ancre)

Pour un périmètre P, une branche B est **visible** si :

- B est la **branche par défaut** du dépôt (ancre Git — toujours visible), **ou**
- le diff `merge-base(default, B)…B` contient **au moins un** chemin qui matche les globs `read` de P.

Sinon, B est **invisible**.

Exemple : périmètre `read: infra/**`

| Branche | Diff tip ↔ base | Visible ? | Motif |
|---|---|---|---|
| `main` (default) | n/a | oui | ancre |
| `infra1234` | uniquement `infra/**` | oui | intersecte `read` |
| `landingABCD` | uniquement `apps/landing/**` | non | n’intersecte pas |
| `mixed` | `infra/x` + `README.md` | oui | intersecte `read` (contenu hors scope toujours filtré) |

### 7.2 Définition opérationnelle

1. Résoudre la branche par défaut du dépôt → toujours visible.
2. Pour toute autre branche B :
   - calculer `merge-base(default, B)` ;
   - lister les fichiers du diff `merge-base…B` ;
   - normaliser chaque chemin ;
   - B est visible ssi **au moins un** chemin matche `read` (exclusions `!` incluses).
3. Diff vide (B ≡ base, autre que default) → **invisible** (aucun travail dans le périmètre).

### 7.3 Filtrage du contenu (toujours, sur chaque surface)

Quelle que soit la branche ouverte — y compris la branche par défaut — le contenu est borné par le périmètre :

| Surface | Règle |
|---|---|
| Contenu / tree / blob | seuls les paths dans `read` |
| Écriture | seuls les paths dans `write` ; tout-ou-rien |
| Diff d’un commit | seuls les fichiers in-scope |
| Fichiers d’une PR | seuls les fichiers in-scope |
| Search / listings | élagués à `read` |

Le filtrage path s’applique **à chaque commit**, pas seulement au tip.

### 7.4 Commits et PR mixtes — élagage + marqueur opaque

Un commit ou une PR qui touche à la fois in-scope et hors-scope :

- reste **accessible** s’il/elle est rattaché(e) à une ref visible (ou apparaît dans un historique déjà ouvert) ;
- ne expose que les fichiers in-scope ;
- porte un marqueur opaque, par ex. `omitted: true` et/ou `omitted_count: N` ;
- **ne nomme jamais** les chemins omis.

Un commit / PR qui ne touche **que** du hors-scope → **absent** (pas de fantôme vide).

Compteurs (`total_count`, etc.) recalculés sur le sous-ensemble visible. Le marqueur opaque est le seul signal qu’il existe du contenu non montré — sans élargir le contexte.

### 7.5 Conséquences runtime

- `list_branches` → default + branches intersecting.
- Outil avec nom de branche invisible → « not found » (même famille d’erreur que branche inexistante).
- Création de branche : autorisée seulement si l’outil est dans le périmètre ; toute écriture ultérieure reste sous `write`.
- L’agent peut travailler depuis `main`, créer une branche de feature, et n’y voir / n’y écrire que sa fenêtre.

### 7.6 Coût

Le test d’intersection peut être cher (N branches × diffs). Exigences :

- cache par `(repo, branch tip SHA, perimeter read-hash)` ;
- invalidation quand le tip change ;
- pas de fuite via timings / messages (même forme d’erreur pour « n’existe pas » et « hors visibilité »).

### 7.7 Hors v1 (knop optionnel)

Politiques alternatives (`contained` = tout le diff ⊆ `read` ; `all` = toutes les branches) peuvent devenir un knop par périmètre plus tard. **v1 = `intersecting` uniquement.**

---

## 8. Surface MCP

### 8.1 Ce que voit un agent

Sur sa connexion :

- `tools/list` → uniquement les outils de son périmètre, descriptions éventuellement réécrites avec les globs ;
- `tools/call` → revalidation complète (outil + repo + paths + branche) ;
- résultats → élagués au périmètre (`read`).

### 8.2 Filtrage de sortie (obligatoire)

Tout outil qui ramène une liste potentiellement large doit être re-filtré :

- recherche de code → hits hors `read` retirés ;
- listing de fichiers / tree → élagué ;
- fichiers d’une PR / commit → hors `read` retirés ;
- commits / PR qui ne touchent que du hors-scope → absents ;
- commits / PR mixtes → fichiers in-scope + marqueur opaque (`omitted` / `omitted_count`) ;
- compteurs (`total_count`, etc.) → recalculés sur le sous-ensemble conservé.

### 8.3 Concurrence

Le process doit servir plusieurs sessions sans mélanger :

- pas d’état mutable partagé non synchronisé entre sessions ;
- le token amont peut être partagé, les verdicts non ;
- deux agents en parallèle sur deux périmètres disjoints doivent pouvoir lire/écrire **simultanément** (sous réserve des limites GitHub réelles).

Gate de validation explicite : A et B en parallèle, contenus distincts, zéro croisement.

---

## 9. Flux de bout en bout

```
1. Opérateur: git-blinder auth set
2. Opérateur: git-blinder perimeter create …
3. Opérateur: git-blinder serve
4. Opérateur: git-blinder connect infra   → donne l’endpoint / config client
5. Agent A se connecte à la connexion « infra »
6. Agent A: tools/list → outils du périmètre infra seulement
7. Agent A: list_branches → default + branches qui intersectent son read
8. Agent A: lit un commit mixte → fichiers in-scope seulement + omitted_count
9. Agent A: write sous write glob → OK
10. Agent A: write hors write glob → erreur explicite, rien n’atteint GitHub
11. Agent B fait de même sur « landing », en parallèle
```

---

## 10. Non-objectifs (v1)

- UI web d’administration
- Multi-tokens dans un même process
- Multi-dépôts dans un même périmètre (un périmètre = un repo)
- Quotas / rate-limit produit (hors limites GitHub)
- Mode distant / multi-hôte
- Autres backends que GitHub
- Binding Option A (prévu architecturalement, non livré)

---

## 11. Décisions actées

| # | Décision | Motif |
|---|---|---|
| 1 | 1 process MCP local = 1 token GitHub | Surface de contrôle unique |
| 2 | N périmètres par process | Exigence produit |
| 3 | Agents simultanés sur le même process | Exigence produit |
| 4 | v1 : 1 connexion MCP = 1 périmètre (Option B) | Isolation simple, clients MCP standards |
| 5 | Core isolé du binding | Permet Option A sans grosse refactor |
| 6 | `read` / `write` indépendants | Le périmètre est par verbe |
| 7 | Absence en lecture, refus explicite en écriture | Ne rien révéler / ne pas mentir à l’agent |
| 8 | Git = approche C : default toujours visible + branches intersecting + contenu path-filtré | Compromis contexte minimal / Git utilisable |
| 9 | Commits/PR mixtes : élagage + marqueur opaque (sans nommer les omis) | Honnêteté sans élargir le contexte |
| 10 | Deny-by-default sur les outils | On n’expose que ce qu’on sait borner |
| 11 | CLI d’abord, pas d’UI | Simplicité opératoire |
| 12 | Token hors config versionnable | Ne jamais committer le secret |

---

## 12. Questions ouvertes

1. **Transport concret pour Option B**  
   HTTP multi-endpoints (`/mcp/infra`, `/mcp/landing`) vs stdio multi-processus légers devant un daemon unique ?  
   Préférence actuelle : **daemon unique + endpoints / connexions nommées par périmètre**, pour garder un seul process et le parallélisme réel.

2. **Création de branche**  
   Autoriser `create_branch` dès que l’outil est dans le périmètre ? (Le contenu reste borné par `write` ensuite — probablement suffisant.)

3. **Syntaxe des globs**  
   Faut-il un préfixe `repo/` dans les globs (comme dans les exemples) ou des chemins relatifs à la racine du dépôt (`infra/**`) ?  
   Proposition : chemins **relatifs à la racine du dépôt**, le `repo` étant déjà un champ du périmètre.

4. **Stack**  
   À trancher après validation produit (TypeScript / autre). La spec ne dépend pas du langage.

---

## 13. Critères d’acceptation (smoke)

Un incrément n’est « bon » que si, à la main :

1. Deux périmètres disjoints existent.
2. Deux agents y sont branchés **en même temps**.
3. Chacun ne liste que ses outils.
4. Chacun voit la branche par défaut + ses branches intersecting ; pas les branches purement hors scope.
5. Sur `main`, une lecture hors `read` ressemble à une absence ; un commit mixte montre l’in-scope + `omitted_count`.
6. Une écriture hors `write` échoue clairement et n’atteint pas GitHub.
7. Aucune réponse de A n’arrive chez B (et inversement).

---

## Annexe — Vocabulaire

| Terme | Sens |
|---|---|
| Token | Credential GitHub du process |
| Périmètre | Fenêtre outils + paths |
| Connexion | Canal MCP lié à un périmètre (v1) |
| Session | État runtime d’un agent sur une connexion |
| Core | Moteur de décision pur |
| Binding | Mécanisme qui associe un client à un périmètre |
| Option B | 1 connexion = 1 périmètre |
| Option A | Multiplex : perimeter id / session token par call |
| Approche C | Visibilité git : default + intersecting ; contenu toujours path-filtré |
| Intersecting | Branche visible ssi son diff tip↔base touche au moins le `read` |
| Marqueur opaque | Signal `omitted` / `omitted_count` sans nommer les paths hors scope |

---

## Annexe — Nom

**git-blinder-mcp** : des *blinders* (œillères) pour un agent GitHub via MCP. L’agent avance dans un couloir étroit — outils, chemins, refs — et ignore le reste du dépôt.

| Usage | Nom |
|---|---|
| Projet / package | `git-blinder-mcp` |
| CLI | `git-blinder` |

Accroche : *Blinders for GitHub agents — one MCP, many perimeters.*
