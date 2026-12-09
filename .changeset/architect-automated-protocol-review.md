---
'@codaco/architect': minor
---

Architect has a new experimental feature, **Automated Protocol Review**, which
asks an AI model to look for problems in your protocol and suggest fixes.

- A new **Experimental features** page, opened from the flask icon at the end
  of the navigation bar, is where you turn the feature on for a protocol.
  Experimental features may change or be removed at short notice.
- With it on, the Stages screen has a **Review protocol** button. Each time
  you ask for a review, it says what will be sent, then asks for a synopsis of
  your study, who takes part and how the interview is administered, and your
  research questions. Research questions are optional but recommended: without
  them the problems found are less specific. These study details are saved in
  the protocol and filled in for you the next time, to check or change.
- A review looks at the protocol's structure, its node and edge types,
  attributes and forms, skip logic and filters, wording, and the burden on
  participants, and lists the problems it finds, most serious first.
- You go through the problems one at a time and choose **Fix for me**, which
  changes the protocol straight away and can be undone, **I will fix this**,
  which keeps the problem on your list with a link to where it is, or
  **Dismiss**. A fix is only offered while it still fits your protocol and
  leaves it valid. A fix changes only your stages and codebook, and writes
  text only in the protocol's default language: translations into your other
  languages are left as they were, and a notice reminds you to check them.
- **Dismiss review** removes a review when you have finished with it, so that
  you can ask for a new one.
- The review and your choices are kept in your browser, beside the protocol.
  They are not part of the protocol file.
- You choose which model writes each review: Claude Opus 5.5, made by
  Anthropic, GPT-6.1 Sol, made by OpenAI, or a model of your own.
- A review by Claude or GPT needs an internet connection. It sends the
  protocol and your study details to a Network Canvas service, which passes
  them to the provider of the model you chose. Images, video, audio, other
  resources and any API keys saved in the protocol are never sent. Check that
  your IRB or ethics review body permits this before you use the feature.
- **Your own model** is one you run yourself or that your institution
  provides, for example with Ollama or LM Studio: anything with an
  OpenAI-compatible API that accepts requests from a web page. You give its
  address, the model's name and an API key if it needs one, and can test the
  connection before you start. The protocol and your study details then go
  straight from your browser to that address, and never through the Network
  Canvas service; the review is not shared with the team, and the hourly limit
  and budgets do not apply. The address, model name and key are kept in your
  browser only. A model on your own computer also works offline. To allow
  this, Architect may now connect to any `https` address and to `localhost`.
- **Share this review with the Network Canvas team** is ticked unless you
  untick it. While it is ticked, the team keeps a copy of your study details,
  your protocol, and the review's findings and suggested fixes, with which
  model wrote the review, when, and the language you use Architect in. Files
  in your protocol and the values of saved API keys are not included, only
  their names, and nothing is added that identifies you or your browser. The
  copy is deleted automatically 90 days after the review and cannot be
  removed sooner. It is used only to improve this feature. Unticked, the
  service keeps nothing.
- Under any review, shared or not, each problem asks whether it was
  **Useful** or **Not useful**, and why not, and **Leave feedback on this
  review** lets you tell the team what you thought of the review. Answers go
  to the team without the text of the problems and without anything that
  identifies you or your browser. Both are optional. If written feedback
  cannot be sent, Architect says so and keeps what you wrote.
- The service is free and limited: 5 reviews an hour for each browser, and a
  daily and a monthly budget for each provider, shared by everyone who uses
  it. A provider whose budget is spent is greyed out until it starts again,
  and the other can still write your review. Architect tells you when a limit
  is reached and when you can review again.
