/**
 * The pipeline board (P1–P7): the stage totals strip, four open columns you can drop anywhere in,
 * and the Won and Lost lists that take a drop as a whole column.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type PointerEventHandler, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMoveDeal } from "../api/moves";
import { useDeals } from "../api/queries";
import { stageColor, useStages } from "../api/stages";
import type { Deal, StageId } from "../api/types";
import { DealForm } from "../components/forms/DealForm";
import { Icon } from "../components/Icon";
import { HeaderBar } from "../components/layout/HeaderBar";
import { useToast } from "../components/Toast";
import { formatDate, formatMoneyShort } from "../lib/format";
import { byPosition, closedList, columnTotals, openTotals } from "../lib/pipeline";
import { dropPosition } from "../lib/positions";
import { useToday } from "../lib/useToday";
import { ClosedRow, PipelineCard } from "./pipeline/PipelineCard";

const COLUMN_PREFIX = "column:";
type Columns = Record<string, string[]>;

const BoardContext = createContext<{ today: string; open: (id: string) => void; isOpen: (id: string) => boolean }>({
  today: "",
  open: () => {},
  isOpen: () => true,
});

/**
 * P7: the arrow keys move to the next card or column in that direction. The lifted card is drawn
 * tilted, which widens its box by a few pixels; without a margin, cards in its own column would
 * count as "to the right" of it.
 */
const KEY_MARGIN = 12;
const boardKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const rect = args.context.collisionRect;
  if (!rect) return sortableKeyboardCoordinates(event, args);
  const shift = { ArrowRight: [KEY_MARGIN, 0], ArrowLeft: [-KEY_MARGIN, 0], ArrowDown: [0, KEY_MARGIN], ArrowUp: [0, -KEY_MARGIN] }[event.code];
  if (!shift) return sortableKeyboardCoordinates(event, args);
  const [dx, dy] = shift;
  const moved = { ...rect, left: rect.left + dx, right: rect.right + dx, top: rect.top + dy, bottom: rect.bottom + dy };
  return sortableKeyboardCoordinates(event, { ...args, context: { ...args.context, collisionRect: moved } });
};

function matches(deal: Deal, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || deal.name.toLowerCase().includes(q) || deal.organization_name.toLowerCase().includes(q);
}

function Grip({ label, setRef, props }: { label: string; setRef: (el: HTMLElement | null) => void; props: Record<string, unknown> }) {
  return (
    <button type="button" className="grip" ref={setRef} aria-label={`Move ${label}`} {...props}>
      <Icon name="grip" size={14} />
    </button>
  );
}

function SortableCard({ deal }: { deal: Deal }) {
  const { today, open, isOpen } = useContext(BoardContext);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    data: { type: "card" },
  });
  return (
    <PipelineCard
      deal={deal}
      today={today}
      isOpenStage={isOpen(deal.stage)}
      cardRef={setNodeRef}
      className={isDragging ? "placeholder" : ""}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      cardProps={{ onPointerDown: listeners?.onPointerDown as PointerEventHandler<HTMLDivElement> | undefined }}
      onOpen={() => open(deal.id)}
      grip={
        <Grip
          label={deal.name}
          setRef={setActivatorNodeRef}
          props={{ ...attributes, role: undefined, tabIndex: 0, onKeyDown: listeners?.onKeyDown }}
        />
      }
    />
  );
}

function DraggableRow({ deal }: { deal: Deal }) {
  const { open } = useContext(BoardContext);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: deal.id, data: { type: "row" } });
  return (
    <ClosedRow
      deal={deal}
      rowRef={setNodeRef}
      className={isDragging ? "placeholder" : ""}
      rowProps={{ onPointerDown: listeners?.onPointerDown as PointerEventHandler<HTMLDivElement> | undefined }}
      onOpen={() => open(deal.id)}
      grip={
        <Grip
          label={deal.name}
          setRef={setActivatorNodeRef}
          props={{ ...attributes, role: undefined, tabIndex: 0, onKeyDown: listeners?.onKeyDown }}
        />
      }
    />
  );
}

