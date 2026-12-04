'use client';

import type { JSONContent } from '@tiptap/react';
import { type ComponentPropsWithoutRef, Fragment, type ReactNode } from 'react';

import { linkAddress } from './linkAddress';
import { NativeLink } from './NativeLink';
import { headingVariants } from './typography/Heading';
import { paragraphVariants } from './typography/Paragraph';

// Get the classes from the typography components
const paragraphClasses = paragraphVariants();
const h1Classes = headingVariants({ level: 'h1' });
const h2Classes = headingVariants({ level: 'h2' });
const h3Classes = headingVariants({ level: 'h3' });
const h4Classes = headingVariants({ level: 'h4' });

const headingClassMap: Record<number, string> = {
  1: h1Classes,
  2: h2Classes,
  3: h3Classes,
  4: h4Classes,
};

const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

const listClasses = {
  bullet: 'ms-8 list-disc [&>li]:not-last:mb-2',
  ordered: 'ms-8 list-decimal [&>li]:not-last:mb-2',
};

const linkAttributeWithDefault = (
  value: string | null | undefined,
  fallback: string,
): string | undefined => {
  if (value === undefined) {
    return fallback;
  }

  return value ?? undefined;
};

type TextMark = NonNullable<JSONContent['marks']>[number];

// Mark attributes arrive untyped from the stored document: keep strings, keep
// an explicit null (which means "omit the attribute"), and treat anything else
// as absent.
const stringAttr = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const nullableStringAttr = (value: unknown): string | null | undefined =>
  value === null ? null : stringAttr(value);

type RichTextRendererProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'content'
> & {
  content?: JSONContent;
};

function renderMarks(text: string, marks?: TextMark[]): ReactNode {
  if (!marks || marks.length === 0) {
    return text;
  }

  return marks.reduce<ReactNode>((acc, mark, index) => {
    const key = `mark-${mark.type}-${index}`;
    switch (mark.type) {
      case 'bold':
        return <strong key={key}>{acc}</strong>;
      case 'italic':
        return <em key={key}>{acc}</em>;
      case 'code':
        return (
          <code key={key} className="rounded bg-current/10 px-1 py-0.5">
            {acc}
          </code>
        );
      case 'strike':
        return <s key={key}>{acc}</s>;
      case 'underline':
        return <u key={key}>{acc}</u>;
      case 'link': {
        const attrs = mark.attrs;
        const href = linkAddress(stringAttr(attrs?.href));

        return href ? (
          <NativeLink
            key={key}
            href={href}
            target={linkAttributeWithDefault(
              nullableStringAttr(attrs?.target),
              '_blank',
            )}
            rel={linkAttributeWithDefault(
              nullableStringAttr(attrs?.rel),
              'noopener noreferrer',
            )}
            title={stringAttr(attrs?.title)}
          >
            {acc}
          </NativeLink>
        ) : (
          acc
        );
      }
      default:
        return acc;
    }
  }, text);
}

function renderNode(node: JSONContent, index: number): ReactNode {
  const key = `${node.type}-${index}`;

  switch (node.type) {
    case undefined:
      return null;

    case 'doc':
      return node.content?.map((child, i) => renderNode(child, i));

    case 'paragraph':
      return (
        <p key={key} className={paragraphClasses}>
          {node.content?.map((child, i) => renderNode(child, i))}
        </p>
      );

    case 'heading': {
      const rawLevel = Number(node.attrs?.level ?? 1);
      const level =
        Number.isInteger(rawLevel) && rawLevel >= 1 && rawLevel <= 6
          ? rawLevel
          : 1;
      const Tag = HEADING_TAGS[level - 1] ?? 'h1';
      const className = headingClassMap[level] ?? h1Classes;
      return (
        <Tag key={key} className={className}>
          {node.content?.map((child, i) => renderNode(child, i))}
        </Tag>
      );
    }

    case 'bulletList':
      return (
        <ul key={key} className={listClasses.bullet}>
          {node.content?.map((child, i) => renderNode(child, i))}
        </ul>
      );

    case 'orderedList':
      return (
        <ol key={key} className={listClasses.ordered}>
          {node.content?.map((child, i) => renderNode(child, i))}
        </ol>
      );

    case 'listItem':
      return (
        <li key={key}>
          {node.content?.map((child, i) => renderNode(child, i))}
        </li>
      );

    case 'horizontalRule':
      // Drawn by the theme's own rule for `hr`, as the interview draws it.
      return <hr key={key} />;

    case 'text':
      return (
        <Fragment key={key}>
          {renderMarks(node.text ?? '', node.marks)}
        </Fragment>
      );

    case 'hardBreak':
      return <br key={key} />;

    default:
      // For unknown node types, try to render children if they exist
      if (node.content) {
        return node.content.map((child, i) => renderNode(child, i));
      }
      return null;
  }
}

export default function RichTextRenderer({
  content,
  className,
  ...props
}: RichTextRendererProps) {
  if (!content) {
    return null;
  }

  return (
    <div className={className} {...props}>
      {renderNode(content, 0)}
    </div>
  );
}
