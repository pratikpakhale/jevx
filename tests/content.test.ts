// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clear, render, type View } from '@/entrypoints/x.content/render';
import { watchPage } from '@/entrypoints/x.content/watch';

/** Lets pending MutationObserver callbacks run. */
const settle = () => new Promise((r) => setTimeout(r, 0));

function cell(id: string, { withLink = true } = {}): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-testid', 'cellInnerDiv');
  el.innerHTML = `
    <article data-testid="tweet">
      <div class="content">
        ${withLink ? `<a href="/alice/status/${id}"><time>1h</time></a>` : ''}
        <div data-testid="tweetText">post ${id}</div>
        <div role="group"><button data-testid="reply"></button></div>
      </div>
    </article>`;
  return el;
}

const view = (patch: Partial<View> = {}): View => ({
  mode: 'none',
  highlight: 'none',
  message: '',
  canReveal: false,
  scores: '',
  ...patch,
});

const noop = { onReveal: () => {}, onHide: () => {} };

beforeEach(() => document.body.replaceChildren());

describe('watchPage', () => {
  let stop: (() => void) | undefined;
  afterEach(() => stop?.());

  const watch = (onArticle: (a: HTMLElement) => boolean = () => true) => {
    const seen: HTMLElement[] = [];
    const onFollowButtons = vi.fn();
    const w = watchPage(document.body, {
      onArticle: (a) => {
        seen.push(a);
        return onArticle(a);
      },
      onFollowButtons,
    });
    stop = w.disconnect;
    return { seen, onFollowButtons };
  };

  it('reports posts already on the page, then only newly added ones', async () => {
    document.body.append(cell('1'));
    const { seen } = watch();
    expect(seen).toHaveLength(1);

    document.body.append(cell('2'), cell('3'));
    await settle();
    expect(seen.map((a) => a.querySelector('time')!.parentElement!.getAttribute('href'))).toEqual([
      '/alice/status/1',
      '/alice/status/2',
      '/alice/status/3',
    ]);
  });

  it('ignores changes that are not new elements', async () => {
    document.body.append(cell('1'));
    const { seen } = watch();
    document.querySelector('[data-testid="tweetText"]')!.textContent = 'edited';
    document.querySelector('[data-testid="reply"]')!.setAttribute('aria-label', '3 replies');
    await settle();
    expect(seen).toHaveLength(1);
  });

  it('ignores the UI JevX adds itself', async () => {
    document.body.append(cell('1'));
    const { seen } = watch();
    const article = document.querySelector<HTMLElement>('article')!;
    render(article, view({ mode: 'label', message: 'Rage bait' }), noop);
    render(article, view({ mode: 'blur', message: 'Hidden', canReveal: true }), noop);
    await settle();
    expect(seen).toHaveLength(1);
  });

  it('retries a post once X finishes rendering it', async () => {
    document.body.append(cell('1', { withLink: false }));
    const { seen } = watch((a) => !!a.querySelector('time'));
    expect(seen).toHaveLength(1);

    document.querySelector('.content')!.prepend(
      Object.assign(document.createElement('a'), { href: '/alice/status/1', innerHTML: '<time>1h</time>' }),
    );
    await settle();
    expect(seen).toHaveLength(2);

    document.querySelector('[data-testid="tweetText"]')!.append(document.createElement('span'));
    await settle();
    expect(seen).toHaveLength(2);
  });

  it('reports follow buttons as they appear or flip to Following', async () => {
    const { onFollowButtons } = watch();
    document.body.innerHTML = '<div><button data-testid="1-unfollow" aria-label="Following @alice"></button></div>';
    await settle();
    expect(onFollowButtons).toHaveBeenCalledTimes(1);

    const follow = Object.assign(document.createElement('button'), { ariaLabel: 'Follow @bob' });
    follow.setAttribute('data-testid', '2-follow');
    document.body.append(follow);
    await settle();
    expect(onFollowButtons).toHaveBeenCalledTimes(1);

    follow.setAttribute('data-testid', '2-unfollow');
    await settle();
    expect(onFollowButtons).toHaveBeenLastCalledWith([follow]);
  });
});

