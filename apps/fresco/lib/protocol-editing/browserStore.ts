const session: Map<string, unknown> = new Map();

/** What this browser keeps under a name, or null without anything. */
export const readStored = (name: string): unknown => {
  if (session.has(name)) return session.get(name);
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null');
  } catch {
    return null;
  }
};

/** Keeps a value. A browser that refuses to store it keeps it for the page. */
export const writeStored = (name: string, value: unknown): void => {
  try {
    localStorage.setItem(name, JSON.stringify(value));
    session.delete(name);
  } catch {
    session.set(name, value);
  }
};
