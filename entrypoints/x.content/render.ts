import { SEL } from '@/lib/x/selectors';

export type Mode = 'none' | 'pending' | 'label' | 'blur' | 'collapse' | 'remove';

export interface View {
  mode: Mode;
  highlight: 'none' | 'border' | 'pin';
  /** The reason shown on a hidden post, or the label text in 'label' mode. */
  message: string;
  canReveal: boolean;
  /** Tooltip on the Hide button listing each rule's score. */
  scores: string;
}

interface Handlers {
  onReveal: () => void;
  onHide: () => void;
}

export const UI_CLASS = 'jevx-ui';
export const HIDE_CLASS = 'jevx-hide';
const REMOVED_ATTR = 'data-jevx-removed';
/** Modes that draw something of ours inside the article. A label lives in the Hide button instead. */
const UI_MODES = new Set<Mode>(['pending', 'blur', 'collapse']);

/** Last view drawn per article, so repeated paints with the same view touch nothing. */
const drawn = new WeakMap<HTMLElement, string>();

/** Stops X from treating our clicks as a click on the post. */
function guard(fn: () => void) {
  return (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };
}

/** Writes an attribute only when it changes, so unchanged posts cause no style work. */
function setAttr(el: Element, name: string, value: string | null) {
  if (el.getAttribute(name) === value) return;
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}

function ownUi(article: HTMLElement): HTMLElement | null {
  return article.querySelector<HTMLElement>(`:scope > .${UI_CLASS}`);
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'jevx-btn';
  b.textContent = label;
  b.addEventListener('click', guard(onClick));
  return b;
}

/**
 * The Hide button in X's action bar. It goes in on the first paint and keeps a fixed width,
 * and a label replaces its text, so the post never shifts once a verdict arrives.
 */
function hideButton(article: HTMLElement, view: View, onHide: () => void) {
  let btn = article.querySelector<HTMLButtonElement>(`.${HIDE_CLASS}`);
  if (!btn) {
    const bar = article.querySelector<HTMLElement>(SEL.actionBar);
    if (!bar) return;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = HIDE_CLASS;
    bar.append(btn);
  }
  const label = view.mode === 'label';
  const text = label ? view.message : 'Hide';
  const lines = [label ? `JevX: ${view.message}` : '', view.scores ? `Scores: ${view.scores}` : ''].filter(Boolean);
  const title = [...lines, lines.length ? 'Click to hide this post and teach JevX.' : 'Hide with JevX'].join('\n');
  if (btn.textContent !== text) btn.textContent = text;
  if (btn.title !== title) btn.title = title;
  setAttr(btn, 'data-label', label ? '' : null);
  btn.onclick = guard(onHide);
}

export function render(article: HTMLElement, view: View, handlers: Handlers): void {
  hideButton(article, view, handlers.onHide);
  const key = JSON.stringify(view);
  const ui = ownUi(article);
  const needsUi = UI_MODES.has(view.mode);
  if (drawn.get(article) === key && !!ui === needsUi) return;
  drawn.set(article, key);

  setAttr(article, 'data-jevx', view.mode === 'none' ? null : view.mode);
  setAttr(article, 'data-jevx-hl', view.highlight === 'none' ? null : view.highlight);
  const cell = article.closest(SEL.cell);
  if (cell) setAttr(cell, REMOVED_ATTR, view.mode === 'remove' ? '' : null);

  if (!needsUi) {
    ui?.remove();
    return;
  }
  const children: Node[] = [];
  if (view.mode === 'blur' || view.mode === 'collapse') {
    children.push(Object.assign(document.createElement('span'), { className: 'jevx-msg', textContent: view.message }));
    if (view.canReveal) children.push(button(view.mode === 'blur' ? 'Show anyway' : 'Show', handlers.onReveal));
  }
  const box = ui ?? document.createElement('div');
  box.className = UI_CLASS;
  box.dataset.mode = view.mode;
  box.replaceChildren(...children);
  if (!ui) {
    box.addEventListener('click', (e) => e.stopPropagation());
    article.append(box);
  }
}

export function clear(article: HTMLElement): void {
  ownUi(article)?.remove();
  article.querySelector(`.${HIDE_CLASS}`)?.remove();
  article.removeAttribute('data-jevx');
  article.removeAttribute('data-jevx-hl');
  article.closest(SEL.cell)?.removeAttribute(REMOVED_ATTR);
  drawn.delete(article);
}
