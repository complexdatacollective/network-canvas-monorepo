# The nine drawings

Read this file to see how each existing subject became a picture, and to avoid
an image that is already in use. The files are in
`apps/architect/src/components/Home/templates/artwork/`. The drawings are shown
in the same order, from left to right and then down, in
[`images/nine-drawings.png`](../images/nine-drawings.png).

The numbers in the last column are the `z` values of the levels, in drawing
order. `outline` in `templateDetails.ts` says where no text may lie on each
drawing.

| Drawing                      | What the interview is about                                      | The image                                                                                                                                                                               | Focal point                                                                                                                  | Levels: `z` in drawing order             |
| ---------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `TransnationalNetworks`      | A migrant's important people, nearby and abroad                  | Two coasts in white paper on a slate-blue sea. Three mustard strips cross the water and join four round places                                                                          | The mustard place on the right where all the strips meet. It is the largest place, and has a dark dot in its centre          | -0.35, -0.1, 0.2, 0.5, 0.85              |
| `MentalHealthNetworks`       | Relationships that support, and relationships that drain         | One person between a soft green frond with round lobes and a purple branch with thorns                                                                                                  | The coral disc, which one thorn crosses. The thorn is on the nearest level, so it moves over the disc                        | -0.35, -0.1, 0.25, 0.55, 0.95            |
| `SocialConnectionIsolation`  | Close relationships, loneliness and isolation                    | A sheet that is crowded with discs has one empty hole. One mustard disc of exactly the same size (radius 33) lies far away on the empty ground                                          | The mustard disc and the hole together. The viewer matches the one with the other                                            | -0.35, 0.15, 0.27, 0.38, 1               |
| `BehaviouralInfluence…`      | Health behaviours that people share with those around them       | Two linked rings of paper, each with its own people. The rings pass over and under each other                                                                                           | The dark disc in the part that both rings enclose                                                                            | 0.12, 0.2, 0.34, 0.2, 0.46, 0.56, 0.64   |
| `CareSupportNetworks`        | Who helps during a period of care, and how                       | A flower. Three rings of petals become smaller and lighter towards one person in the centre                                                                                             | The coral disc with a white centre, on the nearest level                                                                     | -0.3, 0.1, 0.46, 0.76                    |
| `SexualInjectionRisk…`       | Partnerships with start and end dates, and encrypted labels      | Long horizontal strips that rise like steps over a scale of months. The parts where two strips overlap in time are mustard. White labels show five dots instead of a name               | The four mustard overlaps, which form a diagonal                                                                             | -0.35, 0.3, 0.38, 0.46, 0.54, 0.62, 0.5  |
| `IpvHelpSeekingNetworks`     | The people and services that survivors turn to                   | A white path runs over dark hills, past two people, to a house with an open, lit door                                                                                                   | The mustard doorway. The mustard disc at the start of the path has the same colour, so the eye travels from one to the other | -0.35, -0.2, 0.12, 0.32, 0.56, 0.72      |
| `LifeTransitionNetworks`     | A major change, and the relationships before and after it        | The sheet of the time before is torn and folded back. A darker sheet lies under it, with another small network on it                                                                    | The coral disc, which appears on both sheets: small (radius 32) on the left and large (radius 46) on the right               | -0.35, 0, 0.3, 0.5, 0.3, 0.36, 0.52, 0.7 |
| `EcoGeneticRelationshipMaps` | A family pedigree, and the support around an inherited condition | The squares, circles and lines of a real pedigree in white paper. A symbol is mustard, or half mustard, as in a pedigree that marks a condition. Four coloured arcs surround one person | The half-white, half-mustard circle inside the arcs                                                                          | -0.35, 0.1, 0.42, 0.66                   |

## What they have in common

- Each picture shows **one structural fact** about its network: a tie crosses a
  distance, a place is empty, two groups overlap, a tie ends. None of them
  shows the topic itself, such as a clinic, a phone or a syringe.
- The image comes from the ordinary world (a flower, a path, a branch) or from
  a diagram that the researcher already uses (a map, a pedigree, a timeline).
- The meaning depends on shape as well as on colour: round against thorned,
  whole against torn, crowded against alone.
- One to seven discs are enough to stand for the people. The crowd in
  `SocialConnectionIsolation` has 25, because the crowd is its subject.
- The tallest pieces are at the right-hand edge, or only the lower half is used.
  The upper left is empty in all nine drawings.

## Images that are already in use

Map, frond and thorns, crowd with a gap, linked rings, flower, overlapping
strips, path to a lit door, torn and folded sheet, pedigree. Do not use one of
these for another subject that is shown beside them.

The start screen also uses a pair of compasses that draws a sociogram, and a blank
sheet with one person and a pencil. They stand for Architect itself and for an
empty protocol. Do not use them for a template.
