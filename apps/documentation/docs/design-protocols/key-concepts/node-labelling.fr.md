---
title: Libellés des nœuds
navOrder: 13
translatedFrom: c49905a76c2f13f4a4315910fba84816d83f5e37
---

## Le Libellé {#the-label}

Chaque nœud est affiché avec un libellé : sur le nœud lui-même, dans les listes de nœuds, dans une case de classement, sur les cartes d’une liste prédéfinie, et partout où le texte d’une étape affiche le **Libellé** du nœud (voir [Texte dynamique](/fr/design-protocols/key-concepts/piped-text)). Le libellé est déterminé par le type de nœud. Chaque type de nœud a un [attribut dynamique](/fr/design-protocols/key-concepts/piped-text#dynamic-attributes) appelé **Libellé**, qui est calculé pour chaque nœud de ce type et affiché comme libellé de ce nœud pendant l’entretien.

Un type de nœud reçoit son Libellé lorsqu’il est créé, et un protocole migré depuis le schéma 8 en reçoit un pour chacun de ses types de nœuds. Le Libellé ne peut être ni supprimé ni renommé.

## Le libellé par défaut {#the-default-label}

Un nouveau type de nœud utilise le libellé par défaut. Celui-ci ne demande aucune configuration et n’a jamais besoin d’être mis à jour. Le libellé par défaut affiche :

1. le nom du nœud, s’il en a un. Parmi les attributs de type texte du nœud, il s’agit de la réponse au premier attribut qui a une réponse et dont le nom contient « name ». Les majuscules et les minuscules sont considérées comme identiques. Un attribut appelé simplement « name » est essayé en premier, puis les autres dans l’ordre du [livre de codes](/fr/design-protocols/key-concepts/codebook). Par exemple, un type de nœud qui a un attribut appelé `name`, `first_name` ou `alter_name` affiche la réponse à cet attribut ;
2. sinon, la réponse à un attribut de type texte dont le nom contient « label », trouvé de la même façon ;
3. sinon, « Nœud » suivi du numéro du nœud, par exemple « Nœud 3 ». Ce numéro est la position du nœud parmi les nœuds de son type, dans l’ordre dans lequel ils ont été ajoutés. Lorsqu’un nœud est supprimé, les nœuds qui le suivent sont renumérotés. Tant qu’elle n’a pas été ajoutée, une carte d’une liste prédéfinie est numérotée selon sa position dans cette liste.

Le libellé par défaut est construit avec deux [fonctions](/fr/design-protocols/key-concepts/piped-text#functions), **Trouver un attribut** et **Numéro du nœud**, et de la [logique dans le texte](/fr/design-protocols/key-concepts/piped-text#inline-logic). Il ne fait référence à aucun attribut en particulier : il n’a donc pas besoin d’être modifié lorsque vous créez, renommez ou supprimez des attributs. Un type de nœud sans attributs affiche « Nœud 1 », « Nœud 2 », etc., et il affiche des noms dès qu’il a un attribut comme `name`. Renommer un attribut peut changer ce que trouve le libellé par défaut.

Seuls les attributs de type texte sont recherchés. Pour attribuer aux nœuds un libellé tiré d’un nombre ou d’un autre type de réponse, [modifiez le Libellé](#changing-the-label).

Si l’attribut que trouve le libellé par défaut est [chiffré](/fr/design-protocols/key-concepts/variables#encrypted-variables), le nœud affiche la réponse une fois que la personne participante a saisi sa phrase secrète, comme partout ailleurs dans l’entretien.

### Le libellé par défaut dans d’autres langues {#the-default-label-in-other-languages}

Le mot « Nœud » du libellé par défaut est une formulation fournie par Network Canvas. Pendant l’entretien, ce mot s’affiche dans la langue de la personne participante si Network Canvas fournit une formulation intégrée pour cette langue. Pour toute autre langue, traduisez la formulation du libellé par défaut dans le [tableau des traductions](/fr/design-protocols/tutorials/translating-your-protocol#interview-text), où elle correspond au message **Libellé de nœud par défaut** du groupe **Formulation de l’entretien**. Une modification de ce message s’applique à tous les types de nœuds qui utilisent le libellé par défaut. Tant que la formulation n’est pas traduite, les personnes participantes qui utilisent cette langue voient le mot dans l’une des autres langues du protocole. Voir [Formulations fournies par Network Canvas](/fr/design-protocols/tutorials/translating-your-protocol#words-network-canvas-supplies).

## Modifier le Libellé {#changing-the-label}

La plupart des protocoles n’ont pas besoin de modifier le Libellé, car le libellé par défaut affiche déjà le nom de chaque nœud. Modifiez-le lorsque les nœuds doivent avoir pour libellé autre chose, comme un surnom, ou une combinaison d’attributs.

1. Dans Architect, ouvrez le **Livre de codes** et modifiez le type de nœud. Vous pouvez aussi le faire depuis une étape, lorsque vous créez un type de nœud ou modifiez celui que l’étape utilise.
2. Repérez la section **Libellé personnalisé**. Tant que le type de nœud utilise le libellé par défaut, la section est désactivée, et sa description indique ce qu’affiche le libellé par défaut. Activez la section.
3. Modifiez le libellé dans l’éditeur. Tant que le type de nœud utilise le libellé par défaut, l’éditeur affiche la formulation du libellé par défaut. Activer la section ne change pas le Libellé : votre première modification dans l’éditeur fait de cette formulation le libellé propre au type de nœud.
4. Enregistrez le type de nœud.

Le Libellé tient sur une seule ligne de texte. Vous pouvez saisir des mots et des emojis, mettre des mots en gras ou en italique, et utiliser la barre d’outils de l’éditeur pour insérer :

- des **attributs** du nœud, des **attributs dynamiques** du type de nœud et des **fonctions**, avec le bouton **Attribut** ou en saisissant `{` ;
- de la **logique dans le texte**, avec le bouton **Logique**, qui affiche une formulation différente selon les cas.

Ces éléments fonctionnent comme dans le texte d’une étape (voir [Texte dynamique](/fr/design-protocols/key-concepts/piped-text)), à une différence près : un Libellé peut afficher un attribut chiffré, et le nœud affiche cet attribut une fois que la personne participante a saisi sa phrase secrète. Les autres attributs dynamiques du type de nœud peuvent afficher les attributs chiffrés de ce type de la même façon.

Lorsque vous ouvrez un type de nœud qui a son propre libellé, sa section **Libellé personnalisé** est déjà activée.

### Exemples {#examples}

- **Donner aux nœuds leur surnom comme libellé.** Supprimez la formulation du libellé par défaut et insérez l’attribut `nickname` du nœud.
- **Ajouter un emoji pour chaque réponse.** Insérez **Premières lettres** de l’attribut `name`, avec **Nombre de lettres** réglé sur 1, puis ajoutez de la logique dans le texte avec **Formulation différente pour chaque réponse** à un attribut catégoriel, en écrivant un emoji dans chaque version.
- **Signaler la personne la mieux connectée sur un sociogramme.** Après la formulation du libellé par défaut, ajoutez de la logique dans le texte avec **Si … sinon**, dont la règle est que le nombre de liens « connaît » est le plus élevé parmi les nœuds de son type. Écrivez un emoji étoile dans sa première version, et laissez **Sinon** vide. À mesure que la personne participante trace des liens, l’étoile passe au nœud qui a le plus de liens « connaît ».

### Règles dans un Libellé {#rules-in-a-label}

Les règles de la logique dans le texte d’un Libellé portent sur le nœud qui affiche le libellé. Une règle peut tester :

- un attribut du nœud, par exemple si son âge est d’au moins 18 ;
- si le nœud a un lien d’un type donné, ou un attribut de l’un de ses liens ;
- le nombre de liens du nœud, d’un type ou de tout type. Ce nombre peut être comparé à un nombre que vous indiquez, ou aux autres nœuds du même type, avec **Est le plus élevé parmi les nœuds de son type** et **Est le plus faible parmi les nœuds de son type**. Les nœuds à égalité pour le nombre le plus élevé, ou pour le plus faible, satisfont tous la règle. Aucun nœud ne la satisfait lorsque tous les nœuds du type ont le même nombre de liens ;
- le résultat d’une fonction, par exemple si **Trouver un attribut** a une réponse.

Ni un Libellé ni aucun autre attribut dynamique ne peut utiliser une règle fondée sur le fait que le nœud est ou non la personne participante. Seul le formulaire des personnes d’une étape [« Arbre généalogique »](/fr/design-protocols/interface-documentation/family-pedigree) sait si un nœud est la personne participante, et cette étape donne elle-même le libellé « Vous » au nœud de la personne participante. Elle enregistre aussi « Vous » comme nom de la personne participante, dans l’attribut que l’étape utilise pour les noms, sauf si la personne participante a déjà un nom.

Une règle ne peut tester ni le Libellé lui-même ni un autre attribut dynamique, car leurs valeurs sont des formulations dans la langue de la personne participante. Testez plutôt les attributs et les fonctions à partir desquels ils sont construits.

### Modifier le Libellé depuis une étape {#editing-the-label-from-a-stage}

Dans le texte d’une étape, le Libellé d’un nœud est une pastille, comme **Libellé** ou **Premier nœud : Libellé**. Sélectionnez la pastille pour modifier le Libellé du type de nœud. Les paramètres indiquent qu’il s’agit du libellé de tous les nœuds de ce type, et que les modifications s’appliquent partout où un nœud de ce type est affiché avec un libellé. Vos modifications sont enregistrées dans le livre de codes lorsque vous enregistrez l’étape.

Dans une étape [« Formulaire par lien entre alters »](/fr/design-protocols/interface-documentation/per-alter-edge-form), les deux nœuds que relie un lien peuvent être de n’importe quel type de nœud. Lorsque vous sélectionnez **Premier nœud : Libellé** ou **Second nœud : Libellé**, Architect demande donc d’abord **De quel type de nœud voulez-vous modifier le libellé ?** Il propose les types des nœuds que les étapes du protocole relient par des liens du type sur lequel porte le formulaire. Si aucune étape ne relie de nœuds par des liens de ce type, Architect propose tous les types de nœuds.

### Revenir au libellé par défaut {#using-the-default-label-again}

Désactivez la section **Libellé personnalisé** pour remplacer le libellé propre au type de nœud par le libellé par défaut, dans toutes les langues. Architect vous demande de confirmer avant de le faire. Si vous annulez, la section reste activée et le type de nœud conserve son propre libellé. Les paramètres d’une pastille de Libellé dans le texte d’une étape comportent un bouton **Utiliser le libellé par défaut**, qui fait la même chose.

## Un Libellé vide {#a-label-that-is-blank}

Si le Libellé d’un nœud est vide, le nœud n’affiche aucun libellé. Par exemple, un Libellé qui n’affiche que l’attribut `nickname` est vide pour un nœud dont le surnom n’a jamais été indiqué. Pour éviter cela, ajoutez de la logique dans le texte avec **Si … sinon** et la règle selon laquelle `nickname` **existe**, affichez le surnom dans sa première version, et affichez autre chose dans **Sinon**, par exemple le mot « Personne » suivi de la fonction **Numéro du nœud**.

## Comment les personnes participantes voient le libellé {#how-participants-see-the-label}

Les personnes participantes ne voient que le libellé final. Il s’affiche partout où le nœud est dessiné, dans les listes de nœuds, dans les suggestions d’une recherche, sur les cartes d’une liste prédéfinie, dans les annonces d’un lecteur d’écran, et partout où le texte d’une étape affiche le Libellé du nœud. Le libellé est recalculé chaque fois que les attributs ou les liens qu’il lit changent : il reste donc à jour pendant l’entretien.

Une étape [« Arbre généalogique »](/fr/design-protocols/interface-documentation/family-pedigree) dessine ses propres libellés sur son arbre généalogique. Les noms qu’elle enregistre pour les proches que la personne participante laisse sans nom sont affichés par le Libellé comme n’importe quel autre nom.

Le Libellé ne change que ce qui est affiché. Il n’est pas enregistré avec le nœud et ne fait pas partie des données exportées : les attributs du nœud sont exportés comme d’habitude. La seule exception est l’exportation [GraphML](/fr/analyze-data/data-export#graphml-format), qui écrit le Libellé de chaque nœud, dans la langue par défaut du protocole, comme libellé du nœud. Un Libellé qui affiche un attribut chiffré est écrit sous la forme « Encrypted ». Un Libellé qui affiche **Date du jour** affiche la date à laquelle l’entretien s’est terminé, en UTC, et non la date de l’exportation.

## Traduire le Libellé {#translating-the-label}

Le libellé propre au type de nœud est une chaîne traduisible, et il se traduit dans le [tableau des traductions](/fr/design-protocols/tutorials/translating-your-protocol#the-translation-table) comme n’importe quelle autre. Il occupe une ligne, nommée **Libellé**, dans le groupe de lignes de son type de nœud. Les règles de sa logique dans le texte sont les mêmes dans toutes les langues, mais chaque langue a sa propre logique : une traduction peut donc ajouter ou supprimer des cas lorsque sa grammaire l’exige. Voir [Traduire des chaînes qui affichent des valeurs](/fr/design-protocols/key-concepts/piped-text#translating-strings-that-show-values).

Le libellé par défaut n’est pas enregistré dans le type de nœud : il n’a donc pas de ligne propre. Sa formulation correspond au message **Libellé de nœud par défaut** de la formulation de l’entretien (voir [Le libellé par défaut dans d’autres langues](#the-default-label-in-other-languages)).

## Attribuer un libellé aux nœuds issus d’une liste prédéfinie {#labeling-nodes-from-roster-data}

Un nœud créé à partir d’une liste prédéfinie ou d’un autre fichier de données n’a que les attributs auxquels les colonnes du fichier sont associées (voir [Associer les colonnes d’un fichier de données](/fr/design-protocols/tutorials/working-with-rosters#mapping-the-columns-of-a-data-file)). Pour que le libellé par défaut affiche des noms, associez la colonne qui contient le nom de chaque entrée à un attribut de type texte dont le nom contient « name », comme `name`. Une colonne dont l’en-tête est le nom d’un attribut est automatiquement associée à cet attribut.

Voir aussi : [travailler avec les ressources](/fr/design-protocols/key-concepts/resources#network).

## Protocoles qui utilisaient un script de libellés de nœuds {#protocols-that-used-a-node-label-worker}

Les protocoles créés pour d’anciennes versions d’Interviewer pouvaient attribuer un libellé aux nœuds à l’aide d’un script, `nodeLabelWorker.js`, placé dans le fichier du protocole. Ni les versions actuelles d’Interviewer ni Fresco n’exécutent de scripts. Modifiez plutôt le Libellé du type de nœud.
