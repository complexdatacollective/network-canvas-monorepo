# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: translation-table-forms.spec.ts >> the translation table, for text that differs between languages >> puts one of the form's own fields in a language's text, whose question is then translated
- Location: e2e/specs/translation-table-forms.spec.ts:169:3

# Error details

```
Error: expect(locator).toHaveText(expected) failed

Locator: getByRole('dialog', { name: 'Translation table', exact: true }).getByRole('table', { name: /^Everything participants see/ }).getByRole('rowgroup').filter({ has: getByRole('rowheader', { name: /^Stage 1 · About you/ }) }).getByRole('row').filter({ has: getByRole('rowheader', { name: 'Form', exact: true }) }).getByRole('textbox', { name: /Form Spanish$/ }).locator('[data-field-question]')
Timeout: 10000ms
- Expected  - 1
+ Received  + 1

  Array [
    "¿Tu nombre?",
    "¿Tu ánimo?",
-   "No question in this language yet",
+   "Your age?",
  ]

Call log:
  - Expect "toHaveText" getByRole('dialog', { name: 'Translation table', exact: true }).getByRole('table', { name: /^Everything participants see/ }).getByRole('rowgroup').filter({ has: getByRole('rowheader', { name: /^Stage 1 · About you/ }) }).getByRole('row').filter({ has: getByRole('rowheader', { name: 'Form', exact: true }) }).getByRole('textbox', { name: /Form Spanish$/ }).locator('[data-field-question]') with timeout 10000ms
  - waiting for getByRole('dialog', { name: 'Translation table', exact: true }).getByRole('table', { name: /^Everything participants see/ }).getByRole('rowgroup').filter({ has: getByRole('rowheader', { name: /^Stage 1 · About you/ }) }).getByRole('row').filter({ has: getByRole('rowheader', { name: 'Form', exact: true }) }).getByRole('textbox', { name: /Form Spanish$/ }).locator('[data-field-question]')
    24 × locator resolved to 3 elements

```

# Page snapshot

