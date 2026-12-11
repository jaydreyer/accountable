# Activities and timelines

Notes, calls and emails, follow-ups, and the timelines on record pages. Part of the Accountable spec: read [docs/spec.md](../spec.md) first, because its terms and [Not in Accountable yet](../spec.md#not-in-accountable-yet) apply here too.

## Requirements

- **A1.** Every contact page and deal page has a Log activity button. An activity relates to one contact or one deal, never both.
- **A2.** Activities can be edited and deleted from any timeline they appear on.
- **A3.** A follow-up can be ticked done on a timeline or on the dashboard, and unticked on a timeline. Once done, it leaves the dashboard but stays on its timeline, marked done.
- **A4.** Timelines show the newest first. Each entry shows its type, when it happened, its description, any follow-up, a link to the contact or deal it belongs to, and, for an activity, who added it (U12).
- **A5.** Timelines show 50 entries at first, with a Show more button that reaches the end, however long the timeline is. If it fails, what's showing stays.

| Timeline on | Shows |
|---|---|
| Deal | Its activities and stage changes |
| Contact | Their activities, plus the activities and stage changes of deals where they're the main contact |
| Organization | Everything from its contacts and its deals, each entry once |
