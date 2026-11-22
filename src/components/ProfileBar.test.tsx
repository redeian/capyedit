import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitForElementToBeRemoved } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileBar } from "./ProfileBar";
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
});
