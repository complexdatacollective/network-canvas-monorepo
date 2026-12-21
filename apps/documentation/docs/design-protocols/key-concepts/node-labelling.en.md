---
title: Node Labeling
navOrder: 13
---

## The Label

Every node is shown with a label: on the node itself, in lists of nodes, in a bin, on the cards of a roster, and wherever the text of a stage shows the node's **Label** (see [Piped Text](/en/design-protocols/key-concepts/piped-text)). The label is decided by the node type. Every node type has a [dynamic attribute](/en/design-protocols/key-concepts/piped-text#dynamic-attributes) called **Label**, which is worked out for each node of the type and shown as that node's label during the interview.

A node type gets its Label when it is created, and a protocol migrated from schema 8 gets one for each of its node types. The Label can be edited, but it cannot be deleted or renamed.

## The Label of a New Node Type

A new node type is given a Label that needs no setting up and never needs updating. This Label shows:

1. the node's name, if it has one. This is the answer to the first of the node's Text attributes that has an answer and whose name contains "name". Capital and lower-case letters count as the same. An attribute called just "name" is tried first, then the others in the order of the [codebook](/en/design-protocols/key-concepts/codebook). For example, a node type with an attribute called `name`, `first_name` or `alter_name` shows its answer;
2. otherwise, the answer to a Text attribute whose name contains "label", found in the same way;
3. otherwise, "Node" followed by the node's number, such as "Node 3". The number is the node's position among the nodes of its type, in the order in which they were added. When a node is deleted, the nodes after it are numbered again. A roster card that has not been added yet is numbered by its position in the roster's list.

