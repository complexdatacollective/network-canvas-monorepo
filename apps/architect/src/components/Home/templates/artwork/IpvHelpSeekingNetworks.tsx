import { Disc, Enter, PaperLevel, Sheet } from './paper';

/** A path over the hills, from person to person, to an open door. */
const IpvHelpSeekingNetworks = () => (
  <>
    {/* the hills at the back */}
    <PaperLevel z={-0.35} lift={0}>
      <Enter from="horizon">
        <Sheet
          d="M-2600 422C-2470 376 -2330 454 -2180 416C-2040 380 -1920 450 -1770 420C-1630 392 -1520 454 -1380 428C-1250 404 -1084 515 -1000 410C-916 305 -775 352 -640 350C-513 348 -427 395 -300 400C-222 403 -167 384 -90 372C-12 360 41 335 120 336C188 337 232 377 300 376C365 375 405 331 470 330C556 329 614 368 700 370C797 372 910 257 960 340C1048 486 1126 761 960 800C254 966 -289 942 -1000 800C-1530 800 -2070 800 -2600 800C-2600 690 -2600 560 -2600 422Z"
          className="fill-(--cut-d)"
        />
      </Enter>
    </PaperLevel>
    {/* the light inside the house */}
    <PaperLevel z={-0.2} lift={1}>
      <Enter from="right">
        <Sheet
          d="M464 242C500 240 536 241 572 240C573 340 573 440 574 544C538 542 500 544 463 543C464 440 463 340 464 242Z"
          className="fill-(--cut-inside)"
        />
      </Enter>
    </PaperLevel>
    {/* the house */}
    <PaperLevel z={0.12} lift={2}>
      <Enter from="right">
        <Sheet
          d="M412 560C411 506 407 433 407 380C407 345 412 297 414 262C431 248 454 229 470 214C486 200 508 179 524 164C541 177 564 193 580 206C616 234 664 272 700 300C701 330 704 370 704 400C704 447 701 512 700 560C614 560 498 560 412 560ZM553 520C554 434 552 348 553 263C529 261 505 262 481 260C480 347 481 433 480 520C504 521 529 520 553 520Z"
          className="fill-(--cut-a)"
          casts
        />
        {/* its door, which stands open */}
        <Sheet
          d="M553 262C565 257 578 252 591 246C592 316 591 386 592 456C579 446 566 438 553 430C554 374 552 318 553 262Z"
          className="fill-(--cut-near)"
          drops
        />
      </Enter>
    </PaperLevel>
    {/* the hill with the path */}
    <PaperLevel z={0.32} lift={3}>
      <Enter from="horizon">
        <Sheet
          d="M-2600 482C-2470 436 -2330 514 -2180 476C-2040 440 -1920 510 -1770 480C-1630 452 -1520 514 -1380 488C-1250 464 -1071 557 -1000 470C-929 383 -812 428 -700 430C-595 432 -525 476 -420 480C-309 484 -231 465 -120 452C-53 444 -7 434 60 424C116 415 154 400 210 400C255 400 285 423 330 426C371 428 399 417 440 414C499 409 541 401 600 404C660 407 700 429 760 430C834 431 925 345 960 410C1029 537 1102 772 960 800C249 942 -285 920 -1000 800C-1530 800 -2070 800 -2600 800C-2600 690 -2600 560 -2600 482Z"
          className="fill-(--cut-near)"
          casts
        />
      </Enter>
      <Enter from="left">
        <Sheet
          d="M-247 616C-234 610 -219 603 -203 596C-182 585 -167 578 -146 568C-127 558 -113 551 -93 541C-73 531 -59 525 -40 515C-20 505 -7 498 12 488C32 478 47 471 67 461C89 449 104 439 127 429C149 420 164 411 187 409C210 408 227 416 250 423C269 428 285 437 300 443C302 436 306 427 309 421C293 414 276 406 256 400C230 393 212 385 185 387C159 389 143 400 119 410C95 420 80 431 57 442C37 453 23 460 3 470C-16 480 -29 488 -48 498C-68 508 -82 516 -101 526C-121 536 -134 543 -154 553C-175 563 -189 571 -210 581C-226 589 -240 597 -253 603C-251 607 -249 613 -247 616Z"
          className="fill-(--cut-e)"
          drops
        />
        <Sheet
          d="M477 393C503 391 530 392 556 391C557 426 562 456 567 488C573 526 582 562 590 602C542 601 494 603 446 602C452 562 458 524 462 486C433 485 405 482 378 476C349 469 322 456 296 444C290 438 288 422 296 421C322 430 348 441 376 446C406 451 437 453 469 452C473 432 476 413 477 393Z"
          className="fill-(--cut-e)"
          drops
        />
      </Enter>
    </PaperLevel>
    {/* the people on the path */}
    <PaperLevel z={0.56} lift={4}>
      <Enter from="below" delay={0.12}>
        <Disc x={186} y={398} r={40} className="fill-(--cut-rim)" casts />
        <Disc x={304} y={432} r={29} className="fill-(--cut-rim)" casts />
      </Enter>
    </PaperLevel>
    {/* the person who starts it */}
    <PaperLevel z={0.72} lift={5}>
      <Enter from="below" delay={0.12}>
        <Disc x={62} y={450} r={32} className="fill-(--cut-c)" casts />
      </Enter>
    </PaperLevel>
  </>
);

export default IpvHelpSeekingNetworks;
