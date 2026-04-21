export type NormalizedAccountRow<T> = {
  account: T;
  key: string;
  value: string;
  displayId: string;
  hasValidId: boolean;
};

function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asLabel(value: unknown, fallback: string): string {
  const v = asTrimmed(value);
  return v.length > 0 ? v : fallback;
}

export function normalizeAccountRows<T>(
  rows: T[],
  getId: (row: T) => unknown,
  getSignatureParts: (row: T) => unknown[] = () => []
): NormalizedAccountRow<T>[] {
  const seenBySignature = new Map<string, number>();

  return rows.map((row) => {
    const id = asTrimmed(getId(row));
    const hasValidId = id.length > 0;
    if (hasValidId) {
      return {
        account: row,
        key: id,
        value: id,
        displayId: id,
        hasValidId: true,
      };
    }

    const signature = getSignatureParts(row)
      .map((part) => asLabel(part, "UNKNOWN"))
      .join("|");
    const seen = seenBySignature.get(signature) ?? 0;
    seenBySignature.set(signature, seen + 1);

    const suffix = seen === 0 ? "" : `:${seen + 1}`;
    return {
      account: row,
      key: `missing:${signature}${suffix}`,
      value: "",
      displayId: "Unnamed Account",
      hasValidId: false,
    };
  });
}

export function firstValidAccountId<T>(
  rows: T[],
  getId: (row: T) => unknown
): string {
  for (const row of rows) {
    const id = asTrimmed(getId(row));
    if (id.length > 0) return id;
  }
  return "";
}

export function safeLabel(value: unknown, fallback: string): string {
  return asLabel(value, fallback);
}
