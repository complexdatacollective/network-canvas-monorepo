import { Disc, Enter, PaperLevel, Part, Sheet } from './paper';

/** A sheet full of people with one gap, and the person who is missing from it far away. */
const SocialConnectionIsolation = () => (
  <>
    {/* the ground */}
    <PaperLevel z={-0.35} lift={0}>
      <Enter from="horizon">
        <Sheet
          d="M-2600 482C-2470 436 -2330 514 -2180 476C-2040 440 -1920 510 -1770 480C-1630 452 -1520 514 -1380 488C-1250 464 -1110 570 -1000 470C-890 370 -749 436 -600 436C-488 436 -411 463 -300 470C-197 477 -124 470 -20 474C47 476 93 488 160 486C223 484 266 461 330 462C401 463 449 489 520 490C683 492 827 376 960 470C1060 540 1080 780 960 800C245 920 -285 920 -1000 800C-1530 800 -2070 800 -2600 800C-2600 690 -2600 560 -2600 482Z"
          className="fill-(--cut-d)"
        />
      </Enter>
    </PaperLevel>
    {/* the sheet with the gap, which stays near its people so that they never cover the gap */}
    <PaperLevel z={0.15} lift={1}>
      <Enter from="right">
        <Part className="laptop:group-data-[mode=open]/card:scale-74 laptop:group-data-[mode=corner]/card:scale-64 laptop:group-data-[mode=tall]/card:-translate-y-[120px] laptop:group-data-[mode=tall]/card:scale-72 origin-[600px_510px]">
          <Sheet
            d="M1000 -90C959 -193 811 -82 700 -70C666 -66 643 -55 610 -46C581 -38 557 -41 532 -24C508 -7 495 12 484 40C477 57 497 74 488 90C477 111 447 109 436 130C424 153 442 177 430 200C416 227 388 232 372 258C356 285 346 308 346 340C346 369 352 393 372 414C390 434 422 420 440 440C461 463 450 493 466 520C495 568 506 624 560 640C717 687 916 820 1000 680C1147 436 1106 175 1000 -90ZM395 352a33 33 0 1 0 66 0a33 33 0 1 0 -66 0Z"
            className="fill-(--cut-a)"
            casts
          />
        </Part>
      </Enter>
    </PaperLevel>
    {/* the people */}
    <PaperLevel z={0.27} lift={2}>
      <Enter from="right">
        <Part className="laptop:group-data-[mode=open]/card:scale-74 laptop:group-data-[mode=corner]/card:scale-64 laptop:group-data-[mode=tall]/card:-translate-y-[120px] laptop:group-data-[mode=tall]/card:scale-72 origin-[600px_510px]">
          <Disc
            x={548}
            y={34}
            r={31}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={558}
            y={112}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_74%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={626}
            y={142}
            r={37}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={488}
            y={238}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_74%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={556}
            y={280}
            r={36}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={500}
            y={318}
            r={33}
            className="fill-[color-mix(in_oklab,var(--cut-a)_74%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={552}
            y={362}
            r={33}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={612}
            y={402}
            r={38}
            className="fill-[color-mix(in_oklab,var(--cut-a)_74%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={618}
            y={488}
            r={36}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={612}
            y={4}
            r={28}
            className="fill-[color-mix(in_oklab,var(--cut-a)_74%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={672}
            y={120}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={676}
            y={400}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_74%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={560}
            y={540}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
        </Part>
      </Enter>
    </PaperLevel>
    {/* the people nearest to the front */}
    <PaperLevel z={0.38} lift={3}>
      <Enter from="right">
        <Part className="laptop:group-data-[mode=open]/card:scale-74 laptop:group-data-[mode=corner]/card:scale-64 laptop:group-data-[mode=tall]/card:-translate-y-[120px] laptop:group-data-[mode=tall]/card:scale-72 origin-[600px_510px]">
          <Disc
            x={624}
            y={58}
            r={36}
            className="fill-[color-mix(in_oklab,var(--cut-a)_84%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={498}
            y={156}
            r={31}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={560}
            y={196}
            r={36}
            className="fill-[color-mix(in_oklab,var(--cut-a)_84%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={624}
            y={232}
            r={35}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={432}
            y={276}
            r={24}
            className="fill-[color-mix(in_oklab,var(--cut-a)_84%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={612}
            y={318}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={486}
            y={396}
            r={32}
            className="fill-[color-mix(in_oklab,var(--cut-a)_84%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={546}
            y={440}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={500}
            y={480}
            r={30}
            className="fill-[color-mix(in_oklab,var(--cut-a)_84%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={660}
            y={40}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={670}
            y={300}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_84%,var(--cut-paper))]"
            casts
          />
          <Disc
            x={668}
            y={480}
            r={34}
            className="fill-[color-mix(in_oklab,var(--cut-a)_62%,var(--cut-paper))]"
            casts
          />
        </Part>
      </Enter>
    </PaperLevel>
    {/* the person who is missing */}
    <PaperLevel z={1} lift={4}>
      <Enter from="below" delay={0.12}>
        <Part className="laptop:group-data-[mode=open]/card:scale-74 laptop:group-data-[mode=corner]/card:scale-80 laptop:group-data-[mode=tall]/card:translate-x-[376px] laptop:group-data-[mode=tall]/card:translate-y-[34px] laptop:group-data-[mode=tall]/card:scale-72 origin-[98px_424px]">
          <g transform="translate(-330 72)">
            <Disc x={428} y={352} r={33} className="fill-(--cut-c)" casts />
          </g>
        </Part>
      </Enter>
    </PaperLevel>
  </>
);

export default SocialConnectionIsolation;
