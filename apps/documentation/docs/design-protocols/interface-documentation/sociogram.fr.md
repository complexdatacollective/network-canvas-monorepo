---
title: Sociogramme
navOrder: 9
translatedFrom: 4a2c573a5f6429e6c0625de42da28e8c0433a447
---

<InterfaceSummary type="Sociogram">

<InterfaceMeta type="Interpréteur de noms et générateur de liens" creates="Des liens de plusieurs types, des positions de nœuds, et des données d’attributs booléens sur un ou plusieurs types de nœuds" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

Les interfaces « Sociogramme » et [« Narration »](/fr/design-protocols/interface-documentation/narrative) sont les deux interfaces de visualisation sur canevas de Network Canvas. Dans une étape « Sociogramme », les personnes participantes construisent l’image spatiale de leur réseau, en positionnant les alters (chaque personne que la personne participante cite pendant l’entretien) sur un canevas et en traçant les liens qui les relient. L’interface « Narration » en est le complément, en affichage seul : elle présente de nouveau un réseau que la personne participante a déjà disposé, pour une discussion ouverte menée par l’équipe de recherche, sans recueillir de nouvelles données.

Dans une étape « Sociogramme », les personnes participantes positionnent leurs alters et tracent les liens qui les relient. L’interface peut créer un ou plusieurs types de liens entre les alters, et peut recueillir des données d’attributs booléens en mettant en évidence les alters pour lesquels la valeur d’un attribut est vraie.

<AppOnly app="current">

Dans un protocole de schéma 9, une étape « Sociogramme » peut afficher des nœuds de plusieurs types sur le même canevas, comme des personnes et les lieux où elles se rencontrent. Vous choisissez les types de nœuds lorsque vous configurez l’étape.

</AppOnly>

## Configuration {#configuring}

Une étape « Sociogramme » se construit à partir d’une ou de plusieurs [consignes](/fr/design-protocols/key-concepts/prompts). Chaque consigne fixe une tâche sur le canevas, par exemple placer des nœuds, tracer un type de lien particulier ou marquer un attribut, et la personne participante passe d’une consigne à l’autre. Quelques réglages valent pour toute l’étape (l’arrière-plan et le mode de positionnement) ; les autres se configurent pour chaque consigne.

<AppOnly app="current">

### La disposition {#the-layout}

