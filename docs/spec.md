# Spec: Accountable

This spec describes Accountable as it stands today: what it does and how it's built and looks. This file is a short summary of the whole product with an index, and the detail lives in one file per area in `docs/specs/`. Together they're the description of the whole product, so a change that alters what Accountable does updates the files it affects to match. The chosen design is `docs/mockups/4-chosen-design.html`, described under [Chosen design](specs/visual-design.md#chosen-design). It sets the layout and look, and the spec matches it.

## The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance:

1. which companies we deal with,
2. who our contacts are,
3. what's in the sales pipeline,
4. what happened last with a customer,
5. what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well, and feels sharp, modern and professional.

It has five sections: the Dashboard, Organizations, Contacts, Deals and the Pipeline. It keeps four kinds of record: organizations, the contacts who work there, the deals we hope to win with them, and the activities (notes, calls and emails) logged against contacts and deals.

It's used by one salesperson, every day, with their own real data. They start from the sample data to look around, then empty it and type in their own records. No other systems are involved.

### Not in Accountable yet

Sign-in, user accounts or several users sharing the data; a record of who did what; following the device's own dark mode setting; a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data; and running anywhere but the computer it's installed on.

## Index

[Not in Accountable yet](#not-in-accountable-yet) and the [Terms](#terms) below apply in every area file. Requirement IDs, such as N1 or P4, are unique across the files.

| Area | File | Holds |
|---|---|---|
| Decisions | [specs/decisions.md](specs/decisions.md) | The project owner's decisions: agreed, worth knowing, and smaller calls |
| Shell and light and dark mode | [specs/shell.md](specs/shell.md) | The top bar, addresses, error screens and the mode button (N1 to N8), and the shell screen |
| Organizations, contacts and deals | [specs/records.md](specs/records.md) | Tables (T1 to T9), adding and editing (F1 to F11), deleting (D1 to D3), record pages (R1 to R5), and their screens |
| Deals: stage changes and the pipeline | [specs/deals.md](specs/deals.md) | Stage changes (S1 to S6), the pipeline (P1 to P9), the backend stage-change rules, and the pipeline screen |
| Activities and timelines | [specs/activities.md](specs/activities.md) | Activities, follow-ups and timelines (A1 to A5) |
| Dashboard | [specs/dashboard.md](specs/dashboard.md) | The dashboard's figures, charts and lists (H1 to H9), and its screen |
| Data, sample data and running | [specs/data.md](specs/data.md) | Sample data (M1 to M5), running and keeping data (C1 to C6), the data model, reset and empty, and the commands and first run |
| Architecture | [specs/architecture.md](specs/architecture.md) | The architecture and file layout, libraries, API and frontend rules |
| Visual design | [specs/visual-design.md](specs/visual-design.md) | Color tokens, stage and chart colors, type, shapes, charts, motion, words, and the chosen design |
| Quality, security and testing | [specs/quality.md](specs/quality.md) | Quality (Q1 to Q4), security, and testing |

## Terms

| Term | Meaning |
|---|---|
| Today | The date on the computer running the app |
| Open deal | Stage is New, Qualified, Proposal or Negotiation |
| Closed deal | Stage is Won or Lost |
| Late deal | An open deal whose close date is before today. A deal due today isn't late. |
| Expected revenue | Value times probability, rounded to the nearest dollar for each deal, then added up. Halves round up, on both the backend and the frontend, using whole-number arithmetic. Open deals only. |
| Month won | The calendar month of a Won deal's close date |
| Overdue follow-up | Not done, with a follow-up date before today |
| Upcoming follow-up | Not done, with a follow-up date of today or later |
| Blank link | A deal's organization or main contact, or a contact's organization, cleared by a delete. Shown as "None". |
