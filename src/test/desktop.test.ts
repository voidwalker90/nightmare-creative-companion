import { describe, expect, it } from "vitest";
import { clampWindowPosition } from "@/lib/desktop";
import {
  batteryIconVariant,
  batteryPercentage,
  formatDeviceDate,
  formatDeviceTime,
} from "@/lib/device-status";

describe("desktop window geometry", () => {
  it("keeps a window within the viewport", () => {
    expect(clampWindowPosition(900, 800, 500, 400, 1280, 720)).toEqual({
      x: 780,
      y: 320,
    });
  });

  it("anchors oversized windows at the top-left", () => {
    expect(clampWindowPosition(25, 35, 1200, 900, 800, 600)).toEqual({
      x: 0,
      y: 0,
    });
  });

  describe("desktop device status", () => {
    it("formats local time in selectable 12-hour and 24-hour formats", () => {
      const date = new Date(2027, 0, 1, 20, 5, 9);
      expect(formatDeviceTime(date, true)).toMatch(/^20:05:09/);
      expect(formatDeviceTime(date, false)).toMatch(/8:05:09\s*PM/i);
    });

    it("formats the current local date", () => {
      expect(formatDeviceDate(new Date(2027, 0, 1))).toContain("Jan");
      expect(formatDeviceDate(new Date(2027, 0, 1))).toContain("1");
    });

    it("only reports valid battery percentages and uses level-appropriate icons", () => {
      expect(batteryPercentage(0.52)).toBe(52);
      expect(batteryPercentage(Number.NaN)).toBeNull();
      expect(batteryPercentage(1.2)).toBeNull();
      expect(batteryIconVariant(15)).toBe("low");
      expect(batteryIconVariant(52)).toBe("normal");
      expect(batteryIconVariant(90)).toBe("full");
    });
  });
});
