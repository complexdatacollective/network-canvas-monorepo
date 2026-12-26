import { Disc, Enter, PaperLevel, Part, Sheet } from './paper';

/** The sheet of the time before is torn and folded back, and the sheet of the time after lies under it. */
const LifeTransitionNetworks = () => (
  <>
    {/* the hills at the back */}
    <PaperLevel z={-0.35} lift={0}>
      <Enter from="horizon">
        <Part className="laptop:group-data-[mode=band]/card:translate-y-[180px]">
          <Sheet
            d="M-2600 340C-2470 294 -2330 372 -2180 334C-2040 298 -1920 368 -1770 338C-1630 310 -1520 372 -1380 346C-1250 322 -1046 321 -1000 328C-954 335 -903 355 -846 351C-782 347 -743 310 -680 306C-613 302 -567 334 -499 330C-438 327 -401 290 -340 286C-268 281 -218 311 -147 305C-77 300 -35 261 35 256C106 251 156 284 227 279C294 275 335 236 402 231C462 227 503 259 564 256C631 253 674 220 742 215C806 211 863 227 914 232C928 403 946 630 960 800C372 800 -412 800 -1000 800C-1530 800 -2070 800 -2600 800C-2600 690 -2600 560 -2600 340Z"
            className="fill-(--cut-d)"
          />
        </Part>
      </Enter>
    </PaperLevel>
    {/* the time after */}
    <PaperLevel z={0} lift={1}>
      <Enter from="right">
        <Sheet
          d="M180 350C195 297 279 303 330 282C370 265 416 260 452 236C494 208 520 161 560 130C603 96 649 62 700 40C797 -2 961 -158 1000 -60C1105 206 1198 593 1000 800C812 998 419 931 180 800C49 728 138 494 180 350Z"
          className="fill-(--cut-b)"
          casts
        />
      </Enter>
    </PaperLevel>
    {/* the ties of the time after */}
    <PaperLevel z={0.3} lift={2}>
      <Enter from="right">
        <Sheet
          d="M441.7 389.5C447.5 383.2 453.9 376.3 461 368.6C471.5 357.3 478.6 349.2 489.2 338C499.8 326.9 507.9 319.6 518.4 308.4C525.7 300.7 531.6 293.5 537.3 287.1C535.3 285.2 532.7 282.8 530.8 281C524.7 287 517.9 293.5 510.6 301C499.9 312.1 492.5 320 482.1 331.3C471.7 342.6 464.7 351 454.2 362.1C446.9 369.8 440.1 376.2 434 382.3C436.3 384.4 439.4 387.3 441.7 389.5Z"
          className="fill-(--cut-e)"
          casts
        />
        <Sheet
          d="M435.7 390.1C446.2 395.9 457.7 402.4 470.6 409.7C488.4 419.7 500.8 426.9 518.6 436.8C531.5 444 543.2 450.3 553.7 456.1C555.1 453.6 557 450.2 558.5 447.6C547.9 441.9 536.1 435.8 523.2 428.6C505.4 418.6 493.2 411.1 475.5 401.1C462.5 393.8 450.9 387.6 440.4 381.8C439 384.3 437.1 387.6 435.7 390.1Z"
          className="fill-(--cut-e)"
          casts
        />
      </Enter>
    </PaperLevel>
    {/* the people of the time after */}
    <PaperLevel z={0.5} lift={3}>
      <Enter from="right">
        <Disc x={536} y={276} r={46} className="fill-(--cut-e)" casts />
        <Disc x={560} y={456} r={36} className="fill-(--cut-e)" casts />
      </Enter>
    </PaperLevel>
    {/* the time before */}
    <PaperLevel z={0.3} lift={4}>
      <Enter from="left">
        <Sheet
          d="M-128 800L-126 766L-123 716L-119 660L-115 605L-112 560L-106 504L-100 459L-96 420L-99 366L-104 330L-104 330L-70 323L-20 314L19 307L63 300L110 292L152 285L198 278L241 271L270 266L270 266L272 275L275 286L278 300L282 316L286 331L290 346L294 358L297 369L301 381L305 393L309 406L314 420L318 436L321 447L324 459L327 472L331 485L334 499L337 513L341 527L344 541L347 555L349 568L352 580L355 595L357 611L360 626L362 642L364 656L366 670L368 682L369 692L370 700L370 800Z"
          className="fill-(--cut-a)"
          casts
        />
      </Enter>
    </PaperLevel>
    {/* the fold, and the ties of the time before */}
    <PaperLevel z={0.36} lift={5}>
      <Enter from="left">
        <Enter from="fold" delay={0.3}>
          <Sheet
            d="M270 266L272 275L275 286L278 300L282 316L286 331L290 346L294 358L297 369L301 381L305 393L309 406L314 420L318 436L321 447L324 459L327 472L331 485L334 499L337 513L341 527L344 541L347 555L349 568L352 580L355 595L357 611L360 626L362 642L364 656L366 670L368 682L369 692L370 700L244 733L254 729L244 713L252 708L237 688L246 679L238 658L242 649L235 629L237 612L230 602L233 584L229 578L226 566L223 545L218 529L211 516L213 501L209 489L212 480L206 467L208 453L195 438L208 425L199 415L210 400L199 390L214 376L207 362L216 350L206 331L221 316L214 307L230 299Z"
            className="fill-(--cut-e)"
            drops
          />
          <Sheet
            d="M270 266L272 275L275 286L278 300L282 316L286 331L290 346L294 358L297 369L301 381L305 393L309 406L314 420L318 436L321 447L324 459L327 472L331 485L334 499L337 513L341 527L344 541L347 555L349 568L352 580L355 595L357 611L360 626L362 642L364 656L366 670L368 682L369 692L370 700L257 734L268 726L257 713L265 708L253 686L260 679L249 656L254 649L251 632L252 613L240 602L247 582L244 580L237 567L236 543L234 530L224 517L223 499L221 489L226 482L219 468L221 456L210 437L220 426L211 412L223 400L211 391L224 375L218 364L229 348L218 332L233 317L226 308L240 302Z"
            className="fill-[color-mix(in_oklab,var(--cut-a)_58%,var(--cut-paper))]"
          />
        </Enter>
        <Sheet
          d="M52.1 448.3C59.4 435.4 67.3 421.3 76.3 405.4C85.4 389.6 93.5 375.5 100.8 362.7C98.1 361.2 94.4 359.1 91.7 357.6C84.4 370.5 76.2 384.5 67.4 400.4C58.6 416.4 51.1 430.8 44.1 443.8C46.5 445.2 49.7 446.9 52.1 448.3Z"
          className="fill-(--cut-b)"
          casts
        />
        <Sheet
          d="M46.9 450.6C56 452.8 65.9 455.5 77 458.2C92.4 461.9 103.1 464.6 118.6 468.1C129.8 470.6 139.8 472.5 149 474.5C149.6 471.7 150.4 468.1 151.1 465.4C142 463.3 132 461.2 120.8 458.5C105.5 454.7 94.8 451.6 79.5 447.8C68.3 445 58.3 442.8 49.3 440.6C48.6 443.6 47.6 447.6 46.9 450.6Z"
          className="fill-(--cut-b)"
          casts
        />
      </Enter>
    </PaperLevel>
    {/* the people of the time before */}
    <PaperLevel z={0.52} lift={6}>
      <Enter from="left">
        <Disc x={98} y={356} r={27} className="fill-(--cut-b)" casts />
        <Disc x={154} y={470} r={23} className="fill-(--cut-b)" casts />
      </Enter>
    </PaperLevel>
    {/* the participant, before and after */}
    <PaperLevel z={0.7} lift={6}>
      <Enter from="left">
        <Disc x={48} y={444} r={32} className="fill-(--cut-c)" casts />
      </Enter>
      <Enter from="right">
        <Disc x={438} y={386} r={46} className="fill-(--cut-c)" casts />
      </Enter>
    </PaperLevel>
  </>
);

export default LifeTransitionNetworks;
