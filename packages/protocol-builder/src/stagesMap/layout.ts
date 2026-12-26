import {
  type MapDecision,
  type MapGroup,
  type MapItem,
  type MapLink,
  targetOf,
} from './mapItems.ts';

export type MapPoint = readonly [x: number, y: number];

type Box = Readonly<{ x: number; y: number; width: number; height: number }>;

export type MapMetrics = Readonly<{
  direction: 'ltr' | 'rtl';
  /** The size of a stage or a decision point. */
  size: (item: MapItem) => Readonly<{ width: number; height: number }>;
  /** From the start edge of an item to the path through it. */
  pathInset: (item: MapItem) => number;
  /** The width of the label on the path that starts with a link. */
  labelWidth: (decision: MapDecision, link: MapLink) => number;
  labelHeight: number;
  headingHeight: number;
  headingWidth: (group: MapGroup) => number;
}>;

export type MapNode = Box &
  Readonly<{
    id: string;
    item: MapItem;
    /** Where the path goes through the item, from the left of the map. */
    path: number;
    /** The groups that contain the item, the outermost first. */
    groups: readonly string[];
  }>;

export type MapLabel = Box & Readonly<{ decision: MapDecision; link: MapLink }>;

export type MapEdge = Readonly<{
  id: string;
  from?: string;
  to?: string;
  points: readonly MapPoint[];
  label?: MapLabel;
  /** Where something can be added to the line. */
  spot?: MapPoint;
}>;

export type MapDrawing = Readonly<{
  nodes: readonly MapNode[];
  edges: readonly MapEdge[];
  /** Where paths come together at the end of a group. */
  joins: readonly MapPoint[];
  width: number;
  height: number;
  /** The default path, from the left of the map. */
  path: number;
}>;

/** Distances in pixels. */
const SPACE = {
  /** Between two items on a path. As much as there is with a label between
   * them, so that items beside each other line up. */
  gap: 104,
  /** Between items beside each other on different paths. */
  lane: 56,
  /** From a label to the item after it. */
  tail: 60,
  /** From a decision point to its label. */
  stub: 16,
  /** From a corner of a line to the label on it. */
  corner: 22,
  /** Between two lines that leave or reach the same item. */
  slot: 24,
  /** Inside a group, along the path. */
  pad: 48,
  /** Inside a group, beside the path. */
  edge: 24,
  /** Before the first item. */
  top: 76,
} as const;

/** The free space around each kind of element, where paths are beside each
 * other. */
const ROOM = { card: SPACE.lane / 2, line: 14, label: 12 } as const;

/*
 * The path goes from the top to the bottom, and other paths are beside it. The
 * layout is worked out in these two directions: `along` the path from the end
 * of the first line, and `across` it from the default path.
 */
type Along = number;
type Across = number;
type RawPoint = readonly [along: Along, across: Across];
type RawBox = Readonly<{
  along: Along;
  across: Across;
  length: number;
  breadth: number;
}>;
type RawNode = RawBox &
  Readonly<{
    id: string;
    item: MapItem;
    path: Across;
    groups: readonly string[];
  }>;
type RawEdge = Omit<MapEdge, 'points' | 'label' | 'spot'> &
  Readonly<{
    points: readonly RawPoint[];
    label?: RawBox & Readonly<{ decision: MapDecision; link: MapLink }>;
    spot?: RawPoint;
  }>;
/** How far an item goes along the path, and to each side of it. */
type Extent = { length: number; before: number; after: number };
type Raw = Extent & {
  nodes: RawNode[];
  edges: RawEdge[];
  joins: RawPoint[];
};

type Side = 1 | -1;
/** The path of one outcome, beside the path that it leaves. */
type Branch = {
  decision: MapDecision;
  link: MapLink;
  items: MapItem[];
  /** The item on the default path, or the item of another branch, where it
   * ends. Neither when it ends at a finish stage. */
  end: string | undefined;
  into: string | undefined;
  side: Side;
  /** The first and last layer that it is beside. */
  from: number;
  till: number;
  /** The distance from the default path. */
  lane: number;
};
/** `item` must start after the end of `after`, with `room` between them. */
type Clearance = Readonly<{ item: string; after: string; room: number }>;

