---
'@codaco/fresco-ui': minor
'@codaco/shared-consts': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
---

Architect and Interviewer have a Feedback button. In Architect it is an icon that floats in the bottom corner of the window; in Interviewer it is in the top bar. It opens a form, attached to the button, that sends your feedback privately to the Network Canvas team, with your email if you would like a reply. Without an email, your feedback is anonymous. It never carries the installation ID, and in Interviewer it is sent whether or not analytics are turned on. Every Feedback button in an app opens the same draft, so closing the form, or the menu that contains the button, does not lose what you wrote. You can write with lists and bold or italic text. If it cannot be sent, the form keeps what you wrote so you can try again. In `@codaco/fresco-ui`, the new `navigation/FeedbackDialog` component draws the button and the form, which opens in a popover attached to the button; in `@codaco/shared-consts`, `appFeedbackSurvey` sends the feedback as a PostHog survey response and `sendAnonymousPostHogEvent` delivers it without posthog-js.
