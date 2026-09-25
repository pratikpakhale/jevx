import type { PostInput } from '@/lib/jev/questions';

export const TRAY_ID = 'jevx-tray';

/** Floating list of posts matched by "pin" highlight rules, newest first. */
export function createTray() {
  const pinned = new Map<string, PostInput>();
  let root: HTMLElement | null = null;
  let open = false;

  function draw() {
    if (pinned.size === 0) {
      root?.remove();
      root = null;
      return;
    }
    if (!root) {
      root = document.createElement('div');
      root.id = TRAY_ID;
      document.body.append(root);
    }
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.textContent = `★ ${pinned.size} highlighted`;
    toggle.onclick = () => {
      open = !open;
      draw();
    };
    const children: HTMLElement[] = [toggle];
    if (open) {
      const list = document.createElement('ol');
      for (const post of [...pinned.values()].reverse()) {
        const a = document.createElement('a');
        a.href = post.url;
        const who = document.createElement('b');
        who.textContent = `@${post.handle}`;
        a.append(who, (post.text || post.quotedText || '').slice(0, 140));
        const li = document.createElement('li');
        li.append(a);
        list.append(li);
      }
      children.unshift(list);
    }
    root.replaceChildren(...children);
  }

  return {
    set(post: PostInput, isPinned: boolean) {
      if (isPinned === pinned.has(post.id)) return;
      if (isPinned) pinned.set(post.id, post);
      else pinned.delete(post.id);
      draw();
    },
    clear() {
      pinned.clear();
      draw();
    },
  };
}
