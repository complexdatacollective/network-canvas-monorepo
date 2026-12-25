<!--
  Shared steps for the Form section, on every stage type whose form is
  written in the form editor there (Ego Form, Per Alter Form, Per Alter Edge
  Form and Name Generator using forms). Include with the line
  "include: form-document" in an HTML comment. The Family Pedigree's
  additional person fields use the same editor in a section with another key,
  so FamilyPedigree.md describes them in its own steps.
-->

## Add a field for each question

<!-- section: form-fields -->
<!-- field: form.content -->

The form is one rich text document. Participants read it from top to bottom, and each question in it is a **field**: a block that shows the question, its hint and its input control as participants will see them.

To add a field, place the cursor where it should go, choose **Insert** in the toolbar, and then choose **Form field**. You can also type `/` to open the same menu at the cursor, or press Ctrl+Shift+F (⌘+Shift+F on a Mac). The settings of the new field open, with a list of attributes. Choose the attribute to which the answers are saved. To create a new attribute, type its name in the search box, choose **Create “…”**, and then choose the type of answer that it records. The other settings of the field are then shown. Press Escape to close them, type the question in the field, and add a hint below it if participants need more guidance.

Every form must contain at least one field.

Read more about [forms](https://documentation.networkcanvas.com/design-protocols/key-concepts/forms).

## Change the settings of a field

<!-- section: form-fields -->
<!-- field: form.content -->

To change the input control that the participant answers with, click the field's input control, and then choose another from the list.

To show the attribute, the settings button and the delete button of a field, hold the pointer over the field or select it. Choose the settings button, or press Enter while the field is selected, to open the settings. In the settings, you can choose the **Attribute** to which the answers are saved, edit the **Options** of a categorical or ordinal attribute, change the settings of the input control, such as the labels at the ends of a scale or the resolution of a date, set the **Validation**, including the **Earliest date** and **Latest date** of an attribute that a Date Picker collects, and switch on **Show validation hints** and **Show the question beside the answer**. The delete button, which is marked with a bin, removes the field from the form.

The input control, options and validation belong to the attribute, so a change to them applies to every form that uses the attribute. The one exception is the input control in the attribute forms of a Network Composer stage: each of their fields has its own input control, which is chosen on that stage.

When the protocol has more than one language, each language has its own form, and the forms in different languages can contain different fields. A field that is in the forms of several languages has the same settings in each of them.

## Show questions only in some cases

<!-- section: form-fields -->
<!-- field: form.content -->

To add content that participants see only in some cases, such as questions only for participants who are students, choose **Insert** in the toolbar, and then choose **Conditional section**. Choose what its cases depend on, and then add text and fields to each case.

When the participant submits the form, the answers to any fields that the conditional section hides are cleared.

## Show attributes in the text

<!-- section: form-fields -->
<!-- field: form.content -->

To show the value of an attribute in the text or in a question, such as a name that the participant gave earlier, choose **Insert** in the toolbar, and then choose **Attribute**.

To change the wording of a sentence or a question in different cases, place the cursor in it, choose **Insert** in the toolbar, and then choose **Conditional text**. Then write the words for each case. To show different paragraphs or fields in different cases, use a conditional section instead.

Read more about [piped text](https://documentation.networkcanvas.com/design-protocols/key-concepts/piped-text).