function ColumnHead({ stage, count, chip, onAdd }: { stage: StageId; count: number; chip: boolean; onAdd: () => void }) {
  const { label } = useStages();
  const color = stageColor(stage);
  return (
    <div className="col-h">
      <span className="l">
        {chip ? (
          <span className="chip" style={{ background: color.bg, color: color.fg }}>
            {label(stage)}
          </span>
        ) : (
          <>
            <span className="dot" style={{ background: color.fill }} aria-hidden="true" />
            <h2 style={{ fontSize: 13, fontWeight: 600 }}>{label(stage)}</h2>
          </>
        )}
        <span className="c" aria-label={`${count} deals`}>
          {count}
        </span>
      </span>
      <button type="button" className="icon-btn" aria-label={`Add deal at ${label(stage)}`} onClick={onAdd}>
        <Icon name="plus" size={14} />
      </button>
    </div>
  );
}

function OpenColumn({ stage, deals, onAdd }: { stage: StageId; deals: Deal[]; onAdd: () => void }) {
  const { setNodeRef } = useDroppable({ id: `${COLUMN_PREFIX}${stage}` });
  const { label } = useStages();
  return (
    <section className="col" ref={setNodeRef} aria-label={`${label(stage)} column`} data-testid={`column-${stage}`}>
      <ColumnHead stage={stage} count={deals.length} chip={false} onAdd={onAdd} />
      <SortableContext id={stage} items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <div className="col-body">
          {deals.map((deal) => (
            <SortableCard key={deal.id} deal={deal} />
          ))}
        </div>
      </SortableContext>
    </section>
  );
}

function ClosedColumn({
  stage,
  deals,
  total,
  highlighted,
  onAdd,
}: {
  stage: StageId;
  deals: Deal[];
  total: number;
  highlighted: boolean;
  onAdd: () => void;
}) {
  const { setNodeRef } = useDroppable({ id: `${COLUMN_PREFIX}${stage}` });
  const { label } = useStages();
  const { shown, earlier } = closedList(deals, stage);
  return (
    <section
      className={`col${highlighted ? " drop-target" : ""}`}
      ref={setNodeRef}
      aria-label={`${label(stage)} column`}
      data-testid={`column-${stage}`}
    >
      <ColumnHead stage={stage} count={total} chip onAdd={onAdd} />
      <div className="closed">
        {shown.length === 0 && <p className="none">No deals {stage === "won" ? "won" : "lost"} yet.</p>}
        {shown.map((deal) => (
          <DraggableRow key={deal.id} deal={deal} />
        ))}
        {earlier > 0 && (
          <Link className="more" to={`/deals?stage=${stage}`}>
            + {earlier} earlier
          </Link>
        )}
      </div>
    </section>
  );
}

function Strip({ deals }: { deals: Deal[] }) {
  const stages = useStages();
  const all = openTotals(deals, stages.openIds);
  return (
    <section className="flow" aria-label="Open pipeline totals" data-testid="stage-strip">
      {stages.openIds.map((stage) => {
        const t = columnTotals(deals, stage);
        const color = stageColor(stage);
        return (
          <div key={stage} className="seg" style={{ background: color.bg, color: color.fg }} data-testid={`strip-${stage}`}>
            <div className="s">
              <span>{stages.label(stage)}</span>
              <span className="num" style={{ fontWeight: 500 }}>
                {t.count}
              </span>
            </div>
            <div className="v">{formatMoneyShort(t.value)}</div>
            <div className="e">Exp. {formatMoneyShort(t.expected)}</div>
          </div>
        );
      })}
      <div className="total" data-testid="strip-total">
        <div className="s">All open deals · {all.count}</div>
        <div className="v">{formatMoneyShort(all.value)}</div>
        <div className="e">Exp. {formatMoneyShort(all.expected)}</div>
      </div>
    </section>
  );
}

