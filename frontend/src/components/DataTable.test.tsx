import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { DataTable, columnsFor } from "./DataTable";

interface Row {
  id: string;
  name: string;
  industry: string;
  deals: number;
}
const col = columnsFor<Row>();
const columns = [
  col.accessor("name", { header: "Name", sortFn: "text" }),
  col.accessor("industry", { header: "Industry", sortFn: "text" }),
  col.accessor("deals", { header: "Deals", sortFn: "basic" }),
];
const rows: Row[] = [
  { id: "1", name: "Northwind Freight", industry: "Logistics", deals: 3 },
  { id: "2", name: "Acme Robotics", industry: "Manufacturing", deals: 10 },
  { id: "3", name: "Bluebird Health", industry: "Healthcare", deals: 1 },
];

const names = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);

function setup(data = rows) {
  return render(<DataTable data={data} columns={columns} searchLabel="Search organizations" emptyMessage="No organizations yet." />);
}

describe("DataTable", () => {
  test("[T1] search is case-insensitive across text columns", async () => {
    setup();
    const search = screen.getByRole("searchbox", { name: "Search organizations" });
    await userEvent.type(search, "LOGIST");
    expect(names()).toEqual(["Northwind Freight"]);
    await userEvent.clear(search);
    await userEvent.type(search, "acme");
    expect(names()).toEqual(["Acme Robotics"]);
  });

  test("[T2] a heading sorts ascending, then descending, and shows the arrow", async () => {
    setup();
    const heading = screen.getByRole("button", { name: /Name/ });
    await userEvent.click(heading);
    expect(names()).toEqual(["Acme Robotics", "Bluebird Health", "Northwind Freight"]);
    expect(heading).toHaveTextContent("↑");
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "ascending");
    await userEvent.click(heading);
    expect(names()).toEqual(["Northwind Freight", "Bluebird Health", "Acme Robotics"]);
    expect(heading).toHaveTextContent("↓");
  });

  test("[T2] numbers sort as numbers", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: /Deals/ }));
    expect(names()).toEqual(["Bluebird Health", "Northwind Freight", "Acme Robotics"]);
  });

  test("[T7] an empty table says so, and a search with no matches says that instead", async () => {
    const { unmount } = setup([]);
    expect(screen.getByRole("status")).toHaveTextContent("No organizations yet.");
    unmount();
    setup();
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByRole("status")).toHaveTextContent("No results for “zzz”.");
  });

  test("[T4] row actions are buttons named for the row", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <DataTable
        data={rows}
        columns={columns}
        searchLabel="Search"
        emptyMessage=""
        rowActions={(r) => ({ label: r.name, onEdit: () => onEdit(r.id), onDelete: () => onDelete(r.id) })}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit Acme Robotics" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Bluebird Health" }));
    expect(onEdit).toHaveBeenCalledWith("2");
    expect(onDelete).toHaveBeenCalledWith("3");
  });
});
