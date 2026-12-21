---
'@codaco/fresco-ui': minor
'@codaco/shared-consts': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
---

Architect and Interviewer have a Feedback button. In Architect it is an icon that floats in the bottom corner of the window; in Interviewer it is in the top bar. If you are signed in to the community forum, the button opens the forum in a new tab, with a new post in the Feedback & Feature Requests section for you to write and post under your own account. Otherwise, it opens a form attached to the button, where you give your post a title and write your feedback. Your feedback is then posted in the same section of the forum under an anonymous account, so the forum does not show who wrote it. If the forum refuses the post (for example, because the title is too short), the form shows the forum's reasons. If it cannot be posted for any other reason, the form keeps what you wrote so that you can try again. Every Feedback button in an app opens the same draft, so closing the form does not lose what you wrote. You can write with lists and bold or italic text. In `@codaco/fresco-ui`, the new `navigation/FeedbackDialog` component draws the button and the form. In `@codaco/shared-consts`, `postAnonymousFeedback` posts feedback through the community feedback service, and `sendAnonymousPostHogEvent` sends an event to PostHog without posthog-js.