export function Pipeline() {
  const deals = useDeals();
  const stages = useStages();
  const today = useToday();
  const navigate = useNavigate();
  const { show } = useToast();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<{ open: boolean; stage?: StageId }>({ open: false });
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overClosed, setOverClosed] = useState<StageId | null>(null);
  const startColumns = useRef<Columns | null>(null);
  const justDragged = useRef(false);
  // Right after a card jumps to another column the layout shifts under the pointer, and the
  // collision can flip between two targets on every measure. Holding the last target for one
  // frame stops that loop (the dnd-kit multi-container pattern).
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const recentlyMoved = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      recentlyMoved.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [dragColumns]);

  const move = useMoveDeal({
    today,
    onSaved: (saved, before) => {
      if (!stages.isOpen(before.stage) && stages.isOpen(saved.stage)) {
        show(`Reopened ${saved.name}. Its close date is now ${formatDate(saved.close_date)}.`);
      }
    },
  });

  const all = useMemo(() => deals.data ?? [], [deals.data]);
  const byId = useMemo(() => new Map(all.map((d) => [d.id, d])), [all]);
  const visible = useMemo(() => all.filter((d) => matches(d, query)), [all, query]);

  const serverColumns = useMemo(() => {
    const out: Columns = {};
    for (const stage of stages.openIds) out[stage] = byPosition(visible.filter((d) => d.stage === stage)).map((d) => d.id);
    return out;
  }, [visible, stages.openIds]);
  const columns = dragColumns ?? serverColumns;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: boardKeyboardCoordinates }),
  );

  const collision: CollisionDetection = (args) => {
    if (recentlyMoved.current && lastOverId.current !== null) return [{ id: lastOverId.current }];
    const within = pointerWithin(args);
    let result = within;
    if (within.length > 0) {
      const card = within.find((c) => !String(c.id).startsWith(COLUMN_PREFIX));
      result = card ? [card] : within;
    } else {
      result = closestCorners(args);
    }
    if (result.length > 0) lastOverId.current = result[0].id;
    return result;
  };

  const containerOf = (id: UniqueIdentifier, cols: Columns): StageId | null => {
    const key = String(id);
    if (key.startsWith(COLUMN_PREFIX)) return key.slice(COLUMN_PREFIX.length) as StageId;
    for (const [stage, ids] of Object.entries(cols)) if (ids.includes(key)) return stage as StageId;
    const deal = byId.get(key);
    return deal && !stages.isOpen(deal.stage) ? deal.stage : null;
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    startColumns.current = serverColumns;
    setDragColumns(serverColumns);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || !dragColumns) return;
    const target = containerOf(over.id, dragColumns);
    if (!target) return;
    const id = String(active.id);
    if (!stages.isOpen(target)) {
      // Won and Lost take a drop as a whole column: no position to show, the column highlights.
      setOverClosed(target);
      setDragColumns((cols) => {
        if (!cols) return cols;
        const next: Columns = {};
        for (const [stage, ids] of Object.entries(cols)) next[stage] = ids.filter((x) => x !== id);
        return next;
      });
      return;
    }
    setOverClosed(null);
    const source = containerOf(id, dragColumns);
    const overKey = String(over.id);
    const overColumn = overKey.startsWith(COLUMN_PREFIX);
    // Within one column the sortable strategy shows the gap; only the empty space below the
    // cards (the column itself) needs the card moved to the end.
    if (source === target && !overColumn) return;
    if (source !== target) recentlyMoved.current = true;
    setDragColumns((cols) => {
      if (!cols) return cols;
      const without = Object.fromEntries(Object.entries(cols).map(([stage, ids]) => [stage, ids.filter((x) => x !== id)]));
      const list = without[target];
      let index = list.length;
      if (!overColumn) {
        const overIndex = list.indexOf(overKey);
        const translated = active.rect.current.translated;
        const below = translated && over.rect ? translated.top > over.rect.top + over.rect.height / 2 : false;
        index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : list.length;
      }
      if (cols[target][index] === id && cols[target].length === list.length + 1) return cols;
      without[target] = [...list.slice(0, index), id, ...list.slice(index)];
      return without;
    });
  };

  const finish = () => {
    lastOverId.current = null;
    recentlyMoved.current = false;
    setActiveId(null);
    setOverClosed(null);
    setDragColumns(null);
    startColumns.current = null;
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 0);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    const deal = byId.get(id);
    const cols = dragColumns;
    if (!over || !deal || !cols) return finish();
    const target = containerOf(over.id, cols);
    if (!target) return finish();

    if (!stages.isOpen(target)) {
      if (target !== deal.stage) void move(deal, target);
      return finish();
    }

    // Final order in the target column, then the position between its visible neighbours.
    let list = cols[target];
    const overKey = String(over.id);
    if (overKey.startsWith(COLUMN_PREFIX) && !list.includes(id)) {
      list = [...list, id];
    } else if (list.includes(overKey) && list.includes(id)) {
      list = arrayMove(list, list.indexOf(id), list.indexOf(overKey));
    } else if (!list.includes(id)) {
      list = [...list, id];
    }
    const index = list.indexOf(id);
    const before = startColumns.current?.[target] ?? [];
    if (deal.stage === target && before.indexOf(id) === index && before.length === list.length) return finish();

    // Place it among every card in the column, including any hidden by the search.
    const full = byPosition(all.filter((d) => d.stage === target && d.id !== id));
    const neighbourBefore = index > 0 ? list[index - 1] : null;
    const neighbourAfter = index < list.length - 1 ? list[index + 1] : null;
    let fullIndex = 0;
    if (neighbourBefore) fullIndex = full.findIndex((d) => d.id === neighbourBefore) + 1;
    else if (neighbourAfter) fullIndex = Math.max(0, full.findIndex((d) => d.id === neighbourAfter));
    void move(deal, target, dropPosition(full, fullIndex));
    finish();
  };

  const onDragCancel = () => finish();

  const activeDeal = activeId ? byId.get(activeId) : undefined;
  const dealName = (id: UniqueIdentifier) => byId.get(String(id))?.name ?? "the deal";
  /** A column, or the column of the card the pointer or keys are over. */
  const placeName = (id: UniqueIdentifier) => {
    const stage = containerOf(id, dragColumns ?? serverColumns);
    return stage ? `the ${stages.label(stage)} column` : "the board";
  };
  const context = useMemo(
    () => ({
      today,
      isOpen: stages.isOpen,
      open: (id: string) => {
        if (!justDragged.current) navigate(`/deals/${id}`);
      },
    }),
    [today, stages.isOpen, navigate],
  );

  let board: ReactNode = null;
  if (deals.data) {
    board = (
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          screenReaderInstructions: {
            draggable: "To move a deal, press space or enter. Use the arrow keys to move it, then press space or enter to drop it, or escape to cancel.",
          },
          announcements: {
            onDragStart: ({ active }) => `Picked up ${dealName(active.id)}.`,
            onDragOver: ({ active, over }) => (over ? `${dealName(active.id)} is over ${placeName(over.id)}.` : `${dealName(active.id)} is not over a column.`),
            onDragEnd: ({ active, over }) => (over ? `Dropped ${dealName(active.id)} in ${placeName(over.id)}.` : `Dropped ${dealName(active.id)}. Nothing moved.`),
            onDragCancel: ({ active }) => `Cancelled. ${dealName(active.id)} is back where it was.`,
          },
        }}
      >
        <section className="board" aria-label="Pipeline board">
          {stages.openIds.map((stage) => (
            <OpenColumn
              key={stage}
              stage={stage}
              deals={columns[stage].map((id) => byId.get(id)!).filter(Boolean)}
              onAdd={() => setAdding({ open: true, stage })}
            />
          ))}
          {stages.closedIds.map((stage) => (
            <ClosedColumn
              key={stage}
              stage={stage}
              deals={visible.filter((d) => d.stage === stage)}
              total={all.filter((d) => d.stage === stage).length}
              highlighted={overClosed === stage}
              onAdd={() => setAdding({ open: true, stage })}
            />
          ))}
        </section>
        <DragOverlay dropAnimation={null}>
          {activeDeal ? (
            stages.isOpen(activeDeal.stage) || !overClosed ? (
              <PipelineCard deal={activeDeal} today={today} isOpenStage={stages.isOpen(activeDeal.stage)} className="overlay-card" />
            ) : (
              <PipelineCard deal={activeDeal} today={today} isOpenStage={false} className="overlay-card" />
            )
          ) : null}
        </DragOverlay>
      </DndContext>
    );
  }

  return (
    <>
      <HeaderBar title="Pipeline">
        <label className="search">
          <Icon name="search" size={16} />
          <span className="sr-only">Search deals</span>
          <input type="search" placeholder="Search deals" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => setAdding({ open: true })}>
          <Icon name="plus" size={16} />
          Add deal
        </button>
      </HeaderBar>
      <BoardContext.Provider value={context}>
        {deals.data && <Strip deals={all} />}
        {board}
      </BoardContext.Provider>
      <DealForm open={adding.open} defaults={{ stage: adding.stage }} onClose={() => setAdding({ open: false })} />
    </>
  );
}