```yaml
- generic [ref=f2e1]:
  - generic [ref=f2e2]:
    - generic [ref=f2e3]:
      - generic [ref=f2e4]:
        - status [aria-hidden] [ref=f2e5]:
          - generic [ref=f2e49]:
            - generic [ref=f2e50]: "Low data-loss risk:"
            - generic [ref=f2e51]:
              - generic [ref=f2e52]: Chromium rarely removes Network Canvas data automatically, but data stored in a browser tab is not guaranteed. Use the install icon in the browser's address bar to install Architect now and protect your protocols from being deleted.
              - button [ref=f2e53] [cursor=pointer]
        - generic [ref=f2e57]:
          - status [ref=f2e58]
          - status [ref=f2e59]
          - generic [ref=f2e60]:
            - banner [aria-hidden]:
              - generic [ref=f2e61]:
                - generic [ref=f2e62]:
                  - button [ref=f2e64] [cursor=pointer]
                  - navigation [ref=f2e67]:
                    - generic [ref=f2e68]: E2E Protocol
                - navigation [ref=f2e69]:
                  - list [ref=f2e70]:
                    - listitem [ref=f2e71]:
                      - link [ref=f2e72] [cursor=pointer]:
                        - /url: /protocol
                        - generic [ref=f2e73]: Stages
                    - listitem [ref=f2e79]:
                      - link [ref=f2e80] [cursor=pointer]:
                        - /url: /protocol/assets
                        - generic [ref=f2e81]: Resources
                    - listitem [ref=f2e88]:
                      - link [ref=f2e89] [cursor=pointer]:
                        - /url: /protocol/codebook
                        - generic [ref=f2e90]:
                          - text: Codebook
                          - generic [ref=f2e96]: (has unused attributes)
                    - listitem [ref=f2e97]:
                      - link [ref=f2e98] [cursor=pointer]:
                        - /url: /protocol/localization
                        - generic [ref=f2e100]:
                          - text: Languages
                          - generic [ref=f2e108]: (has missing translations)
                    - listitem [ref=f2e109]:
                      - link [ref=f2e110] [cursor=pointer]:
                        - /url: /protocol/summary
                        - generic [ref=f2e111]: Summary
                    - listitem [ref=f2e117]:
                      - link [ref=f2e118] [cursor=pointer]:
                        - /url: /protocol/experiments
                        - generic [ref=f2e119]: Experimental features
                    - listitem [ref=f2e123]:
                      - combobox [ref=f2e124] [cursor=pointer]:
                        - generic [ref=f2e128]: English
                      - textbox [aria-hidden] [ref=f2e131]: "{\"value\":null,\"autonym\":\"Automatic (English)\"}"
            - generic [ref=f2e132]:
              - generic [ref=f2e134]:
                - heading [level=1] [ref=f2e136]: Languages
                - paragraph [ref=f2e137]: Choose the languages participants can take the interview in, and see what still needs translating.
              - region [ref=f2e140]:
                - generic [ref=f2e142]:
                  - heading [level=3] [ref=f2e143]: Protocol languages
                  - generic [ref=f2e144]:
                    - paragraph [ref=f2e145]: "Participants can take the interview in any of these languages. Where something is not translated, they see the first of the following languages that has a translation:"
                    - list [ref=f2e146]:
                      - listitem [ref=f2e147]: "Their own language: the one they chose, or the one their browser or device is set to."
                      - listitem [ref=f2e148]: A closely related language, such as Brazilian Portuguese for a participant using European Portuguese.
                      - listitem [ref=f2e149]: Another language their browser or device lists.
                      - listitem [ref=f2e150]: The protocol’s default language.
                      - listitem [ref=f2e151]: Any other language that has a translation.
                    - paragraph [ref=f2e152]:
                      - text: Read more in
                      - link [ref=f2e153] [cursor=pointer]:
                        - /url: https://documentation.networkcanvas.com/en/design-protocols/tutorials/translating-your-protocol/#the-default-language-and-which-translation-participants-see
                        - text: Translating your protocol
                      - text: .
                - group [ref=f2e155]:
                  - generic [ref=f2e158]:
                    - generic [ref=f2e159]:
                      - generic [ref=f2e160]: Default language
                      - generic [ref=f2e161]: Participants see this language wherever there is no translation in a language they use.
                    - combobox [ref=f2e164]
                  - list [aria-hidden] [ref=f2e166]:
                    - listitem [ref=f2e167]:
                      - generic [ref=f2e168]:
                        - generic [ref=f2e169]:
                          - generic [ref=f2e170]: English
                          - generic [ref=f2e171]: en
                          - generic [ref=f2e172]: Default
                        - generic [ref=f2e173]:
                          - progressbar [ref=f2e175]: x
                          - generic [ref=f2e178]: 47 of 47 strings translated
                      - button [ref=f2e181] [cursor=pointer]
                      - button [ref=f2e185] [cursor=pointer]
                      - button [disabled] [ref=f2e189]
                    - listitem [ref=f2e193]:
                      - generic [ref=f2e194]:
                        - generic [ref=f2e195]:
                          - generic [ref=f2e196]: Spanish
                          - generic [ref=f2e197]: español
                          - generic [ref=f2e198]: es
                          - generic [ref=f2e199]: Missing translations
                        - generic [ref=f2e200]:
                          - progressbar [ref=f2e202]: x
                          - generic [ref=f2e205]: 40 of 46 strings translated
                      - button [ref=f2e206] [cursor=pointer]
                      - button [ref=f2e210] [cursor=pointer]
                      - button [ref=f2e214] [cursor=pointer]
                  - generic [aria-hidden] [ref=f2e218]:
                    - link [ref=f2e219] [cursor=pointer]:
                      - /url: /protocol/localization?table=open
                      - text: Open translation table
                    - button [ref=f2e222] [cursor=pointer]: Add languages
          - toolbar [ref=f2e226]:
            - group [ref=f2e227]:
              - button [ref=f2e228] [cursor=pointer]: Return to Stages
            - separator [ref=f2e231]
            - group [ref=f2e232]:
              - button [ref=f2e233] [cursor=pointer]: Export
      - button [ref=f2e237] [cursor=pointer]: Feedback
    - generic:
      - generic:
        - region "Notifications"
      - dialog [ref=f2e243]:
        - generic [ref=f2e244]:
          - generic [ref=f2e245]:
            - generic [ref=f2e246]:
              - heading "Translation table" [level=2] [ref=f2e247]
              - searchbox "Search translations" [ref=f2e252]
              - combobox "Translations to show" [ref=f2e254]:
                - option "All translations" [selected]
                - option "Missing in any shown language"
                - option "Missing English"
                - option "Missing Spanish"
              - button "Languages (2 of 2)" [ref=f2e255] [cursor=pointer]
              - button "Help" [ref=f2e259] [cursor=pointer]
            - generic [ref=f2e263]:
              - button "Cancel" [ref=f2e264] [cursor=pointer]
              - button "Save" [ref=f2e265] [cursor=pointer]
          - table [ref=f2e268]:
            - caption [ref=f2e269]: Everything participants see, with its translation into each of the protocol’s languages
            - rowgroup [ref=f2e274]:
              - row [ref=f2e275]:
                - columnheader "Location" [ref=f2e276]
                - columnheader "English" [ref=f2e277]:
                  - generic [ref=f2e278]:
                    - generic [ref=f2e279]:
                      - generic [ref=f2e280]: English
                      - generic [ref=f2e281]: Default
                    - generic [ref=f2e282]:
                      - progressbar [ref=f2e284]: x
                      - generic [aria-hidden] [ref=f2e287]: 47 of 47
                      - generic [ref=f2e288]: 47 of 47 translated
                - columnheader "Spanish" [ref=f2e289]:
                  - generic [ref=f2e290]:
                    - generic [ref=f2e291]: Spanish
                    - generic [ref=f2e293]:
                      - progressbar [ref=f2e295]: x
                      - generic [aria-hidden] [ref=f2e298]: 40 of 46
                      - generic [ref=f2e299]: 40 of 46 translated
            - rowgroup [ref=f2e300]:
              - row [ref=f2e301]:
                - rowheader [ref=f2e302]:
                  - generic [ref=f2e303]:
                    - text: Stage 1 ·
                    - link "About you" [ref=f2e304] [cursor=pointer]:
                      - /url: /protocol/stage/7b684052-8ce0-53cf-9d22-2c7c76b5e0ac
                    - text: · Ego Form
              - row [ref=f2e306]:
                - rowheader "Stage name" [ref=f2e307]
                - cell [ref=f2e308]:
                  - textbox "Stage 1 · About you · Ego Form Stage name English" [ref=f2e310]: About you
                - cell [ref=f2e311]:
                  - textbox "Stage 1 · About you · Ego Form Stage name Spanish" [ref=f2e313]: Sobre ti
              - row [ref=f2e314]:
                - rowheader "Form" [ref=f2e315]
                - cell "About you Tell us. Your name? Your age? Your mood? Stage 1 · About you · Ego Form Form English The question and hint of each field are translated in their own rows." [ref=f2e316]:
                  - generic [ref=f2e318]:
                    - generic [ref=f2e319]:
                      - paragraph [ref=f2e320]: About you
                      - paragraph [ref=f2e321]: Tell us.
                    - generic [ref=f2e322]: Your name?
                    - generic [ref=f2e326]: Your age?
                    - generic [ref=f2e330]: Your mood?
                  - button "Stage 1 · About you · Ego Form Form English" [ref=f2e334]
                  - paragraph [ref=f2e335]: The question and hint of each field are translated in their own rows.
                - cell [ref=f2e336]:
                  - generic [ref=f2e338]:
                    - textbox "Stage 1 · About you · Ego Form Form Spanish" [active] [ref=f2e340]:
                      - heading "Sobre ti" [level=1] [ref=f2e341]
                      - generic [ref=f2e344]:
                        - generic [ref=f2e345]: first_name
                        - generic [ref=f2e350]: ¿Tu nombre?
                      - generic [ref=f2e354]:
                        - generic [ref=f2e355]: mood
                        - generic [ref=f2e360]: ¿Tu ánimo?
                      - generic [ref=f2e364]:
                        - generic [ref=f2e365]: age
                        - generic [ref=f2e370]: Your age?
                      - paragraph [ref=f2e372]
                    - paragraph [ref=f2e376]: Press Escape to select the block that you are in. If the block has settings, press Tab to reach them, or Enter to open them. Press Control+Shift+Up Arrow or Control+Shift+Down Arrow to move the block. Press Control+Shift+F to add a field.
                    - toolbar [ref=f2e377]:
                      - generic [ref=f2e379]:
                        - group "History" [ref=f2e380]:
                          - button "Undo" [ref=f2e381] [cursor=pointer]
                          - button "Redo" [disabled] [ref=f2e385]
                        - 'button "Text style: Paragraph" [disabled] [ref=f2e391]':
                          - generic [ref=f2e392]: "Text style:"
                          - generic [ref=f2e393]: Paragraph
                        - group "Formatting" [ref=f2e396]:
                          - button "Bold" [disabled] [ref=f2e399]
                          - button "Italic" [disabled] [ref=f2e402]
                        - group "Lists" [ref=f2e405]:
                          - button "Bullet list" [disabled] [ref=f2e406]
                          - button "Numbered list" [disabled] [ref=f2e408]
                        - group "Insert a link, break or emoji" [ref=f2e412]:
                          - button "Add link" [disabled] [ref=f2e415]
                          - button "Thematic break" [ref=f2e419] [cursor=pointer]
                          - button "Insert emoji" [ref=f2e421] [cursor=pointer]
                        - group "Insert an attribute, logic, a field or a logic block" [ref=f2e425]:
                          - button "Attribute" [ref=f2e426] [cursor=pointer]
                          - button "Field" [ref=f2e432] [cursor=pointer]
                          - button "Logic" [ref=f2e438] [cursor=pointer]
                          - button "Logic block" [ref=f2e444] [cursor=pointer]
                  - paragraph [ref=f2e450]: The question and hint of each field are translated in their own rows.
              - row [ref=f2e451]:
                - rowheader "Form › first_name › Question" [ref=f2e452]
                - cell [ref=f2e453]:
                  - paragraph [ref=f2e456]: Your name?
                  - button "Stage 1 · About you · Ego Form Form › first_name › Question English" [ref=f2e457]
                - cell [ref=f2e458]:
                  - paragraph [ref=f2e461]: ¿Tu nombre?
                  - button "Stage 1 · About you · Ego Form Form › first_name › Question Spanish" [ref=f2e462]
              - row [ref=f2e463]:
                - rowheader "Form › age › Question" [ref=f2e464]
                - cell [ref=f2e465]:
                  - paragraph [ref=f2e468]: Your age?
                  - button "Stage 1 · About you · Ego Form Form › age › Question English" [ref=f2e469]
                - cell [ref=f2e470]:
                  - generic [ref=f2e471]:
                    - generic:
                      - generic:
                        - paragraph: Your age?
                      - generic [aria-hidden]: Shown in English
                      - generic: Not translated yet. Participants see it in English.
                  - button "Stage 1 · About you · Ego Form Form › age › Question Spanish" [ref=f2e472]
              - row [ref=f2e473]:
                - rowheader "Form › mood › Question" [ref=f2e474]
                - cell [ref=f2e475]:
                  - paragraph [ref=f2e478]: Your mood?
                  - button "Stage 1 · About you · Ego Form Form › mood › Question English" [ref=f2e479]
                - cell [ref=f2e480]:
                  - paragraph [ref=f2e483]: ¿Tu ánimo?
                  - button "Stage 1 · About you · Ego Form Form › mood › Question Spanish" [ref=f2e484]
            - rowgroup [ref=f2e485]:
              - row [ref=f2e486]:
                - rowheader [ref=f2e487]:
                  - generic [ref=f2e488]:
                    - text: Stage 2 ·
                    - link "Welcome" [ref=f2e489] [cursor=pointer]:
                      - /url: /protocol/stage/12b0ae97-a56b-5cd5-80f2-af1feeadc09c
                    - text: · Information
              - row [ref=f2e491]:
                - rowheader "Stage name" [ref=f2e492]
                - cell [ref=f2e493]:
                  - textbox "Stage 2 · Welcome · Information Stage name English" [ref=f2e495]: Welcome
                - cell [ref=f2e496]:
                  - textbox "Stage 2 · Welcome · Information Stage name Spanish" [ref=f2e498]: Bienvenida
              - row [ref=f2e499]:
                - rowheader "Content" [ref=f2e500]
                - cell "You seem Mood wording today. Stage 2 · Welcome · Information Content English" [ref=f2e501]:
                  - paragraph [ref=f2e505]:
                    - text: You seem
                    - generic [ref=f2e506]: Mood wording
                    - text: today.
                  - button "Stage 2 · Welcome · Information Content English" [ref=f2e510]
                - cell [ref=f2e511]:
                  - paragraph [ref=f2e515]: Hola.
                  - button "Stage 2 · Welcome · Information Content Spanish" [ref=f2e516]
            - rowgroup [ref=f2e517]:
              - row [ref=f2e518]:
                - rowheader [ref=f2e519]:
                  - generic [ref=f2e520]:
                    - text: Stage 3 ·
                    - link "Your answers" [ref=f2e521] [cursor=pointer]:
                      - /url: /protocol/stage/0a142464-c72f-54a0-8874-7078ece3efdd
                    - text: · Information
              - row [ref=f2e523]:
                - rowheader "Stage name" [ref=f2e524]:
                  - text: Stage name
                  - generic [aria-hidden] [ref=f2e525]: Needs translation
                - cell [ref=f2e526]:
                  - textbox "Stage 3 · Your answers · Information Stage name English" [ref=f2e528]: Your answers
                - cell [ref=f2e529]:
                  - generic [ref=f2e530]:
                    - generic:
                      - generic: Your answers
                      - generic [aria-hidden]: Shown in English
                      - generic: Not translated yet. Participants see it in English.
                    - textbox "Stage 3 · Your answers · Information Stage name Spanish" [ref=f2e531]
              - row [ref=f2e532]:
                - rowheader "Content" [ref=f2e533]:
                  - text: Content
                  - generic [aria-hidden] [ref=f2e534]: Needs translation
                - cell [ref=f2e535]:
                  - paragraph [ref=f2e539]: How are you
                  - button "Stage 3 · Your answers · Information Content English" [ref=f2e540]
                - cell [ref=f2e541]:
                  - generic [ref=f2e542]:
                    - generic:
                      - generic:
                        - generic:
                          - paragraph: How are you
                      - generic [aria-hidden]: Shown in English
                      - generic: Not translated yet. Participants see it in English.
                  - button "Stage 3 · Your answers · Information Content Spanish" [ref=f2e543]
            - rowgroup [ref=f2e544]:
              - row [ref=f2e545]:
                - rowheader [ref=f2e546]:
                  - generic [ref=f2e547]:
                    - text: Stage 4 ·
                    - link "Finish Interview" [ref=f2e548] [cursor=pointer]:
                      - /url: /protocol/stage/3182eecf-0a4c-42d4-9826-c575943d0d69
                    - text: · Finish Screen
              - row [ref=f2e550]:
                - rowheader "Stage name" [ref=f2e551]
                - cell [ref=f2e552]:
                  - textbox "Stage 4 · Finish Interview · Finish Screen Stage name English" [ref=f2e554]: Finish Interview
                - cell [ref=f2e555]:
                  - textbox "Stage 4 · Finish Interview · Finish Screen Stage name Spanish" [ref=f2e557]: Finalizar entrevista
              - row [ref=f2e558]:
                - rowheader "Closing screen › Closing text" [ref=f2e559]
                - cell [ref=f2e560]:
                  - generic [ref=f2e563]:
                    - paragraph [ref=f2e564]: Finish Interview
                    - paragraph [ref=f2e565]: You have reached the end of the interview. If you are satisfied with the information you have entered, you may finish the interview now.
                  - button "Stage 4 · Finish Interview · Finish Screen Closing screen › Closing text English" [ref=f2e566]
                - cell [ref=f2e567]:
                  - generic [ref=f2e570]:
                    - paragraph [ref=f2e571]: Finalizar entrevista
                    - paragraph [ref=f2e572]: Has llegado al final de la entrevista. Si estás conforme con la información que has introducido, puedes finalizar la entrevista ahora.
                  - button "Stage 4 · Finish Interview · Finish Screen Closing screen › Closing text Spanish" [ref=f2e573]
              - row [ref=f2e574]:
                - rowheader "Finished screen › Finished text" [ref=f2e575]
                - cell [ref=f2e576]:
                  - generic [ref=f2e579]:
                    - paragraph [ref=f2e580]: Interview Finished
                    - paragraph [ref=f2e581]: Thank you for participating!
                  - button "Stage 4 · Finish Interview · Finish Screen Finished screen › Finished text English" [ref=f2e582]
                - cell [ref=f2e583]:
                  - generic [ref=f2e586]:
                    - paragraph [ref=f2e587]: Entrevista finalizada
                    - paragraph [ref=f2e588]: ¡Gracias por participar!
                  - button "Stage 4 · Finish Interview · Finish Screen Finished screen › Finished text Spanish" [ref=f2e589]
              - row [ref=f2e590]:
                - rowheader "Customize built-in wording › Finish button" [ref=f2e591]
                - cell [ref=f2e592]:
                  - paragraph [ref=f2e595]: Finish
                  - button "Stage 4 · Finish Interview · Finish Screen Customize built-in wording › Finish button English" [ref=f2e596]
                - cell [ref=f2e597]:
                  - paragraph [ref=f2e600]: Finalizar
                  - button "Stage 4 · Finish Interview · Finish Screen Customize built-in wording › Finish button Spanish" [ref=f2e601]
              - row [ref=f2e602]:
                - rowheader "Customize built-in wording › Confirmation question" [ref=f2e603]
                - cell [ref=f2e604]:
                  - paragraph [ref=f2e607]: Are you sure you want to finish the interview?
                  - button "Stage 4 · Finish Interview · Finish Screen Customize built-in wording › Confirmation question English" [ref=f2e608]
                - cell [ref=f2e609]:
                  - paragraph [ref=f2e612]: ¿Seguro que quieres finalizar la entrevista?
                  - button "Stage 4 · Finish Interview · Finish Screen Customize built-in wording › Confirmation question Spanish" [ref=f2e613]
              - row [ref=f2e614]:
                - rowheader "Customize built-in wording › If finishing fails" [ref=f2e615]
                - cell [ref=f2e616]:
                  - paragraph [ref=f2e619]: The interview could not be finished. Please try again. If the problem continues, contact the study organizer.
                  - button "Stage 4 · Finish Interview · Finish Screen Customize built-in wording › If finishing fails English" [ref=f2e620]
                - cell [ref=f2e621]:
                  - paragraph [ref=f2e624]: No se pudo finalizar la entrevista. Inténtalo de nuevo. Si el problema continúa, ponte en contacto con la persona que organiza el estudio.
                  - button "Stage 4 · Finish Interview · Finish Screen Customize built-in wording › If finishing fails Spanish" [ref=f2e625]
            - rowgroup [ref=f2e626]:
              - row [ref=f2e627]:
                - rowheader [ref=f2e628]:
                  - generic [ref=f2e629]:
                    - text: Codebook ·
                    - link "Participant" [ref=f2e630] [cursor=pointer]:
                      - /url: /protocol/codebook
              - row [ref=f2e632]:
                - rowheader "Dynamic attribute › Mood wording" [ref=f2e633]:
                  - text: Dynamic attribute › Mood wording
                  - generic [aria-hidden] [ref=f2e634]: Needs translation
                - 'cell "Different wording for each answer: mood If not known well Happy happy Sad sad Calm calm Any other answer well Codebook · Participant Dynamic attribute › Mood wording English" [ref=f2e635]':
                  - generic [ref=f2e638]:
                    - generic [ref=f2e639]:
                      - text: "Different wording for each answer:"
                      - generic [ref=f2e640]: mood
                    - generic [ref=f2e644]:
                      - generic [ref=f2e645]: If not known
                      - paragraph [ref=f2e648]: well
                    - generic [ref=f2e649]:
                      - generic [ref=f2e650]: Happy
                      - paragraph [ref=f2e653]: happy
                    - generic [ref=f2e654]:
                      - generic [ref=f2e655]: Sad
                      - paragraph [ref=f2e658]: sad
                    - generic [ref=f2e659]:
                      - generic [ref=f2e660]: Calm
                      - paragraph [ref=f2e663]: calm
                    - generic [ref=f2e664]:
                      - generic [ref=f2e665]: Any other answer
                      - paragraph [ref=f2e668]: well
                  - button "Codebook · Participant Dynamic attribute › Mood wording English" [ref=f2e669]
                - cell [ref=f2e670]:
                  - generic [ref=f2e671]:
                    - generic:
                      - generic:
                        - generic:
                          - generic:
                            - text: "Different wording for each answer:"
                            - generic: mood
                          - generic:
                            - generic: If not known
                            - generic: Not translated yet.
                          - generic:
                            - generic: Happy
                            - generic: Not translated yet.
                          - generic:
                            - generic: Sad
                            - generic: Not translated yet.
                          - generic:
                            - generic: Calm
                            - generic: Not translated yet.
                          - generic:
                            - generic: Any other answer
                            - generic: Not translated yet.
                      - generic: Not translated yet. Participants see it in English.
                  - button "Codebook · Participant Dynamic attribute › Mood wording Spanish" [ref=f2e672]
              - row [ref=f2e673]:
                - rowheader "mood › Option 1 label" [ref=f2e674]:
                  - text: mood › Option 1 label
                  - generic [aria-hidden] [ref=f2e675]: Needs translation
                - cell [ref=f2e676]:
                  - paragraph [ref=f2e679]: Happy
                  - button "Codebook · Participant mood › Option 1 label English" [ref=f2e680]
                - cell [ref=f2e681]:
                  - generic [ref=f2e682]:
                    - generic:
                      - generic:
                        - paragraph: Happy
                      - generic [aria-hidden]: Shown in English
                      - generic: Not translated yet. Participants see it in English.
                  - button "Codebook · Participant mood › Option 1 label Spanish" [ref=f2e683]
              - row [ref=f2e684]:
                - rowheader "mood › Option 2 label" [ref=f2e685]:
                  - text: mood › Option 2 label
                  - generic [aria-hidden] [ref=f2e686]: Needs translation
                - cell [ref=f2e687]:
                  - paragraph [ref=f2e690]: Sad
                  - button "Codebook · Participant mood › Option 2 label English" [ref=f2e691]
                - cell [ref=f2e692]:
                  - generic [ref=f2e693]:
                    - generic:
                      - generic:
                        - paragraph: Sad
                      - generic [aria-hidden]: Shown in English
                      - generic: Not translated yet. Participants see it in English.
                  - button "Codebook · Participant mood › Option 2 label Spanish" [ref=f2e694]
              - row [ref=f2e695]:
                - rowheader "mood › Option 3 label" [ref=f2e696]:
                  - text: mood › Option 3 label
                  - generic [aria-hidden] [ref=f2e697]: Needs translation
                - cell [ref=f2e698]:
                  - paragraph [ref=f2e701]: Calm
                  - button "Codebook · Participant mood › Option 3 label English" [ref=f2e702]
                - cell [ref=f2e703]:
                  - generic [ref=f2e704]:
                    - generic:
                      - generic:
                        - paragraph: Calm
                      - generic [aria-hidden]: Shown in English
                      - generic: Not translated yet. Participants see it in English.
                  - button "Codebook · Participant mood › Option 3 label Spanish" [ref=f2e705]
            - rowgroup [ref=f2e706]:
              - row [ref=f2e707]:
                - rowheader "Interview text" [ref=f2e708]
              - row [ref=f2e710]:
                - rowheader "Interview navigation › Exit button" [ref=f2e711]
                - cell [ref=f2e712]:
                  - paragraph [ref=f2e715]: Exit interview
                  - button "Interview text Interview navigation › Exit button English" [ref=f2e716]
                - cell [ref=f2e717]:
                  - paragraph [ref=f2e720]: Salir de la entrevista
                  - button "Interview text Interview navigation › Exit button Spanish" [ref=f2e721]
              - row [ref=f2e722]:
                - rowheader "Interview navigation › Exit explanation" [ref=f2e723]
                - cell [ref=f2e724]:
                  - paragraph [ref=f2e727]: Your answers so far will be saved and you can continue later.
                  - button "Interview text Interview navigation › Exit explanation English" [ref=f2e728]
                - cell [ref=f2e729]:
                  - paragraph [ref=f2e732]: Tus respuestas hasta ahora se guardarán y podrás continuar más adelante.
                  - button "Interview text Interview navigation › Exit explanation Spanish" [ref=f2e733]
              - row [ref=f2e734]:
                - rowheader "Interview navigation › Back button" [ref=f2e735]
                - cell [ref=f2e736]:
                  - paragraph [ref=f2e739]: Back
                  - button "Interview text Interview navigation › Back button English" [ref=f2e740]
                - cell [ref=f2e741]:
                  - paragraph [ref=f2e744]: Volver
                  - button "Interview text Interview navigation › Back button Spanish" [ref=f2e745]
              - row [ref=f2e746]:
                - rowheader "Interview navigation › Continue button" [ref=f2e747]
                - cell [ref=f2e748]:
                  - paragraph [ref=f2e751]: Continue
                  - button "Interview text Interview navigation › Continue button English" [ref=f2e752]
                - cell [ref=f2e753]:
                  - paragraph [ref=f2e756]: Continuar
                  - button "Interview text Interview navigation › Continue button Spanish" [ref=f2e757]
              - row [ref=f2e758]:
                - rowheader "Interview navigation › Exit failed message" [ref=f2e759]
                - cell [ref=f2e760]:
                  - paragraph [ref=f2e763]: Your answers could not be saved, so the interview has not been closed. Please try again. If the problem continues, contact the study organizer.
                  - button "Interview text Interview navigation › Exit failed message English" [ref=f2e764]
                - cell [ref=f2e765]:
                  - paragraph [ref=f2e768]: No se pudieron guardar tus respuestas, así que la entrevista no se ha cerrado. Inténtalo de nuevo. Si el problema continúa, ponte en contacto con la persona que organiza el estudio.
                  - button "Interview text Interview navigation › Exit failed message Spanish" [ref=f2e769]
              - row [ref=f2e770]:
                - rowheader "Interview navigation › Text size heading" [ref=f2e771]
                - cell [ref=f2e772]:
                  - paragraph [ref=f2e775]: Text size
                  - button "Interview text Interview navigation › Text size heading English" [ref=f2e776]
                - cell [ref=f2e777]:
                  - paragraph [ref=f2e780]: Tamaño del texto
                  - button "Interview text Interview navigation › Text size heading Spanish" [ref=f2e781]
              - row [ref=f2e782]:
                - rowheader "Interview navigation › Language heading" [ref=f2e783]
                - cell [ref=f2e784]:
                  - paragraph [ref=f2e787]: Language
                  - button "Interview text Interview navigation › Language heading English" [ref=f2e788]
                - cell [ref=f2e789]:
                  - paragraph [ref=f2e792]: Idioma
                  - button "Interview text Interview navigation › Language heading Spanish" [ref=f2e793]
              - row [ref=f2e794]:
                - rowheader "Interview navigation › Display options tooltip" [ref=f2e795]
                - cell [ref=f2e796]:
                  - paragraph [ref=f2e799]: Display options
                  - button "Interview text Interview navigation › Display options tooltip English" [ref=f2e800]
                - cell [ref=f2e801]:
                  - paragraph [ref=f2e804]: Opciones de visualización
                  - button "Interview text Interview navigation › Display options tooltip Spanish" [ref=f2e805]
              - row [ref=f2e806]:
                - rowheader "Interviewer controls › Exit review button" [ref=f2e807]
                - cell [ref=f2e808]:
                  - paragraph [ref=f2e811]: Exit review
                  - button "Interview text Interviewer controls › Exit review button English" [ref=f2e812]
                - cell [ref=f2e813]:
                  - paragraph [ref=f2e816]: Salir de la revisión
                  - button "Interview text Interviewer controls › Exit review button Spanish" [ref=f2e817]
              - row [ref=f2e818]:
                - rowheader "Interviewer controls › Exit review question" [ref=f2e819]
                - cell [ref=f2e820]:
                  - paragraph [ref=f2e823]: Exit this review?
                  - button "Interview text Interviewer controls › Exit review question English" [ref=f2e824]
                - cell [ref=f2e825]:
                  - paragraph [ref=f2e828]: ¿Salir de esta revisión?
                  - button "Interview text Interviewer controls › Exit review question Spanish" [ref=f2e829]
              - row [ref=f2e830]:
                - rowheader "Interviewer controls › Exit review explanation" [ref=f2e831]
                - cell [ref=f2e832]:
                  - paragraph [ref=f2e835]: Changes made during this review will not be saved.
                  - button "Interview text Interviewer controls › Exit review explanation English" [ref=f2e836]
                - cell [ref=f2e837]:
                  - paragraph [ref=f2e840]: Los cambios realizados durante esta revisión no se guardarán.
                  - button "Interview text Interviewer controls › Exit review explanation Spanish" [ref=f2e841]
              - row [ref=f2e842]:
                - rowheader "Interviewer controls › Hidden screen label" [ref=f2e843]
                - cell [ref=f2e844]:
                  - paragraph [ref=f2e847]: Hidden by answers
                  - button "Interview text Interviewer controls › Hidden screen label English" [ref=f2e848]
                - cell [ref=f2e849]:
                  - paragraph [ref=f2e852]: Oculta por las respuestas
                  - button "Interview text Interviewer controls › Hidden screen label Spanish" [ref=f2e853]
              - row [ref=f2e854]:
                - rowheader "Interviewer controls › Outside path label" [ref=f2e855]
                - cell [ref=f2e856]:
                  - paragraph [ref=f2e859]: Outside current path
                  - button "Interview text Interviewer controls › Outside path label English" [ref=f2e860]
                - cell [ref=f2e861]:
                  - paragraph [ref=f2e864]: Fuera del recorrido actual
                  - button "Interview text Interviewer controls › Outside path label Spanish" [ref=f2e865]
              - row [ref=f2e866]:
                - rowheader "Interviewer controls › Show screen question" [ref=f2e867]
                - cell [ref=f2e868]:
                  - paragraph [ref=f2e871]: Show this screen?
                  - button "Interview text Interviewer controls › Show screen question English" [ref=f2e872]
                - cell [ref=f2e873]:
                  - paragraph [ref=f2e876]: ¿Mostrar esta pantalla?
                  - button "Interview text Interviewer controls › Show screen question Spanish" [ref=f2e877]
              - row [ref=f2e878]:
                - rowheader "Interviewer controls › Hidden screen explanation" [ref=f2e879]
                - cell [ref=f2e880]:
                  - paragraph [ref=f2e883]: This screen is hidden based on the answers given so far. Do you want to show it anyway?
                  - button "Interview text Interviewer controls › Hidden screen explanation English" [ref=f2e884]
                - cell [ref=f2e885]:
                  - paragraph [ref=f2e888]: Esta pantalla está oculta según las respuestas dadas hasta ahora. ¿Quieres mostrarla de todos modos?
                  - button "Interview text Interviewer controls › Hidden screen explanation Spanish" [ref=f2e889]
              - row [ref=f2e890]:
                - rowheader "Interviewer controls › Outside path explanation" [ref=f2e891]
                - cell [ref=f2e892]:
                  - paragraph [ref=f2e895]: This screen is outside the current interview path based on the answers given so far. Do you want to show it anyway?
                  - button "Interview text Interviewer controls › Outside path explanation English" [ref=f2e896]
                - cell [ref=f2e897]:
                  - paragraph [ref=f2e900]: Esta pantalla queda fuera del recorrido actual de la entrevista según las respuestas dadas hasta ahora. ¿Quieres mostrarla de todos modos?
                  - button "Interview text Interviewer controls › Outside path explanation Spanish" [ref=f2e901]
              - row [ref=f2e902]:
                - rowheader "Interviewer controls › Show screen button" [ref=f2e903]
                - cell [ref=f2e904]:
                  - paragraph [ref=f2e907]: Show screen
                  - button "Interview text Interviewer controls › Show screen button English" [ref=f2e908]
                - cell [ref=f2e909]:
                  - paragraph [ref=f2e912]: Mostrar pantalla
                  - button "Interview text Interviewer controls › Show screen button Spanish" [ref=f2e913]
              - row [ref=f2e914]:
                - rowheader "Buttons › Cancel button" [ref=f2e915]
                - cell [ref=f2e916]:
                  - paragraph [ref=f2e919]: Cancel
                  - button "Interview text Buttons › Cancel button English" [ref=f2e920]
                - cell [ref=f2e921]:
                  - paragraph [ref=f2e924]: Cancelar
                  - button "Interview text Buttons › Cancel button Spanish" [ref=f2e925]
              - row [ref=f2e926]:
                - rowheader "Buttons › Yes answer" [ref=f2e927]
                - cell [ref=f2e928]:
                  - paragraph [ref=f2e931]: "Yes"
                  - button "Interview text Buttons › Yes answer English" [ref=f2e932]
                - cell [ref=f2e933]:
                  - paragraph [ref=f2e936]: Sí
                  - button "Interview text Buttons › Yes answer Spanish" [ref=f2e937]
              - row [ref=f2e938]:
                - rowheader "Buttons › Copy button" [ref=f2e939]
                - cell [ref=f2e940]:
                  - paragraph [ref=f2e943]: Copy
                  - button "Interview text Buttons › Copy button English" [ref=f2e944]
                - cell [ref=f2e945]:
                  - paragraph [ref=f2e948]: Copiar
                  - button "Interview text Buttons › Copy button Spanish" [ref=f2e949]
              - row [ref=f2e950]:
                - rowheader "Buttons › Copied message" [ref=f2e951]
                - cell [ref=f2e952]:
                  - paragraph [ref=f2e955]: Copied
                  - button "Interview text Buttons › Copied message English" [ref=f2e956]
                - cell [ref=f2e957]:
                  - paragraph [ref=f2e960]: Copiado
                  - button "Interview text Buttons › Copied message Spanish" [ref=f2e961]
              - row [ref=f2e962]:
                - rowheader "Messages › Screen error message" [ref=f2e963]
                - cell [ref=f2e964]:
                  - generic [ref=f2e967]:
                    - paragraph [ref=f2e968]: There was an error
                    - paragraph [ref=f2e969]: There was an error with the interview software, and this task could not be displayed.
                    - paragraph [ref=f2e970]: Some tasks, such as maps, need an internet connection, so check your connection and then try refreshing the page.
                    - paragraph [ref=f2e971]: If the problem persists, please contact the study organizer and send them the debug information, which you can copy with the button below. You may be able to continue your interview by clicking the next button.
                  - button "Interview text Messages › Screen error message English" [ref=f2e972]
                - cell [ref=f2e973]:
                  - generic [ref=f2e976]:
                    - paragraph [ref=f2e977]: Se produjo un error
                    - paragraph [ref=f2e978]: Se produjo un error en el programa de la entrevista y no se pudo mostrar esta tarea.
                    - paragraph [ref=f2e979]: Algunas tareas, como los mapas, necesitan conexión a internet, así que comprueba tu conexión y después prueba a actualizar la página.
                    - paragraph [ref=f2e980]: Si el problema persiste, ponte en contacto con la persona que organiza el estudio y envíale la información de diagnóstico, que puedes copiar con el botón de abajo. Quizá puedas continuar la entrevista pulsando el botón para ir al siguiente paso.
                  - button "Interview text Messages › Screen error message Spanish" [ref=f2e981]
              - row [ref=f2e982]:
                - rowheader "Messages › Error message" [ref=f2e983]
                - cell [ref=f2e984]:
                  - paragraph [ref=f2e987]: An error occurred.
                  - button "Interview text Messages › Error message English" [ref=f2e988]
                - cell [ref=f2e989]:
                  - paragraph [ref=f2e992]: Se ha producido un error.
                  - button "Interview text Messages › Error message Spanish" [ref=f2e993]
              - row [ref=f2e994]:
                - rowheader "Messages › Default node label" [ref=f2e995]:
                  - text: Messages › Default node label
                  - generic [aria-hidden] [ref=f2e996]: Needs translation
                - 'cell "If … else If: Find attribute (name) has an answer Find attribute (name) Else if: Find attribute (label) has an answer Find attribute (label) Otherwise Node Node number Interview text Messages › Default node label English Wording supplied by Network Canvas" [ref=f2e997]':
                  - generic [ref=f2e1000]:
                    - generic [ref=f2e1001]: If … else
                    - generic [ref=f2e1002]:
                      - generic [ref=f2e1003]: "If: Find attribute (name) has an answer"
                      - paragraph [ref=f2e1006]:
                        - generic [ref=f2e1007]: Find attribute (name)
                    - generic [ref=f2e1011]:
                      - generic [ref=f2e1012]: "Else if: Find attribute (label) has an answer"
                      - paragraph [ref=f2e1015]:
                        - generic [ref=f2e1016]: Find attribute (label)
                    - generic [ref=f2e1020]:
                      - generic [ref=f2e1021]: Otherwise
                      - paragraph [ref=f2e1024]:
                        - text: Node
                        - generic [ref=f2e1025]: Node number
                  - button "Interview text Messages › Default node label English" [ref=f2e1029]
                  - paragraph [ref=f2e1030]: Wording supplied by Network Canvas
                - cell [ref=f2e1031]:
                  - generic [ref=f2e1032]:
                    - generic:
                      - generic:
                        - generic:
                          - generic: If … else
                          - generic:
                            - generic: "If: Find attribute (name) has an answer"
                            - generic: Not translated yet.
                          - generic:
                            - generic: "Else if: Find attribute (label) has an answer"
                            - generic: Not translated yet.
                          - generic:
                            - generic: Otherwise
                            - generic: Not translated yet.
                      - generic: Not translated yet. Participants see it in English.
                  - button "Interview text Messages › Default node label Spanish" [ref=f2e1033]
              - row [ref=f2e1034]:
                - rowheader "Search › Search field" [ref=f2e1035]
                - cell [ref=f2e1036]:
                  - paragraph [ref=f2e1039]: Search
                  - button "Interview text Search › Search field English" [ref=f2e1040]
                - cell [ref=f2e1041]:
                  - paragraph [ref=f2e1044]: Buscar
                  - button "Interview text Search › Search field Spanish" [ref=f2e1045]
              - row [ref=f2e1046]:
                - rowheader "Search › No results message" [ref=f2e1047]
                - cell [ref=f2e1048]:
                  - paragraph [ref=f2e1051]: Nothing matched your search term.
                  - button "Interview text Search › No results message English" [ref=f2e1052]
                - cell [ref=f2e1053]:
                  - paragraph [ref=f2e1056]: No hay resultados que coincidan con tu búsqueda.
                  - button "Interview text Search › No results message Spanish" [ref=f2e1057]
              - row [ref=f2e1058]:
                - rowheader "Forms › Discard question" [ref=f2e1059]
                - cell [ref=f2e1060]:
                  - paragraph [ref=f2e1063]: Discard changes?
                  - button "Interview text Forms › Discard question English" [ref=f2e1064]
                - cell [ref=f2e1065]:
                  - paragraph [ref=f2e1068]: ¿Descartar los cambios?
                  - button "Interview text Forms › Discard question Spanish" [ref=f2e1069]
              - row [ref=f2e1070]:
                - rowheader "Forms › Discard explanation" [ref=f2e1071]
                - cell [ref=f2e1072]:
                  - paragraph [ref=f2e1075]: Do you want to discard your changes?
                  - button "Interview text Forms › Discard explanation English" [ref=f2e1076]
                - cell [ref=f2e1077]:
                  - paragraph [ref=f2e1080]: ¿Quieres descartar los cambios?
                  - button "Interview text Forms › Discard explanation Spanish" [ref=f2e1081]
          - paragraph [ref=f2e1082]: Select a cell to edit it. Your changes are kept in the table until you select Save, and each cell is checked when you leave it. Press Escape to undo your changes to a cell. When the cursor is on the first or last line of a cell, the up and down arrow keys move to the previous or next row. Ctrl+Enter (⌘+Enter on a Mac) also moves to the next row, as Enter does in a cell with one line. In a cell with formatting, Tab moves to the formatting buttons and then to the next cell, except in a list, where it indents the item.
          - status [ref=f2e1084]: Showing 47 of 47 strings
  - status [ref=f2e1086]
  - status [ref=f2e1087]
  - status [ref=f2e1088]
```

