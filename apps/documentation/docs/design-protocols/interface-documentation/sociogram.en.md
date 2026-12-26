---
title: Sociogram
navOrder: 9
---

<InterfaceSummary type="Sociogram">

<InterfaceMeta type="Name Interpreter and Edge Generator" creates="Edges of multiple types, node positions, and boolean attribute data on one or more node types" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

The Sociogram and the [Narrative](/en/design-protocols/interface-documentation/narrative) are Network Canvas's two canvas-based visualization interfaces. On the Sociogram, participants build the spatial picture of their network — positioning alters on a canvas and drawing the ties between them. The Narrative is its display-only companion: it replays a network that the participant has already laid out for open, researcher-led discussion, without collecting new data.

When using the Sociogram, participants position their alters and draw ties between them. The interface can create one or more edge types between alters, and can collect boolean attribute data by highlighting alters where a variable's value is true.

<AppOnly app="current">

In a schema 9 protocol, a Sociogram can show nodes of more than one type on the same canvas, such as people and the places where they meet. You choose the node types when you set up the stage.

</AppOnly>

## Configuring

A Sociogram is built from one or more [prompts](/en/design-protocols/key-concepts/prompts). Each prompt sets a task on the canvas, such as placing nodes, drawing a particular kind of tie or marking an attribute, and the participant moves through the prompts in turn. A few settings are shared by the whole stage (the background and the positioning mode); the rest are configured per prompt.

<AppOnly app="current">

### The layout

