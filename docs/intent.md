# Intent: the Accountable MVP

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Proposed outcome

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. This first version, the MVP, is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

### Five sections

- **Dashboard**, the landing page: how sales are going at a glance. Deals won and revenue won month by month, the open pipeline and its expected revenue (each deal's value times its probability of close), a sales funnel showing how much value reaches each stage, recent activity, and the follow-ups that are coming up or overdue. It should be visually stunning, with at least a line chart, a bar chart and a visual of the pipeline. Which figures each one shows, and how, is the designer's call, within these rules:
  - **Funnel**: each stage shows the value of every deal that ever reached it: deals now at that stage or a later one, plus lost deals up to the furthest stage they got to before being lost. It uses the history of stage changes, so it narrows the way a real funnel does.
  - **Follow-ups**: "coming up" means overdue follow-ups first, then those due in the next 7 days. Later ones show only on their contact or deal.
- **Organizations**: the companies we do business with. Open one to see its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers, with a filter by status. Open one to see their organization and a timeline of everything that has happened with them.
- **Deals**: the potential sales, with each one's stage, value and close date. Open one to see its details and its timeline. A deal still open after its expected close date stands out, in the table and on its pipeline card.
- **Pipeline**: the deals as cards on a board, one column per stage. Drag a card to another column to change the deal's stage, or within a column to change its place; a card can be dropped anywhere in an open column, and it stays where it was dropped. Won and Lost always list their deals by close date, newest first. A new deal can be added straight into a column, at that stage. The board shows the total value and expected revenue of the deals still open, each column shows its own, and the figures change as soon as a card moves.

Every table has a search box, columns you can sort by clicking their headings, a way to add a new record, and edit and delete on each row. That's how we add a new deal, a new lead or a new customer. Deleting asks first, and says what will happen to the records linked to the one being deleted, with how many of each:

- Deleting an **organization** deletes its contacts, its deals and all their activities.
- Deleting a **contact** deletes the activities linked only to it; activities that are also on a deal stay on the deal. It's refused while the contact is the main contact of any deal, and the message names those deals so they can be changed first.
- Deleting a **deal** deletes its activities, including its stage-change entries.

From any contact or deal you can log an activity (a note, call or email) and give it a follow-up date. A follow-up shows on the dashboard as a task until it's marked done. Activities can be edited and deleted too. An activity logged on a deal is linked to the deal and to its main contact, so it shows in both timelines.

When a deal moves to another stage, including Won or Lost, an entry such as "Moved from Proposal to Negotiation" appears in its timeline and in the dashboard's recent activity by itself. These entries are a record of what happened: they can't be edited or deleted, and they go only when their deal is deleted.

### Four kinds of record

- **Organization**: a company we do business with. Name, website, industry and notes. An organization has many contacts and many deals.
- **Contact**: a person we deal with. Name, email, phone, job title, the organization they belong to (required), and a status (lead, qualified or customer). A lead is a contact with the lead status, so there's no separate list of leads.
- **Deal**: a potential sale. Name, the organization and the main contact it is with (both required, and the main contact must belong to that organization), its stage (New, Qualified, Proposal, Negotiation, Won or Lost), its value in US dollars, its probability of close, and its expected or actual close date.
  - Each stage has a usual probability of close: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%. A deal takes its new stage's probability when it moves; a probability set by hand is kept until the stage changes.
  - When a deal moves to Won or Lost, its close date becomes today, the actual close date. It can still be edited afterwards. Revenue won month by month goes by this date. A deal moved from Won or Lost back to an open stage gets a close date 30 days ahead, which can be edited.
- **Activity**: something that happened, or needs to happen, with a contact or deal. Type (note, call or email), the contact or deal it relates to, a description and when it happened, and optionally a follow-up date and whether it's done.

### Sample data

Accountable comes with realistic sample data, so every screen looks alive the first time it starts: about 12 organizations across several industries, 40 contacts at every status, 35 deals at every stage (including deals won and lost over the past 12 months, deals expected to close in the months ahead and a few running late), and about 120 activities, with some follow-ups due soon and some overdue. Dates are set relative to the day the data is created, so a fresh reset always looks current.

### Look and feel

The look follows Accountable's brand guidelines, which take priority over any general design guidance. The MVP is light mode, designed for a laptop or desktop screen.

Stage colors, on the board and in charts: the open stages take the brand's colors in order, New Sea Green, Qualified Marigold, Proposal Coral and Negotiation Cerulean. Won is Midnight and Lost is Sea Mist grey. Raspberry is kept for things that need attention: late deals and overdue follow-ups.

## Affected users and systems

- One salesperson, using Accountable on their own computer every day. The rest of the sales team joins later.
- No other systems are involved yet.

## Constraints

- The technology in `docs/TECH_STACK.md`.
- It runs locally and needs no internet connection to use, on Mac, Linux and Windows. Node.js and uv are installed once, following documented steps. After that, `npm start` is the one command: on the first run it installs whatever is missing, then starts the app and opens it in the browser.
- Every change is kept: it's still there after a browser refresh, and every time the app starts it shows every change made before.
- One documented command resets the data to the sample data, to start again from scratch.
- Not in the MVP: sign-in, user accounts or several users; a dark mode or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Success criteria

1. Someone non-technical can install the prerequisites by following the documented steps, start Accountable with `npm start`, and land on the dashboard in their browser, with sample data on every screen.
2. Organizations, contacts (leads, qualified contacts and customers) and deals can each be added, found by searching, sorted, edited and deleted from their tables, and every change is still there after a refresh and after a restart. Deleting asks first, says what happens to linked records, and follows the rules above. The reset command brings back the sample data.
3. Contacts can be filtered by status, and each record's page shows the records it's linked to.
4. Dragging a deal to another column on the pipeline changes its stage and its probability of close, and the deals list shows both. A deal dropped on Won or Lost gets today as its close date. A card dropped anywhere in a column, including higher or lower in its own column, stays there after a refresh. The board's and the columns' totals and expected revenue change as soon as the card moves. A deal added in a column starts at that stage, and late deals stand out.
5. An activity or follow-up logged on a contact or deal appears in its timeline, newest first; one logged on a deal also appears on its main contact's timeline. An entry for each change of stage appears too, and can't be edited or deleted. Follow-ups show on the dashboard as overdue or due in the next 7 days until they're marked done.
6. The dashboard's figures match the data, and they reflect a deal marked won or a new follow-up.
7. Every screen is sharp, modern and professional, and follows the brand. The dashboard is visually stunning, with a line chart, a bar chart and a visual of the pipeline.
8. Before it's called done, someone has used it end to end in a real browser, the way a salesperson would: every section and every action above, each screen checked by eye, with no errors in the browser's console. Passing tests is necessary, but it isn't enough.

## Open questions

- Sign-in, several people sharing the same data, and a record of who did what are for a later intent.
- Making Accountable available to people beyond the computer it runs on is for later too.
