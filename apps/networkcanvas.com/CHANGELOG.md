# networkcanvas.com

## 0.12.0

### Minor Changes

- The page about the summer update now shows a drawing of each new interface in place of a screenshot.

## 0.11.5

### Patch Changes

- On the Brazilian Portuguese Summer 2026 update page, the Family Pedigree interface card now uses the same term for nomination as the apps ("perguntas de indicação sobre doenças") when it describes the optional step that asks which relatives have a disease. The card previously used "nomeação", which reads as giving something a name or appointing someone.
- In a browser too old for the site, such as Chrome before version 119, the website now shows a message asking you to update your browser, instead of an error. The message is in the language of the page you opened.

## 0.11.4

### Patch Changes

- Add a 2026 conference abstract to the publications list. The study used Network Canvas to collect egocentric social network data: Beauchamps et al., "P-971. DigiPrEP: A Social Network-Based Approach to Disseminating a Culturally Tailored Digital Intervention to Improve Bundled PrEP and Gender-Affirming Therapy Uptake Among Black and Latina Transgender Women" (_Open Forum Infectious Diseases_).

## 0.11.3

### Patch Changes

- The destination cards on the summer update page now rise on hover with the same spring as other cards.
- Add a 2026 doctoral thesis that collected its social network data with Network Canvas to the publications list: Mukoka, "The role of social network approaches in Public Health interventions" (London School of Hygiene & Tropical Medicine).

## 0.11.2

### Patch Changes

- The website uses far less of your computer's processor and graphics card while a page is open. Its moving background was being redrawn in full for every frame, on every page that shows it, for as long as the tab was visible; it is now drawn once, and only its moving parts are updated. The news ticker on the homepage, the illustrations on the Updates page and the animated title on the Summer 2026 update page also do less work, and stop altogether once they are scrolled out of view. Everything looks and moves as it did. Measured on a 120Hz display, an idle homepage went from about three quarters of a processor core to between a sixth and a third.
- Add three 2026 studies that collected their data with Network Canvas to the publications list: Zhang et al., "Beyond generalizations: Understanding adolescent social networks in American Indian communities" (PLOS One); Wagner et al., "Correlates of cervical cancer screening among social network members of screened women in Uganda" (PEC Global); and Windzio and Josupeit, "How Social Milieus Evaluate Each Other. Effects of Mentality on Inter-group Politics" (Zeitschrift für Soziologie).

## 0.11.1

### Patch Changes

- In eight Protocol Gallery protocols (GATE, KAYA, ROBUST, Sixhumene waves 1 to 3, Test-to-PrEP and UK-JCOIN-I), the publication citation on the first information screen now shows a single working link to the paper. It previously showed the address twice in brackets, and the first copy led to a "page not found" error.
- The language picker no longer shows an "Interface language" heading above its list of languages. Screen readers still announce the picker as "Interface language".
- Text that only a screen reader reads, such as the language menu's name and the names of icon-only buttons, is now English in every language, and is marked `lang="en"` where that does not also mark translated text, so a screen reader reads it in an English voice. Visible text, placeholders and tooltips stay translated.
- Align the French website with the shared French glossary: gender-neutral wording for participants and research teams in the Updates pages, "importer" for bringing a protocol or file into Architect and Interviewer, consistent terms with the apps, and no-break spaces before French high punctuation.
- The Grants section now lists five current funded studies that use Network Canvas, each with its institution's logo, its principal investigators and a link to its NIH RePORTER record, in every website language. The link for the opioid treatment study (GATE) now opens that study's record; it previously opened a different grant.
- Add studies using Network Canvas to assess enhanced HIV prevention network outreach in the US South and to map social support among perinatal people with opioid use disorder.

## 0.11.0

### Minor Changes

- networkcanvas.com is now available in Arabic (العربية) at `/ar/`, read right
  to left: every page, the news posts, and the grant, team and publication
  details. Visitors whose browser prefers Arabic, wherever they are, are sent
  there automatically. The Arabic has been checked by reverse translation and
  not yet reviewed by a native speaker.

## 0.10.0

### Minor Changes

