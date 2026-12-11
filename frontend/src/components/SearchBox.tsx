import { Command } from "cmdk";
import { Search } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useNavigate } from "react-router";

export type SearchMatch = { key: string; to: string; name: string; details: ReactNode };

export type SearchGroup = {
  heading: string;
  /** What the group holds, for "Search all contacts for …". */
  noun: string;
  total: number;
  matches: SearchMatch[];
  /** Where "Search all" goes: the table, searched for the same text. */
  searchAll: string;
};

/** The groups found for a search, and the text they were found for. */
export type SearchResults = { text: string; groups: SearchGroup[] };

type Props = {
  label: string;
  text: string;
  onTextChange: (text: string) => void;
  /** The latest results, which may be for what was typed a moment ago. */
  results: SearchResults | undefined;
  failed: boolean;
};

// Matches for what was typed a moment ago stay in view but can't be chosen, so Enter
// can't open a record from the last search while the new one is on its way (L5).
const ITEM =
  "cursor-pointer rounded-md px-2.5 py-1.5 data-[selected=true]:bg-hover data-[disabled=true]:cursor-default data-[disabled=true]:opacity-60";

function isTextField(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function firstValue(results: SearchResults | undefined) {
  return results?.groups.find((group) => group.matches.length > 0)?.matches[0].key ?? "";
}

/** Pressing / anywhere outside a text field puts the cursor in the box (L5). */
function useSlashToFocus(input: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || isTextField(event.target)) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [input]);
}

/**
 * A search box whose list opens under it as you type, grouped, with "Search all" where a
 * group has more than it shows. The caller does the searching (L1 to L6).
 */
export function SearchBox({ label, text, onTextChange, results, failed }: Props) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // The highlighted match: the first, until the arrow keys or the pointer choose another.
  const [selected, setSelected] = useState("");
  useSlashToFocus(input);

  // New results highlight their first match again.
  const [highlightedIn, setHighlightedIn] = useState(results);
  if (results !== highlightedIn) {
    setHighlightedIn(results);
    setSelected(firstValue(results));
  }

  const wanted = text.trim();
  const groups = results?.groups.filter((group) => group.matches.length > 0) ?? [];
  const current = results !== undefined && results.text === wanted;
  const listOpen = open && wanted !== "";

  // cmdk always marks its input as expanded and overrides any aria-expanded passed to it,
  // so the box says whether the list is open by setting the attribute itself.
  useEffect(() => {
    input.current?.setAttribute("aria-expanded", String(listOpen));
  }, [listOpen]);

  function type(value: string) {
    onTextChange(value);
    setOpen(value.trim() !== "");
  }

  function go(to: string) {
    navigate(to);
    onTextChange("");
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    onTextChange("");
    setOpen(false);
  }

  return (
    <Command
      label={label}
      shouldFilter={false}
      value={selected}
      onValueChange={setSelected}
      onKeyDown={onKeyDown}
      className="flex-none"
    >
      <Popover.Root open={listOpen} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <div ref={anchor} className="relative w-[280px]">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted"
            />
            <Command.Input
              ref={input}
              value={text}
              onValueChange={type}
              onFocus={() => setOpen(wanted !== "")}
              placeholder="Search"
              aria-label={label}
              className="input h-9 pl-8"
            />
          </div>
        </Popover.Anchor>
        <Popover.Content
          align="start"
          sideOffset={6}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          // Clicking back into the box keeps the list open.
          onInteractOutside={(event) => {
            if (anchor.current?.contains(event.target as Node)) event.preventDefault();
          }}
          className="z-50 w-[440px] rounded-control bg-panel p-1.5 ring-1 ring-float-edge shadow-(--shadow-picker)"
        >
          <Command.List className="max-h-[calc(var(--radix-popover-content-available-height)-16px)] overflow-y-auto">
            {failed && <p className="px-2.5 py-2 text-muted">Couldn&apos;t search. Try again.</p>}
            {!failed && current && groups.length === 0 && (
              <p className="px-2.5 py-2 text-muted">No matches for &quot;{wanted}&quot;.</p>
            )}
            {!failed &&
              results &&
              groups.map((group) => (
                <Command.Group
                  key={group.heading}
                  heading={group.heading}
                  className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-1.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[13px] [&_[cmdk-group-heading]]:leading-[18px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted"
                >
                  {group.matches.map((match) => (
                    <Command.Item
                      key={match.key}
                      value={match.key}
                      disabled={!current}
                      onSelect={() => go(match.to)}
                      className={`${ITEM} flex items-center justify-between gap-3`}
                    >
                      <span className="min-w-0 truncate">{match.name}</span>
                      <span className="flex min-w-0 flex-none items-center gap-2 text-[13px] leading-[18px] text-muted">
                        {match.details}
                      </span>
                    </Command.Item>
                  ))}
                  {group.total > group.matches.length && (
                    <Command.Item
                      value={`all-${group.noun}`}
                      disabled={!current}
                      onSelect={() => go(group.searchAll)}
                      className={ITEM}
                    >
                      <span className="link">
                        Search all {group.noun} for &quot;{results.text}&quot;
                      </span>
                    </Command.Item>
                  )}
                </Command.Group>
              ))}
          </Command.List>
        </Popover.Content>
      </Popover.Root>
    </Command>
  );
}
