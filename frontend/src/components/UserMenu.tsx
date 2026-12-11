import { Check } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import type { Theme } from "../lib/mode";

export type Person = { name: string; email: string; initials: string };

type Props = {
  /** Blank until GET /api/me answers. */
  person: Person | undefined;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onSignOut: () => void;
};

const THEME_NAMES: [Theme, string][] = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
];

const ITEM =
  "flex cursor-pointer items-center justify-between gap-6 rounded-md px-2.5 py-1.5 outline-none data-[highlighted]:bg-hover";

/** The round button with the person's initials, and its menu: who they are, the theme and Sign out (U14, U15). */
export function UserMenu({ person, theme, onThemeChange, onSignOut }: Props) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Your account"
        title={person?.name}
        className="flex size-8 flex-none items-center justify-center rounded-full bg-avatar text-[13px] leading-[18px] font-semibold text-on-bright"
      >
        <span aria-hidden="true">{person?.initials}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-[240px] rounded-control bg-panel p-1.5 ring-1 ring-float-edge text-ink shadow-(--shadow-picker)"
        >
          <div className="px-2.5 py-1.5">
            <div>{person?.name}</div>
            <div className="num text-[13px] leading-[18px] text-muted">{person?.email}</div>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-grid" />
          <DropdownMenu.Label className="px-2.5 pt-1.5 pb-1 text-[13px] leading-[18px] font-semibold text-muted">
            Theme
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={(value) => onThemeChange(value as Theme)}>
            {THEME_NAMES.map(([value, name]) => (
              <DropdownMenu.RadioItem key={value} value={value} className={ITEM}>
                {name}
                <DropdownMenu.ItemIndicator>
                  <Check size={15} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="my-1 h-px bg-grid" />
          <DropdownMenu.Item onSelect={onSignOut} className={ITEM}>
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
