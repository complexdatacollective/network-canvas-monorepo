---
title: Recensement de la force des liens
navOrder: 19
translatedFrom: 2ab2e137259babaab9aceafa3fb816e21df4a93f
---

<InterfaceSummary type="TieStrengthCensus">

<InterfaceMeta type="Interpréteur de noms" creates="Des liens dont le poids est stocké dans un attribut ordinal" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

L’interface « Recensement de la force des liens » est semblable à l’interface [« Recensement des dyades »](../interface-documentation/dyad-census) du point de vue de l’expérience utilisateur, mais elle a l’avantage supplémentaire d’attribuer une valeur d’attribut ordinal à chaque lien créé.

Pour chaque paire d’alters (chaque personne que la personne participante cite pendant l’entretien), la personne participante peut indiquer qu’un lien existe en indiquant la force de ce lien. Elle peut aussi indiquer qu’il n’existe aucun lien entre les deux alters de la paire. Sélectionner une option fait passer automatiquement à la paire suivante, ce qui rend la tâche fluide et peu contraignante.

Si votre entretien utilise la méthode du recensement des dyades (plutôt que de créer les liens avec l’interface [« Sociogramme »](../interface-documentation/sociogram)) et que la force des liens vous intéresse également, envisagez d’utiliser cette interface pour alléger la charge de réponse des personnes participantes.

Pour configurer cette interface dans Architect, vous déterminez d’abord le type de nœud pour lequel les liens seront créés. Vous configurez ensuite une ou plusieurs consignes, chacune précisant :

- un type de lien qui sera créé ;
- un attribut ordinal qui recevra une valeur lorsqu’un lien est confirmé. Cet attribut ordinal sera créé sur le type de lien que vous avez indiqué ;
- un libellé pour l’option qui indique qu’il n’existe aucun lien.

<AppOnly app="current">

### Types de nœuds et types de liens orientés {#node-types-and-directed-edge-types}

Dans un protocole de schéma 9, une étape « Recensement de la force des liens » fonctionne comme l’étape [« Recensement des dyades »](/fr/design-protocols/interface-documentation/dyad-census#node-types-and-allowed-connections) pour les types de nœuds, les connexions autorisées et le texte dynamique. L’étape n’a pas de type de nœud propre. À la place, chaque consigne a ses propres types de nœuds, et une consigne peut en avoir plusieurs.

Si le type de lien d’une consigne est [orienté](/fr/design-protocols/key-concepts/codebook#directed-edge-types), chaque paire est proposée deux fois, une fois pour chaque sens, sur deux écrans successifs, avec le même texte de consigne. Chaque sens est un lien distinct, avec sa propre valeur de force. Choisir l’option qui indique qu’il n’existe aucun lien supprime uniquement le lien dans le sens sur lequel porte la question.

### Les paires sur lesquelles porte une consigne {#the-pairs-that-a-prompt-asks-about}

Dans Architect, vous choisissez le **Type de lien** d’une consigne sous **Création du lien**. Comme dans l’étape « Recensement des dyades », chaque type de lien indique s’il est orienté et s’il a des connexions autorisées, et un type de lien qui ne peut relier aucune paire de types de nœuds de la consigne ne peut pas être choisi. Sous **Types de nœuds**, vous sélectionnez les types des nœuds sur lesquels porte la consigne. Un type de nœud que le type de lien de la consigne ne peut pas relier ne peut pas être sélectionné, et une consigne dont le type de lien ne peut relier aucune paire de ses types de nœuds ne peut pas être enregistrée. Une nouvelle consigne reprend au départ les types de nœuds de la consigne précédente.

Sous les types de liens, **Paires sur lesquelles la personne participante est interrogée** affiche chaque paire de types de nœuds de la consigne, et le nombre de questions auxquelles la personne participante répond sur chaque paire de nœuds de ces types. Cette section fonctionne de la même manière que dans l’étape [« Recensement des dyades »](/fr/design-protocols/interface-documentation/dyad-census#the-pairs-that-a-prompt-asks-about).

</AppOnly>

### Bonnes pratiques {#best-practices}

<GoodPractice>

Utilisez cette interface lorsque vous recourez déjà à la méthode du recensement des dyades
et que vous souhaitez aussi recueillir des données sur la force d’un lien.

</GoodPractice>

### À éviter {#try-to-avoid}

<BadPractice>

Évitez d’utiliser cette interface dans un entretien qui utilise aussi une étape « Sociogramme » pour
créer des liens.

</BadPractice>

<BadPractice>

N’utilisez pas d’attributs ordinaux comportant plus de 5 options de réponse, car l’interface
deviendrait très encombrée.

</BadPractice>
