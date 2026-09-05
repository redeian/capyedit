import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SkyrimCompass } from "./SkyrimCompass";

describe("SkyrimCompass", () => {
  it("renders cardinal directions and intercardinal points", () => {
    render(
      <SkyrimCompass
        documentTitle="Dragonborn Chronicles"
        locationName="Bleak Falls Barrow"
        visible={true}
      />
    );

    // Cardinal directions
    expect(screen.getByText("N")).toBeInTheDocument();
    expect(screen.getByText("E")).toBeInTheDocument();
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("W")).toBeInTheDocument();

    // Intercardinal directions
    expect(screen.getByText("NE")).toBeInTheDocument();
    expect(screen.getByText("SE")).toBeInTheDocument();
    expect(screen.getByText("SW")).toBeInTheDocument();
    expect(screen.getByText("NW")).toBeInTheDocument();
  });

  it("renders location discovery banner with location name and document title", () => {
    render(
      <SkyrimCompass
        documentTitle="Dragonborn Chronicles"
        locationName="High Hrothgar"
        visible={true}
      />
    );

    expect(screen.getByText("High Hrothgar")).toBeInTheDocument();
    expect(screen.getByText(/Dragonborn Chronicles/i)).toBeInTheDocument();
  });

  it("renders realm alongside location name when realm prop is provided", () => {
    render(
      <SkyrimCompass
        documentTitle="Dragonborn Chronicles"
        locationName="Throat of the World"
        realm="High Hrothgar"
        visible={true}
      />
    );

    expect(screen.getByText("Throat of the World — High Hrothgar")).toBeInTheDocument();
  });

  it("renders diamond quest marker with accessible label and title", () => {
    render(
      <SkyrimCompass
        documentTitle="Elder Scroll (Dragon)"
        locationName="Throat of the World"
        visible={true}
      />
    );

    const questMarker = screen.getByLabelText(/Current Objective: Elder Scroll \(Dragon\)/i);
    expect(questMarker).toBeInTheDocument();
    expect(questMarker).toHaveAttribute("title", "Current Objective: Elder Scroll (Dragon)");
  });

  it("handles empty or default props gracefully", () => {
    render(<SkyrimCompass />);

    expect(screen.getByText("N")).toBeInTheDocument();
    expect(screen.getByText("Skyrim")).toBeInTheDocument();
    expect(screen.getByLabelText(/Current Objective: Untitled/i)).toBeInTheDocument();
  });

  it("applies visibility transition styling according to visible prop", () => {
    const { rerender, container } = render(
      <SkyrimCompass
        documentTitle="My Notes"
        locationName="Whiterun"
        visible={true}
      />
    );

    const hudRoot = container.firstChild as HTMLElement;
    expect(hudRoot).toHaveClass("opacity-100");

    rerender(
      <SkyrimCompass
        documentTitle="My Notes"
        locationName="Whiterun"
        visible={false}
      />
    );

    expect(hudRoot).toHaveClass("opacity-0");
    expect(hudRoot).toHaveClass("pointer-events-none");
  });

  it("renders compass ticks and decorative nordic borders/dividers", () => {
    const { container } = render(
      <SkyrimCompass
        documentTitle="Ancient Tome"
        locationName="Labyrinthian"
        visible={true}
      />
    );

    const compassTicks = container.querySelectorAll(".skyrim-compass-tick");
    expect(compassTicks.length).toBeGreaterThan(0);

    const dividers = container.querySelectorAll(".skyrim-nordic-divider");
    expect(dividers.length).toBeGreaterThan(0);
  });
});
