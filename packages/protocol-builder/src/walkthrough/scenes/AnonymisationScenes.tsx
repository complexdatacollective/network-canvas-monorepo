import { KeyRound, Lock, PartyPopper, X } from 'lucide-react';

import { backOut, segment } from '@codaco/art/illustration/motion';

import { Card } from './InterpreterScenes.tsx';
import {
  Chip,
  Click,
  CONTENT,
  defineScene,
  lerp,
  PersonNode,
  pivot,
  pressAt,
  Prompt,
  row,
  smooth,
  squashed,
  STAGE,
  STAGE_CENTER_X,
  TextBar,
  TextBox,
  typed,
  type Point,
} from './parts.tsx';

const TEXT = {
  heading: 'Protect your answers',
  passphrase: 'Passphrase',
  confirm: 'Confirm Passphrase',
  continue: 'Continue',
  accepted: 'Passphrase accepted! Click "Next" to continue.',
  tooShort: 'Enter at least 8 characters.',
  incorrect: [
    'This passphrase does not match the one used',
    'earlier in this interview. Check it and try again.',
  ],
  prompt: 'Who do you talk to about important matters?',
  alters: ['Sofia', 'Omar', 'Leila'],
  rain: ['Sofia', 'Omar', 'Leila', 'Klaus', 'Margot', 'Henrik', 'Fatima'],
} as const;

const DOT = '•';
const SCRAMBLE = '#%&@*?$0123456789';

/* ------------------------------------------------------------- pieces */

/**
 * A passphrase of `count` characters, masked, typed across `length` seconds
 * from `start`: each dot lands halfway through its share of the time.
 */
const dots = (t: number, start: number, count: number, length = 0.8) =>
  typed(t, DOT.repeat(count), start + length / count / 2, length / count);

/**
 * The names drifting down behind the stage. Below the threshold, as a share
 * of the height, they are scrambled, as the interview's background does once
 * the passphrase is accepted.
 */
function NameRain({ t, threshold }: { t: number; threshold: number }) {
  const height = CONTENT.bottom - CONTENT.y;
  return (
    <>
      {TEXT.rain.map((name, i) => {
        const x = STAGE.x + 30 + ((i * 97) % (STAGE.right - STAGE.x - 80));
        const share = (((i * 37 + t * (5 + (i % 3) * 2)) % 110) - 10) / 100;
        const scrambled = share > threshold;
        const text = scrambled
          ? Array.from(
              name,
              (_, j) =>
                SCRAMBLE[(i * 7 + j * 3 + Math.floor(t * 6)) % SCRAMBLE.length],
            ).join('')
          : name;
        return (
          <text
            key={name}
            x={x}
            y={CONTENT.y + share * height}
            fontSize={18}
            fontWeight={700}
            className={scrambled ? 'fill-sea-green/30' : 'fill-white/15'}
          >
            {text}
          </text>
        );
      })}
    </>
  );
}

/** A labeled passphrase field, with its error underneath when it has one. */
function PassphraseField({
  x,
  y,
  width,
  label,
  value,
  caret = false,
  error = [],
}: {
  x: number;
  y: number;
  width: number;
  label: string;
  value: string;
  caret?: boolean;
  error?: readonly string[];
}) {
  return (
    <>
      <text
        x={x}
        y={y - 8}
        fontSize={15}
        fontWeight={800}
        className="fill-white"
      >
        {label}
      </text>
      <TextBox
        x={x}
        y={y}
        width={width}
        text={value}
        caret={caret}
        invalid={error.length > 0}
      />
      {error.map((line, i) => (
        <text
          key={line}
          x={x}
          y={y + 60 + i * 18}
          fontSize={14}
          fontWeight={700}
          className="fill-destructive"
        >
          {line}
        </text>
      ))}
    </>
  );
}

function ContinueButton({
  x,
  y,
  press,
}: {
  x: number;
  y: number;
  press: number;
}) {
  const squash = squashed(press);
  return (
    <g transform={pivot(x, y, squash)}>
      <Chip
        x={x}
        y={y}
        text={TEXT.continue}
        size={17}
        width={140}
        fill="fill-sea-green"
        ink="fill-white"
      />
    </g>
  );
}

