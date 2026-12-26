const GREEN_SHEETS = [
  {
    d: 'M-200 -200C-11 -200 241 -200 430 -200C437 -128 474 -46 452 40C434 109 353 122 330 190C313 240 373 282 352 330C323 398 277 439 210 470C169 489 133 438 90 452C-25 488 -113 556 -200 600C-200 360 -200 40 -200 -200Z',
    className: 'fill-sea-green/15',
  },
  {
    d: 'M-200 -200C-65 -200 115 -200 250 -200C254 -122 294 -31 262 60C240 123 158 115 120 170C92 210 137 273 96 300C1 362 -111 356 -200 380C-200 206 -200 -26 -200 -200Z',
    className: 'fill-sea-green/11',
  },
];

const LAVENDER_SHEETS = [
  {
    d: 'M1700 1100C1208 1100 552 1100 60 1100C69 1028 45 938 90 860C124 801 183 782 250 770C313 759 361 824 420 800C479 776 464 691 520 660C599 616 681 654 760 610C840 565 850 474 930 430C1013 385 1103 434 1180 380C1249 332 1218 224 1290 180C1425 97 1577 96 1700 60C1700 372 1700 788 1700 1100Z',
    className: 'fill-slate-blue/12',
  },
  {
    d: 'M1700 1100C1376 1100 944 1100 620 1100C644 1031 635 933 700 870C764 808 854 846 930 800C999 758 1010 682 1080 640C1163 590 1238 592 1330 560C1468 511 1589 462 1700 420C1700 624 1700 896 1700 1100Z',
    className: 'fill-slate-blue/9',
  },
];

/** Large, quiet sheets of cut paper that lie behind the start screen. */
const PaperBackground = () => (
  <svg
    aria-hidden
    viewBox="0 0 1440 900"
    preserveAspectRatio="xMinYMin slice"
    className="pointer-events-none fixed inset-0 -z-10 size-full rtl:-scale-x-100"
  >
    {[...GREEN_SHEETS, ...LAVENDER_SHEETS].map(({ d, className }) => (
      <g key={d}>
        <path
          d={d}
          transform="translate(5 8)"
          className="fill-(--paper-shade) opacity-8"
        />
        <path d={d} className="fill-platinum" />
        <path d={d} className={className} />
      </g>
    ))}
  </svg>
);

export default PaperBackground;
