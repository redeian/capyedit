import { describe, it, expect } from "vitest";
import {
  Sarabun_Regular_B64,
  Sarabun_Bold_B64,
  NotoSansThai_Regular_B64,
  NotoSansThai_Bold_B64,
} from "./fonts.data";

describe("fonts.data", () => {
  it("Sarabun_Regular_B64 is a non-empty base64 string", () => {
    expect(typeof Sarabun_Regular_B64).toBe("string");
    expect(Sarabun_Regular_B64.length).toBeGreaterThan(0);
  });

  it("Sarabun_Bold_B64 is a non-empty base64 string", () => {
    expect(typeof Sarabun_Bold_B64).toBe("string");
    expect(Sarabun_Bold_B64.length).toBeGreaterThan(0);
  });

  it("NotoSansThai_Regular_B64 is a non-empty base64 string", () => {
    expect(typeof NotoSansThai_Regular_B64).toBe("string");
    expect(NotoSansThai_Regular_B64.length).toBeGreaterThan(0);
  });

  it("NotoSansThai_Bold_B64 is a non-empty base64 string", () => {
    expect(typeof NotoSansThai_Bold_B64).toBe("string");
    expect(NotoSansThai_Bold_B64.length).toBeGreaterThan(0);
  });

  it("all fonts are valid base64", () => {
    const fonts = [Sarabun_Regular_B64, Sarabun_Bold_B64, NotoSansThai_Regular_B64, NotoSansThai_Bold_B64];
    for (const font of fonts) {
      expect(() => atob(font)).not.toThrow();
    }
  });
});