In a schema 9 protocol, a Sociogram stage uses one **layout**. A layout is a named set of node positions in the [codebook](/en/design-protocols/key-concepts/codebook#layouts). The stage saves the position of each node that the participant places in the layout that you choose in the **Layout** section, and every prompt on the stage uses it, so positions carry over from one prompt to the next. A later Sociogram, Network Composer or Narrative preset that uses the same layout shows the nodes where they were placed.

Pick an existing layout, or type a new name in the picker to create one. To collect a second arrangement of the same nodes, add another Sociogram stage that uses a different layout.

Positions are stored as normalized coordinates that a [responsive SVG background](/en/design-protocols/tutorials/responsive-svg-backgrounds#classify-nodes-from-their-coordinates) can turn into meaningful regions during analysis.

### Prompt tasks

Each prompt has a task, which you choose in **Task type**. It is one of the following:

- **Position nodes**: the participant drags nodes onto the canvas and moves them. In manual mode, they can also drag nodes back to the bucket. This is the task of a new prompt.
- **Nominate nodes**: the participant taps nodes to nominate them. Each tap switches a boolean attribute between true and false.
- **Connect nodes**: the participant taps two nodes to create an edge of the type that you choose in **Edge type to create**.

During a nominate or connect task, the participant can also position nodes in the same way as during a positioning task. To prevent this, turn off **Allow nodes to be repositioned** on the prompt. Placed nodes then cannot be moved during the prompt, and nodes that are still in the bucket cannot be placed.

Only nodes that are already on the canvas can be nominated or connected. If the stage is the first to use its layout, is in manual mode, and its first prompt does not let the participant position nodes, Architect shows the alert "Nodes are not placed before this task".

</AppOnly>

<AppOnly app="classic">

### The layout variable

Every prompt has a **layout variable**, which stores each node's position on the canvas as a pair of coordinates. This is where the spatial data that you collect on the Sociogram is recorded.

If you use the same layout variable across all of a stage's prompts, a node's position carries over as the participant moves between tasks, so they refine one shared arrangement. If you want separate spatial measures, give each prompt a different layout variable — reusing a variable replaces the earlier coordinates. Positions are stored as normalized coordinates that a [responsive SVG background](/en/design-protocols/tutorials/responsive-svg-backgrounds#classify-nodes-from-their-coordinates) can turn into meaningful regions during analysis.

</AppOnly>

### Automatic or manual positioning

A stage-level **Layout Mode** setting decides how nodes first reach the canvas:

- **Manual** places every node in a bucket at the edge of the screen. The participant drags each node onto the canvas to position it, and can drag a node back to the bucket to remove it. You can sort the bucket so nodes are offered in a set order.
- **Automatic** positions the nodes for the participant with a force-directed layout that simulates attraction and repulsion when the stage opens. The participant can pause and resume the simulation during the interview, and adjust individual positions while it is paused.

### Background

A Sociogram stage can sit on either a series of concentric circles or a custom background image. For the concentric-circles background you choose how many circles to draw, and can optionally skew them so the middle rings are proportionally larger. For an image background, a responsive SVG works best because it keeps regions and labels readable as the canvas changes shape between portrait and landscape — see [Creating responsive background images](/en/design-protocols/tutorials/responsive-svg-backgrounds).

<GoodPractice>

Consider customizing the background to orient participants to the activity or to give the layout meaning — for example dividing the canvas into quadrants or social contexts that node positions can then be read against.

</GoodPractice>

<AppOnly app="current">

To sort the nodes that have not been placed yet, turn on the prompt's **Sort unplaced nodes** section. The section is closed on a new prompt and open on a prompt that already has sort rules. When the stage shows several node types, the section contains a single list of sort rules that covers every node type. Choose what each rule sorts by in the **Sort by** picker. Under **All node types**, it lists the [contextual attributes](/en/design-protocols/key-concepts/dynamic-attributes#contextual-attributes) **Node type**, **Existing order** and **Node number**. It then lists the attributes and [dynamic attributes](/en/design-protocols/key-concepts/dynamic-attributes) of each node type, and then the [functions](/en/design-protocols/key-concepts/dynamic-attributes#functions). A rule about an attribute or a dynamic attribute applies only to nodes of its node type, and a rule about a contextual attribute or a function applies to every node. To sort the nodes by the order in which they were added, choose **Existing order**. To set the order in which the types are listed in the bucket, choose **Node type**. Rules apply in the order that they are listed, and a rule about an attribute or a dynamic attribute puts nodes of its node type before nodes of every other type, so put the **Node type** rule first. If you do not set an order, the types follow the order in which the stage lists them.

</AppOnly>

### Creating and displaying edges

Tapping a node can let the participant draw ties. On a prompt configured for **edge creation**, tapping one node and then another creates an edge of the chosen type between them; tapping the pair again removes it. Each edge-creation prompt creates a single edge type, so use a separate prompt for each kind of relationship that you want to collect.

<AppOnly app="current">

If the created edge type is [directed](/en/design-protocols/key-concepts/codebook#directed-edge-types), the order of the taps matters. Tapping one node and then another creates an edge from the first node to the second, and the canvas draws an arrowhead at the second node. Tapping the same two nodes in the same order again removes the edge. Tapping them in the opposite order creates the edge in the other direction. When edges run in both directions between two nodes, the canvas draws one line with an arrowhead at each end. Removing one direction leaves the other edge with its single arrowhead.

If the edge type has [allowed connections](/en/design-protocols/key-concepts/codebook#allowed-connections), the participant can only start an edge at a node that the rules allow, and can only finish it at a node that the rules allow for that start. Other nodes are dimmed and cannot be tapped. The **Edge type to create** picker offers only edge types that can connect at least one pair of the stage's node types.

You choose the edge types that a prompt displays in **Edges to display**, in the prompt's **Edges** section. On a connect task, the edge type that the prompt creates is ticked there and cannot be unticked.

</AppOnly>

Independently, a prompt can **display** one or more edge types, which is useful for showing ties that the participant drew on an earlier prompt while they work on a new task. The edge type that a prompt creates is always displayed on that prompt. Where two nodes are connected by more than one displayed edge type, only one of those edges is drawn.

![Two alters connected by an edge on the Sociogram](/assets/img/interface-documentation/sociogram/sociogram-edges.png)

### Highlighting attributes

<AppOnly app="current">

On a **Nominate nodes** prompt, tapping a node switches a boolean attribute between true and false, and nodes whose value is true are highlighted. This lets you collect a yes/no attribute, such as whether each alter belongs to a group, directly on the canvas.

In the prompt's **Nomination configuration** section, each node type that the stage shows has a switch. Turn on each type that the participant can nominate, and choose the attribute that records the nomination in the **Boolean attribute for** setting for that type. At least one type must be turned on. On a stage that shows one node type, its switch is already on. Nodes of a type that is turned off cannot be tapped during that prompt. The participant can still move them, unless the prompt turns off **Allow nodes to be repositioned**.

A schema 9 Sociogram no longer highlights nodes on prompts of the other two tasks. To show an attribute during discussion, use a [Narrative](/en/design-protocols/interface-documentation/narrative) stage.

</AppOnly>

<AppOnly app="classic">

Instead of drawing edges, a prompt can use tapping to **toggle an attribute**. Tapping a node switches a boolean variable between true and false, and nodes whose value is true are highlighted. This lets you collect a yes/no attribute — such as whether each alter belongs to a group or has a particular characteristic — directly on the canvas.

![Alters highlighted on the Sociogram where an attribute is true](/assets/img/interface-documentation/sociogram/sociogram-highlight.png)

Edge creation and attribute toggling are the two tap behaviors, and a single prompt uses one or the other — not both. Split the two tasks across separate prompts when you need each.

</AppOnly>

<AppOnly app="current">

### Pause and resume tooltips

The tooltips of the pause and resume buttons for the automatic layout simulation are [interview wording](/en/design-protocols/tutorials/translating-your-protocol#interview-text), shared with the Narrative stage, so the stage editor has no section for them. They are reworded and translated in the translation table under **Buttons**, and a protocol contains them only while a stage uses automatic layout.

</AppOnly>

### Best Practices

<AppOnly app="classic">

<GoodPractice>

Keep the same layout variable across a stage's prompts when you want participants to build up one arrangement of their network, so that the positions that they set on an early prompt are still there on later ones.

</GoodPractice>

</AppOnly>

<AppOnly app="current">

<GoodPractice>

Use the same layout on later Sociogram, Network Composer and Narrative stages when you want them to show the arrangement that the participant has already made.

</GoodPractice>

</AppOnly>

<GoodPractice>

Match each prompt's wording to its tap behavior: ask about relationships on edge-creation prompts, and about a characteristic of individual alters on attribute-toggling prompts.

</GoodPractice>

### Try to Avoid

<BadPractice>

Nodes positioned too close together may visually occlude one another, or the edge between them. Caution participants not to place nodes directly on top of one another.

</BadPractice>