This Label is built with two [functions](/en/design-protocols/key-concepts/piped-text#functions), **Find attribute** and **Node number**, and [inline logic](/en/design-protocols/key-concepts/piped-text#inline-logic). It does not refer to any particular attribute, so it does not need to change when you create, rename or delete attributes. A node type with no attributes shows "Node 1", "Node 2" and so on, and it shows names as soon as it has an attribute such as `name`. Renaming an attribute can change what the Label finds.

Only Text attributes are searched. To label nodes with a number or another kind of answer, [change the Label](#changing-the-label).

If the attribute that the Label finds is [encrypted](/en/design-protocols/key-concepts/variables#encrypted-variables), the node shows its answer once the participant has entered their passphrase, in the same way as anywhere else in the interview.

### The Label of a New Node Type in Other Languages

A new node type's Label is written in each of the protocol's languages for which Network Canvas supplies built-in wording, such as "Nodo 3" in Spanish. When you add one of these languages to the protocol, each node type's Label is given Network Canvas's wording in that language, unless the Label already has a translation in it. For any other language, write the Label's translation in the [translation table](/en/design-protocols/tutorials/translating-your-protocol#the-translation-table), as for any other translatable string. See [Translating the Label](#translating-the-label).

## Changing the Label

Most protocols do not need to change the Label, because the Label of a new node type already shows each node's name. Change it when nodes should be labeled by something else, such as a nickname, or by a combination of attributes.

1. In Architect, open the **Codebook** and edit the node type. You can also do this from a stage, when you create a node type or edit the one that the stage uses.
2. In the **Dynamic attributes** section, the **Label** is listed first. Select its **Edit** button.
3. Edit the label in the editor, and save it.
4. Save the node type.

The Label is also listed first among the node type's dynamic attributes in the **Codebook**, and selecting it there opens the same editor.

The Label is one line of text. You can type words and emoji, make words bold or italic, and use the editor's toolbar to insert:

- **attributes** of the node, **dynamic attributes** of the node type, and **functions**, with the **Attribute** button or by typing `{`;
- **inline logic**, with the **Logic** button, which shows different wording in different cases.

These work as they do in the text of a stage (see [Piped Text](/en/design-protocols/key-concepts/piped-text)), with one difference: a Label can show an encrypted attribute, which the node shows once the participant has entered their passphrase. The node type's other dynamic attributes can show its encrypted attributes in the same way.

### Examples

- **Label nodes by their nickname.** Delete the Label's wording and insert the node's `nickname` attribute.
- **Add an emoji for each answer.** Insert **First letters** of the `name` attribute, with **How many letters** set to 1, and then add inline logic with **Different wording for each answer** to a categorical attribute, writing one emoji in each version.
- **Mark the best-connected person on a sociogram.** After the Label's wording, add inline logic with **If … else**, whose rule is that the number of "knows" edges is the highest among nodes of its type. Write a star emoji in its first version, and leave **Otherwise** empty. As the participant draws edges, the star moves to whichever node has the most "knows" edges.

### Rules in a Label

The rules of inline logic in a Label are about the node that the label is on. A rule can test:

- an attribute of the node, such as whether its age is at least 18;
- whether the node has an edge of a given type, or an attribute of one of its edges;
- the number of edges that the node has, of one type or of any type. The number can be compared with a number that you give, or with the other nodes of the same type, using **Is the highest among nodes of its type** and **Is the lowest among nodes of its type**. Nodes that tie for the highest, or for the lowest, all match. No node matches when every node of the type has the same number of edges;
- the result of a function, such as whether **Find attribute** has an answer.

Neither a Label nor any other dynamic attribute can use a rule that is based on whether the node is the participant. Only the person form of a [Family Pedigree](/en/design-protocols/interface-documentation/family-pedigree) stage knows whether a node is the participant, and that stage labels the participant's node "You" itself. It also saves "You" as the participant's name, in the attribute that the stage uses for names, unless the participant already has a name.

A rule cannot test the Label itself or another dynamic attribute, because their values are wording in the participant's language. Test the attributes and functions that they are built from instead.

### Editing the Label from a Stage

In the text of a stage, the Label of a node is a pill, such as **Label** or **First node: Label**. Select the pill to edit the Label of the node type. The settings say that this is the label of every node of that type, and that changes apply everywhere that a node of the type is labeled. Your changes are saved to the codebook when you save the stage.

On a [Per Alter Edge Form](/en/design-protocols/interface-documentation/per-alter-edge-form), the two nodes that an edge connects can be of any node type. When you select **First node: Label** or **Second node: Label**, Architect therefore first asks **Which node type’s label do you want to edit?** It lists the node types whose nodes the protocol's stages connect with edges of the edge type that the form asks about. If no stage connects any nodes with edges of that edge type, it lists every node type.

## A Label That Is Blank

If a node's Label comes out blank, the node shows no label. For example, a Label that shows only the `nickname` attribute is blank for a node whose nickname was never given. To avoid this, add inline logic with **If … else** and the rule that `nickname` **exists**, show the nickname in its first version, and show something else in **Otherwise**, such as the word "Person" followed by the **Node number** function.

## How Participants See the Label

Participants see only the finished label. It is shown wherever the node is drawn, in lists of nodes, in the suggestions of a search, on the cards of a roster, in announcements made by a screen reader, and wherever the text of a stage shows the node's Label. The label is worked out again whenever the attributes or edges that it reads change, so it stays current during the interview.

A [Family Pedigree](/en/design-protocols/interface-documentation/family-pedigree) stage draws its own labels on its family tree. The names that it saves for relatives whom the participant leaves unnamed are shown by the Label like any other name.

The Label changes only what is displayed. It is not stored with the node, and it is not part of the exported data: the node's attributes are exported as usual. The one exception is the [GraphML](/en/analyze-data/data-export#graphml-format) export, which writes each node's Label, in the protocol's default language, as the node's label. A Label that shows an encrypted attribute is written as "Encrypted". A Label that shows **Today’s date** shows the date on which the interview finished, in UTC, not the date of the export.

## Translating the Label

The Label is a translatable string, and it is translated in the [translation table](/en/design-protocols/tutorials/translating-your-protocol#the-translation-table) like any other. It has one row, named **Label**, in the group of rows for its node type. The rules of its inline logic are the same in every language, but each language has its own logic, so a translation can add or remove cases where its grammar needs them. See [Translating strings that show values](/en/design-protocols/key-concepts/piped-text#translating-strings-that-show-values).

## Labeling Nodes from Roster Data

A node created from a roster or another data file has only the attributes to which the file's columns are mapped (see [Mapping the columns of a data file](/en/design-protocols/tutorials/working-with-rosters#mapping-the-columns-of-a-data-file)). For the Label of a new node type to show names, map the column that contains each entry's name to a Text attribute whose name contains "name", such as `name`. A column whose heading is the name of an attribute is mapped to it at once.

See also: [working with assets](/en/design-protocols/key-concepts/resources#network).

## Protocols That Used a Node Label Worker

Protocols made for older versions of Interviewer could label nodes with a script, `nodeLabelWorker.js`, placed inside the protocol file. Scripts are not run by current versions of Interviewer or by Fresco. Change the node type's Label instead.
