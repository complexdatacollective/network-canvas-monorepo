'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { motion, type Variants } from 'motion/react';
import { Children, type ComponentProps } from 'react';

import { springs, stagger } from '@codaco/fresco-ui/motion';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { headingWordUnits } from '~/lib/headingWords';

// FancyHeading is a component that animates the words in a heading.
const FancyHeading = (props: ComponentProps<typeof Heading>) => {
  const words = Children.toArray(props.children);
  const direction = useDirection();

  const variants: Variants = {
    hidden: { y: '100%' },
    visible: (custom: number) => ({
      y: 0,
      transition: {
        ...springs.settle,
        delay: stagger.loose * custom,
      },
    }),
  };

  let animationIndex = 0;

  const renderText = (text: string, outerIndex: number) =>
    text.split('\n').flatMap((line, lineIndex, lines) => {
      const lineWords = headingWordUnits(line, direction).map(
        (word, wordIndex) => {
          const custom = animationIndex++;

          return (
            <span
              key={`${outerIndex}-${lineIndex}-${wordIndex}`}
              className="relative top-[-0.75em] mb-[-1em] inline-block overflow-hidden"
            >
              <motion.span
                custom={custom}
                variants={variants}
                initial="hidden"
                animate="visible"
                className="inline-block"
              >
                {word}&nbsp;
              </motion.span>
            </span>
          );
        },
      );

      if (lineIndex === lines.length - 1) return lineWords;

      return [...lineWords, <br key={`${outerIndex}-${lineIndex}-break`} />];
    });

  return (
    <Heading {...props}>
      {words.map((word, index) =>
        typeof word === 'string' ? (
          renderText(word, index)
        ) : (
          <motion.span
            key={index}
            // oxlint-disable-next-line react/immutability -- `renderText` is called only while this component renders, so the count never changes after the render
            custom={animationIndex++}
            variants={variants}
            initial="hidden"
            animate="visible"
            className="inline-block"
          >
            {word}
          </motion.span>
        ),
      )}
    </Heading>
  );
};

export default FancyHeading;