const middle = (from: Along, till: Along, across: Across): RawPoint => [
  (from + till) / 2,
  across,
];

const sequence = (
  items: readonly MapItem[],
  metrics: MapMetrics,
  group: MapGroup | null,
  clearances: readonly Clearance[] = [],
): Raw => {
  const [firstItem] = items;
  if (firstItem === undefined) {
    return { nodes: [], edges: [], joins: [], length: 0, before: 0, after: 0 };
  }
  const END = `${group?.id ?? 'interview'}:end`;
  const byId = new Map(items.map((item) => [item.id, item]));
  const targets = new Map(
    items.map((item, position) => [
      item.id,
      item.links.map((link) => {
        const id = targetOf(items, position, link)?.id;
        return id === undefined && group !== null ? END : id;
      }),
    ]),
  );
  const target = (item: MapItem, index: number) =>
    targets.get(item.id)?.[index];
  const onward = (id: string) => targets.get(id)?.at(-1);
  const labelOf = (decision: MapDecision, link: MapLink) => ({
    length: metrics.labelHeight,
    breadth: metrics.labelWidth(decision, link),
  });

  const main = new Set<string>([END]);
  for (
    let id: string | undefined = firstItem.id;
    id !== undefined && !main.has(id);
    id = onward(id)
  ) {
    main.add(id);
  }
  const layers = new Map<string, number>();
  const layer = (id: string) => layers.get(id) ?? 1;
  for (const item of items) {
    for (const id of targets.get(item.id) ?? []) {
      if (id !== undefined) {
        layers.set(id, Math.max(layer(id), layer(item.id) + 1));
      }
    }
  }
  layers.set(END, Math.max(...items.map(({ id }) => layer(id))) + 1);

  /** Whether the default path has ended before an item, so that a line to the
   * item can cross from the other side. */
  const isPathOver = (id: string) =>
    [...main].every(
      (one) => one === END || (onward(one) !== END && layer(one) < layer(id)),
    );

  // One branch for each outcome that has a target. A branch that starts inside
  // another branch opens away from the default path.
  const owners = new Map<string, Branch>();
  const branches: Branch[] = [];
  const branchOf = new Map<MapLink, Branch>();
  for (const decision of items) {
    if (decision.kind !== 'decision') continue;
    for (const [index, link] of decision.links.slice(0, -1).entries()) {
      let id = target(decision, index);
      if (id === undefined) continue;
      const own: MapItem[] = [];
      let into: string | undefined;
      while (id !== undefined && !main.has(id)) {
        if (owners.has(id)) {
          into = id;
          break;
        }
        const item = byId.get(id);
        if (item === undefined || own.includes(item)) break;
        own.push(item);
        id = onward(id);
      }
      const end = into === undefined ? id : undefined;
      const from = layer(decision.id);
      const till =
        into !== undefined
          ? layer(into)
          : end !== undefined
            ? layer(end) - 0.5
            : layer(own.at(-1)?.id ?? decision.id);
      const crossings = (side: Side) =>
        branches.filter(
          (other) =>
            other.side === side &&
            ((other.from < from && from < other.till && other.till < till) ||
              (from < other.from && other.from < till && till < other.till)),
        ).length;
      const wish: Side = index % 2 === 1 ? 1 : -1;
      const other: Side = wish === 1 ? -1 : 1;
      const home = owners.get(
        into === undefined || isPathOver(into) ? decision.id : into,
      );
      const branch: Branch = {
        decision,
        link,
        items: own,
        end,
        into,
        from,
        till,
        side: home?.side ?? (crossings(wish) > crossings(other) ? other : wish),
        lane: 0,
      };
      for (const item of own) owners.set(item.id, branch);
      branches.push(branch);
      branchOf.set(link, branch);
    }
  }
  const mates = ({ decision, side }: Branch) =>
    branches.filter(
      (other) => other.decision === decision && other.side === side,
    );
  const arriving = (id: string, side: Side) =>
    branches.filter(
      (branch) => (branch.end ?? branch.into) === id && branch.side === side,
    );

  /** The items that a line reaches from the other side of the default path. */
  const crossed = new Set(
    branches.flatMap(({ into, side }) =>
      into !== undefined && owners.get(into)?.side !== side ? [into] : [],
    ),
  );
  // Such an item is below the whole default path, so it is placed after it.
  const placing =
    crossed.size === 0
      ? items
      : items.toSorted((one, two) => layer(one.id) - layer(two.id));

  // Sizes. A group contains its own drawing below its heading.
  const inner = new Map<string, Raw>();
  const extents = new Map<string, Extent>();
  const joins = Math.max(arriving(END, -1).length, arriving(END, 1).length);
  extents.set(END, { length: joins * SPACE.slot, before: 0, after: 0 });
  for (const item of items) {
    if (item.kind === 'group') {
      const raw = sequence(item.items, metrics, item);
      inner.set(item.id, raw);
      const half = metrics.headingWidth(item) / 2;
      extents.set(item.id, {
        length: metrics.headingHeight + raw.length + SPACE.pad * 2,
        before: Math.max(half, raw.before + SPACE.edge),
        after: Math.max(half, raw.after + SPACE.edge),
      });
    } else {
      const { width, height } = metrics.size(item);
      const before = metrics.pathInset(item);
      extents.set(item.id, { length: height, before, after: width - before });
    }
  }
  const extent = (id: string): Extent =>
    extents.get(id) ?? { length: 0, before: 0, after: 0 };
  const outward = (id: string, side: Side) =>
    side < 0 ? extent(id).before : extent(id).after;
  /** Between lines that share a side of an item. A small item has less. */
  const slot = (id: string, count: number) =>
    count < 2
      ? 0
      : Math.min(SPACE.slot, (extent(id).length - 32) / (count - 1));

  // Places along the path.
  const starts = new Map<string, Along>();
  const start = (id: string) => starts.get(id) ?? 0;
  const finish = (id: string) => start(id) + extent(id).length;
  const centre = (id: string) => start(id) + extent(id).length / 2;
  /** Where a branch leaves its decision point. When other paths come back to
   * the same side of it, that is at its end. */
  const isBusy = ({ decision, side }: Branch) =>
    arriving(decision.id, side).length > 0;
  const exit = (branch: Branch, place: number, count: number): Along => {
    const { id } = branch.decision;
    return isBusy(branch)
      ? finish(id) - 16 - (count - 1 - place) * slot(id, count)
      : centre(id) + (place - (count - 1) / 2) * slot(id, count);
  };
  const incoming = new Map<string, { item: MapItem; index: number }[]>();
  for (const item of items) {
    for (const [index, id] of (targets.get(item.id) ?? []).entries()) {
      if (id === undefined) continue;
      incoming.set(id, [...(incoming.get(id) ?? []), { item, index }]);
    }
  }
  const nearestStart = (id: string, item: MapItem, index: number): Along => {
    const link = item.links[index];
    const end = finish(item.id);
    if (item.kind !== 'decision' || link === undefined) {
      return id === END && joins === 0 ? end : end + SPACE.gap;
    }
    const branch = branchOf.get(link);
    if (branch === undefined) {
      return (
        end + SPACE.stub + metrics.labelHeight + (id === END ? 20 : SPACE.tail)
      );
    }
    const count = mates(branch).length;
    return count === 1
      ? end + SPACE.gap
      : exit(branch, count - 1, count) +
          SPACE.corner +
          metrics.labelHeight +
          SPACE.tail;
  };
  let previous = -SPACE.gap;
  for (const id of [...placing.map((item) => item.id), END]) {
    const reached = (incoming.get(id) ?? []).filter(({ item }) =>
      starts.has(item.id),
    );
    const isAlone = reached.length === 0 && id !== firstItem.id;
    const along = Math.max(
      0,
      ...(isAlone ? [previous + SPACE.gap] : []),
      ...reached.map(({ item, index }) => nearestStart(id, item, index)),
      ...clearances.flatMap(({ item, after, room }) =>
        item === id ? [finish(after) + room] : [],
      ),
      ...(crossed.has(id)
        ? [...main].map((one) => (one === END ? 0 : finish(one) + SPACE.gap))
        : []),
    );
    starts.set(id, along);
    if (id !== END) previous = finish(id);
  }

  // Lanes. Each branch gets the nearest free one.
  const across = (id: string): Across => {
    const owner = owners.get(id);
    return owner === undefined ? 0 : owner.side * owner.lane;
  };
  /** The label beside a decision point that has one branch on that side. */
  const stubStart = (branch: Branch): Along => {
    const at = exit(branch, 0, 1);
    return isBusy(branch) ? at - 12 : at - metrics.labelHeight / 2;
  };
  for (const side of [-1, 1] as const) {
    type Taken = { from: Along; till: Along; top: number; room: number };
    const taken: Taken[] = [
      { from: 0, till: start(END), top: 0, room: ROOM.line },
    ];
    const lane = (id: string) => owners.get(id)?.lane ?? 0;
    const own = branches.filter((branch) => branch.side === side);
    const takeItem = (id: string) => {
      taken.push({
        from: start(id),
        till: finish(id),
        top: lane(id) + outward(id, side),
        room: ROOM.card,
      });
      const item = byId.get(id);
      const otherwise = item?.links.at(-1);
      if (item?.kind !== 'decision' || otherwise === undefined) return;
      const label = labelOf(item, otherwise);
      taken.push({
        from: finish(id),
        till: finish(id) + SPACE.stub + label.length,
        top: lane(id) + label.breadth / 2,
        room: ROOM.label,
      });
    };
    const takeStub = (branch: Branch) => {
      if (mates(branch).length > 1) return;
      const { id } = branch.decision;
      const label = labelOf(branch.decision, branch.link);
      const from = stubStart(branch);
      taken.push({
        from,
        till: from + label.length,
        top: lane(id) + outward(id, side) + SPACE.stub + label.breadth,
        room: ROOM.label,
      });
    };
    for (const id of main) if (id !== END) takeItem(id);
    for (const branch of own)
      if (main.has(branch.decision.id)) takeStub(branch);

    const lastPlace = (branch: Branch): Along => {
      const id = branch.end ?? branch.into;
      if (id === undefined) {
        return finish(branch.items.at(-1)?.id ?? branch.decision.id);
      }
      if (id === END) return finish(END);
      const count = arriving(id, side).length;
      return centre(id) + ((count - 1) / 2) * slot(id, count);
    };
    const reach = (branch: Branch) =>
      lastPlace(branch) - centre(branch.decision.id);
    const waiting = own.toSorted(
      (one, two) => one.till - two.till || reach(one) - reach(two),
    );
    const placed = new Set<Branch>();
    while (waiting.length > 0) {
      const ready = waiting.findIndex(({ decision, into }) =>
        [decision.id, into].every((id) => {
          const owner = id === undefined ? undefined : owners.get(id);
          return (
            owner === undefined || owner.side !== side || placed.has(owner)
          );
        }),
      );
      const [branch] = waiting.splice(Math.max(ready, 0), 1);
      if (branch === undefined) break;
      placed.add(branch);
      const { id } = branch.decision;
      const count = mates(branch).length;
      const edge = lane(id) + outward(id, side);
      const label = labelOf(branch.decision, branch.link);
      const from = exit(branch, 0, count);
      type Need = {
        from: Along;
        till: Along;
        inward: number;
        outward: number;
        room: number;
      };
      const needs: Need[] = [
        {
          from: from - 8,
          till: lastPlace(branch),
          inward: 0,
          outward: 0,
          room: ROOM.line,
        },
        ...branch.items.map((item) => ({
          from: start(item.id),
          till: finish(item.id),
          inward: outward(item.id, side === 1 ? -1 : 1),
          outward: outward(item.id, side),
          room: ROOM.card,
        })),
      ];
      if (count > 1) {
        needs.push({
          from,
          till: exit(branch, count - 1, count) + SPACE.corner + label.length,
          inward: label.breadth / 2,
          outward: label.breadth / 2,
          room: ROOM.label,
        });
      }
      let distance =
        count === 1
          ? edge + SPACE.stub + label.breadth + ROOM.label + ROOM.line
          : edge + ROOM.card + ROOM.label + label.breadth / 2;
      for (const need of needs) {
        if (count === 1 && need.inward > 0) {
          distance = Math.max(distance, edge + SPACE.lane + need.inward);
        }
        for (const other of taken) {
          const near =
            need.room === ROOM.card && other.room === ROOM.card
              ? SPACE.lane
              : 16;
          if (need.from < other.till + near && need.till > other.from - near) {
            distance = Math.max(
              distance,
              other.top + other.room + need.room + need.inward,
            );
          }
        }
      }
      branch.lane = distance;
      for (const need of needs) {
        if (need.room === ROOM.card) continue;
        taken.push({
          from: need.from,
          till: need.till,
          top: distance + need.outward,
          room: need.room,
        });
      }
      for (const item of branch.items) {
        takeItem(item.id);
        for (const other of own) {
          if (other.decision === item) takeStub(other);
        }
      }
    }
  }

  // Lines. The outermost branch leaves its decision point first and arrives
  // last, so nested branches do not cross.
  const leaves = (branch: Branch): Along => {
    const all = mates(branch).toSorted((one, two) => two.lane - one.lane);
    return exit(branch, all.indexOf(branch), all.length);
  };
  const arrives = (branch: Branch, id: string): Along => {
    const all = arriving(id, branch.side).toSorted(
      (one, two) => one.lane - two.lane,
    );
    const place = all.indexOf(branch);
    if (id === END) return start(END) + SPACE.slot * (place + 0.5);
    const isShared = branches.some(
      ({ decision, side }) => decision.id === id && side === branch.side,
    );
    return isShared
      ? start(id) + 16 + place * slot(id, all.length + 1)
      : centre(id) + (place - (all.length - 1) / 2) * slot(id, all.length);
  };
  /** Where a line meets the side of an item. The sides of a decision slope, so
   * the line goes on below the decision. */
  const meetsSide = (id: string, side: Side): Across =>
    across(id) +
    side * (outward(id, side) - (byId.get(id)?.kind === 'decision' ? 20 : 0));
  const landing = (branch: Branch, id: string): RawPoint[] => {
    const at = arrives(branch, id);
    return [
      [at, branch.side * branch.lane],
      [at, meetsSide(id, branch.side)],
    ];
  };

  const nodes = items.map((item): RawNode => {
    const { id } = item;
    const { length, before, after } = extent(id);
    return {
      id,
      item,
      along: start(id),
      across: across(id) - before,
      length,
      breadth: before + after,
      path: across(id),
      groups: group === null ? [] : [group.id],
    };
  });

  const edges: RawEdge[] = [];
  for (const item of items) {
    const owner = owners.get(item.id);
    const bottom = finish(item.id);
    const path = across(item.id);
    for (const [index, link] of item.links.entries()) {
      const to = target(item, index);
      if (to === undefined) continue;
      const base = {
        id: `${item.id}>${index}`,
        from: item.id,
        to,
      };
      const branch = branchOf.get(link);
      if (item.kind === 'decision' && branch !== undefined) {
        const at = leaves(branch);
        const lane = branch.side * branch.lane;
        const edge = path + branch.side * outward(item.id, branch.side);
        const size = labelOf(item, link);
        const isAlone = mates(branch).length === 1;
        const label = {
          ...size,
          decision: item,
          link,
          along: isAlone ? stubStart(branch) : at + SPACE.corner,
          across: isAlone
            ? edge +
              branch.side * (SPACE.stub + size.breadth / 2) -
              size.breadth / 2
            : lane - size.breadth / 2,
        };
        const [first] = branch.items;
        const till =
          first === undefined ? arrives(branch, to) : start(first.id);
        edges.push({
          ...base,
          label,
          points: [
            [at, meetsSide(item.id, branch.side)],
            [at, lane],
            ...(first === undefined
              ? landing(branch, to)
              : [[till, lane] as const]),
          ],
          spot: middle(
            isAlone ? at + 12 : label.along + label.length,
            first === undefined ? till - 8 : till,
            lane,
          ),
        });
        continue;
      }
      const label =
        item.kind === 'decision'
          ? {
              ...labelOf(item, link),
              decision: item,
              link,
              along: bottom + SPACE.stub,
              across: path - labelOf(item, link).breadth / 2,
            }
          : undefined;
      const from = label === undefined ? bottom : label.along + label.length;
      const isBack =
        owner !== undefined &&
        (owner.end ?? owner.into) === to &&
        !owner.items.some(({ id }) => id === to);
      const till = isBack ? arrives(owner, to) : start(to);
      edges.push({
        ...base,
        label,
        points: [
          [bottom, path],
          ...(isBack ? landing(owner, to) : [[till, path] as const]),
        ],
        spot: middle(from, isBack ? till - 8 : till, path),
      });
    }
  }

  // A line to or from an outer lane can meet a card or a label in a lane
  // nearer to the path. The later of the two items then moves along the path,
  // and the drawing is made again.
  const more: Clearance[] = [];
  const places = new Map(placing.map(({ id }, place) => [id, place]));
  const order = (id: string) => places.get(id) ?? items.length;
  const separate = (one: string, two: string, room: number = SPACE.gap) => {
    const [after, item] = order(one) < order(two) ? [one, two] : [two, one];
    const isKnown = [...clearances, ...more].some(
      (known) =>
        known.item === item && known.after === after && known.room >= room,
    );
    if (after !== item && !isKnown) more.push({ item, after, room });
  };
  for (const edge of edges) {
    for (const [index, point] of edge.points.entries()) {
      const before = edge.points[index - 1];
      const near = index === 1 ? edge.from : edge.to;
      if (before?.[0] !== point[0] || near === undefined) continue;
      const low = Math.min(before[1], point[1]);
      const high = Math.max(before[1], point[1]);
      const meets = (box: RawBox, room: number) =>
        point[0] > box.along - room &&
        point[0] < box.along + box.length + room &&
        low < box.across + box.breadth - 1 &&
        high > box.across + 1;
      for (const node of nodes) {
        if (node.id !== near && meets(node, 12)) separate(near, node.id);
      }
      for (const { id, from, label } of edges) {
        if (
          label !== undefined &&
          id !== edge.id &&
          from !== near &&
          meets(label, 6)
        ) {
          separate(
            near,
            label.decision.id,
            label.length + SPACE.stub + SPACE.gap,
          );
        }
      }
    }
  }
  if (more.length > 0 && clearances.length < items.length * 4) {
    return sequence(items, metrics, group, [...clearances, ...more]);
  }

  const sides = [
    ...nodes.map((node) => [node.across, node.across + node.breadth] as const),
    ...edges.flatMap(({ points, label }) => [
      ...points.map(([, at]) => [at - 10, at + 10] as const),
      ...(label === undefined
        ? []
        : [[label.across - 4, label.across + label.breadth + 4] as const]),
    ]),
  ];
  const result: Raw = {
    nodes: [],
    edges: [...edges],
    joins: branches
      .filter(({ end }) => end === END)
      .map((branch) => [arrives(branch, END), 0] as const),
    length: Math.max(
      ...nodes.map((node) => node.along + node.length),
      group === null ? 0 : finish(END),
      ...edges.flatMap(({ points }) => points.map(([at]) => at)),
    ),
    before: -Math.min(...sides.map(([low]) => low)),
    after: Math.max(...sides.map(([, high]) => high)),
  };
  // The contents of a group come after it, and before the item that follows it.
  for (const node of nodes) {
    result.nodes.push(node);
    const raw = inner.get(node.id);
    if (raw !== undefined && node.item.kind === 'group') {
      addContents(result, node, node.item, raw, metrics.headingHeight);
    }
  }
  return result;
};