- The homepage's headings and Tools cards come in more cleanly.

  - **Section headings** rise in word by word when they come into view, and then
    stay.
  - **Tools**: the Architect, Interviewer and Fresco cards open as the thread
    reaches them, and close again as you scroll back up.
  - The label shown when you point at a paper in the publications network has
    more space around its title.

  With reduced motion turned on, headings fade in without moving, and links
  within the page jump straight to where they lead instead of gliding there.

- The last three sections of the homepage have a new look.

  - **Core Team**: each team member now has a portrait card. A thread draws
    through the cards as you scroll, lighting a dot on each card as it reaches
    it, and ends at a panel listing the Scientific Advisors. On a phone the cards
    stack and the thread runs down their left side.
  - **Institutions**: the Northwestern, Oxford and Complex Data Collective logos
    now sit in a band of their own between two lines, larger and easier to read,
    with the text about the project's funding and ownership below. In the dark
    theme the logos take the colour of the text so they stay visible.
  - **What next?**: documentation and the community forum are now two large
    panels side by side, each with a small drawing. Collaboration follows as a
    smaller row, and the mailing list sign-up appears as a letter rising out of
    an envelope. Each panel's button has its own colour.

  If your device is set to reduce motion, the thread is drawn in full straight
  away with every dot lit, and the logos, drawings and letter appear in place
  without moving.

### Patch Changes

- Add a new publication about mental-health self-diagnosis that used Network Canvas to collect personal-network data.
- Text marked as Arabic is now set in Readex Pro, a typeface the site serves itself, so it
  looks the same on every device. The file is fetched only by a page that shows
  Arabic, and text in every other language is unchanged.
- Describe schema compatibility on the Get Started page as "latest schema" and "older schema" instead of naming schema version numbers, in every language.
- Address Spanish-speaking readers with the informal "tú" throughout the website, matching the Spanish in Architect, Interviewer and Fresco.

## 0.9.0

### Minor Changes

- Four sections of the homepage are redesigned, with animation that follows
  the page as you scroll. With reduced motion turned on, each section shows its
  finished state without moving.

  - **Tools**: a single thread runs down the section. It reaches Architect, where
    a study is designed, then splits toward Interviewer (in person) and Fresco
    (on the web), and the two strands meet again in the network both of them
    collect. Each tool's card opens out of the thread as it arrives.
  - **Design Principles**: one illustration stays beside the five principles
    and changes as you read each one. A plain network takes on types, turns into
    an interview between two speech bubbles, lines up into an ordered list, flows
    through the steps of a study, and ends as a community of people grouped by
    institution.
  - **Grants**: the grants form a stack of cards that settle on top of one
    another as you scroll, with each funder's logo sized to look balanced
    against the others.
  - **Recent Publications**: the eight newest publications are shown as cards.
    On wider screens they sit beside a network that joins every publication to
    its authors, and the publication you are reading is highlighted in it. A new
    introduction and a final card link to the full list, giving the number of
    publications and authors. The section is translated into every language the
    website offers.

### Patch Changes

- A protocol previewed from the protocol gallery is shown in one language,
  including its buttons and messages, chosen from the protocol's own languages.
- The language chosen in the site's language switcher is now kept for every
  Network Canvas website on networkcanvas.com, including the protocol gallery,
  rather than for one host. The site's language is chosen with the same
  negotiation as the apps.
- The Classic download buttons on Get Started, the "Documentation" buttons on the
  Summer 2026 update and the "Home page" button on the error page are now filled
  buttons rather than outlines.

## 0.8.0

### Minor Changes

- In the protocol gallery, each stage in a protocol's stage list now shows its stage type's icon in a coloured badge, and the stage bars on gallery cards use the stage colours Architect now uses.
- Protocol previews in the gallery now run schema 9 protocols, the protocol
  version that lets names be written in any language and text be translated, and
  upgrade older gallery protocols to it before they open. A translated protocol
  opens in the first of your browser's languages that it offers, and its
  language chooser stage lets you switch. Stage lists show stage names in the
  protocol's default language. A protocol made with a newer version of
  Network Canvas than the preview can run now says so, instead of being reported
  as invalid with an offer to try again.

  The schema note on the Get Started app cards now says the browser-based
  Architect, Interviewer and Fresco use schema 9.

