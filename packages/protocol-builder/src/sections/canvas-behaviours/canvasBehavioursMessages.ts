import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * What a canvas interface says about how it arranges its nodes.
 *
 * One file rather than descriptors beside the markup, which is the rule
 * elsewhere in this package, because the section and the control it renders
 * are two files and the cards' words are one decision: a translator reading
 * "Manual mode" needs the sentence under it in front of them.
 */
export const canvasBehavioursMessages = defineMessages({
  layoutModeLabel: {
    id: 'protocolBuilder.networkCanvas.layoutModeLabel',
    defaultMessage: 'Layout mode',
    description:
      'Label of the control choosing between manual and automatic node layout.',
  },
  layoutModeHint: {
    id: 'protocolBuilder.networkCanvas.layoutModeHint',
    defaultMessage:
      'Choose between a participant-driven layout ("manual mode") or an automatic layout based on physical forces ("automatic mode") depending on the needs of your study.',
    description:
      'Guidance under the layout-mode control of a sociogram stage, read by the researcher designing the stage. The control has two options, Manual mode and Automatic mode. In manual mode the participant drags nodes into place; in automatic mode the stage arranges nodes with a simulation of physical forces that pull connected nodes together and push the others apart.',
  },
  layoutModeManualLabel: {
    id: 'protocolBuilder.networkCanvas.layoutModeManualLabel',
    defaultMessage: 'Manual mode',
    description:
      'Name of the choice where the stage does not arrange nodes at all and the participant places every one of them by hand. Offered as one of two cards; the sentence under it is layoutModeManualDescription.',
  },
  layoutModeManualDescription: {
    id: 'protocolBuilder.networkCanvas.layoutModeManualDescription',
    defaultMessage:
      'Places all nodes in a "bucket" at the bottom of the screen, from which the participant drags each one to where they want it.',
    description:
      'Says what the participant sees in manual layout mode. The "bucket" is the holding area at the foot of the canvas that unplaced nodes wait in; the quotation marks are in the English because it is a nickname for that area rather than a formal name.',
  },
  layoutModeAutomaticLabel: {
    id: 'protocolBuilder.networkCanvas.layoutModeAutomaticLabel',
    defaultMessage: 'Automatic mode',
    description:
      'Name of the choice where the stage arranges the nodes itself before the participant touches them. Offered as one of two cards; the sentence under it is layoutModeAutomaticDescription.',
  },
  layoutModeAutomaticDescription: {
    id: 'protocolBuilder.networkCanvas.layoutModeAutomaticDescription',
    defaultMessage:
      'Positions nodes when the stage first opens by simulating physical forces such as attraction and repulsion. The participant can pause and resume the simulation. While it is paused, they can also move nodes during any prompt that lets them position nodes.',
    description:
      "Says what the participant sees in automatic layout mode. A stage is one step of an interview; the simulation runs on the canvas while the participant watches. A prompt lets the participant position nodes in the Position nodes task, and in the other tasks unless the researcher turns that off. It appears under the Automatic mode card in the Layout section of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
});
