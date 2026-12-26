import {
  Clip,
  Clipped,
  Disc,
  Enter,
  PaperLevel,
  PieceShadow,
  Sheet,
} from './paper';

const LEFT_INSIDE =
  'M426 382C431 404 400 415 380 427C340 449 305 467 260 474C204 483 157 478 101 471C79 468 54 464 43 445C31 425 35 400 46 380C58 357 79 343 103 335C153 318 196 312 249 311C289 310 323 314 361 329C389 340 421 352 426 382Z';
const RIGHT_INSIDE =
  'M520 421C506 453 484 474 456 494C432 511 405 534 378 523C344 510 328 475 319 440C308 401 313 366 324 327C335 285 354 253 378 217C395 191 409 158 440 154C478 148 516 163 542 192C564 217 557 251 554 284C549 334 541 376 520 421Z';
const LEFT_RING =
  'M443 381C448 407 415 421 393 434C350 461 313 482 263 490C203 500 152 494 92 484C67 480 40 475 28 453C15 429 19 400 31 375C44 349 66 332 93 322C146 303 193 296 250 295C294 294 331 300 372 318C403 332 437 348 443 381ZM350 341C315 329 284 326 248 327C200 329 160 334 114 348C92 355 73 365 61 384C51 400 47 421 57 436C69 453 90 454 110 456C162 462 205 465 256 458C297 452 329 437 367 418C385 410 414 402 410 382C405 357 375 349 350 341Z';
const RIGHT_RING =
  'M534 431C518 465 493 488 462 510C434 528 404 552 372 540C334 525 315 487 303 448C290 406 296 367 307 324C319 279 340 244 367 205C387 176 403 141 437 136C482 130 525 147 555 180C580 207 573 245 570 281C566 336 557 382 534 431ZM537 287C540 258 547 227 529 204C508 179 475 166 443 171C415 177 404 206 388 230C367 263 351 292 341 330C331 365 326 396 334 432C342 462 354 494 383 506C407 516 430 494 450 478C475 459 493 440 506 412C525 370 532 333 537 287Z';

/** Two linked rings of paper, and one person inside both. */
const BehaviouralInfluenceNetworks = () => (
  <>
    {/* the paper inside the rings, darker where they overlap */}
    <PaperLevel z={0.12} lift={0}>
      <Clip id="cut-left-ring">
        <path d={LEFT_INSIDE} />
      </Clip>
      <Enter from="left">
        <Sheet d={LEFT_INSIDE} className="fill-(--cut-d)" />
      </Enter>
      <Enter from="right">
        <Sheet d={RIGHT_INSIDE} className="fill-(--cut-d)" />
      </Enter>
      <Enter from="nowhere">
        <Clipped by="cut-left-ring">
          <Sheet d={RIGHT_INSIDE} className="fill-(--cut-deep)" />
        </Clipped>
      </Enter>
    </PaperLevel>
    {/* the left ring */}
    <PaperLevel z={0.2} lift={1}>
      <Enter from="left">
        <Sheet d={LEFT_RING} className="fill-(--cut-a)" casts />
      </Enter>
    </PaperLevel>
    {/* the right ring, which passes over the left one */}
    <PaperLevel z={0.34} lift={2}>
      <Clip id="cut-right-ring">
        <path d={RIGHT_RING} clipRule="evenodd" />
      </Clip>
      <Clip id="cut-crossing">
        <path d="M210 408H480V640H210Z" />
      </Clip>
      <Enter from="right">
        <Sheet d={RIGHT_RING} className="fill-(--cut-b)" casts />
      </Enter>
      <Enter from="nowhere">
        <Clipped by="cut-crossing">
          <Clipped by="cut-right-ring">
            <PieceShadow d={LEFT_RING} />
          </Clipped>
        </Clipped>
      </Enter>
    </PaperLevel>
    {/* the part of the left ring that passes over the right one */}
    <PaperLevel z={0.2} lift={3}>
      <Clip id="cut-woven">
        <path d="M250 418H470V640H250Z" />
      </Clip>
      <Enter from="nowhere">
        <Clipped by="cut-woven">
          <Sheet d={LEFT_RING} className="fill-(--cut-a)" />
        </Clipped>
      </Enter>
    </PaperLevel>
    {/* the people in the left ring */}
    <PaperLevel z={0.46} lift={4}>
      <Enter from="below" delay={0.12}>
        <Disc x={82} y={412} r={34} className="fill-(--cut-e)" casts />
        <Disc x={166} y={362} r={25} className="fill-(--cut-b)" casts />
        <Disc x={206} y={430} r={30} className="fill-(--cut-e)" casts />
      </Enter>
    </PaperLevel>
    {/* the people in the right ring */}
    <PaperLevel z={0.56} lift={5}>
      <Enter from="below" delay={0.12}>
        <Disc x={478} y={206} r={33} className="fill-(--cut-e)" casts />
        <Disc x={520} y={288} r={27} className="fill-(--cut-a)" casts />
        <Disc x={440} y={292} r={26} className="fill-(--cut-e)" casts />
      </Enter>
    </PaperLevel>
    {/* the person in both */}
    <PaperLevel z={0.64} lift={6}>
      <Enter from="below" delay={0.12}>
        <Disc x={362} y={398} r={40} className="fill-(--cut-c)" casts />
      </Enter>
    </PaperLevel>
  </>
);

export default BehaviouralInfluenceNetworks;
