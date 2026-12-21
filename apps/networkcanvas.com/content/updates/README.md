# Updates

Entries on the Updates page (`/updates`). Each update is a row in
`../updates.csv` plus an English Markdown file in this folder. Each other site
language has a translation of the English file.

## The row

`../updates.csv` contains what is the same in every language:

| column       | value                                                                                |
| ------------ | ------------------------------------------------------------------------------------ |
| `id`         | URL slug, also the page anchor (`/updates#<id>`)                                     |
| `date`       | `YYYY-MM-DD`, or `YYYY-MM` / `YYYY` when only the month or year is known (see below) |
| `prominence` | `launch`, `featured`, `normal` or `mini` (see below)                                 |
| `link`       | announcement page on this site; required for `launch`, else empty                    |

Date older updates only as precisely as is known: the page shows `2013` as
just the year and `2016-07` as Jul 2016. Updates appear newest first; within a
year, a year-only update comes after the year's dated ones.

## The text

Write the update in English, in `<id>.en-US.md`. A pull request that adds or
changes an update changes only this file. Agents never write the translations.

The translations are the `<id>.<locale>.md` files for the other site locales:
`es`, `zh-Hans`, `zh-Hant`, `de`, `nl`, `pt-BR`, `it`, `fr` and `ar`. They are
written in the translation pass before the website is released (see
"Translations" in [`RELEASING.md`](../../RELEASING.md)). Until then, the site
shows the English update in each language that has no translation of it.
`en-GB` is optional and falls back to `en-US`; add it only where British
spelling differs.

Each translation starts with a `translatedFrom` field, which records the
English file that it was translated from. `pnpm translations:stamp` writes this
field, so do not edit it by hand.

```md
# Title

Summary, in Markdown.

<!-- more -->

Details that expand below the summary, in Markdown.
```

## Prominence

Prominence sets how much of the page an update takes. Readers never see it.

| prominence | illustration | summary  | details (`<!-- more -->`) | link     |
| ---------- | ------------ | -------- | ------------------------- | -------- |
| `launch`   | required     | required | not allowed               | required |
| `featured` | required     | required | optional                  | —        |
| `normal`   | —            | required | not allowed               | —        |
| `mini`     | —            | —        | not allowed               | —        |

A link a `featured` or `normal` update needs goes in its text. Illustrations
are React components mapped by `id` in
`components/updates/illustrations/updateIllustrations.ts`.

The newest five updates also run in the homepage's Latest News ticker, which
shows each title and links to `/updates#<id>`.

The site will not build if a row or an English file breaks these rules. If a
translation breaks them, the translation tests report it, and the site shows
the English update instead.