### Patch Changes

- Add two publications to the list: a dissertation showing how Network Canvas supports bilingual language research, and a study of how supportive relationships persist in a sober-active recovery community.
- The brand colors Mustard, Neon Carrot, Sea Serpent, Kiwi and Paradise Pink shift slightly in hue, and Neon Coral becomes slightly lighter and less saturated, following the shared color palette used across Network Canvas. Mustard leans toward amber, Neon Carrot toward red, and Sea Serpent toward blue, so the accents, illustrations and highlights on the site's update pages look a little different.
- Add a publication evaluating Network Canvas for social network data collection among adolescent and young adult survivors of cancer.
- Menu, select and combobox items now have a small gap between them, so a run of checked or selected items no longer merges into one block.
- The protocol gallery names the new Finish Screen stage, the screen that ends
  an interview, in every language the website is available in. A gallery
  protocol's preview now ends at that stage, which the protocol carries in the
  updated protocol format.

  Finishing a preview now shows the finished text of the protocol's own Finish
  Screen, with buttons to start the preview again or go back
  to the protocol, in place of the website's separate "Preview finished" screen.
  Those buttons are labelled in the interview's language, like the rest of the
  finished screen, and follow it when it changes.

- The Updates search count is now an `<output>` element, so screen readers
  announce it as before without an added role.
- Protocol gallery previews show schema 9 stages without introduction panels.
  Forms and censuses open on their first question, and a gallery protocol
  upgraded from schema 8 shows each former introduction panel, other than an
  Ego Form's, as an Information stage just before its stage.
- Clearer translations of the protocol gallery's stage names and the Get Started
  page's note on schema versions, after blind back-translation and review.

## 0.7.0

### Minor Changes

- Add a searchable Updates page: an illustrated timeline of news from across the Network Canvas project since 2013 (software releases, funding, research papers, and workshops at Sunbelt and EUSN), linked from the site navigation and footer. The site header and footer now sit outside each page's main landmark. The homepage news ticker now shows the five newest Updates entries and links each one to its place on the Updates page; the stories it carried before are now Updates entries.

### Patch Changes

- Pages no longer re-render part of themselves on load. The footer's copyright
  year is now fixed when the site is published, instead of being read from the
  visitor's device, which could disagree with the published page and force the
  browser to rebuild it.
- A protocol preview in another language now fetches the interview's messages
  while the protocol downloads, so the interview opens without a further wait
  for its language.
- The language-detection edge function now bundles its locale matcher with the
  site instead of loading it from a third-party CDN at request time.

## 0.6.0

### Minor Changes

- networkcanvas.com is now available in Brazilian Portuguese (Português (Brasil))
  at `/pt-BR/`, including the site navigation, news, publications, grants and
  team listings. Visitors whose browser prefers Portuguese are sent there
  automatically.
- networkcanvas.com is now available in Dutch (Nederlands) at `/nl/`, including
  the site navigation, news, publications, grants and team listings. Visitors
  whose browser prefers Dutch are sent there automatically.
- networkcanvas.com is now available in French (Français) at `/fr/`, including
  the site navigation, news, publications, grants and team listings. Visitors
  whose browser prefers French, wherever they are, are sent there automatically.
- networkcanvas.com is now available in German (Deutsch) at `/de/`, including
  the site navigation, news, publications, grants and team listings. Visitors
  whose browser prefers German are sent there automatically.
- networkcanvas.com is now available in Italian (Italiano) at `/it/`, including
  the site navigation, news, publications, grants and team listings. Visitors
  whose browser prefers Italian are sent there automatically.
- networkcanvas.com is now available in Simplified Chinese (简体中文) at
  `/zh-Hans/`, including the site navigation, news, publications, grants and team
  listings. Visitors whose browser prefers Chinese are sent there automatically.
