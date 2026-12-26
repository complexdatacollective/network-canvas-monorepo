import { type CSSProperties, useEffect, useMemo, useState } from 'react';

import type { MapMetrics } from './layout.ts';
import {
  allItems,
  type MapDecision,
  type MapGroup,
  type MapItem,
  type MapLink,
  type MapStage,
} from './mapItems.ts';

/** Sizes in pixels at a zoom of 100%. */
/** The width of each pointed end of a decision point. */
export const TIP = 26;

const sizes = {
  wide: {
    /** The width of a card beside its picture. */
    beside: 246,
    leastHeight: 96,
    name: 214,
    kind: 190,
    farName: 252,
    decision: { width: 320, name: 176, farName: 216, leastHeight: 72 },
  },
  phone: {
    beside: 202,
    leastHeight: 75,
    name: 170,
    kind: 146,
    farName: 180,
    decision: { width: 256, name: 112, farName: 156, leastHeight: 72 },
  },
} as const;

/** What the map writes on an item and its paths. */
export type MapText = Readonly<{
  /** The language in which the names in the protocol are written. */
  lang: string;
  nameOf: (item: MapItem) => string;
  kindOf: (stage: MapStage) => string;
  /** The number of stages in a group. */
  countOf: (group: MapGroup) => string;
  pathNameOf: (decision: MapDecision, link: MapLink) => string;
}>;

export const nameClassName =
  'font-heading block text-[16px] leading-5 font-bold tracking-normal text-pretty';
export const kindClassName =
  'block text-[13px] leading-4 font-semibold tracking-normal text-balance';
export const pathNameClassName =
  'font-heading text-[14px] leading-none font-bold whitespace-nowrap';

/** A long word is divided at a syllable, so that no name is cut. */
export const wrapStyle: CSSProperties = {
  hyphens: 'auto',
  hyphenateLimitChars: '14 4 4',
  overflowWrap: 'anywhere',
};

/** The height of the icon below the name of a stage that has a filter. */
export const FILTER_ICON = 20;

type Request = Readonly<{
  text: string;
  className: string;
  lang?: string;
  /** Without a width, the string is on one line. */
  width?: number;
}>;

const keyOf = ({ text, className, lang, width }: Request) =>
  `${width ?? ''}|${lang ?? ''}|${className}|${text}`;

type Size = Readonly<{ width: number; height: number }>;
type Measured = (request: Request) => Size;
type Ruler = (requests: readonly Request[]) => Measured;

/** Measures all new strings in one pass, so that the page is laid out only
 * once. The strings that it has measured before are not measured again. */
const createRuler = (): Ruler => {
  const known = new Map<string, Size>();
  return (requests) => {
    const ruler = document.createElement('div');
    ruler.setAttribute('aria-hidden', 'true');
    Object.assign(ruler.style, {
      position: 'fixed',
      top: '0',
      visibility: 'hidden',
      pointerEvents: 'none',
    });
    const elements = new Map<string, HTMLElement>();
    for (const request of requests) {
      const key = keyOf(request);
      if (known.has(key) || elements.has(key)) continue;
      const { text, className, lang, width } = request;
      const element = document.createElement('span');
      element.className = className;
      element.textContent = text;
      if (lang !== undefined) element.lang = lang;
      Object.assign(element.style, wrapStyle, {
        display: 'block',
        width: width === undefined ? 'max-content' : `${width}px`,
        whiteSpace: width === undefined ? 'nowrap' : 'normal',
      });
      elements.set(key, element);
      ruler.append(element);
    }
    if (elements.size > 0) {
      document.body.append(ruler);
      for (const [key, element] of elements) {
        const { width, height } = element.getBoundingClientRect();
        known.set(key, { width, height });
      }
      ruler.remove();
    }
    return (request) => known.get(keyOf(request)) ?? { width: 0, height: 0 };
  };
};

export type CardMetrics = MapMetrics &
  Readonly<{
    widths: Readonly<{ name: number; kind: number }>;
    decisionNameWidth: number;
    pictureWidth: (item: MapItem) => number;
    /** The largest size at which all of a name fits in the far view. */
    farNameSize: (item: MapItem) => number;
    /** The same for the heading of a group that has this width. */
    farHeadingSize: (group: MapGroup, width: number) => number;
  }>;

const FAR_SIZES = [28, 26, 24, 22, 20, 18];
const FAR_LEAST = 16;
export const FAR_LINE_HEIGHT = 1.15;

/** What is beside the name of a group in its heading: the icon, the space
 * between the parts, and the space at both ends. */
const HEADING = { near: 68, far: 76 };

const longestWordOf = (name: string) => {
  const words = name.split(/\s+/u).filter((word) => word.length < 14);
  return words.reduce(
    (longest, word) => (word.length > longest.length ? word : longest),
    '',
  );
};