/** The path enters a group below its heading, and leaves it at its end. */
const addContents = (
  result: Raw,
  node: RawNode,
  group: MapGroup,
  raw: Raw,
  headingHeight: number,
) => {
  const top = node.along + headingHeight;
  const wall = node.along + node.length;
  const moveAlong = top + SPACE.pad;
  const move = ([along, across]: RawPoint): RawPoint => [
    along + moveAlong,
    across + node.path,
  ];
  const moveBox = <T extends RawBox>(box: T): T => ({
    ...box,
    along: box.along + moveAlong,
    across: box.across + node.path,
  });
  const joins = raw.joins.map(move).toSorted((one, two) => one[0] - two[0]);
  const end = `${group.id}:end`;
  result.nodes.push(
    ...raw.nodes.map((inside) => ({
      ...moveBox(inside),
      path: inside.path + node.path,
      groups: [...node.groups, ...inside.groups],
    })),
  );
  result.joins.push(...joins);
  result.edges.push(
    ...raw.edges.map((edge): RawEdge => {
      const points = edge.points.map(move);
      const moved = {
        ...edge,
        points,
        spot: edge.spot && move(edge.spot),
        label: edge.label && moveBox(edge.label),
      };
      const [first] = points;
      if (edge.to !== end || points.length !== 2 || first === undefined) {
        return moved;
      }
      const till = joins[0]?.[0] ?? wall;
      const from = moved.label
        ? moved.label.along + moved.label.length
        : first[0];
      return {
        ...moved,
        points: [first, [till, node.path]],
        spot: middle(from, till, node.path),
      };
    }),
  );
  for (const [index, [along]] of joins.entries()) {
    const till = joins[index + 1]?.[0] ?? wall;
    if (till <= along) continue;
    result.edges.push({
      id: `${end}${index}`,
      points: [
        [along, node.path],
        [till, node.path],
      ],
    });
  }
  const [first] = raw.nodes;
  const till = first === undefined ? wall : first.along + moveAlong;
  result.edges.push({
    id: `${group.id}:start`,
    to: first?.id,
    points: [
      [top, node.path],
      [till, node.path],
    ],
    spot: middle(top, till, node.path),
  });
};

