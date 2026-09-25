import { SEL } from '@/lib/x/selectors';
import { HIDE_CLASS, UI_CLASS } from './render';
import { TRAY_ID } from './tray';

/** Class names of everything JevX itself adds inside X's markup. */
const OWN_CLASSES = [UI_CLASS, HIDE_CLASS];

const FIND = `${SEL.article}, ${SEL.unfollowButton}`;

interface WatchHandlers {
  /** Returns false when the article isn't ready to read yet; it's retried when its content changes. */
  onArticle: (article: HTMLElement) => boolean;
  onFollowButtons: (buttons: Element[]) => void;
}

function isOwn(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as Element;
  return el.id === TRAY_ID || OWN_CLASSES.some((c) => el.classList.contains(c));
}

/**
 * Reports posts and "Following" buttons as X adds them. The work per mutation is
 * proportional to what was added rather than to the page, and it runs in the mutation
 * callback, so new posts get their first JevX state before the browser paints them.
 */
export function watchPage(root: Element, handlers: WatchHandlers): { disconnect: () => void } {
  /** Articles found before X finished rendering them. */
  const unready = new Set<HTMLElement>();

  function collect(el: Element, articles: Set<HTMLElement>, follows: Element[]) {
    if (el.matches(SEL.article)) articles.add(el as HTMLElement);
    else if (el.matches(SEL.unfollowButton)) follows.push(el);
    else if (el.firstElementChild) {
      for (const found of Array.from(el.querySelectorAll(FIND))) {
        if (found.matches(SEL.article)) articles.add(found as HTMLElement);
        else follows.push(found);
      }
    }
  }

  function flush(articles: Set<HTMLElement>, follows: Element[]) {
    for (const article of articles) {
      if (handlers.onArticle(article)) unready.delete(article);
      else unready.add(article);
    }
    if (follows.length > 0) handlers.onFollowButtons(follows);
  }

  const observer = new MutationObserver((records) => {
    const articles = new Set<HTMLElement>();
    const follows: Element[] = [];
    for (const record of records) {
      if (isOwn(record.target)) continue;
      if (record.type === 'attributes') {
        if ((record.target as Element).matches(SEL.unfollowButton)) follows.push(record.target as Element);
        continue;
      }
      for (const node of Array.from(record.addedNodes)) {
        if (node.nodeType === Node.ELEMENT_NODE && !isOwn(node)) collect(node as Element, articles, follows);
      }
      for (const article of unready) {
        if (!article.isConnected) unready.delete(article);
        else if (article.contains(record.target)) articles.add(article);
      }
    }
    flush(articles, follows);
  });

  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-testid'] });

  const initialArticles = new Set<HTMLElement>();
  const initialFollows: Element[] = [];
  collect(root, initialArticles, initialFollows);
  flush(initialArticles, initialFollows);

  return {
    disconnect: () => {
      observer.disconnect();
      unready.clear();
    },
  };
}
