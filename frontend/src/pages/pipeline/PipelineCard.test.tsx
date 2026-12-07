import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { makeDeal, Providers } from "../../test/fixtures";
import { PipelineCard } from "./PipelineCard";

function setup(overrides = {}, isOpenStage = true) {
  render(
    <Providers>
      <PipelineCard deal={makeDeal({ value: { amount: 4_820_000, currency: "USD" }, probability: 25, ...overrides })} today="2026-12-06" isOpenStage={isOpenStage} />
    </Providers>,
  );
  return screen.getByTestId("pipeline-card");
}

describe("PipelineCard", () => {
  test("[P1] shows name, organization, value, probability and close date", () => {
    const card = setup();
    expect(screen.getByRole("link", { name: "Fleet telematics pilot" })).toHaveAttribute("href", "/deals/deal_1");
    expect(card).toHaveTextContent("Northwind Freight");
    expect(card).toHaveTextContent("$48K USD");
    expect(card).toHaveTextContent("25%");
    expect(card).toHaveTextContent("Jan 15, 2027");
  });

  test("[P1] the main contact's initials sit on a dot in the stage's color", () => {
    setup({ stage: "negotiation", main_contact_name: "Ada Brooks" });
    const dot = screen.getByTestId("contact-initials");
    expect(dot).toHaveTextContent("AB");
    expect(dot).toHaveAttribute("title", "Ada Brooks");
    expect(dot.style.background).toBe("var(--cer-ink)");
  });

  test("[P1][S5] the Late tag shows only when the deal is late", () => {
    setup({ close_date: "2026-12-05" });
    expect(screen.getByText("Late")).toBeInTheDocument();
  });

  test("[P1][S5] no Late tag on or before the close date", () => {
    setup({ close_date: "2026-12-06" });
    expect(screen.queryByText("Late")).toBeNull();
  });
});
