export type Conversion<T> = { value: T; error?: never } | { error: string; value?: never };

export function tryConvert<T>(convert: () => T, fallback: string): Conversion<T> {
  try {
    return { value: convert() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : fallback };
  }
}
