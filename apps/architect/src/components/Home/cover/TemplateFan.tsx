import type { CSSProperties } from 'react';

import { cx } from '~/utils/cva';

import { templateDetails } from '../templates/templateDetails';

/**
 * The templates whose cards lie on the card “Use a template”, from below to
 * above. `lean` is in degrees. The cards spread while the cursor is over them:
 * `spread` is how far, and `place` is how far a card is
 * from the middle, both in hundredths of the width of a card.
 */
const FANNED = [
  {
    id: 'mental-health-networks',
    place: -50,
    lean: -6,
    spread: -4,
    art: '104%',
  },
  {
    id: 'transnational-networks',
    place: 50,
    lean: 5,
    spread: 4,
    art: '112%',
  },
  {
    id: 'care-support-networks',
    place: 0,
    lean: -1,
    spread: 0,
    art: '132%',
  },
];

const TemplateFan = () =>
  FANNED.map(({ id, place, lean, spread, art }) => {
    const Artwork = templateDetails[id]?.Artwork;
    const style: CSSProperties & Record<`--${string}`, string | number> = {
      '--art-max': art,
      '--art-fit': art,
      // They move with the large card, and not by themselves.
      '--px': 'inherit',
      '--py': 'inherit',
      '--up': 'inherit',
      'transform': `translateX(calc(${place - 50}% + var(--up) * ${spread}%)) rotate(calc(${lean}deg * (1 + var(--up) * 0.6)))`,
    };
    return (
      <span
        key={id}
        data-template={id}
        style={style}
        className={cx(
          'paper-card absolute bottom-[9%] left-1/2 block aspect-6/5 h-[min(100cqh-13.5em,35cqw)] bg-(--cut-ground)',
          'shadow-[6px_10px_0_color-mix(in_oklab,var(--paper-shade)_24%,transparent)]',
        )}
      >
        <span className="absolute inset-0 block overflow-hidden rounded-[inherit]">
          <span className="paper-art absolute inset-0 block">
            {Artwork && <Artwork />}
          </span>
        </span>
      </span>
    );
  });

export default TemplateFan;
