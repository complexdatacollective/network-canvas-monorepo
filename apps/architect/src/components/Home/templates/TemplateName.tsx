/** A template's name, whose hyphenated words are not divided between lines. */
const TemplateName = ({ name }: { name: string }) =>
  name.split(/(\s+)/).map((part, index) =>
    part.includes('-') ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );

export default TemplateName;
