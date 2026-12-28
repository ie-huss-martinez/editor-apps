import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, IconButton } from "@hussmartinez/ui/react";
import {
  createContext,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/**
 * The grid of cards the PDF tools show: a card for each file, or for each
 * page. A card shows a picture and a name, and has actions that appear on
 * hover and keyboard focus, and stay in view on a touch screen.
 *
 * It's one tab stop, as a list of many pages must be: the arrow keys move
 * between the cards, and a card's own buttons are reached with Tab once the
 * card has focus. Where order matters, a card moves with Alt+Arrow keys, by
 * its buttons, or by dragging, and each move, and each removal, is
 * announced, since a picture of the new order is no use to a screen reader.
 */

interface GridControl {
  /** The card that's the grid's tab stop. */
  readonly active: string | undefined;
  readonly canMove: boolean;
  readonly canRemove: boolean;
  readonly ids: readonly string[];
  readonly dragging: string | undefined;
  move(id: string, delta: number): void;
  remove(id: string): void;
}

const Grid = createContext<GridControl | undefined>(undefined);

interface PdfGridProps {
  /** The grid's accessible name, such as "PDFs to merge, in order". */
  readonly label: string;
  /** Every card's id, in the order shown. */
  readonly ids: readonly string[];
  /** The name an announcement gives a card, such as `report.pdf` or `Page 3`. */
  readonly nameOf: (id: string) => string;
  /** Moves a card so that it ends up at an index. Without it, cards don't reorder. */
  readonly onMove?: (id: string, toIndex: number) => void;
  /** Takes a card out. Without it, cards can't be removed. */
  readonly onRemove?: (id: string) => void;
  /** Nothing moves or goes while a tool's work runs. */
  readonly disabled?: boolean;
  /** What a person can do here, in a sentence, read after the grid's name. */
  readonly hint: string;
  readonly children: ReactNode;
}

/** The id of the card an event came from, and the card itself. */
function cardOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("[data-card-id]") : null;
}

export function PdfGrid({
  label,
  ids,
  nameOf,
  onMove,
  onRemove,
  disabled = false,
  hint,
  children,
}: PdfGridProps) {
  const list = useRef<HTMLUListElement>(null);
  const hintId = useId();
  const [focused, setFocused] = useState<string>();
  const [dragging, setDragging] = useState<string>();
  const [notice, setNotice] = useState("");
  // A card to focus once the next render has put the cards in their new places.
  const refocus = useRef<string>(undefined);
  const active = focused !== undefined && ids.includes(focused) ? focused : ids[0];
  const canMove = onMove !== undefined && !disabled;
  const canRemove = onRemove !== undefined && !disabled;

  useEffect(() => {
    const id = refocus.current;
    if (id === undefined) return;
    refocus.current = undefined;
    const cards = list.current?.querySelectorAll<HTMLElement>("[data-card-id]") ?? [];
    for (const card of cards) if (card.dataset.cardId === id) card.focus();
  });

  function move(id: string, delta: number) {
    const from = ids.indexOf(id);
    const to = Math.max(0, Math.min(ids.length - 1, from + delta));
    if (!canMove || from < 0 || to === from) return;
    onMove?.(id, to);
    refocus.current = id;
    setFocused(id);
    setNotice(`${nameOf(id)} moved to position ${to + 1} of ${ids.length}.`);
  }

  function remove(id: string) {
    const from = ids.indexOf(id);
    if (!canRemove || from < 0) return;
    const next = ids[from + 1] ?? ids[from - 1];
    onRemove?.(id);
    refocus.current = next;
    setFocused(next);
    setNotice(`${nameOf(id)} removed. ${ids.length - 1} left.`);
  }

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const card = cardOf(event.target);
    // Keys act on the card itself, not on a button inside it.
    if (!card || card !== event.target) return;
    const id = card.dataset.cardId ?? "";
    const index = ids.indexOf(id);
    const { key } = event;
    const forward = key === "ArrowRight" || key === "ArrowDown";
    const backward = key === "ArrowLeft" || key === "ArrowUp";
    if (event.altKey && (forward || backward)) {
      event.preventDefault();
      move(id, forward ? 1 : -1);
    } else if (!event.altKey && !event.ctrlKey && !event.metaKey && (forward || backward)) {
      event.preventDefault();
      refocus.current = ids[Math.max(0, Math.min(ids.length - 1, index + (forward ? 1 : -1)))];
      setFocused(refocus.current);
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      refocus.current = key === "Home" ? ids[0] : ids[ids.length - 1];
      setFocused(refocus.current);
    } else if ((key === "Delete" || key === "Backspace") && canRemove) {
      event.preventDefault();
      remove(id);
    }
  }

  function onDragStart(event: DragEvent<HTMLUListElement>) {
    const card = cardOf(event.target);
    if (!card || !canMove) return;
    event.dataTransfer.effectAllowed = "move";
    // Firefox starts no drag without data.
    event.dataTransfer.setData("text/plain", card.dataset.cardId ?? "");
    setDragging(card.dataset.cardId);
  }

  function onDragOver(event: DragEvent<HTMLUListElement>) {
    // Only a card of this grid may be dropped, never a file.
    if (dragging !== undefined && cardOf(event.target)) event.preventDefault();
  }

  function onDrop(event: DragEvent<HTMLUListElement>) {
    const target = cardOf(event.target)?.dataset.cardId;
    if (dragging === undefined || target === undefined) return;
    event.preventDefault();
    move(dragging, ids.indexOf(target) - ids.indexOf(dragging));
    setDragging(undefined);
  }

  const control: GridControl = { active, canMove, canRemove, ids, dragging, move, remove };

  return (
    <Grid.Provider value={control}>
      <p id={hintId} className="hm-visually-hidden">
        {hint}
      </p>
      <ul
        ref={list}
        className="app-pdf-grid"
        aria-label={label}
        aria-describedby={hintId}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          const id = cardOf(event.target)?.dataset.cardId;
          if (id !== undefined) setFocused(id);
        }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onDragEnd={() => setDragging(undefined)}
      >
        {children}
      </ul>
      <div role="status" className="hm-visually-hidden">
        {notice}
      </div>
    </Grid.Provider>
  );
}

