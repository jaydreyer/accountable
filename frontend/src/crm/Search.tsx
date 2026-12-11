import { useMemo, useState } from "react";

import { SearchBox, type SearchResults } from "../components/SearchBox";
import { money } from "../lib/money";
import { useSearch, type SearchReply } from "./queries";
import { StageChip } from "./StageChip";

function tableSearch(path: string, text: string) {
  return `${path}?${new URLSearchParams({ q: text })}`;
}

/** The backend's reply, as the search box's groups, in the order L2 gives. */
export function searchGroups(text: string, reply: SearchReply): SearchResults {
  return {
    text,
    groups: [
      {
        heading: "Organizations",
        noun: "organizations",
        total: reply.organizations.total,
        searchAll: tableSearch("/organizations", text),
        matches: reply.organizations.matches.map((match) => ({
          key: `organization-${match.id}`,
          to: `/organizations/${match.id}`,
          name: match.name,
          details: match.industry,
        })),
      },
      {
        heading: "Contacts",
        noun: "contacts",
        total: reply.contacts.total,
        searchAll: tableSearch("/contacts", text),
        matches: reply.contacts.matches.map((match) => ({
          key: `contact-${match.id}`,
          to: `/contacts/${match.id}`,
          name: match.name,
          details: match.organization_name,
        })),
      },
      {
        heading: "Deals",
        noun: "deals",
        total: reply.deals.total,
        searchAll: tableSearch("/deals", text),
        matches: reply.deals.matches.map((match) => ({
          key: `deal-${match.id}`,
          to: `/deals/${match.id}`,
          name: match.name,
          details: (
            <>
              {match.organization_name && <span className="truncate">{match.organization_name}</span>}
              <span className="num">{money(match.value)}</span>
              <StageChip stage={match.stage} />
            </>
          ),
        })),
      },
    ],
  };
}

/** The top-bar search over organizations, contacts and deals (L1). */
export function Search() {
  const [text, setText] = useState("");
  const search = useSearch(text);
  const results = useMemo(() => search.data && searchGroups(search.data.text, search.data.reply), [search.data]);
  return (
    <SearchBox
      label="Search organizations, contacts and deals"
      text={text}
      onTextChange={setText}
      results={results}
      failed={search.isError}
    />
  );
}
