import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { OrganizationForm } from "../components/forms/OrganizationForm";
import { jsonResponse, mockFetch, Providers } from "../test/fixtures";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function renderForm() {
  render(
    <Providers>
      <OrganizationForm open onClose={() => {}} />
    </Providers>,
  );
}

describe("server errors in forms", () => {
  test("[G6] a 422 shows its message next to the field it names", async () => {
    mockFetch(() =>
      jsonResponse(
        { error: { code: "validation_failed", message: "Check the highlighted fields.", details: [{ field: "website", issue: "Enter a full web address." }] } },
        422,
      ),
    );
    renderForm();
    await userEvent.type(screen.getByLabelText("Name"), "Northwind");
    await userEvent.type(screen.getByLabelText(/Website/), "nope");
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    const message = await screen.findByText("Enter a full web address.");
    expect(message.closest(".field")?.querySelector("input")).toHaveAttribute("aria-invalid", "true");
  });

  test("[G6] any other error shows as a toast", async () => {
    mockFetch(() => jsonResponse({ error: { code: "internal_error", message: "Something went wrong on our side. Try again." } }, 500));
    renderForm();
    await userEvent.type(screen.getByLabelText("Name"), "Northwind");
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    await waitFor(() => expect(screen.getByText("Something went wrong on our side. Try again.")).toBeInTheDocument());
    expect(screen.getByText("Something went wrong on our side. Try again.").closest(".field")).toBeNull();
  });
});