# Test source

```ts
  102 |     .map(Number);
  103 |   return { translated, total };
  104 | }
  105 | 
  106 | test.describe('the translation table, for text that differs between languages', () => {
  107 |   test('shows a question as not used in a language whose form leaves its field out', async ({
  108 |     architectPage: page,
  109 |     seed,
  110 |   }) => {
  111 |     await seed(protocolWithSpanishForm());
  112 |     const table = await openTable(page);
  113 |     const form = stageRows(table, /^Stage 1 · About you/);
  114 | 
  115 |     const age = row(form, 'Form › age › Question');
  116 |     await expect(age.getByRole('cell').last()).toHaveText(NOT_USED);
  117 |     await expect(age.getByRole('button', { name: /Spanish$/ })).toHaveCount(0);
  118 |     await expect(
  119 |       age.getByRole('button', { name: /Question English$/ }),
  120 |     ).toHaveCount(1);
  121 | 
  122 |     // The questions that the Spanish form asks are translated as usual.
  123 |     const name = row(form, 'Form › first_name › Question');
  124 |     await expect(name).toContainText('¿Tu nombre?');
  125 |     await expect(
  126 |       name.getByRole('button', { name: /Question Spanish$/ }),
  127 |     ).toHaveCount(1);
  128 |     await expect(form.getByText(NOT_USED, { exact: true })).toHaveCount(1);
  129 | 
  130 |     // A string that Spanish does not use is not counted for Spanish.
  131 |     const notUsed = await table.getByText(NOT_USED, { exact: true }).count();
  132 |     expect(notUsed).toBeGreaterThan(0);
  133 |     const english = await progressOf(table, 'English');
  134 |     const spanish = await progressOf(table, 'Spanish');
  135 |     expect(english.translated).toBe(english.total);
  136 |     expect(spanish.total).toBe(english.total - notUsed);
  137 |   });
  138 | 
  139 |   test("shows the text of each language's form with its questions, and says where those are translated", async ({
  140 |     architectPage: page,
  141 |     seed,
  142 |   }) => {
  143 |     await seed(protocolWithSpanishForm());
  144 |     const table = await openTable(page);
  145 |     const text = row(stageRows(table, /^Stage 1 · About you/), 'Form');
  146 |     const [english, spanish] = [
  147 |       text.getByRole('cell').nth(0),
  148 |       text.getByRole('cell').nth(1),
  149 |     ];
  150 | 
  151 |     await expect(english).toContainText('About you');
  152 |     await expect(english.locator('[data-field-summary]')).toHaveText([
  153 |       'Your name?',
  154 |       'Your age?',
  155 |       'Your mood?',
  156 |     ]);
  157 |     await expect(spanish).toContainText('Sobre ti');
  158 |     await expect(spanish.locator('[data-field-summary]')).toHaveText([
  159 |       '¿Tu nombre?',
  160 |       '¿Tu ánimo?',
  161 |     ]);
  162 |     await expect(
  163 |       text.getByText(
  164 |         'The question and hint of each field are translated in their own rows.',
  165 |       ),
  166 |     ).toHaveCount(2);
  167 |   });
  168 | 
  169 |   test("puts one of the form's own fields in a language's text, whose question is then translated", async ({
  170 |     architectPage: page,
  171 |     seed,
  172 |   }) => {
  173 |     await seed(protocolWithSpanishForm());
  174 |     const table = await openTable(page);
  175 |     const form = stageRows(table, /^Stage 1 · About you/);
  176 |     const text = row(form, 'Form');
  177 | 
  178 |     await text.getByRole('button', { name: /Form Spanish$/ }).click();
  179 |     const editor = text.getByRole('textbox', { name: /Form Spanish$/ });
  180 |     await expect(editor).toBeFocused();
  181 |     // The questions are translated in their own rows, not typed here.
  182 |     await expect(editor.locator('[data-field-question]')).toHaveText([
  183 |       '¿Tu nombre?',
  184 |       '¿Tu ánimo?',
  185 |     ]);
  186 |     await expect(
  187 |       editor.getByRole('button', { name: 'Field settings' }),
  188 |     ).toHaveCount(0);
  189 |     // A click on the mood field selects it, and the new field goes after it.
  190 |     await editor.locator('[data-field-question]').last().click();
  191 |     await page.getByRole('button', { name: 'Field', exact: true }).click();
  192 |     const picker = page.getByRole('dialog', {
  193 |       name: 'Attribute of the new field',
  194 |     });
  195 |     // Only the form's own fields, by their attributes.
  196 |     await expect(picker.getByRole('option')).toHaveCount(3);
  197 |     await expect(
  198 |       picker.getByRole('option', { name: /^first_name/ }),
  199 |     ).toHaveAttribute('aria-disabled', 'true');
  200 |     await picker.getByRole('option', { name: /^age/ }).click();
  201 |     await expect(picker).toBeHidden();
> 202 |     await expect(editor.locator('[data-field-question]')).toHaveText([
      |                                                           ^ Error: expect(locator).toHaveText(expected) failed
  203 |       '¿Tu nombre?',
  204 |       '¿Tu ánimo?',
  205 |       'No question in this language yet',
  206 |     ]);
  207 | 
  208 |     // The age question is now used in Spanish, and is typed in its row.
  209 |     const age = row(form, 'Form › age › Question');
  210 |     await age.getByRole('button', { name: /Question Spanish$/ }).click();
  211 |     await expect(
  212 |       age.getByRole('textbox', { name: /Question Spanish$/ }),
  213 |     ).toBeFocused();
  214 |     await page.keyboard.type('¿Tu edad?');
  215 |     await translationTable(page)
  216 |       .getByRole('button', { name: 'Save', exact: true })
  217 |       .click();
  218 |     await expect(translationTable(page)).toBeHidden();
  219 | 
  220 |     const stage = await readStageJson(page, 0, (saved) =>
  221 |       JSON.stringify(saved).includes('¿Tu edad?'),
  222 |     );
  223 |     const saved = stage.type === 'EgoForm' ? stage.form : undefined;
  224 |     expect(saved?.content.es).toBe(
  225 |       [
  226 |         '# Sobre ti',
  227 |         fieldBlockMarkdown(FORM_FIELD_IDS.firstName),
  228 |         fieldBlockMarkdown(FORM_FIELD_IDS.mood),
  229 |         fieldBlockMarkdown(FORM_FIELD_IDS.age),
  230 |       ].join('\n\n'),
  231 |     );
  232 |     expect(
  233 |       saved?.fields.find(({ id }) => id === FORM_FIELD_IDS.age)?.prompt,
  234 |     ).toEqual({ en: 'Your age?', es: '¿Tu edad?' });
  235 |   });
  236 | 
  237 |   test("copies one language's text of a form into another, with its fields and logic blocks", async ({
  238 |     architectPage: page,
  239 |     seed,
  240 |   }) => {
  241 |     await seed(protocolWithFormLogic());
  242 |     const table = await openTable(page);
  243 |     const text = row(stageRows(table, /^Stage 1 · About you/), 'Form');
  244 | 
  245 |     await text.getByRole('button', { name: /Form English$/ }).click();
  246 |     await expect(
  247 |       text.getByRole('textbox', { name: /Form English$/ }),
  248 |     ).toBeFocused();
  249 |     await page.keyboard.press('ControlOrMeta+a');
  250 |     await page.keyboard.press('ControlOrMeta+c');
  251 |     await text.getByRole('button', { name: /Form Spanish$/ }).click();
  252 |     const spanish = text.getByRole('textbox', { name: /Form Spanish$/ });
  253 |     await expect(spanish).toBeFocused();
  254 |     await page.keyboard.press('ControlOrMeta+a');
  255 |     await page.keyboard.press('ControlOrMeta+v');
  256 |     await expect(spanish.locator('[data-logic-block]')).toHaveCount(1);
  257 |     await expect(spanish.locator('[data-field-id]')).toHaveCount(3);
  258 |     await translationTable(page)
  259 |       .getByRole('button', { name: 'Save', exact: true })
  260 |       .click();
  261 |     await expect(translationTable(page)).toBeHidden();
  262 | 
  263 |     const stage = await readStageJson(
  264 |       page,
  265 |       0,
  266 |       (saved) =>
  267 |         saved.type === 'EgoForm' &&
  268 |         saved.form.content.es?.startsWith('# About you') === true,
  269 |     );
  270 |     const saved = stage.type === 'EgoForm' ? stage.form : undefined;
  271 |     expect(saved?.content.es).toBe(saved?.content.en);
  272 |   });
  273 | 
  274 |   test("puts an attribute inserted at the end of a form's text outside the question of its last field, which is not edited in the table", async ({
  275 |     architectPage: page,
  276 |     seed,
  277 |   }) => {
  278 |     await seed(protocolWithSpanishForm());
  279 |     const table = await openTable(page);
  280 |     const text = row(stageRows(table, /^Stage 1 · About you/), 'Form');
  281 |     await text.getByRole('button', { name: /Form English$/ }).click();
  282 |     const editor = text.getByRole('textbox', { name: /Form English$/ });
  283 |     await expect(editor).toBeFocused();
  284 |     // The text ends with a field, whose question and hint are hidden here.
  285 |     await page.keyboard.press('Control+End');
  286 |     const attributes = new TextAttributes(page);
  287 |     await text.getByRole('button', { name: 'Attribute', exact: true }).click();
  288 |     await expect(attributes.menu()).toBeVisible();
  289 |     await attributes
  290 |       .menu()
  291 |       .getByRole('option', { name: /first_name/ })
  292 |       .click();
  293 |     await expect(attributes.menu()).toBeHidden();
  294 |     // In the text, where it can be seen, not in a hidden question.
  295 |     const inserted = editor.locator('[data-inline-value]');
  296 |     await expect(inserted).toHaveCount(1);
  297 |     await expect(inserted).toBeVisible();
  298 | 
  299 |     await translationTable(page)
  300 |       .getByRole('button', { name: 'Save', exact: true })
  301 |       .click();
  302 |     await expect(translationTable(page)).toBeHidden();
```