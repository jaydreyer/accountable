import { render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";

import { user } from "../test-utils";
import { SearchBox, type SearchGroup, type SearchResults } from "./SearchBox";

const LABEL = "Search organizations, contacts and deals";

function group(heading: string, names: string[], total = names.length): SearchGroup {
  const noun = heading.toLowerCase();
  return {
    heading,
    noun,
    total,
    searchAll: `/${noun}?q=harb`,
    matches: names.map((name, index) => ({
      key: `${noun}-${index}`,
      to: `/${noun}/${index + 1}`,
      name,
      details: `${name} details`,
    })),
  };
}

const FOUND: SearchResults = {
  text: "harb",
  groups: [
    group("Organizations", ["Harbor & Pine"]),
    group("Contacts", []),
    group("Deals", ["Harbor renewal", "Harbor support"], 7),
  ],
};

function Address() {
  const location = useLocation();
  return <output data-testid="address">{`${location.pathname}${location.search}`}</output>;
}

/** The box as the top bar holds it, with what's typed kept here. */
function Harness({ results, failed = false }: { results?: SearchResults; failed?: boolean }) {
  const [text, setText] = useState("");
  return (
    <>
      <SearchBox label={LABEL} text={text} onTextChange={setText} results={results} failed={failed} />
      <input aria-label="Another field" />
      <Address />
    </>
  );
}

function show(results?: SearchResults, failed = false) {
  render(
    <MemoryRouter initialEntries={["/pipeline"]}>
      <Harness results={results} failed={failed} />
    </MemoryRouter>,
  );
  return screen.getByRole("combobox", { name: LABEL });
}

function address() {
  return screen.getByTestId("address").textContent;
}

function list() {
  return within(screen.getByRole("listbox"));
}

describe("the search box", () => {
  it("is labelled for screen readers and reads Search", () => {
    const box = show(FOUND);
    expect(box.getAttribute("placeholder")).toBe("Search");
  });

  it("opens its list only once something is typed", async () => {
    const box = show(FOUND);
    await user().click(box);
    expect(screen.queryByRole("listbox")).toBeNull();
    await user().type(box, "harb");
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("shows the groups in order, leaving out a group with no matches", async () => {
    const box = show(FOUND);
    await user().type(box, "harb");
    const headings = [...document.querySelectorAll("[cmdk-group-heading]")].map((heading) => heading.textContent);
    expect(headings).toEqual(["Organizations", "Deals"]);
    expect(list().getByText("Harbor & Pine details")).toBeTruthy();
  });

  it("ends a group with more matches than it shows with Search all, which opens the table searched", async () => {
    const box = show(FOUND);
    await user().type(box, "harb");
    expect(list().queryByText('Search all organizations for "harb"')).toBeNull();
    await user().click(list().getByText('Search all deals for "harb"'));
    expect(address()).toBe("/deals?q=harb");
    expect((box as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("opens a picked match, then clears and closes", async () => {
    const box = show(FOUND);
    await user().type(box, "harb");
    await user().click(list().getByText("Harbor renewal"));
    expect(address()).toBe("/deals/1");
    expect((box as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("highlights the first match, so Enter opens it", async () => {
    const box = show(FOUND);
    await user().type(box, "harb");
    expect(
      list()
        .getByRole("option", { name: /Harbor & Pine/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    await user().keyboard("{Enter}");
    expect(address()).toBe("/organizations/1");
  });

  it("moves through the matches across the groups with the arrow keys", async () => {
    const box = show(FOUND);
    await user().type(box, "harb");
    await user().keyboard("{ArrowDown}{ArrowDown}");
    expect(
      list()
        .getByRole("option", { name: /Harbor support/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    await user().keyboard("{ArrowDown}");
    expect(
      list()
        .getByRole("option", { name: /Search all deals/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    await user().keyboard("{ArrowUp}{ArrowUp}{Enter}");
    expect(address()).toBe("/deals/1");
  });

  it("clears and closes on Escape, keeping the cursor in the box", async () => {
    const box = show(FOUND);
    await user().type(box, "harb");
    await user().keyboard("{Escape}");
    expect((box as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(box);
  });

  it("tells screen readers whether its list is open", async () => {
    const box = show(FOUND);
    expect(box.getAttribute("aria-expanded")).toBe("false");
    await user().type(box, "harb");
    expect(box.getAttribute("aria-expanded")).toBe("true");
    await user().keyboard("{Escape}");
    expect(box.getAttribute("aria-expanded")).toBe("false");
  });

  it("puts the cursor in the box on /", async () => {
    const box = show(FOUND);
    await user().keyboard("/");
    expect(document.activeElement).toBe(box);
    expect((box as HTMLInputElement).value).toBe("");
  });

  it("leaves / alone inside a text field", async () => {
    const box = show(FOUND);
    const other = screen.getByRole("textbox", { name: "Another field" });
    await user().type(other, "a/b");
    expect((other as HTMLInputElement).value).toBe("a/b");
    expect(document.activeElement).not.toBe(box);
  });

  it("says when nothing matches", async () => {
    const box = show({ text: "zzz", groups: [group("Organizations", []), group("Contacts", []), group("Deals", [])] });
    await user().type(box, "zzz");
    expect(list().getByText('No matches for "zzz".')).toBeTruthy();
  });

  it("doesn't say nothing matches while the results are for something else", async () => {
    const box = show({ text: "zz", groups: [group("Organizations", []), group("Contacts", []), group("Deals", [])] });
    await user().type(box, "zzz");
    expect(list().queryByText(/No matches/)).toBeNull();
  });

  it("can't open a match from the last search while the new one is on its way", async () => {
    // The results are still for "harb" when "harbo" has been typed.
    const box = show(FOUND);
    await user().type(box, "harbo");
    const option = list().getByRole("option", { name: /Harbor & Pine/ });
    expect(option.getAttribute("aria-disabled")).toBe("true");
    await user().keyboard("{Enter}");
    expect(address()).toBe("/pipeline");
    await user().click(option);
    expect(address()).toBe("/pipeline");
  });

  it("says a search failed, keeping what's typed", async () => {
    const box = show(undefined, true);
    await user().type(box, "harb");
    expect(list().getByText("Couldn't search. Try again.")).toBeTruthy();
    expect((box as HTMLInputElement).value).toBe("harb");
  });
});
