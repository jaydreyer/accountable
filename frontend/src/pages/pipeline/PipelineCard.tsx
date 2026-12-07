import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";
import { Link } from "react-router";
import { stageColor } from "../../api/stages";
import type { Deal } from "../../api/types";
import { Icon } from "../../components/Icon";
import { LateTag } from "../../components/LateTag";
import { isLate } from "../../lib/dates";
import { formatDate, formatMoneyShort, formatShortDate, initials } from "../../lib/format";

/** P1: a card in an open column. */
export function PipelineCard({
  deal,
  today,
  isOpenStage,
  className = "",
  style,
  cardRef,
  cardProps,
  grip,
  onOpen,
}: {
  deal: Deal;
  today: string;
  isOpenStage: boolean;
  className?: string;
  style?: CSSProperties;
  cardRef?: Ref<HTMLDivElement>;
  cardProps?: HTMLAttributes<HTMLDivElement>;
  grip?: ReactNode;
  onOpen?: () => void;
}) {
  const late = isLate(deal.close_date, isOpenStage, today);
  const color = stageColor(deal.stage);
  return (
    <div
      ref={cardRef}
      className={`card ${className}`}
      style={style}
      data-testid="pipeline-card"
      data-deal-id={deal.id}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) return;
        onOpen?.();
      }}
      {...cardProps}
    >
      <Link className="n" to={`/deals/${deal.id}`} draggable={false}>
        {deal.name}
      </Link>
      <div className="o">{deal.organization_name}</div>
      <div className="v">{formatMoneyShort(deal.value)}</div>
      <div className="p">
        {late && <LateTag />}
        {deal.probability}%
      </div>
      <div className="foot">
        <span className="d">
          <Icon name="calendar" size={13} />
          {formatDate(deal.close_date)}
        </span>
        <span className="avatar" style={{ background: color.bg, color: color.fg }} title={deal.main_contact_name} data-testid="contact-initials">
          {initials(deal.main_contact_name)}
        </span>
      </div>
      {grip}
    </div>
  );
}

/** P1: a row in the compact Won and Lost lists. */
export function ClosedRow({
  deal,
  className = "",
  rowRef,
  rowProps,
  grip,
  onOpen,
}: {
  deal: Deal;
  className?: string;
  rowRef?: Ref<HTMLDivElement>;
  rowProps?: HTMLAttributes<HTMLDivElement>;
  grip?: ReactNode;
  onOpen?: () => void;
}) {
  return (
    <div
      ref={rowRef}
      className={`crow ${className}`}
      data-testid="closed-row"
      data-deal-id={deal.id}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button")) return;
        onOpen?.();
      }}
      {...rowProps}
    >
      <Link className="n" to={`/deals/${deal.id}`} draggable={false}>
        {deal.name}
      </Link>
      <span className="o">{deal.organization_name}</span>
      <span className="v">{formatMoneyShort(deal.value)}</span>
      <span className="d">{formatShortDate(deal.close_date)}</span>
      {grip}
    </div>
  );
}