const metricsFor = (
  items: readonly MapItem[],
  text: MapText,
  isPhone: boolean,
  direction: MapMetrics['direction'],
  measure: Ruler,
): CardMetrics => {
  const size = sizes[isPhone ? 'phone' : 'wide'];
  const { lang } = text;
  const nameIn = (item: MapItem): Request => ({
    text: text.nameOf(item),
    className: nameClassName,
    lang,
    width: item.kind === 'decision' ? size.decision.name : size.name,
  });
  const nameOnOneLine = (item: MapItem): Request => ({
    text: text.nameOf(item),
    className: nameClassName,
    lang,
  });
  const longestWord = (item: MapItem): Request => ({
    text: longestWordOf(text.nameOf(item)),
    className: nameClassName,
    lang,
  });
  const kindIn = (stage: MapStage): Request => ({
    text: text.kindOf(stage),
    className: kindClassName,
    width: size.kind,
  });
  const countIn = (group: MapGroup): Request => ({
    text: text.countOf(group),
    className: kindClassName,
  });
  const pathName = (decision: MapDecision, link: MapLink): Request => ({
    text: text.pathNameOf(decision, link),
    className: pathNameClassName,
  });
  const measured = measure(
    allItems(items).flatMap((item) => [
      nameIn(item),
      nameOnOneLine(item),
      longestWord(item),
      ...(item.kind === 'stage' ? [kindIn(item)] : []),
      ...(item.kind === 'group' ? [countIn(item)] : []),
      ...(item.kind === 'decision'
        ? item.links.map((link) => pathName(item, link))
        : []),
    ]),
  );

  const heightOf = (item: MapItem) => {
    const name = measured(nameIn(item)).height;
    if (item.kind === 'decision') {
      return Math.max(size.decision.leastHeight, Math.ceil(name) + 32);
    }
    const kind = item.kind === 'stage' ? measured(kindIn(item)).height : 0;
    const filter =
      item.kind === 'stage' && item.hasFilter ? 4 + FILTER_ICON : 0;
    return Math.max(size.leastHeight, Math.ceil(kind + 4 + name) + filter + 20);
  };
  const pictureWidth = (item: MapItem) => Math.round((heightOf(item) * 4) / 3);
  const widthOf = (item: MapItem) =>
    item.kind === 'decision'
      ? size.decision.width
      : pictureWidth(item) + size.beside;

  return {
    direction,
    size: (item) => ({ width: widthOf(item), height: heightOf(item) }),
    pathInset: (item) => widthOf(item) / 2,
    labelWidth: (decision, link) =>
      Math.ceil(measured(pathName(decision, link)).width) + 24,
    labelHeight: 28,
    headingHeight: 48,
    headingWidth: (group) =>
      Math.ceil(
        measured(nameOnOneLine(group)).width + measured(countIn(group)).width,
      ) + HEADING.near,
    widths: { name: size.name, kind: size.kind },
    decisionNameWidth: size.decision.name,
    pictureWidth,
    farNameSize: (item) => {
      const width =
        item.kind === 'decision' ? size.decision.farName : size.farName;
      const room = heightOf(item) - 16;
      const word = measured(longestWord(item)).width;
      const line = measured(nameOnOneLine(item)).width;
      return (
        FAR_SIZES.find((candidate) => {
          const scale = candidate / FAR_LEAST;
          // Lines are not filled completely, so a line counts as a tenth less.
          const lines = Math.ceil((line * scale) / (width * 0.9));
          return (
            word * scale <= width && lines * candidate * FAR_LINE_HEIGHT <= room
          );
        }) ?? FAR_LEAST
      );
    },
    farHeadingSize: (group, width) => {
      const line = measured(nameOnOneLine(group)).width;
      return (
        FAR_SIZES.find(
          (candidate) => (line * candidate) / FAR_LEAST <= width - HEADING.far,
        ) ?? FAR_LEAST
      );
    },
  };
};

/** Card sizes for a protocol. A longer name makes its card taller. */
export const useCardMetrics = (
  items: readonly MapItem[],
  text: MapText,
  isPhone: boolean,
  direction: MapMetrics['direction'],
): Readonly<{ metrics: CardMetrics; hasFonts: boolean }> => {
  const [{ ruler, hasFonts }, setRuler] = useState(() => ({
    ruler: createRuler(),
    hasFonts: false,
  }));
  useEffect(() => {
    let isCurrent = true;
    const wait = async () => {
      await document.fonts.ready;
      if (isCurrent) setRuler({ ruler: createRuler(), hasFonts: true });
    };
    void wait();
    return () => {
      isCurrent = false;
    };
  }, []);
  // The first measurement makes the browser load the fonts. The cards are drawn
  // when the names have been measured in them.
  return useMemo(
    () => ({
      metrics: metricsFor(items, text, isPhone, direction, ruler),
      hasFonts,
    }),
    [items, text, isPhone, direction, ruler, hasFonts],
  );
};
