import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeDialPopover } from "./ThemeDialPopover";
import { DIA_MOOD_PRESETS, type ProfileTint } from "../lib/diaTint";

const DEFAULT_TINT: ProfileTint = { hue: 212, saturation: 82, intensity: 48 };

function renderDial(overrides: Partial<React.ComponentProps<typeof ThemeDialPopover>> = {}) {
  const props: React.ComponentProps<typeof ThemeDialPopover> = {
    open: true,
    onClose: vi.fn(),
    profileName: "Personal",
    profileEmoji: "✨",
    tint: DEFAULT_TINT,
    onChangeTint: vi.fn(),
    theme: "light",
    onSelectTheme: vi.fn(),
    ...overrides,
  };
  render(<ThemeDialPopover {...props} />);
  return props;
}

describe("ThemeDialPopover", () => {
  it("renders hue dial, intensity slider, 7 mood presets, and Light/Dark/Sage buttons", () => {
    renderDial();

    const hueSlider = screen.getByRole("slider", { name: "Profile tint hue" });
    expect(hueSlider).toHaveAttribute("aria-valuemin", "0");
    expect(hueSlider).toHaveAttribute("aria-valuemax", "360");
    expect(hueSlider).toHaveAttribute("aria-valuenow", "212");

    expect(screen.getByRole("slider", { name: "Tint wash intensity" })).toBeInTheDocument();

    for (const preset of DIA_MOOD_PRESETS) {
      expect(screen.getByRole("button", { name: preset.name })).toBeInTheDocument();
    }

    expect(screen.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Sage" })).toHaveAttribute("aria-pressed", "false");
  });

  it("clicking a mood preset calls onChangeTint with that preset's tint", async () => {
    const user = userEvent.setup();
    const { onChangeTint } = renderDial();

    await user.click(screen.getByRole("button", { name: "Peach" }));

    const peach = DIA_MOOD_PRESETS.find((p) => p.id === "peach")!;
    expect(onChangeTint).toHaveBeenCalledWith(peach.tint);
  });

  it("changing intensity slider calls onChangeTint with updated intensity", () => {
    const { onChangeTint } = renderDial();

    const intensitySlider = screen.getByRole("slider", { name: "Tint wash intensity" });
    fireEvent.change(intensitySlider, { target: { value: "75" } });

    expect(onChangeTint).toHaveBeenCalledWith({
      ...DEFAULT_TINT,
      intensity: 75,
    });
  });

  it("adjusts hue by ±5° with Arrow keys and wraps around 0..360", () => {
    const onChangeTint = vi.fn();
    renderDial({ tint: { hue: 358, saturation: 82, intensity: 48 }, onChangeTint });

    const hueSlider = screen.getByRole("slider", { name: "Profile tint hue" });
    fireEvent.keyDown(hueSlider, { key: "ArrowRight" });
    expect(onChangeTint).toHaveBeenLastCalledWith({ hue: 3, saturation: 82, intensity: 48 });

    fireEvent.keyDown(hueSlider, { key: "ArrowUp" });
    expect(onChangeTint).toHaveBeenLastCalledWith({ hue: 3, saturation: 82, intensity: 48 });

    cleanup();
    onChangeTint.mockClear();

    renderDial({ tint: { hue: 2, saturation: 82, intensity: 0 }, onChangeTint });
    const nextHueSlider = screen.getByRole("slider", { name: "Profile tint hue" });
    fireEvent.keyDown(nextHueSlider, { key: "ArrowLeft" });
    expect(onChangeTint).toHaveBeenLastCalledWith({ hue: 357, saturation: 82, intensity: 45 });

    fireEvent.keyDown(nextHueSlider, { key: "ArrowDown" });
    expect(onChangeTint).toHaveBeenLastCalledWith({ hue: 357, saturation: 82, intensity: 45 });
  });

  it("computes hue angle from pointer click/drag and bumps intensity from 0 to 45", () => {
    const onChangeTint = vi.fn();
    renderDial({ tint: { hue: 0, saturation: 82, intensity: 0 }, onChangeTint });

    const hueSlider = screen.getByRole("slider", { name: "Profile tint hue" });
    vi.spyOn(hueSlider, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 144,
      bottom: 144,
      width: 144,
      height: 144,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // 3 o'clock (130, 72) relative to center (72, 72) => 90°
    fireEvent.pointerDown(hueSlider, { clientX: 130, clientY: 72, pointerId: 1 });
    expect(onChangeTint).toHaveBeenCalledWith({ hue: 90, saturation: 82, intensity: 45 });

    // Drag to 6 o'clock (72, 130) => 180°
    fireEvent.pointerMove(hueSlider, { clientX: 72, clientY: 130, pointerId: 1 });
    expect(onChangeTint).toHaveBeenLastCalledWith({ hue: 180, saturation: 82, intensity: 45 });

    fireEvent.pointerUp(hueSlider, { pointerId: 1 });
  });

  it("clicking Dark calls onSelectTheme('dark')", async () => {
    const user = userEvent.setup();
    const { onSelectTheme } = renderDial();

    await user.click(screen.getByRole("button", { name: "Dark" }));
    expect(onSelectTheme).toHaveBeenCalledWith("dark");
  });

  it("closes on Escape keydown or outside mousedown", () => {
    const { onClose } = renderDial();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
