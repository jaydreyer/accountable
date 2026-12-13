import type { Card } from "./tools";

type Props = {
  card: Card & { status: "waiting" | "confirmed" | "cancelled" };
  onConfirm: () => void;
  onCancel: () => void;
};

/** What a change will do, exactly, and nothing sent until Confirm (J10, J11). */
export function ConfirmCard({ card, onConfirm, onCancel }: Props) {
  return (
    <div role="group" aria-label={card.title} className="flex flex-col gap-2 rounded-card bg-panel p-3">
      <p className="font-semibold [overflow-wrap:anywhere]">{card.title}</p>
      {card.lines.length > 0 && (
        <ul className="flex flex-col gap-1">
          {card.lines.map((line) => (
            <li key={line.label} className="[overflow-wrap:anywhere]">
              <span className="text-muted">{line.label}: </span>
              {line.from !== undefined && (
                <>
                  <span className={line.mono ? "num" : undefined}>{line.from}</span> to{" "}
                </>
              )}
              <span className={line.mono ? "num" : undefined}>{line.to}</span>
            </li>
          ))}
        </ul>
      )}
      {card.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {card.status === "waiting" ? (
        <div className="mt-1 flex gap-2">
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            Confirm
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        </div>
      ) : (
        <p className="text-muted">{card.status === "confirmed" ? "Confirmed." : "Cancelled."}</p>
      )}
    </div>
  );
}
