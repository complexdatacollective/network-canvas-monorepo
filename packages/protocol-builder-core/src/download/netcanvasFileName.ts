const twoDigits = (value: number) => String(value).padStart(2, '0');

/** The name of a downloaded protocol file, with the local time of `now`. */
export const netcanvasFileName = (
  protocolName: string,
  now = new Date(),
): string => {
  const date = [
    now.getFullYear(),
    twoDigits(now.getMonth() + 1),
    twoDigits(now.getDate()),
  ].join('-');
  const time = `${twoDigits(now.getHours())}-${twoDigits(now.getMinutes())}`;
  const name = protocolName.replace(/\.netcanvas$/u, '').replace(/\s+/gu, '_');
  return `${name}-${date}_${time}.netcanvas`;
};
