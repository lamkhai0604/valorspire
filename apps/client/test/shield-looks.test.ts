import { describe, expect, it, vi } from "vitest";
import { paintShields } from "../src/scene/shield-looks.ts";

describe("shield looks", () => {
  it("leaves out a tier that cannot be drawn instead of stopping the battle art (S40-R03)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // No canvas can be made here, so every tier fails to draw.
    const looks = paintShields({} as CanvasImageSource);
    expect(looks).toEqual({});
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
