<!--
  Walkthrough for the "Information" stage.

  How this file becomes a walkthrough:

  - The file name is the stage type it belongs to (Information.md).
  - The "# " heading is the walkthrough's title, shown at the top of the panel.
  - Each "## " heading starts a step. Everything under it, up to the next
    "## ", is that step's body (ordinary markdown: paragraphs, lists, links,
    **bold**, images).
  - Directives are HTML comments on their own line inside a step, e.g.
    "section: prompts" wrapped in an HTML comment:
      section: <key>     highlight and scroll to the editor section with this
                         key (its data-section-key; the keys are listed in
                         protocol-builder's sections/sectionKeys.ts)
      field: <name>      within that section, highlight the field with this
                         form name instead of the whole section
      control: <name>    highlight a control outside the sections instead
                         (only "preview": the toolbar's Preview button)
      scene: <name>      play an animated scene (see scenes/sceneRegistry.ts
                         for the names)
  - Lines starting "> Do:" and "> Avoid:" render as do / don't callouts.
    Consecutive ones are grouped together.
  - A line "include: <name>" in an HTML comment, between steps, is replaced
    by the steps in shared/<name>.md. Use it for steps every stage type that
    has that section shares (skip logic, interviewer guidance and so on);
    edit those steps there, once.
  - Anything above the "# " heading (like this note) is ignored.

  Save the file and the panel updates live.
-->

# Information

## What an information stage is

<!-- scene: information-intro -->

The Information stage is a screen you can use to communicate with the participant during the interview. It can be used to explain forthcoming tasks or to give information.

It supports text, images, video and audio in the order you set.

Read the full [Information documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/information).

> Do: Use it to explain stage activities to participants to increase comprehension and engagement. This may be especially important for increasing survey accessibility.

> Avoid: Overloading the page with text. Instead, consider using other resource types to communicate information to your participants.

## Write the page heading

<!-- section: page-content -->
<!-- field: content -->

The page has no separate heading field. To give it a heading, place the cursor in the first line of the **Create or edit content** field and choose **Heading 1** from the text styles in its toolbar.

## Build the page

<!-- section: page-content -->
<!-- field: content -->
<!-- scene: information-blocks -->

The whole page is written as one document in the **Create or edit content** field. To add an image, a video or audio, place the cursor where it should go, choose **Insert** in the toolbar, and then choose **Image**, **Video** or **Audio**. You can also type `/` to open the same menu at the cursor. Each file is added as a block that you can drag to another place in the text. Everything appears from top to bottom, in the same order as in the text. The page cannot be empty, and you can add as much as you need. Participants scroll if the page is longer than the screen.

To open the settings of a block, select the block, and then choose its settings button or press Enter. To change the size of an image or a video, select it and drag the handle at its bottom corner. Audio and video start playing as soon as the page opens and repeat when they end, unless you turn off **Start playing automatically** or **Repeat when it ends**. A video that starts automatically is muted. Give each image, video and audio block a **Description**, which a screen reader reads in place of it.

> Do: Tailor the page to each participant. Choose **Insert** in the toolbar, and then **Attribute**, to show something that the participant told you earlier, such as their name. Choose **Insert**, and then **Conditional section**, to show content only to the participants to whom it applies.

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
