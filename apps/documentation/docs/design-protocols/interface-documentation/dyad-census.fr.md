---
title: Recensement des dyades
navOrder: 17
translatedFrom: 9087667a130db0e7e39ae872b141523a7fb1e9ab
---

<InterfaceSummary type="DyadCensus">

<InterfaceMeta type="Interpréteur de noms" creates="Liens d’un ou de plusieurs types" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

L’interface « Recensement des dyades » est une interface de type _interpréteur de noms_ (une question posée sur chaque alter déjà cité) qui recueille les liens entre les alters déjà cités (les alters sont les personnes que la personne participante cite pendant l’entretien). Dans une étape « Recensement des dyades », pour chaque paire d’alters possible, on demande aux personnes participantes si un lien existe entre ces deux alters. Pour expliquer à la personne participante le but de la tâche, placez une étape [« Information »](../interface-documentation/information) avant l’étape « Recensement des dyades ».

## Configurer une étape « Recensement des dyades » {#configuring-dyad-census}

Une étape « Recensement des dyades » peut comporter plusieurs [consignes](/fr/design-protocols/key-concepts/prompts), chacune portant sur un seul type de lien. Chaque paire d’alters est examinée séparément pour chaque consigne.

<AppOnly app="current">

### Types de nœuds et connexions autorisées {#node-types-and-allowed-connections}

Dans un protocole de schéma 9, chaque consigne d’une étape « Recensement des dyades » a ses propres types de nœuds, et une consigne peut en avoir plusieurs. Les paires sur lesquelles porte une consigne sont formées à partir des nœuds de ses types de nœuds : une consigne peut donc porter sur des personnes et la suivante sur des personnes et des lieux. Si le type de lien d’une consigne a des [connexions autorisées](/fr/design-protocols/key-concepts/codebook#allowed-connections), seules les paires qu’elles autorisent sont proposées. Architect refuse une consigne dont le type de lien n’autorise aucune paire de types de nœuds de la consigne. Pendant l’entretien, l’étape est sautée lorsqu’aucune de ses consignes n’a de paire de nœuds à proposer.

Lorsqu’une consigne a plusieurs types de nœuds, elle peut afficher en [texte dynamique](/fr/design-protocols/key-concepts/piped-text) uniquement les libellés des deux nœuds de la paire, et non leurs autres attributs. Cette limite est suivie dans le [ticket n° 2727](https://github.com/complexdatacollective/network-canvas-monorepo/issues/2727).

### Les paires sur lesquelles porte une consigne {#the-pairs-that-a-prompt-asks-about}

Dans Architect, vous choisissez le **Type de lien créé** d’une consigne sous **Liens créés par cette consigne**. Chaque type de lien est représenté avec une flèche s’il est orienté, et avec une icône de filtre s’il a des connexions autorisées. Un type de lien dont les connexions autorisées ne comprennent aucune paire de types de nœuds de la consigne est grisé et ne peut pas être choisi. Survolez-le, ou atteignez-le avec le clavier, pour voir la raison ainsi qu’un bouton qui ouvre le type de lien, où vous pouvez modifier ses connexions autorisées.

Sous **Types de nœuds**, vous sélectionnez les types des nœuds sur lesquels porte la consigne. Un type de nœud que le type de lien de la consigne ne peut pas relier ne peut pas être sélectionné, et la raison est indiquée à côté. Une nouvelle consigne reprend au départ les types de nœuds de la consigne précédente. Si le livre de codes ne comporte qu’un seul type de nœud, la première consigne a au départ ce type.

Sous les types de liens, **Paires sur lesquelles la personne participante est interrogée** comporte une ligne pour chaque paire de types de nœuds de la consigne, y compris chaque type de nœud associé à lui-même. Chaque ligne indique le nombre de questions auxquelles la personne participante répond sur chaque paire de nœuds de ces types :

- **Une question sur chaque paire** pour un type de lien non orienté.
- **Deux questions sur chaque paire, une pour chaque sens** pour un type de lien orienté dont les connexions autorisées comprennent les deux sens.
- **Une question sur chaque paire, dans le sens de la flèche** pour un type de lien orienté dont les connexions autorisées ne comprennent qu’un seul sens. La flèche va du type de nœud situé au début de chaque lien vers le type de nœud situé à sa fin.
- **Aucune question** pour une paire de types de nœuds que les connexions autorisées ne comprennent pas.

L’indication du champ **Texte de la consigne** précise ce que voit la personne participante et dans quel sens va chaque nouveau lien.

### Types de liens orientés {#directed-edge-types}

Si le type de lien d’une consigne est [orienté](/fr/design-protocols/key-concepts/codebook#directed-edge-types), chaque paire est proposée deux fois, une fois pour chaque sens, sur deux écrans successifs. Une flèche entre les deux nœuds indique le sens sur lequel porte la question, et le même texte de consigne est utilisé pour les deux sens. Un sens dans lequel un lien existe déjà s’affiche comme ayant reçu la réponse « oui », et répondre « non » supprime uniquement le lien dans le sens sur lequel porte la question. Un sens que les connexions autorisées ne permettent pas n’est pas proposé.

Une consigne orientée peut afficher jusqu’à deux fois plus d’écrans qu’une consigne non orientée, soit n(n-1) pour n alters.

</AppOnly>

### Bonnes pratiques {#best-practices}

<GoodPractice>

Utilisez cette interface pour inciter les personnes participantes à ajouter des liens auxquels elles n’auraient peut-être pas pensé.

</GoodPractice>

### À éviter {#try-to-avoid}

<BadPractice>

Utiliser cette interface avec un grand nombre d’alters produit un grand nombre d’écrans. Le nombre de paires augmente rapidement avec le nombre d’alters : n alters donnent n(n-1)/2 paires par consigne.

</BadPractice>
