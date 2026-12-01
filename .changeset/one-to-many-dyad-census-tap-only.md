---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

On the One-To-Many Dyad Census stage, the nodes listed below the focal node can no longer be dragged. Before, a participant could pick one up and move it, although dropping it did nothing.

The list of nodes now works in the same way as other lists in which several items can be selected. Tapping a node, or pressing Space or Enter while the node has focus, creates or removes the edge between that node and the focal node. Before, pressing Enter had no effect. Holding down Shift while tapping a node, or while pressing an arrow key, extends the selection to a range of nodes and creates an edge to each node in the range. Pressing Ctrl+A (Cmd+A on a Mac) creates an edge between the focal node and every node listed, and pressing Escape removes those edges. Edges to nodes that are not listed, such as nodes that were removed from the list after they were considered, are not changed.

Screen readers now announce that several nodes can be selected, and announce each node as selected or not selected. A node is selected while there is an edge between it and the focal node. Holding down Space or Enter creates or removes the edge only once. When the full label of a node is shown, pressing Escape closes the label and does not remove any edges.

The stage now has the same layout as the Per Alter Form stage. The focal node is joined to a card that contains the list of nodes. When the area below the prompt is wider than it is tall, the focal node is shown beside the card; otherwise, it is shown above the card. The card fills the rest of the area, and the list scrolls inside the card. When the participant moves to the next focal node, the list stays in place and only the selected nodes change. If the next focal node is in the list, it moves from the list to its place next to the card, and the previous focal node moves back into the list. Otherwise, the previous focal node shrinks and fades out, and the next one moves into place along the edge of the card. Nodes that are added to the list grow into place, and nodes that are removed from the list shrink and fade out. When the device is set to reduce motion, nodes fade in and out instead of moving.