describe('render', () => {
  const setup = () => {
    document.body.append(cell('1'));
    return document.querySelector<HTMLElement>('article')!;
  };

  it('adds nothing to a post that is shown as is', () => {
    const article = setup();
    render(article, view(), noop);
    expect(article.hasAttribute('data-jevx')).toBe(false);
    expect(article.querySelector('.jevx-ui')).toBeNull();
  });

  it('does not touch the DOM when the view is unchanged', async () => {
    const article = setup();
    const v = view({ mode: 'collapse', message: 'Hidden: Rage bait (91%)', canReveal: true });
    render(article, v, noop);
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((r) => records.push(...r));
    observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    render(article, { ...v }, noop);
    render(article, { ...v }, noop);
    await settle();
    observer.disconnect();
    expect(records).toEqual([]);
  });

  it('shows a placeholder while pending, then clears it', () => {
    const article = setup();
    render(article, view({ mode: 'pending' }), noop);
    expect(article.dataset.jevx).toBe('pending');
    expect(article.querySelector<HTMLElement>('.jevx-ui')?.dataset.mode).toBe('pending');
    expect(article.querySelector('[role="group"] .jevx-hide')).not.toBeNull();

    render(article, view(), noop);
    expect(article.hasAttribute('data-jevx')).toBe(false);
    expect(article.querySelector('.jevx-ui')).toBeNull();
    expect(article.querySelector('.jevx-hide')).not.toBeNull();
  });

  it('puts a label in the Hide button instead of adding anything to the post', () => {
    const article = setup();
    render(article, view(), noop);
    const button = article.querySelector<HTMLButtonElement>('.jevx-hide')!;
    const before = article.innerHTML;
    render(article, view({ mode: 'label', message: 'Rage bait', scores: 'Rage bait 82%' }), noop);
    expect(article.querySelector('.jevx-hide')).toBe(button);
    expect(button.textContent).toBe('Rage bait');
    expect(button.hasAttribute('data-label')).toBe(true);
    expect(article.querySelector('.jevx-ui')).toBeNull();

    render(article, view(), noop);
    expect(article.innerHTML).toBe(before);
  });

  it('marks the timeline cell for removal and unmarks it again', () => {
    const article = setup();
    const cellEl = article.closest('[data-testid="cellInnerDiv"]')!;
    render(article, view({ mode: 'remove' }), noop);
    expect(cellEl.hasAttribute('data-jevx-removed')).toBe(true);
    render(article, view({ mode: 'blur', message: 'Hidden', canReveal: true }), noop);
    expect(cellEl.hasAttribute('data-jevx-removed')).toBe(false);
  });

  it('reveal and hide clicks call back without reaching X', () => {
    const article = setup();
    const onReveal = vi.fn();
    const onHide = vi.fn();
    const xClick = vi.fn();
    article.addEventListener('click', xClick);
    render(article, view({ mode: 'blur', message: 'Hidden', canReveal: true }), { onReveal, onHide });
    article.querySelector<HTMLButtonElement>('.jevx-btn')!.click();
    article.querySelector<HTMLButtonElement>('.jevx-hide')!.click();
    expect(onReveal).toHaveBeenCalledOnce();
    expect(onHide).toHaveBeenCalledOnce();
    expect(xClick).not.toHaveBeenCalled();
  });

  it('clear removes every trace', () => {
    const article = setup();
    render(article, view({ mode: 'remove', highlight: 'border' }), noop);
    clear(article);
    expect(document.querySelector('.jevx-ui, .jevx-hide, [data-jevx], [data-jevx-hl], [data-jevx-removed]')).toBeNull();
  });
});
