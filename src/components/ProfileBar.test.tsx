import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitForElementToBeRemoved } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileBar } from "./ProfileBar";
import { DIA_MOOD_PRESETS } from "../lib/diaTint";
import type { WorkspaceProfile } from "../lib/workspaceFs";

const PROFILES: WorkspaceProfile[] = [
  {
    id: "personal",
    name: "Personal",
    emoji: "✨",
    tint: { hue: 212, saturation: 82, intensity: 48 },
    projectNames: ["Inbox"],
  },
  {
    id: "work",
    name: "Work",
    emoji: "🚀",
    tint: { hue: 22, saturation: 84, intensity: 50 },
    projectNames: ["Roadmap"],
  },
];

function renderBar(overrides: Partial<React.ComponentProps<typeof ProfileBar>> = {}) {
  const props: React.ComponentProps<typeof ProfileBar> = {
    profiles: PROFILES,
    activeProfile: PROFILES[0],
    theme: "light",
    onSelectTheme: vi.fn(),
    onSwitchProfile: vi.fn(),
    onCreateProfile: vi.fn(),
    onUpdateProfile: vi.fn(),
    onDeleteProfile: vi.fn(),
    onChangeTint: vi.fn(),
    ...overrides,
  };
  render(<ProfileBar {...props} />);
  return props;
}

