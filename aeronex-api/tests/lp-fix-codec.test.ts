import { describe, expect, it } from "vitest";
import {
  FIX_SOH,
  fixChecksum,
  fixSendingTime,
  parseFixMessages,
  serializeFixMessage,
} from "@/lib/lp/fix-codec";

describe("fixChecksum", () => {
  it("returns the sum-mod-256 as a 3-digit zero-padded string", () => {
    // "A" = 65, "B" = 66, "C" = 67 → sum=198 → "198"
    expect(fixChecksum("ABC")).toBe("198");
  });

  it("zero-pads small checksums", () => {
    // single SOH (0x01) → "001"
    expect(fixChecksum("\x01")).toBe("001");
  });
});

describe("fixSendingTime", () => {
  it("formats UTC time as YYYYMMDD-HH:MM:SS.sss", () => {
    const result = fixSendingTime(new Date("2026-05-14T07:08:09.012Z"));
    expect(result).toBe("20260514-07:08:09.012");
  });
});

describe("serializeFixMessage", () => {
  it("emits 8=…|9=…|<body>|10=…| with SOH separators", () => {
    const msg = serializeFixMessage({
      beginString: "FIX.4.4",
      body: {
        "35": "A",
        "49": "AERONEX",
        "56": "ONEZERO",
      },
    });
    expect(msg.startsWith(`8=FIX.4.4${FIX_SOH}9=`)).toBe(true);
    expect(msg.includes(`${FIX_SOH}35=A${FIX_SOH}`)).toBe(true);
    expect(msg.includes(`${FIX_SOH}49=AERONEX${FIX_SOH}`)).toBe(true);
    expect(msg.includes(`${FIX_SOH}56=ONEZERO${FIX_SOH}`)).toBe(true);
    expect(msg.endsWith(FIX_SOH)).toBe(true);
    expect(msg).toMatch(new RegExp(`${FIX_SOH}10=\\d{3}${FIX_SOH}$`));
  });

  it("BodyLength field matches the actual body byte count", () => {
    const msg = serializeFixMessage({
      beginString: "FIX.4.4",
      body: { "35": "0" },
    });
    const sohRe = new RegExp(FIX_SOH, "g");
    const parts = msg.split(FIX_SOH);
    const lengthField = parts.find((p) => p.startsWith("9="));
    expect(lengthField).toBeTruthy();
    const declaredLen = Number(lengthField!.slice(2));
    // body is "35=0" + SOH = 5 bytes
    expect(declaredLen).toBe(5);
    void sohRe;
  });
});

describe("parseFixMessages", () => {
  it("round-trips a Logon message", () => {
    const serialized = serializeFixMessage({
      beginString: "FIX.4.4",
      body: { "35": "A", "49": "X", "56": "Y", "108": "30" },
    });
    const { messages, remaining } = parseFixMessages(serialized);
    expect(remaining).toBe("");
    expect(messages.length).toBe(1);
    expect(messages[0]["35"]).toBe("A");
    expect(messages[0]["49"]).toBe("X");
    expect(messages[0]["108"]).toBe("30");
  });

  it("returns the trailing partial frame as `remaining`", () => {
    const full = serializeFixMessage({ beginString: "FIX.4.4", body: { "35": "A" } });
    const truncated = full.slice(0, full.length - 5);
    const { messages, remaining } = parseFixMessages(truncated);
    expect(messages).toEqual([]);
    expect(remaining).toBe(truncated);
  });

  it("splits two back-to-back messages", () => {
    const a = serializeFixMessage({ beginString: "FIX.4.4", body: { "35": "A" } });
    const b = serializeFixMessage({ beginString: "FIX.4.4", body: { "35": "5", "58": "bye" } });
    const { messages, remaining } = parseFixMessages(a + b);
    expect(remaining).toBe("");
    expect(messages.length).toBe(2);
    expect(messages[0]["35"]).toBe("A");
    expect(messages[1]["35"]).toBe("5");
    expect(messages[1]["58"]).toBe("bye");
  });
});
