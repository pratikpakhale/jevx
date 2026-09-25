// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { extractPost, followHandle } from '@/lib/x/extract';

const home = { origin: 'https://x.com', pathname: '/home' };

/** A trimmed-down copy of X's timeline markup. */
function tweet({
  handle = 'alice',
  id = '100',
  text = 'Hello world',
  quote,
  replyingTo,
  social,
}: {
  handle?: string;
  id?: string;
  text?: string;
  quote?: { handle: string; id: string; text: string };
  replyingTo?: string;
  social?: string;
} = {}): HTMLElement {
  const html = `
    <article data-testid="tweet" role="article">
      ${social ? `<div><span>${social}</span></div>` : ''}
      <div data-testid="User-Name">
        <a href="/${handle}"><span>${handle}</span></a>
        <a href="/${handle}/status/${id}"><time datetime="2026-09-25T10:00:00.000Z">1h</time></a>
      </div>
      ${replyingTo ? `<div dir="ltr">Replying to <a href="/${replyingTo}">@${replyingTo}</a></div>` : ''}
      <div data-testid="tweetText" lang="en">${text}</div>
      ${
        quote
          ? `<div role="link" tabindex="0">
              <div data-testid="User-Name">
                <span>${quote.handle}</span>
                <a href="/${quote.handle}/status/${quote.id}"><time>2h</time></a>
              </div>
              <div data-testid="tweetText">${quote.text}</div>
            </div>`
          : ''
      }
      <div role="group"><button data-testid="reply"></button></div>
    </article>`;
  const cell = document.createElement('div');
  cell.setAttribute('data-testid', 'cellInnerDiv');
  cell.innerHTML = html;
  document.body.replaceChildren(cell);
  return cell.querySelector('article')!;
}

describe('extractPost', () => {
  it('reads id, handle, url and text', () => {
    expect(extractPost(tweet(), home)).toEqual({
      kind: 'post',
      post: {
        id: '100',
        url: 'https://x.com/alice/status/100',
        handle: 'alice',
        text: 'Hello world',
        quotedText: undefined,
        isReply: false,
      },
    });
  });

  it('keeps emoji rendered as images and ignores markup', () => {
    const article = tweet({ text: '<span>Ship it </span><img alt="🚀" src="x.svg"><a href="/bob">@bob</a>' });
    const res = extractPost(article, home);
    expect(res.kind === 'post' && res.post.text).toBe('Ship it 🚀@bob');
  });

  it('separates the quoted post from the post itself', () => {
    const article = tweet({ text: 'Look at this', quote: { handle: 'carol', id: '50', text: 'Original take' } });
    const res = extractPost(article, home);
    expect(res).toMatchObject({
      kind: 'post',
      post: { id: '100', handle: 'alice', text: 'Look at this', quotedText: 'Original take' },
    });
  });

  it('uses the quote card permalink only if the post has none of its own', () => {
    const article = tweet({ quote: { handle: 'carol', id: '50', text: 'q' } });
    article.querySelector('a[href="/alice/status/100"]')!.remove();
    expect(extractPost(article, home).kind).toBe('unknown');
  });

  it('flags a timeline reply from its "Replying to" line', () => {
    const res = extractPost(tweet({ replyingTo: 'dave' }), home);
    expect(res.kind === 'post' && res.post.isReply).toBe(true);
  });

  it('does not mistake post text for a reply line', () => {
    const res = extractPost(tweet({ text: 'Replying to' }), home);
    expect(res.kind === 'post' && res.post.isReply).toBe(false);
  });

  it('on a status page, only the focal post is not a reply', () => {
    const page = { origin: 'https://x.com', pathname: '/alice/status/100' };
    const focal = extractPost(tweet({ id: '100' }), page);
    const reply = extractPost(tweet({ id: '101', handle: 'erin' }), page);
    expect(focal.kind === 'post' && focal.post.isReply).toBe(false);
    expect(reply.kind === 'post' && reply.post.isReply).toBe(true);
  });

  it('allows posts with no text, such as image-only posts', () => {
    const article = tweet();
    article.querySelector('[data-testid="tweetText"]')!.remove();
    const res = extractPost(article, home);
    expect(res.kind === 'post' && res.post.text).toBe('');
  });

  it('detects promoted posts by their "Ad" label', () => {
    expect(extractPost(tweet({ social: 'Ad' }), home).kind).toBe('promoted');
  });

  it('detects promoted posts by the placement wrapper', () => {
    const article = tweet();
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-testid', 'placementTracking');
    article.replaceWith(wrapper);
    wrapper.append(article);
    expect(extractPost(article, home).kind).toBe('promoted');
  });

  it('does not treat "Ad" inside the post text as promoted', () => {
    expect(extractPost(tweet({ text: '<span>Ad</span>' }), home).kind).toBe('post');
  });

  it('returns unknown for articles without a permalink', () => {
    const article = document.createElement('article');
    article.setAttribute('data-testid', 'tweet');
    expect(extractPost(article, home).kind).toBe('unknown');
  });
});

describe('followHandle', () => {
  it('reads the handle from a Following button', () => {
    const button = document.createElement('button');
    expect(followHandle(button)).toBeNull();
    button.setAttribute('aria-label', 'Following @Bob_2');
    expect(followHandle(button)).toBe('Bob_2');
  });
});
