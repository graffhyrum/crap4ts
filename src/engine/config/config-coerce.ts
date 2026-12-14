export function asString(value: unknown): string {
  if (typeof value !== "string")
    throw new Error("config patch expected string");
  return value;
}

export function asNumber(value: unknown): number {
  if (typeof value !== "number")
    throw new Error("config patch expected number");
  return value;
}

export function asBoolean(value: unknown): boolean {
  if (typeof value !== "boolean")
    throw new Error("config patch expected boolean");
  return value;
}