/** The line before the first item. */
export const FIRST_EDGE = 'start';

/** Where the map draws each item, line and label, from the top left. */
export const layOut = (
  items: readonly MapItem[],
  metrics: MapMetrics,
): MapDrawing => {
  const raw = sequence(items, metrics, null);
  const before = Math.ceil(raw.before) + 4;
  const width = before + Math.ceil(raw.after) + 4;
  const x = (across: Across, breadth = 0) =>
    metrics.direction === 'rtl'
      ? width - (across + before) - breadth
      : across + before;
  const point = ([along, across]: RawPoint): MapPoint => [
    x(across),
    along + SPACE.top,
  ];
  const box = ({ along, across, length, breadth }: RawBox): Box => ({
    x: x(across, breadth),
    y: along + SPACE.top,
    width: breadth,
    height: length,
  });
  const [first] = items;
  const edges = raw.edges.map(({ points, spot, label, ...edge }): MapEdge => ({
    ...edge,
    points: points.map(point),
    spot: spot && point(spot),
    label: label && {
      ...box(label),
      decision: label.decision,
      link: label.link,
    },
  }));
  if (first !== undefined) {
    edges.unshift({
      id: FIRST_EDGE,
      to: first.id,
      points: [
        [x(0), 8],
        [x(0), SPACE.top],
      ],
      spot: [x(0), (16 + SPACE.top) / 2],
    });
  }
  return {
    nodes: raw.nodes.map((node) => ({
      ...box(node),
      id: node.id,
      item: node.item,
      path: x(node.path),
      groups: node.groups,
    })),
    edges,
    joins: raw.joins.map(point),
    width,
    height: raw.length + SPACE.top + 4,
    path: x(0),
  };
};

const towards = ([x, y]: MapPoint, to: MapPoint, distance: number) => {
  const part = distance / (Math.hypot(to[0] - x, to[1] - y) || 1);
  return `${x + (to[0] - x) * part} ${y + (to[1] - y) * part}`;
};

/** An SVG path through the points, with rounded corners. */
export const linePath = (points: readonly MapPoint[], radius = 16): string =>
  points
    .map((point, index) => {
      const before = points[index - 1];
      const after = points[index + 1];
      const [x, y] = point;
      if (before === undefined) return `M${x} ${y}`;
      if (after === undefined) return `L${x} ${y}`;
      const r = Math.min(
        radius,
        Math.hypot(x - before[0], y - before[1]) / 2,
        Math.hypot(after[0] - x, after[1] - y) / 2,
      );
      return `L${towards(point, before, r)}Q${x} ${y} ${towards(point, after, r)}`;
    })
    .join('');