interface PdfCardProps {
  readonly id: string;
  /** The card's accessible name, which starts with the text it shows. */
  readonly label: string;
  /** What its buttons name, such as `report.pdf`: "Remove report.pdf". Defaults to the label. */
  readonly name?: string;
  /** The picture. */
  readonly thumb: ReactNode;
  /** What's written under it, such as a file's name. */
  readonly caption: ReactNode;
  /** A second line, such as a file's pages. */
  readonly detail?: ReactNode;
  /**
   * More buttons, such as turning, before the move and remove buttons. Each
   * takes the `tabIndex` given: it's a tab stop only on the grid's active card.
   * Their labels name the card too.
   */
  readonly actions?: (tabIndex: 0 | -1) => ReactNode;
  /**
   * For a card that toggles, whether it's on. The card then is a toggle
   * button, chosen by a click, Space or Enter, and has no buttons of its own.
   */
  readonly checked?: boolean;
  readonly onToggle?: () => void;
  /** A look of its own, such as `delete` for the pages to be deleted. */
  readonly tone?: "delete";
}

export function PdfCard({
  id,
  label,
  name = label,
  thumb,
  caption,
  detail,
  actions,
  checked,
  onToggle,
  tone,
}: PdfCardProps) {
  const grid = useContext(Grid);
  if (!grid) throw new Error("A PdfCard belongs in a PdfGrid.");
  const index = grid.ids.indexOf(id);
  const isActive = grid.active === id;
  const toggles = checked !== undefined;
  const tabIndex = isActive ? 0 : -1;
  const classes = [
    "app-pdf-card",
    toggles ? "app-pdf-card-toggle" : "",
    checked ? "app-pdf-card-on" : "",
    tone === "delete" ? "app-pdf-card-delete" : "",
    grid.dragging === id ? "app-pdf-card-dragging" : "",
  ];

  const className = classes.filter(Boolean).join(" ");

  return (
    <li className="app-pdf-item">
      {toggles ? (
        <button
          type="button"
          className={className}
          data-card-id={id}
          aria-pressed={checked}
          aria-label={label}
          tabIndex={tabIndex}
          onClick={onToggle}
        >
          {thumb}
          <span className="app-pdf-card-name">{caption}</span>
          {detail && <span className="app-pdf-card-detail">{detail}</span>}
        </button>
      ) : (
        // biome-ignore lint/a11y/useSemanticElements: a card in a list is no form fieldset; it groups a picture and its buttons.
        <div
          className={className}
          data-card-id={id}
          role="group"
          aria-label={label}
          tabIndex={tabIndex}
          draggable={grid.canMove}
        >
          <span className="app-pdf-card-actions">
            {actions?.(tabIndex)}
            {grid.canMove && (
              <>
                <IconButton
                  label={`Move ${name} earlier`}
                  icon={<ChevronLeftIcon />}
                  size="small"
                  variant="quiet"
                  tabIndex={tabIndex}
                  disabled={index <= 0}
                  onClick={() => grid.move(id, -1)}
                />
                <IconButton
                  label={`Move ${name} later`}
                  icon={<ChevronRightIcon />}
                  size="small"
                  variant="quiet"
                  tabIndex={tabIndex}
                  disabled={index >= grid.ids.length - 1}
                  onClick={() => grid.move(id, 1)}
                />
              </>
            )}
            {grid.canRemove && (
              <IconButton
                label={`Remove ${name}`}
                icon={<CloseIcon />}
                size="small"
                variant="quiet"
                tabIndex={tabIndex}
                onClick={() => grid.remove(id)}
              />
            )}
          </span>
          {thumb}
          <span className="app-pdf-card-name">{caption}</span>
          {detail && <span className="app-pdf-card-detail">{detail}</span>}
        </div>
      )}
    </li>
  );
}