- networkcanvas.com is now available in Traditional Chinese (繁體中文) at
  `/zh-Hant/`, including the site navigation, news, publications, grants and team
  listings. Visitors whose browser prefers Chinese for Taiwan, Hong Kong or Macau
  are sent there automatically; other Chinese browser languages still go to
  `/zh-Hans/`.

### Patch Changes

- The homepage news ticker no longer breaks the page for visitors who prefer
  reduced motion.

  The ticker chose between two different layouts based on that preference, but the
  server cannot know it — so the page arrived built one way and was immediately
  re-rendered the other way. React treats that disagreement as a failure, discards
  everything it had already placed on the page and builds it again from scratch,
  which is slower and loses the benefit of sending a finished page at all.

  The ticker now arrives the same way for everyone and settles into its reduced
  version once the page is interactive. It never animates for these visitors at
  any point.

- The site now honours the operating-system "reduce motion" setting throughout.

  Motion is off by default in the animation library the site uses, so the
  preference reached only those components that had been written to ask for it
  individually. The homepage background, the hero intro, the publication rail and
  the Summer Update visuals all did ask, and were already correct. Everywhere
  else — the site header, the hero, the grants section, the Summer Update's
  entrance sequence, and every animated dialog, menu and overlay from the shared
  component library — a visitor who had asked their device for less movement
  still got the full animation.

  The preference is now applied once, for the whole site. Content that used to
  slide, travel or scale into place arrives already in position for those
  visitors, while gentle fades still play, so pages stay legible rather than
  appearing without any sense of progression.

- The site's language list now opens with a search box, so you can find your
  language by typing its name instead of scrolling through every language on
  offer.
- Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, next-intl 4.14, Motion 13.4, Lucide 1.49, the Inclusive Sans and Nunito variable fonts 5.3 and PostHog.

## 0.5.2

### Patch Changes

- Add a newly published Network Canvas study on sexual partner typologies among Latino men in Miami.
- The protocol gallery facet chips, the Get Started path and app-status labels
  and the Summer Update compatibility chips all use the shared `Badge`, so they
  share one size, weight and theme-aware colour treatment instead of hand-rolled
  approximations. The news ticker's label, which only borrowed a chip for its
  layout, is a plain label again.

## 0.5.1

### Patch Changes

- Fix the US and UK English pages of the protocol gallery at protocolgallery.networkcanvas.com, which redirected back and forth between two addresses instead of loading.

## 0.5.0

### Minor Changes

- Add a searchable, filterable protocol gallery with localized static study pages and repository-hosted protocol and codebook downloads, served from protocolgallery.networkcanvas.com.

  Each protocol's stage sequence is read from its `.netcanvas` file at build time: gallery cards show a colour-coded stage bar with stage and edge-generation counts, and study pages list every stage with its interface type. The gallery can be filtered by field of study and edge-generation method, sorted, and searched.

  Every protocol can be previewed in the browser without deploying it anywhere: the study page's "Preview in browser" action opens a popup that downloads the `.netcanvas`, migrates it to the current schema in memory, and runs it in the interview engine. Nothing entered in a preview is saved.

- The language control in the footer is now the same switcher the rest of Network
  Canvas uses. It names the language you are reading in, and opens a list of every
  language the site speaks, each written in itself.

  The list now starts with Automatic, which follows the languages your browser
  asks for and says which one that currently is. Choosing it forgets a language
  you picked earlier, so the site goes back to matching your browser — previously
  a choice could only be replaced, never undone. Choosing any language still keeps
  you on the page you were reading.

  The switcher's own wording is translated, so the list, its heading and the
  button's description are in the language of the page you are on.

### Patch Changes

- Cache fonts and other build assets in the browser, and start the fonts downloading sooner.

  The site's stylesheets, scripts and fonts were served with `Cache-Control: public, max-age=0, must-revalidate`, so every page load re-checked each of them with the server even though their filenames already change whenever their contents do. They are now cached for a year, and a repeat visit or an onward navigation loads them from disk instead of the network.

  The two fonts the site starts with are also preloaded, so they begin downloading alongside the stylesheet rather than only once it has been parsed. Together this removes the delay before text settles into its final typeface.

## 0.4.7

### Patch Changes

