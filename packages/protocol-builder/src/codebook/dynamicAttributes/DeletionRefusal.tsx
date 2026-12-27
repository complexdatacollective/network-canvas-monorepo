/**
 * Why a dynamic attribute in a list cannot be deleted (`refusalOf` of
 * `useDynamicAttributeDeletion`), under its row, or nothing when it has not
 * been refused.
 */
export function DeletionRefusal({
  children,
}: Readonly<{ children: string | undefined }>) {
  if (children === undefined) return null;
  return (
    <p role="alert" className="text-destructive-ink mt-1 text-sm">
      {children}
    </p>
  );
}
