---
'@codaco/interview': patch
'@codaco/architect': patch
'@codaco/interviewer': patch
'fresco': patch
---

On the One-To-Many Dyad Census stage, the nodes listed below the focal node can no longer be dragged. Before, a participant could pick one up and move it, although dropping it did nothing.

The list of nodes now works in the same way as other lists in which several items can be selected. Tapping a node, or pressing Space or Enter while the node has focus, creates or removes the edge between that node and the focal node. Before, pressing Enter had no effect. Holding down Shift while tapping a node, or while pressing an arrow key, extends the selection to a range of nodes and creates an edge to each node in the range. Pressing Ctrl+A (Cmd+A on a Mac) creates an edge between the focal node and every node listed, and pressing Escape removes those edges. Edges to nodes that are not listed, such as nodes that were removed from the list after they were considered, are not changed.

Screen readers now announce that several nodes can be selected, and announce each node as selected or not selected. A node is selected while there is an edge between it and the focal node. Holding down Space or Enter creates or removes the edge only once. When the full label of a node is shown, pressing Escape closes the label and does not remove any edges.