const SCREEN = {
  x: STAGE_CENTER_X - 200,
  width: 380,
  y: STAGE.y + 8,
  height: 260,
} as const;
const FIELD_X = SCREEN.x + 30;
const FIELD_WIDTH = SCREEN.width - 60;
const FIRST_FIELD_Y = SCREEN.y + 84;
const SECOND_FIELD_Y = SCREEN.y + 168;
const FIRST_FIELD: Point = [FIELD_X + 80, FIRST_FIELD_Y + 21];
const SECOND_FIELD: Point = [FIELD_X + 80, SECOND_FIELD_Y + 21];
const CONTINUE: Point = [SCREEN.x + SCREEN.width - 90, SCREEN.y + 236];
/** How far the card moves down, once accepted, to clear the toast above it. */
const ACCEPTED_DROP = 56;

const ACCEPTED_TOAST = {
  height: 48,
  size: 15,
  y: STAGE.y + 10,
} as const;

/**
 * The interview's toast at the top centre of the screen that says the
 * passphrase was accepted: a pill tinted and outlined in the success colour,
 * with a party popper in a round chip, the words and a close button. It drops
 * in from above.
 */
function AcceptedToast({ k }: { k: number }) {
  if (k <= 0) return null;
  const { height, size, y } = ACCEPTED_TOAST;
  const chip = height / 2 - 6;
  const words = TEXT.accepted.length * size * 0.56;
  const width = 6 + chip * 2 + 14 + words + 44;
  const left = STAGE_CENTER_X - width / 2;
  const middle = y + height / 2;
  return (
    <g
      opacity={Math.min(1, k * 2)}
      transform={`translate(0 ${String(lerp(-height - 16, 0, k))})`}
    >
      <rect
        x={left}
        y={y}
        width={width}
        height={height}
        rx={height / 2}
        className="fill-cyber-grape stroke-success-ink"
        strokeWidth={2.5}
      />
      <circle
        cx={left + 6 + chip}
        cy={middle}
        r={chip}
        className="fill-success"
      />
      <PartyPopper
        x={left + 6 + chip - 10}
        y={middle - 10}
        width={20}
        height={20}
        strokeWidth={2.4}
        className="text-white"
      />
      <text
        x={left + 6 + chip * 2 + 14}
        y={middle + size * 0.35}
        fontSize={size}
        fontWeight={700}
        className="fill-white"
      >
        {TEXT.accepted}
      </text>
      <X
        x={left + width - 30}
        y={middle - 8}
        width={16}
        height={16}
        strokeWidth={2.6}
        className="text-white/80"
      />
    </g>
  );
}

/**
 * The stage's screen: the explanation, then the form. Once the passphrase is
 * accepted the form goes, leaving the explanation, and a toast at the top
 * centre of the screen says that it was accepted.
 */
function PassphraseScreen({
  first,
  second,
  focus,
  press = 0,
  errors = {},
  accepted = 0,
}: {
  first: string;
  second: string;
  focus?: 'first' | 'second';
  press?: number;
  errors?: Readonly<{ first?: boolean; second?: boolean }>;
  /** 0 to 1, the form giving way and the toast arriving. */
  accepted?: number;
}) {
  const form = 1 - smooth(accepted);
  const height = lerp(SCREEN.height, 92, smooth(accepted));
  const drop = lerp(0, ACCEPTED_DROP, smooth(accepted));
  const toast = backOut(segment(accepted, 0.4, 0.6));
  return (
    <>
      <g transform={`translate(0 ${String(drop)})`}>
        <Card x={SCREEN.x} y={SCREEN.y} width={SCREEN.width} height={height} />
        <text
          x={SCREEN.x + 30}
          y={SCREEN.y + 38}
          fontSize={24}
          fontWeight={900}
          className="fill-white"
        >
          {TEXT.heading}
        </text>
        <TextBar x={SCREEN.x + 30} y={SCREEN.y + 60} width={300} />
        {form > 0 ? (
          <g opacity={form}>
            <PassphraseField
              x={FIELD_X}
              y={FIRST_FIELD_Y}
              width={FIELD_WIDTH}
              label={TEXT.passphrase}
              value={first}
              caret={focus === 'first'}
              error={errors.first === true ? [TEXT.tooShort] : []}
            />
            <PassphraseField
              x={FIELD_X}
              y={SECOND_FIELD_Y}
              width={FIELD_WIDTH}
              label={TEXT.confirm}
              value={second}
              caret={focus === 'second'}
              error={errors.second === true ? [TEXT.tooShort] : []}
            />
            <ContinueButton x={CONTINUE[0]} y={CONTINUE[1]} press={press} />
          </g>
        ) : null}
      </g>
      <AcceptedToast k={toast} />
    </>
  );
}

