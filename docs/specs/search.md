# Search

The search box in the top bar, which finds any organization, contact or deal by name. The tables keep their own search boxes (T1, T2). Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Requirements

- **L1.** A search box in the top bar, on every signed-in screen, including the not-found pages, finds organizations, contacts and deals by any part of their name, in any case. "harb" finds Harbor & Pine, and so does "PINE".
- **L2.** Matches appear in a list under the box as you type, grouped as Organizations, Contacts and Deals, with up to 5 in each group. Names that start with what was typed come first, then the rest, each part in name order. A group with no matches is left out.
- **L3.** A group with more matches than it shows ends with "Search all contacts for "harb"", which opens that table with its search box filled in (T4). The table's search folds case the same way, so it shows every match the list counted.
- **L4.** Picking a match opens its record, then clears and closes the search.
- **L5.** It all works by keyboard: the arrow keys move through the matches across the groups, Enter opens the highlighted one, which is the first until another is chosen, and Escape clears the box and closes the list. While a newer search is on its way, the last one's matches stay in view, faded, and can't be chosen. Pressing `/` anywhere outside a text field puts the cursor in the box.
- **L6.** Nothing matching says "No matches for "harb"." A search that fails says "Couldn't search. Try again." in the list, and what's typed stays.
- **L7.** Search works the same on SQLite and Postgres, including for names with accented letters.

## Design

### The box and its list

The box sits in the top bar between the five sections and today's date, 280px wide, in the Page color with an 8px radius and a magnifying glass icon in muted ink. Its placeholder is "Search", and its label for screen readers is "Search organizations, contacts and deals". It's built with `cmdk` and a Radix Popover, as the record pickers are (F3), so it needs no new dependency.

The list opens under the box once something is typed. It's 440px wide, on the panel color with the Shadow token and an 8px radius, and scrolls by itself if it's taller than the window allows.

```
+--------------------------------------------+
| Organizations                              |
|   Harbor & Pine          Hospitality       |
| Contacts                                   |
|   Sam Harbison           Northwind Supply  |
| Deals                                      |
|   Harbor & Pine renewal  $36,000  Proposal |
|   Search all deals for "harb"              |
+--------------------------------------------+
```

Each group is headed by its name in the label style and muted ink. Each match shows its name in ink, then, in muted ink: an organization's industry, a contact's organization, or a deal's organization, then its value in JetBrains Mono and its stage chip. The highlighted match uses the Hover token. The "Search all" line is a text link in the Rule underline style.

### How it searches

The list asks the backend once typing pauses for 150ms. `GET /api/search?q=` returns up to 5 matches in each group, with each group's full count.

The backend reads the names and ids of all three tables and matches them in Python, comparing `str.casefold()` of each name with that of the search text. SQLite's own lower-casing only covers the letters A to Z, so matching in the database would differ between SQLite and Postgres for names such as "Zoë", and Python's matching treats the search text as plain text, with no wildcards. At the limits in Q1 that's about 1,600 short names a search, well inside the time allowed.

The search text is trimmed and capped at 100 characters. An empty search returns nothing without reading the tables.