describe("ProfileBar", () => {
  it("renders active profile pill and sibling profile buttons, switching on click", async () => {
    const user = userEvent.setup();
    const { onSwitchProfile } = renderBar();

    expect(screen.getByText("Personal")).toBeInTheDocument();
    const workBtn = screen.getByTitle("Work");
    await user.click(workBtn);

    expect(onSwitchProfile).toHaveBeenCalledWith("work");
  });

  it("opens ThemeDialPopover when clicking 'Customize profile tint' orb and closes on outside click or Escape", async () => {
    const user = userEvent.setup();
    renderBar();

    expect(screen.queryByRole("slider", { name: "Profile tint hue" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Customize profile tint" }));
    expect(screen.getByRole("slider", { name: "Profile tint hue" })).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    await waitForElementToBeRemoved(() =>
      screen.queryByRole("slider", { name: "Profile tint hue" }),
    );

    await user.click(screen.getByRole("button", { name: "Customize profile tint" }));
    expect(screen.getByRole("slider", { name: "Profile tint hue" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitForElementToBeRemoved(() =>
      screen.queryByRole("slider", { name: "Profile tint hue" }),
    );
  });

  it("creates a profile when clicking '+', entering name, picking emoji, and submitting", async () => {
    const user = userEvent.setup();
    const { onCreateProfile } = renderBar();

    await user.click(screen.getByRole("button", { name: "Create profile" }));

    const nameInput = screen.getByLabelText("Profile name");
    await user.type(nameInput, "Studio");
    await user.click(screen.getByRole("button", { name: "🦊" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(onCreateProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Studio",
        emoji: "🦊",
      }),
    );
  });

  it("allows editing and deleting the active profile when multiple profiles exist", async () => {
    const user = userEvent.setup();
    const { onUpdateProfile, onDeleteProfile } = renderBar();

    await user.click(screen.getByRole("button", { name: /Manage profile Personal/i }));

    const nameInput = screen.getByLabelText("Profile name");
    await user.clear(nameInput);
    await user.type(nameInput, "Focus");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onUpdateProfile).toHaveBeenCalledWith(
      "personal",
      expect.objectContaining({ name: "Focus" }),
    );

    await user.click(screen.getByRole("button", { name: /Manage profile Personal/i }));
    await user.click(screen.getByRole("button", { name: "Delete profile" }));

    expect(onDeleteProfile).toHaveBeenCalledWith("personal");
  });

  it("hides Delete profile button when only one profile exists", async () => {
    const user = userEvent.setup();
    renderBar({ profiles: [PROFILES[0]], activeProfile: PROFILES[0] });

    await user.click(screen.getByRole("button", { name: /Manage profile Personal/i }));
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete profile" })).not.toBeInTheDocument();
  });

  it("uses valid color-mix(...) instead of hex-alpha concatenation on hsl(...) for sibling dots and dial orb", () => {
    renderBar();

    const siblingBtn = screen.getByRole("button", { name: "Switch to Work" });
    const siblingStyle = siblingBtn.getAttribute("style") ?? "";
    expect(siblingStyle).not.toMatch(/hsl\([^)]+\)[0-9a-f]{2}/i);
    expect(siblingStyle).toContain("color-mix(in srgb,");

    const dialOrb = screen.getByRole("button", { name: "Customize profile tint" });
    const orbStyle = dialOrb.getAttribute("style") ?? "";
    expect(orbStyle).not.toMatch(/hsl\([^)]+\)[0-9a-f]{2}/i);
    expect(orbStyle).toContain("color-mix(in srgb,");
  });

  it("updates submitted tint when selecting a preset tint dot and keeps submit disabled for empty/whitespace names", async () => {
    const user = userEvent.setup();
    const { onCreateProfile, onUpdateProfile } = renderBar();

    await user.click(screen.getByRole("button", { name: "Create profile" }));

    const createBtn = screen.getByRole("button", { name: "Create" });
    expect(createBtn).toBeDisabled();

    const nameInput = screen.getByLabelText("Profile name");
    await user.type(nameInput, "   ");
    expect(createBtn).toBeDisabled();

    await user.clear(nameInput);
    await user.type(nameInput, "Studio");
    expect(createBtn).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Select Peach tint" }));
    await user.click(createBtn);

    const peach = DIA_MOOD_PRESETS.find((p) => p.id === "peach")!;
    expect(onCreateProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Studio",
        tint: peach.tint,
      }),
    );

    await user.click(screen.getByRole("button", { name: /Manage profile Personal/i }));

    const saveBtn = screen.getByRole("button", { name: "Save" });
    const manageInput = screen.getByLabelText("Profile name");
    await user.clear(manageInput);
    expect(saveBtn).toBeDisabled();

    await user.type(manageInput, "   ");
    expect(saveBtn).toBeDisabled();

    await user.clear(manageInput);
    await user.type(manageInput, "Focus");
    await user.click(screen.getByRole("button", { name: "Select Matcha tint" }));
    await user.click(saveBtn);

    const matcha = DIA_MOOD_PRESETS.find((p) => p.id === "matcha")!;
    expect(onUpdateProfile).toHaveBeenCalledWith(
      "personal",
      expect.objectContaining({
        name: "Focus",
        tint: matcha.tint,
      }),
    );
  });

  it("preserves Manage Profile labels during exit animation without flickering to New Profile", async () => {
    const user = userEvent.setup();
    renderBar();

    await user.click(screen.getByRole("button", { name: /Manage profile Personal/i }));
    expect(screen.getByText("Manage Profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete profile" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });

    // During the 180ms AnimatedPresence exit, labels must stay in Manage mode
    expect(screen.getByText("Manage Profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete profile" })).toBeInTheDocument();
    expect(screen.queryByText("New Profile")).not.toBeInTheDocument();

    await waitForElementToBeRemoved(() => screen.queryByText("Manage Profile"));
  });

  it("guards async submit and delete with isSubmitting so rapid double-clicks cannot duplicate mutations", async () => {
    let resolveCreate!: () => void;
    const onCreateProfile = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveCreate = resolve;
        }),
    );
    let resolveDelete!: () => void;
    const onDeleteProfile = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );

    renderBar({ onCreateProfile, onDeleteProfile });

    fireEvent.click(screen.getByRole("button", { name: "Create profile" }));
    fireEvent.change(screen.getByLabelText("Profile name"), { target: { value: "Studio" } });

    const createBtn = screen.getByRole("button", { name: "Create" });
    const form = createBtn.closest("form")!;
    fireEvent.click(createBtn);
    fireEvent.submit(form);

    expect(onCreateProfile).toHaveBeenCalledTimes(1);
    expect(createBtn).toBeDisabled();

    resolveCreate();
    await waitForElementToBeRemoved(() => screen.queryByText("New Profile"));

    // Now verify Delete button guard while async delete is in-flight
    fireEvent.click(screen.getByRole("button", { name: /Manage profile Personal/i }));
    const deleteBtn = screen.getByRole("button", { name: "Delete profile" });
    const saveBtn = screen.getByRole("button", { name: "Save" });
    fireEvent.click(deleteBtn);
    fireEvent.click(deleteBtn);

    expect(onDeleteProfile).toHaveBeenCalledTimes(1);
    expect(deleteBtn).toBeDisabled();
    expect(saveBtn).toBeDisabled();

    resolveDelete();
    await waitForElementToBeRemoved(() => screen.queryByText("Manage Profile"));
  });
});