/* ------------------------------------------------------------- scenes */

/**
 * Shows an anonymisation stage where the participant types a passphrase, types
 * it again to confirm it, and presses Continue. Once the passphrase is
 * accepted, the form goes, a toast at the top of the screen says so, and the
 * Next button is highlighted.
 */
export const AnonymisationIntroScene = defineScene(6.2, ({ t }) => {
  const accepted = segment(t, 4.0, 0.7);
  const unlocked = t >= 4.0;
  return {
    rail: unlocked
      ? { progress: 0.15, pulse: true, pulseFrom: 4.4 }
      : { progress: 0.15 },
    body: (
      <>
        <NameRain t={t} threshold={unlocked ? 0.2 : 1.1} />
        <PassphraseScreen
          first={dots(t, 1.0, 12)}
          second={dots(t, 2.4, 12)}
          focus={t < 2.2 ? 'first' : t < 3.5 ? 'second' : undefined}
          press={pressAt(t, [3.6])}
          accepted={accepted}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: FIRST_FIELD, at: 0.8 },
          { to: SECOND_FIELD, at: 2.2 },
          { to: CONTINUE, at: 3.6 },
        ]}
        leave={4.0}
      />
    ),
  };
});

/**
 * Shows an anonymisation stage where a passphrase shorter than the minimum is
 * refused with an error under both fields, and a longer passphrase is then
 * accepted.
 */
export const AnonymisationRulesScene = defineScene(7.4, ({ t }) => {
  const retyping = t >= 3.4;
  const errors = {
    first: t >= 2.6 && t < 4.2,
    second: t >= 2.6 && t < 5.0,
  };
  const accepted = segment(t, 5.6, 0.7);
  return {
    rail:
      t >= 5.6
        ? { progress: 0.15, pulse: true, pulseFrom: 6.0 }
        : { progress: 0.15 },
    body: (
      <>
        <NameRain t={t} threshold={t >= 5.6 ? 0.2 : 1.1} />
        <PassphraseScreen
          first={retyping ? dots(t, 3.6, 10, 0.6) : dots(t, 0.9, 5, 0.4)}
          second={retyping ? dots(t, 4.4, 10, 0.6) : dots(t, 1.6, 5, 0.4)}
          focus={
            t < 1.5
              ? 'first'
              : t < 2.4
                ? 'second'
                : t < 4.2 && retyping
                  ? 'first'
                  : t < 5.0 && retyping
                    ? 'second'
                    : undefined
          }
          press={pressAt(t, [2.5, 5.3])}
          errors={errors}
          accepted={accepted}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: FIRST_FIELD, at: 0.7 },
          { to: SECOND_FIELD, at: 1.5 },
          { to: CONTINUE, at: 2.5 },
          { to: FIRST_FIELD, at: 3.4 },
          { to: SECOND_FIELD, at: 4.2 },
          { to: CONTINUE, at: 5.3 },
        ]}
        leave={5.6}
      />
    ),
  };
});

const KEY_BUTTON: Point = [CONTENT.x + 33, CONTENT.y + 140];
const DIALOG = {
  width: 470,
  height: 280,
  x: (CONTENT.x + CONTENT.right) / 2 - 235,
  y: CONTENT.y + 32,
} as const;
const DIALOG_FIELD_Y = DIALOG.y + 140;
const DIALOG_FIELD: Point = [DIALOG.x + 110, DIALOG_FIELD_Y + 21];
const DIALOG_CONTINUE: Point = [
  DIALOG.x + DIALOG.width - 100,
  DIALOG.y + DIALOG.height - 34,
];

/**
 * The key button the navigation shows while encrypted answers are locked,
 * drawn over the top of the progress bar.
 */
function KeyButton({ k, press }: { k: number; press: number }) {
  if (k <= 0) return null;
  const squash = squashed(press);
  return (
    <>
      <rect
        x={CONTENT.x}
        y={KEY_BUTTON[1] - 30}
        width={66}
        height={60}
        className="fill-cyber-grape"
      />
      <g transform={pivot(KEY_BUTTON[0], KEY_BUTTON[1], k * squash)}>
        <circle
          cx={KEY_BUTTON[0]}
          cy={KEY_BUTTON[1]}
          r={22}
          className="fill-white"
        />
        <KeyRound
          x={KEY_BUTTON[0] - 12}
          y={KEY_BUTTON[1] - 12}
          width={24}
          height={24}
          strokeWidth={2.6}
          className="text-navy-taupe"
        />
      </g>
    </>
  );
}