Dans un protocole de schéma 9, une étape « Sociogramme » utilise une seule **disposition**. Une disposition est un ensemble nommé de positions de nœuds, enregistré dans le [livre de codes](/fr/design-protocols/key-concepts/codebook#layouts). L’étape enregistre, dans la disposition que vous choisissez dans la section **Disposition**, la position de chaque nœud que la personne participante place, et toutes les consignes de l’étape utilisent cette disposition : les positions sont donc conservées d’une consigne à l’autre. Une étape « Sociogramme » ou « Compositeur de réseau » ultérieure, ou un préréglage d’une étape « Narration », qui utilise la même disposition affiche les nœuds à l’endroit où ils ont été placés.

Choisissez une disposition existante, ou saisissez un nouveau nom dans le sélecteur pour en créer une. Pour recueillir une seconde disposition des mêmes nœuds, ajoutez une autre étape « Sociogramme » qui utilise une disposition différente.

Les positions sont stockées sous forme de coordonnées normalisées qu’un [arrière-plan SVG adaptatif](/fr/design-protocols/tutorials/responsive-svg-backgrounds#classify-nodes-from-their-coordinates) permet de transformer en zones porteuses de sens lors de l’analyse.

### Tâches des consignes {#prompt-tasks}

Chaque consigne a une tâche, que vous choisissez dans **Type de tâche**. Il s’agit de l’une des tâches suivantes :

- **Positionner les nœuds** : la personne participante fait glisser des nœuds sur le canevas et les déplace. En mode manuel, elle peut aussi remettre des nœuds dans la réserve en les faisant glisser. C’est la tâche attribuée par défaut à une nouvelle consigne.
- **Désigner les nœuds** : la personne participante touche des nœuds pour les désigner. Chaque toucher fait passer un attribut booléen de vrai à faux et inversement.
- **Relier les nœuds** : la personne participante touche deux nœuds pour créer un lien du type que vous choisissez dans **Type de lien à créer**.

Pendant une tâche de désignation ou de liaison, la personne participante peut aussi positionner les nœuds de la même manière que pendant une tâche de positionnement. Pour l’en empêcher, désactivez **Autoriser le repositionnement des nœuds** dans la consigne. Les nœuds placés ne peuvent alors pas être déplacés pendant la consigne, et les nœuds qui sont encore dans la réserve ne peuvent pas être placés.

Seuls les nœuds qui sont déjà sur le canevas peuvent être désignés ou reliés. Si l’étape est la première à utiliser sa disposition, qu’elle est en mode manuel et que sa première consigne ne permet pas à la personne participante de positionner des nœuds, Architect affiche l’alerte « Les nœuds ne sont pas placés avant cette tâche ».

</AppOnly>

<AppOnly app="classic">

### L’attribut de disposition {#the-layout-variable}

Chaque consigne a un **attribut de disposition**, qui stocke la position de chaque nœud sur le canevas sous forme d’une paire de coordonnées. C’est là que sont enregistrées les données spatiales que vous recueillez dans l’étape « Sociogramme ».

Si vous utilisez le même attribut de disposition pour toutes les consignes d’une étape, la position d’un nœud est conservée lorsque la personne participante passe d’une tâche à l’autre : elle affine ainsi une seule disposition commune. Si vous voulez des mesures spatiales distinctes, donnez à chaque consigne un attribut de disposition différent ; réutiliser un attribut remplace les coordonnées précédentes. Les positions sont stockées sous forme de coordonnées normalisées qu’un [arrière-plan SVG adaptatif](/fr/design-protocols/tutorials/responsive-svg-backgrounds#classify-nodes-from-their-coordinates) permet de transformer en zones porteuses de sens lors de l’analyse.

</AppOnly>

### Positionnement automatique ou manuel {#automatic-or-manual-positioning}

Un réglage de l’étape, **Mode de disposition**, détermine la façon dont les nœuds arrivent d’abord sur le canevas :

- **Mode manuel** place tous les nœuds dans une réserve au bord de l’écran. La personne participante fait glisser chaque nœud sur le canevas pour le positionner, et peut faire glisser un nœud de nouveau vers la réserve pour le retirer. Vous pouvez trier la réserve pour que les nœuds soient proposés dans un ordre défini.
- **Mode automatique** positionne lui-même les nœuds, sans que la personne participante ait à le faire, avec une disposition par forces qui simule l’attraction et la répulsion à l’ouverture de l’étape. La personne participante peut suspendre et reprendre la simulation pendant l’entretien, et ajuster certaines positions pendant qu’elle est suspendue.

### Arrière-plan {#background}

Une étape « Sociogramme » peut s’afficher sur une série de cercles concentriques ou sur une image d’arrière-plan personnalisée. Pour l’arrière-plan à cercles concentriques, vous choisissez le nombre de cercles à dessiner, et pouvez, si vous le souhaitez, activer l’option « Agrandir les cercles intérieurs » pour que les anneaux centraux soient proportionnellement plus grands. Pour une image d’arrière-plan, un SVG adaptatif est le meilleur choix, car il garde les zones et les libellés lisibles lorsque le canevas change de forme entre les orientations portrait et paysage ; voir [Créer des images d’arrière-plan adaptatives](/fr/design-protocols/tutorials/responsive-svg-backgrounds).

<GoodPractice>

Pensez à personnaliser l’arrière-plan pour orienter les personnes participantes dans l’activité ou pour donner du sens à la disposition, par exemple en divisant le canevas en quadrants ou en contextes sociaux au regard desquels les positions des nœuds pourront ensuite être lues.

</GoodPractice>

<AppOnly app="current">

Pour trier les nœuds qui n’ont pas encore été placés, activez la section **Trier les nœuds non placés** de la consigne. Cette section est fermée dans une nouvelle consigne et ouverte dans une consigne qui a déjà des règles de tri. Lorsque l’étape affiche plusieurs types de nœuds, la section contient une seule liste de règles de tri, qui couvre tous les types de nœuds. Le sélecteur **Attribut** regroupe les attributs par type de nœud, et une règle qui porte sur un attribut ne s’applique qu’aux nœuds de ce type. Pour définir l’ordre dans lequel les types sont listés dans la réserve, choisissez **Type de nœud** dans le sélecteur **Attribut**. Les règles s’appliquent dans l’ordre dans lequel elles sont listées, et une règle qui porte sur un attribut place les nœuds de son type de nœud avant les nœuds de tous les autres types : placez donc la règle **Type de nœud** en premier. Si vous ne définissez pas d’ordre, les types suivent l’ordre dans lequel l’étape les liste.

</AppOnly>

### Créer et afficher des liens {#creating-and-displaying-edges}

Toucher un nœud peut permettre à la personne participante de tracer des liens. Dans une consigne configurée avec l’option **Création du lien**, toucher un nœud puis un autre crée entre eux un lien du type choisi ; toucher de nouveau la même paire le supprime. Chaque consigne de création de liens crée un seul type de lien : utilisez donc une consigne distincte pour chaque type de relation que vous souhaitez recueillir.

<AppOnly app="current">

Si le type de lien créé est [orienté](/fr/design-protocols/key-concepts/codebook#directed-edge-types), l’ordre des touchers compte. Toucher un nœud puis un autre crée un lien du premier nœud vers le second, et le canevas dessine une pointe de flèche du côté du second nœud. Toucher de nouveau les deux mêmes nœuds dans le même ordre supprime le lien. Les toucher dans l’ordre inverse crée le lien dans l’autre sens. Lorsque des liens vont dans les deux sens entre deux nœuds, le canevas dessine une seule ligne, avec une pointe de flèche à chaque extrémité. Supprimer l’un des deux sens laisse l’autre lien avec sa seule pointe de flèche.

Si le type de lien a des [connexions autorisées](/fr/design-protocols/key-concepts/codebook#allowed-connections), la personne participante ne peut commencer un lien qu’à partir d’un nœud que les règles autorisent, et ne peut le terminer que sur un nœud que les règles autorisent pour ce point de départ. Les autres nœuds sont grisés et ne peuvent pas être touchés. Le sélecteur **Type de lien à créer** ne propose que les types de liens qui peuvent relier au moins une paire de types de nœuds de l’étape.

Vous choisissez les types de liens qu’une consigne affiche dans **Liens à afficher**, dans la section **Liens** de la consigne. Dans une tâche de liaison, le type de lien que la consigne crée y est coché et ne peut pas être décoché.

</AppOnly>

Indépendamment, une consigne peut **afficher** un ou plusieurs types de liens, ce qui est utile pour montrer les liens que la personne participante a tracés dans une consigne précédente pendant qu’elle travaille sur une nouvelle tâche. Le type de lien qu’une consigne crée est toujours affiché dans cette consigne. Lorsque deux nœuds sont reliés par plus d’un des types de liens affichés, un seul de ces liens est dessiné.

![Deux alters reliés par un lien dans une étape « Sociogramme »](/assets/img/interface-documentation/sociogram/sociogram-edges.png)

### Mettre en évidence des attributs {#highlighting-attributes}

<AppOnly app="current">

Dans une consigne **Désigner les nœuds**, toucher un nœud fait passer un attribut booléen de vrai à faux et inversement, et les nœuds dont la valeur est vraie sont mis en évidence. Vous pouvez ainsi recueillir un attribut de type oui/non, par exemple l’appartenance de chaque alter à un groupe, directement sur le canevas.

Dans la section **Configuration de la désignation** de la consigne, chaque type de nœud que l’étape affiche a un interrupteur. Activez chaque type que la personne participante peut désigner, et choisissez l’attribut qui enregistre la désignation dans le réglage **Attribut booléen pour** de ce type. Au moins un type doit être activé. Dans une étape qui affiche un seul type de nœud, son interrupteur est déjà activé. Les nœuds d’un type désactivé ne peuvent pas être touchés pendant cette consigne. La personne participante peut encore les déplacer, sauf si la consigne désactive **Autoriser le repositionnement des nœuds**.

Une étape « Sociogramme » de schéma 9 ne met plus en évidence les nœuds dans les consignes des deux autres tâches. Pour afficher un attribut pendant la discussion, utilisez une étape [« Narration »](/fr/design-protocols/interface-documentation/narrative).

</AppOnly>

<AppOnly app="classic">

Au lieu de tracer des liens, une consigne peut utiliser l’option **Basculement d’attribut** pour faire basculer un attribut. Toucher un nœud fait passer un attribut booléen de vrai à faux et inversement, et les nœuds dont la valeur est vraie sont mis en évidence. Vous pouvez ainsi recueillir un attribut de type oui/non (par exemple, si chaque alter appartient à un groupe ou présente une caractéristique particulière) directement sur le canevas.

![Alters mis en évidence dans une étape « Sociogramme » lorsqu’un attribut est vrai](/assets/img/interface-documentation/sociogram/sociogram-highlight.png)

La création de liens et le basculement d’attribut sont les deux comportements possibles au toucher, et une consigne utilise l’un ou l’autre, pas les deux. Répartissez les deux tâches dans des consignes distinctes lorsque vous avez besoin de chacune.

</AppOnly>

<AppOnly app="current">

### Info-bulles de suspension et de reprise {#pause-and-resume-tooltips}

Les info-bulles des boutons qui suspendent et reprennent la simulation de la disposition automatique font partie de la [formulation de l’entretien](/fr/design-protocols/tutorials/translating-your-protocol#interview-text) et sont communes avec l’étape « Narration » : l’éditeur d’étape n’a donc pas de section pour elles. Elles se reformulent et se traduisent dans le tableau des traductions, sous **Boutons**, et un protocole ne les contient que tant qu’une étape utilise la disposition automatique.

</AppOnly>

### Bonnes pratiques {#best-practices}

<AppOnly app="classic">

<GoodPractice>

Gardez le même attribut de disposition pour toutes les consignes d’une étape lorsque vous voulez que les personnes participantes construisent progressivement une seule disposition de leur réseau : les positions qu’elles ont définies dans une première consigne sont ainsi toujours là dans les suivantes.

</GoodPractice>

</AppOnly>

<AppOnly app="current">

<GoodPractice>

Utilisez la même disposition dans les étapes « Sociogramme », « Compositeur de réseau » et « Narration » ultérieures lorsque vous voulez qu’elles affichent la disposition que la personne participante a déjà réalisée.

</GoodPractice>

</AppOnly>

<GoodPractice>

Adaptez la formulation de chaque consigne à son comportement au toucher : interrogez sur les relations dans les consignes de création de liens, et sur une caractéristique de chaque alter dans les consignes de basculement d’attribut.

</GoodPractice>

### À éviter {#try-to-avoid}

<BadPractice>

Des nœuds placés trop près les uns des autres peuvent se masquer mutuellement, ou masquer le lien qui les relie. Recommandez aux personnes participantes de ne pas placer des nœuds directement les uns sur les autres.

</BadPractice>
