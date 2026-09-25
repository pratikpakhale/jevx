import type { PostInput } from '../jev/questions';
import { PROMOTED_LABELS, REPLYING_TO, SEL, STATUS_PATH } from './selectors';

export type Extracted = { kind: 'post'; post: PostInput } | { kind: 'promoted' } | { kind: 'unknown' };

/** Visible text including emoji, which X renders as <img alt="…">. */
function readText(el: Element): string {
  let out = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) out += node.textContent ?? '';
    else if (node.nodeType === Node.ELEMENT_NODE) {
      const child = node as Element;
      out += child.tagName === 'IMG' ? (child.getAttribute('alt') ?? '') : readText(child);
    }
  }
  return out;
}

function insideQuote(el: Element, article: Element): boolean {
  for (let n = el.parentElement; n && n !== article; n = n.parentElement) {
    if (n.matches(SEL.quoteCard)) return true;
  }
  return false;
}

/**
 * One pass over the article's text nodes for the "Ad" label and the "Replying to" line,
 * ignoring anything the author wrote.
 */
function textMarkers(article: Element): { promoted: boolean; replyLine: boolean } {
  const found = { promoted: false, replyLine: false };
  const walker = article.ownerDocument.createTreeWalker(article, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue?.trim();
    if (!text) continue;
    const promoted = PROMOTED_LABELS.has(text);
    const replyLine = text === REPLYING_TO;
    if ((!promoted && !replyLine) || node.parentElement?.closest(SEL.text)) continue;
    if (promoted) found.promoted = true;
    else found.replyLine = true;
  }
  return found;
}

/** The post's own permalink: the first status link wrapping a <time> outside any quote card. */
function ownStatusLink(article: Element): RegExpMatchArray | null {
  for (const time of Array.from(article.querySelectorAll('time'))) {
    const link = time.closest('a');
    if (!link || insideQuote(link, article)) continue;
    const match = (link.getAttribute('href') ?? '').match(STATUS_PATH);
    if (match) return match;
  }
  return null;
}

export function extractPost(article: Element, loc: { origin: string; pathname: string }): Extracted {
  const markers = textMarkers(article);
  if (markers.promoted || article.closest(SEL.promotedWrapper) || article.querySelector(SEL.promotedWrapper)) {
    return { kind: 'promoted' };
  }
  const link = ownStatusLink(article);
  if (!link) return { kind: 'unknown' };
  const [, handle, id] = link as [string, string, string];

  const texts = Array.from(article.querySelectorAll(SEL.text));
  const main = texts.find((t) => !insideQuote(t, article));
  const quoted = texts.find((t) => insideQuote(t, article));

  const focal = loc.pathname.match(STATUS_PATH)?.[2];
  const isReply = focal ? id !== focal : markers.replyLine;

  return {
    kind: 'post',
    post: {
      id,
      url: `${loc.origin}/${handle}/status/${id}`,
      handle,
      text: main ? readText(main).trim() : '',
      quotedText: quoted ? readText(quoted).trim() : undefined,
      isReply,
    },
  };
}

/** The handle on a "Following @handle" button, as shown on profiles and user lists. */
export function followHandle(button: Element): string | null {
  return button.getAttribute('aria-label')?.match(/@([A-Za-z0-9_]{1,15})/)?.[1] ?? null;
}
