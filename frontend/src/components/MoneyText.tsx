import type { Money } from "../api/types";
import { formatMoney, formatMoneyShort } from "../lib/format";

export function MoneyText({ value, short = false }: { value: Money | number; short?: boolean }) {
  return <span className="num">{short ? formatMoneyShort(value) : formatMoney(value)}</span>;
}
