/**
 * Minimal FIX 4.4 / 5.0 codec — just enough for the connection-test probe.
 *
 * We intentionally avoid pulling in a heavyweight FIX engine (quickfix-node,
 * fixparser, etc) because the heartbeat probe only needs:
 *   - Build & serialize a Logon (35=A)
 *   - Build & serialize a Logout (35=5)
 *   - Parse incoming bytes into discrete FIX messages
 *   - Read MsgType (35) and Text (58) from a message
 *
 * Anything beyond connection-test (real trading, order routing) should NOT use
 * this codec — it is deliberately limited.
 */

export const FIX_SOH = "\x01";

export type FixMessageMap = Record<string, string>;

export type FixHeader =
  | "FIX.4.2"
  | "FIX.4.4"
  | "FIXT.1.1";

/**
 * Compute the FIX checksum (sum of bytes mod 256, formatted as a 3-digit
 * zero-padded string). Operates on the raw FIX bytes EXCLUDING the
 * 10=<checksum><SOH> trailer (which is what callers pass in).
 */
export function fixChecksum(payloadWithoutTrailer: string): string {
  let sum = 0;
  for (let i = 0; i < payloadWithoutTrailer.length; i++) {
    sum = (sum + payloadWithoutTrailer.charCodeAt(i)) & 0xff;
  }
  return sum.toString(10).padStart(3, "0");
}

/** Format a Date as the FIX SendingTime (52): YYYYMMDD-HH:MM:SS.sss in UTC. */
export function fixSendingTime(now: Date = new Date()): string {
  const pad = (n: number, w = 2) => n.toString().padStart(w, "0");
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}.${pad(now.getUTCMilliseconds(), 3)}`;
}

/**
 * Build a serialized FIX message with the conventional 8=..|9=..|...|10=..| layout.
 *
 * `header` and `body` are field maps where keys are FIX tag numbers (as strings)
 * and values are the field values. The codec adds 8 (BeginString),
 * 9 (BodyLength), and 10 (CheckSum) automatically — callers should NOT include
 * those keys.
 */
export function serializeFixMessage(opts: {
  beginString: FixHeader;
  body: FixMessageMap;
}): string {
  const SOH = FIX_SOH;

  // BodyLength is the byte count from after 9=<len><SOH> through to (and
  // including) the SOH before the checksum field. We compute by serializing
  // the body and measuring.
  const bodyStr = Object.entries(opts.body)
    .map(([tag, value]) => `${tag}=${value}`)
    .join(SOH) + SOH;

  const bodyLen = bodyStr.length;

  const prefix = `8=${opts.beginString}${SOH}9=${bodyLen}${SOH}`;
  const beforeChecksum = `${prefix}${bodyStr}`;
  const checksum = fixChecksum(beforeChecksum);
  return `${beforeChecksum}10=${checksum}${SOH}`;
}

/**
 * Parse a buffer of bytes into discrete FIX messages.
 *
 * Returns `{ messages, remaining }`. `remaining` is the trailing partial frame
 * that has not yet completed; callers should buffer it and prepend on the next
 * call.
 *
 * The parser walks fields, watches for the 10=... checksum trailer, and emits a
 * message map per complete frame. Malformed/truncated frames are left in
 * `remaining` for the next pass.
 */
export function parseFixMessages(buffer: string): { messages: FixMessageMap[]; remaining: string } {
  const SOH = FIX_SOH;
  const messages: FixMessageMap[] = [];

  let cursor = 0;
  while (cursor < buffer.length) {
    // A FIX message always starts with 8=
    const start = buffer.indexOf("8=", cursor);
    if (start < 0) {
      return { messages, remaining: "" };
    }
    if (start > cursor) {
      // Discard junk between cursor and start.
      cursor = start;
    }

    // We need to read up through the checksum trailer "10=NNN<SOH>".
    const checksumIdx = buffer.indexOf(`${SOH}10=`, start);
    if (checksumIdx < 0) {
      return { messages, remaining: buffer.slice(start) };
    }
    const trailerEnd = buffer.indexOf(SOH, checksumIdx + 1);
    if (trailerEnd < 0) {
      return { messages, remaining: buffer.slice(start) };
    }
    const frame = buffer.slice(start, trailerEnd + 1);
    const map: FixMessageMap = {};
    for (const field of frame.split(SOH)) {
      if (!field) continue;
      const eq = field.indexOf("=");
      if (eq < 0) continue;
      const tag = field.slice(0, eq);
      const value = field.slice(eq + 1);
      // First write wins — duplicate tags in a single message are rare for the
      // header fields we care about.
      if (!(tag in map)) map[tag] = value;
    }
    messages.push(map);
    cursor = trailerEnd + 1;
  }

  return { messages, remaining: "" };
}
