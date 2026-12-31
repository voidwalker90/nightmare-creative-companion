import { describe, expect, it } from "vitest";
import { clampWindowPosition } from "@/lib/desktop";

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
});
