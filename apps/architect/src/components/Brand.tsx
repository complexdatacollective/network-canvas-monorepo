import architectIcon from '~/images/architect-icon.png';

type BrandProps = {
  onClick: () => void;
};

/** Architect's icon in the bar of an open protocol. It leads to the start screen. */
const Brand = ({ onClick }: BrandProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Return to start screen"
    lang="en"
    className="flex shrink-0 cursor-pointer border-none bg-transparent p-0 transition-opacity hover:opacity-90"
  >
    {/* Product name is an invariant brand. */}
    {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx */}
    <img src={architectIcon} alt="Architect" className="h-11 w-11" />
  </button>
);

export default Brand;