- The homepage's Recent Publications section now shows two rows of publication cards instead of one. The list keeps advancing as you scroll the page, and can also be scrolled by hand at any time. Also trimmed the introductory text down to the publication count and the link to the full list.

## 0.4.6

### Patch Changes

- Add two newly identified publications that used Network Canvas for network data collection.
- The hero video now plays immediately when you arrive on the homepage from another page on the site, instead of showing its still image for a moment first.

## 0.4.5

### Patch Changes

- Add a newly published Network Canvas study to the website publications list.

## 0.4.4

### Patch Changes

- Every page now marks where its content starts, so the site header's new skip
  link has somewhere to land and keyboard and screen-reader visitors can bypass
  the navigation.

## 0.4.3

### Patch Changes

- Add a new publication that used Network Canvas to map inter-organisational school networks.

## 0.4.2

### Patch Changes

- Add newly identified publications that used Network Canvas in research data collection.

## 0.4.1

### Patch Changes

- Populate PostHog's built-in app name and version metadata for Website events.

## 0.4.0

### Minor Changes

- Add a publications page listing every publication that uses Network Canvas,
  newest first, and link to it from the homepage. The page restores the full list
  that the previous site offered, including the publications that were not
  carried over when the site was rebuilt, and each entry now shows its year.

### Patch Changes

- Add a newly published Network Canvas study to the website publications list.

## 0.3.0

### Minor Changes

- Add privacy-conscious usage analytics, so we can see which pages people find
  useful and be told when a page fails to load. Analytics run only on the live
  site — never on previews or local development — and are sent through the
  project's own relay rather than to a third party directly.

## 0.2.4

### Patch Changes

- Add newly identified Network Canvas publications.

## 0.2.3

### Patch Changes

- Keep Architect Classic and Interviewer Classic installer links working when GitHub release assets change.

## 0.2.2

### Patch Changes

- Make documentation links follow the active local or deploy-preview documentation site, automate paired local site development, repair outdated documentation and publication links, and derive Classic downloads from the latest GitHub releases.

## 0.2.1

### Patch Changes

- Explain the original Classic apps and link to their downloads from the Summer 2026 update.

## 0.2.0

### Minor Changes

- Introduce a localized Summer 2026 update page for the redesigned Architect and Interviewer apps, Fresco 4.0.0, and the Schema 8 protocol format. Publish the complete announcement in English and Spanish, and refresh shared website headings, buttons, navigation, and footer composition to support it.

### Patch Changes

- Redesign the homepage design principles as wider, fully linked cards with original illustrations, and refresh the localized summer announcement copy.
- Improve the homepage with a wider recent-publications grid, a compact scientific-advisors subsection, and larger, visually balanced institution logos.
- Rename the site navigation "Docs" link to "Documentation", and calm the homepage background: the network weave now waits for the hero entrance before it appears, then eases its focus toward the viewport origin as the hero video scrolls away, with ribbons that retain their direction throughout the movement, instead of roaming between page sections as you scroll. Also reword the tools introduction to mention "apps" for survey design and interviewing, and refresh the Fresco description.
- Remove the iPhone and iPad download option for Interviewer Classic. The linked App Store listing is no longer available, and Interviewer is not intended for phones.
- Smooth the homepage background weave as visitors scroll beyond the hero.
- Publish the Summer 2026 release announcement, refresh the homepage app screenshots and latest-news ticker, and refine the shared visual treatment across the website.
- Show complete announcement screenshots in source-matched frames, localize the homepage announcement link, and keep the weave hidden until its entrance begins.
- Add scroll-linked motion to the homepage and Get Started experience, including a pinned recent-publications rail, improve responsive tool cards, prevent animation-wrapper key warnings, and restore working mailing-list subscriptions.
- Opt the marketing site into the shared fluid root-size ramp, so typography and
  spacing grow smoothly on wide and high-resolution displays while staying compact
  at standard sizes.
- Keep the background weave behind page content so translucent surfaces retain their blur during entrance animations and scrolling, while team photos remain opaque.

## 0.1.1

### Patch Changes

- Updated dependencies [02c4314]
  - @codaco/fresco-ui@2.12.2
