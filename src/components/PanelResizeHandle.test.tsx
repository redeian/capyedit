import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { PanelResizeHandle } from "./PanelResizeHandle";

describe("PanelResizeHandle", () => {
  it("exposes accessible separator ARIA attributes", () => {
    render(
      <PanelResizeHandle
        side="left"
        width={244}
        minWidth={190}
        maxWidth={480}
        isResizing={false}
        onResizeStart={() => {}}
        onResize={() => {}}
        onResizeEnd={() => {}}
        onReset={() => {}}
        testId="left-handle"
      />,
    );

    const handle = screen.getByTestId("left-handle");
    expect(handle).toHaveAttribute("role", "separator");
    expect(handle).toHaveAttribute("aria-orientation", "vertical");
    expect(handle).toHaveAttribute("aria-label", "Resize left sidebar");
    expect(handle).toHaveAttribute("aria-valuenow", "244");
    expect(handle).toHaveAttribute("aria-valuemin", "190");
    expect(handle).toHaveAttribute("aria-valuemax", "480");
    expect(handle).toHaveAttribute("tabindex", "0");
  });

  it("widens left panel on drag right and clamps to [minWidth, maxWidth]", () => {
    const onResizeStart = vi.fn();
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();

    render(
      <PanelResizeHandle
        side="left"
        width={244}
        minWidth={190}
        maxWidth={480}
        isResizing={false}
        onResizeStart={onResizeStart}
        onResize={onResize}
        onResizeEnd={onResizeEnd}
        onReset={() => {}}
        testId="left-handle"
      />,
    );

    const handle = screen.getByTestId("left-handle");
    fireEvent.pointerDown(handle, { button: 0, clientX: 250, pointerId: 1 });
    expect(onResizeStart).toHaveBeenCalledTimes(1);

    fireEvent.pointerMove(window, { clientX: 310 });
    expect(onResize).toHaveBeenLastCalledWith(304);

    fireEvent.pointerMove(window, { clientX: 100 });
    expect(onResize).toHaveBeenLastCalledWith(190);

    fireEvent.pointerMove(window, { clientX: 900 });
    expect(onResize).toHaveBeenLastCalledWith(480);

    fireEvent.pointerUp(window);
    expect(onResizeEnd).toHaveBeenCalledTimes(1);
  });

  it("widens right panel on drag left and narrows it on drag right", () => {
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();

    render(
      <PanelResizeHandle
        side="right"
        width={384}
        minWidth={280}
        maxWidth={640}
        isResizing={false}
        onResizeStart={() => {}}
        onResize={onResize}
        onResizeEnd={onResizeEnd}
        onReset={() => {}}
        testId="right-handle"
      />,
    );

    const handle = screen.getByTestId("right-handle");
    fireEvent.pointerDown(handle, { button: 0, clientX: 900, pointerId: 1 });

    fireEvent.pointerMove(window, { clientX: 820 });
    expect(onResize).toHaveBeenLastCalledWith(464);

    fireEvent.pointerMove(window, { clientX: 980 });
    expect(onResize).toHaveBeenLastCalledWith(304);

    fireEvent.pointerUp(window);
    expect(onResizeEnd).toHaveBeenCalledTimes(1);
  });

  it("ignores non-primary mouse buttons", () => {
    const onResizeStart = vi.fn();
    render(
      <PanelResizeHandle
        side="left"
        width={244}
        minWidth={190}
        maxWidth={480}
        isResizing={false}
        onResizeStart={onResizeStart}
        onResize={() => {}}
        onResizeEnd={() => {}}
        onReset={() => {}}
        testId="left-handle"
      />,
    );

    fireEvent.pointerDown(screen.getByTestId("left-handle"), {
      button: 2,
      clientX: 250,
    });
    expect(onResizeStart).not.toHaveBeenCalled();
  });

  it("calls onReset on double-click", () => {
    const onReset = vi.fn();
    render(
      <PanelResizeHandle
        side="left"
        width={300}
        minWidth={190}
        maxWidth={480}
        isResizing={false}
        onResizeStart={() => {}}
        onResize={() => {}}
        onResizeEnd={() => {}}
        onReset={onReset}
        testId="left-handle"
      />,
    );

    fireEvent.doubleClick(screen.getByTestId("left-handle"));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("supports keyboard resizing, Home, End, and Enter/0 reset", () => {
    const onResize = vi.fn();
    const onReset = vi.fn();

    render(
      <PanelResizeHandle
        side="left"
        width={244}
        minWidth={190}
        maxWidth={480}
        isResizing={false}
        onResizeStart={() => {}}
        onResize={onResize}
        onResizeEnd={() => {}}
        onReset={onReset}
        testId="left-handle"
      />,
    );

    const handle = screen.getByTestId("left-handle");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(onResize).toHaveBeenLastCalledWith(260);

    fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true });
    expect(onResize).toHaveBeenLastCalledWith(292);

    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(onResize).toHaveBeenLastCalledWith(228);

    fireEvent.keyDown(handle, { key: "Home" });
    expect(onResize).toHaveBeenLastCalledWith(190);

    fireEvent.keyDown(handle, { key: "End" });
    expect(onResize).toHaveBeenLastCalledWith(480);

    fireEvent.keyDown(handle, { key: "Enter" });
    fireEvent.keyDown(handle, { key: "0" });
    expect(onReset).toHaveBeenCalledTimes(2);
  });

  it("cleans up window listeners and ends resize if unmounted mid-drag", () => {
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();

    const { unmount } = render(
      <PanelResizeHandle
        side="left"
        width={244}
        minWidth={190}
        maxWidth={480}
        isResizing
        onResizeStart={() => {}}
        onResize={onResize}
        onResizeEnd={onResizeEnd}
        onReset={() => {}}
        testId="left-handle"
      />,
    );

    fireEvent.pointerDown(screen.getByTestId("left-handle"), {
      button: 0,
      clientX: 250,
    });
    unmount();

    expect(onResizeEnd).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(window, { clientX: 350 });
    expect(onResize).not.toHaveBeenCalled();
  });
});