/** The passphrase dialog the key button opens: one field, no confirmation. */
function PassphraseDialog({
  k,
  value,
  caret,
  error,
  press,
}: {
  k: number;
  value: string;
  caret: boolean;
  error: boolean;
  press: number;
}) {
  if (k <= 0) return null;
  return (
    <g opacity={Math.min(1, k)}>
      <rect
        x={CONTENT.x}
        y={CONTENT.y}
        width={CONTENT.right - CONTENT.x}
        height={CONTENT.bottom - CONTENT.y}
        className="fill-navy-taupe/60"
      />
      <g
        transform={pivot(
          DIALOG.x + DIALOG.width / 2,
          DIALOG.y + DIALOG.height / 2,
          k,
        )}
      >
        <rect
          x={DIALOG.x}
          y={DIALOG.y}
          width={DIALOG.width}
          height={DIALOG.height}
          rx={22}
          className="fill-cyber-grape stroke-white/30"
          strokeWidth={3}
        />
        <text
          x={DIALOG.x + 30}
          y={DIALOG.y + 44}
          fontSize={22}
          fontWeight={900}
          className="fill-white"
        >
          {TEXT.passphrase}
        </text>
        <TextBar
          x={DIALOG.x + 30}
          y={DIALOG.y + 76}
          width={380}
          className="stroke-white/25"
        />
        <TextBar
          x={DIALOG.x + 30}
          y={DIALOG.y + 98}
          width={300}
          className="stroke-white/25"
        />
        <PassphraseField
          x={DIALOG.x + 30}
          y={DIALOG_FIELD_Y}
          width={DIALOG.width - 60}
          label={TEXT.passphrase}
          value={value}
          caret={caret}
          error={error ? TEXT.incorrect : []}
        />
        <ContinueButton
          x={DIALOG_CONTINUE[0]}
          y={DIALOG_CONTINUE[1]}
          press={press}
        />
      </g>
    </g>
  );
}

/**
 * Shows a later stage after the interview has been reopened, where nodes
 * labeled by encrypted answers show a lock until the participant enters their
 * passphrase with the key button, a wrong passphrase is rejected, and the right
 * one reveals the names.
 */
export const AnonymisationReturnScene = defineScene(7.6, ({ t }) => {
  const open =
    backOut(segment(t, 1.1, 0.4)) * (1 - smooth(segment(t, 5.3, 0.3)));
  const nodes = row(3, 170);
  const nodeY = STAGE.y + 200;
  const retyping = t >= 3.7;
  return {
    rail: { progress: 0.45 },
    body: (
      <>
        <Prompt text={TEXT.prompt} size={22} />
        {nodes.map((x, i) => {
          const name = TEXT.alters[i] ?? '';
          const reveal = smooth(segment(t, 5.6 + i * 0.15, 0.3));
          return (
            <g key={name}>
              <PersonNode
                x={x}
                y={nodeY}
                label={reveal >= 0.5 ? name : undefined}
                k={1}
                r={52}
              />
              {reveal < 0.5 ? (
                <Lock
                  x={x - 14}
                  y={nodeY - 14}
                  width={28}
                  height={28}
                  strokeWidth={2.6}
                  opacity={1 - reveal * 2}
                  className="text-white"
                />
              ) : null}
            </g>
          );
        })}
      </>
    ),
    modal: (
      <>
        <KeyButton
          k={1 - backOut(segment(t, 5.4, 0.4))}
          press={pressAt(t, [0.9])}
        />
        <PassphraseDialog
          k={open}
          value={retyping ? dots(t, 3.9, 12, 0.7) : dots(t, 1.6, 9, 0.6)}
          caret={t < 2.6 || (retyping && t < 4.8)}
          error={t >= 2.9 && t < 3.9}
          press={pressAt(t, [2.7, 5.0])}
        />
      </>
    ),
    overlay: (
      <Click
        t={t}
        stops={[
          { to: KEY_BUTTON, at: 0.9 },
          { to: DIALOG_CONTINUE, at: 2.7 },
          { to: DIALOG_FIELD, at: 3.7 },
          { to: DIALOG_CONTINUE, at: 5.0 },
        ]}
        leave={5.4}
      />
    ),
  };
});
