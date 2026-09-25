import { isHidden, NO_DECISION } from '@/lib/decide';
import { sendMessage, type Verdict } from '@/lib/messaging';
import { isActive, PAUSED_FOREVER, SettingsSchema, type Settings } from '@/lib/settings/schema';
import { getSettings, settingsItem } from '@/lib/settings/store';
import { extractPost, followHandle, type Extracted } from '@/lib/x/extract';
import { SKIPPED_PATHS, TIMELINE_PATHS } from '@/lib/x/selectors';
import { clear, render, type Mode, type View } from './render';
import './style.css';
import { createTray } from './tray';
import { watchPage } from './watch';

const HEALTH_DELAY_MS = 15_000;
const ERROR_RETRY_MS = 30_000;
/** Longest a post on screen waits behind its placeholder before it's shown unjudged. */
const PENDING_MAX_MS = 1500;
/** How far ahead of the viewport posts are judged, so verdicts are ready before they scroll in. */
const LOOKAHEAD = '1200px 0px';

export default defineContentScript({
  matches: ['https://x.com/*', 'https://twitter.com/*'],
  async main(ctx) {
    let settings: Settings = await getSettings();

    const tracked = new Map<HTMLElement, Extracted>();
    let verdicts = new Map<string, Verdict>();
    /** Verdicts from before the last settings change, shown until fresh ones arrive. */
    let stale = new Map<string, Verdict>();
    const revealed = new Set<string>();
    const hiddenByUser = new Set<string>();
    const revealedPromoted = new WeakSet<HTMLElement>();
    const hiddenPromoted = new WeakSet<HTMLElement>();
    /** Posts shown unjudged because their verdict took longer than PENDING_MAX_MS. */
    const waitedOut = new Set<string>();
    const near = new Set<HTMLElement>();
    const onScreen = new Set<HTMLElement>();
    const deferred = new Set<HTMLElement>();
    const queue: HTMLElement[] = [];
    const queued = new Set<HTMLElement>();
    const reportedFollows = new Set<string>();
    const tray = createTray();
    let inFlight = 0;
    let postsSeen = 0;

    const running = () => isActive(settings) && !SKIPPED_PATHS.some((r) => r.test(location.pathname));
    const pct = (p: number | null) => (p === null ? '' : ` (${Math.round(p * 100)}%)`);

    const nearObserver = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) {
            near.add(el);
            enqueue(el);
          } else near.delete(el);
        }
      },
      { rootMargin: LOOKAHEAD },
    );

    const screenObserver = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (e.isIntersecting) {
          onScreen.add(el);
          limitWait(el);
        } else {
          onScreen.delete(el);
          if (deferred.delete(el)) paint(el);
        }
      }
    });

    function limitWait(article: HTMLElement) {
      const ex = tracked.get(article);
      if (ex?.kind !== 'post' || !settings.behavior.blurUntilJudged) return;
      const { id } = ex.post;
      if (verdicts.has(id) || stale.has(id) || waitedOut.has(id)) return;
      ctx.setTimeout(() => {
        if (verdicts.has(id) || stale.has(id)) return;
        waitedOut.add(id);
        paintPost(id);
      }, PENDING_MAX_MS);
    }

    function hiddenView(mode: Mode, article: HTMLElement, message: string): View {
      // Collapsing or removing a post the reader is looking at would make the page jump;
      // blur it in place and finish the job once it scrolls away.
      const current = article.dataset.jevx;
      if ((mode === 'collapse' || mode === 'remove') && onScreen.has(article) && current !== mode) {
        deferred.add(article);
        mode = 'blur';
      }
      return { mode, highlight: 'none', message, canReveal: true, scores: '' };
    }

    function viewFor(article: HTMLElement, ex: Extracted & { kind: 'post' }): View {
      const { id } = ex.post;
      const v = verdicts.get(id) ?? stale.get(id);
      if (hiddenByUser.has(id)) return hiddenView('collapse', article, 'Hidden by you');
      if (!v) {
        const mode = settings.behavior.blurUntilJudged && !waitedOut.has(id) ? 'pending' : 'none';
        return { mode, highlight: 'none', message: '', canReveal: false, scores: '' };
      }
      const scores = v.scores.map((s) => `${s.name} ${Math.round(s.p * 100)}%`).join(' · ');
      const base = { highlight: v.highlight, scores, canReveal: false, message: '' };
      if (revealed.has(id) || v.action === 'none') return { ...base, mode: 'none' };
      const reason = v.reason;
      const named = settings.behavior.showReason && reason;
      if (v.action === 'label') return { ...base, mode: 'label', message: named ? reason.name : 'JevX' };
      const message = named
        ? `${reason.unsure ? 'Unsure' : 'Hidden'}: ${reason.name}${pct(reason.p)}`
        : 'Hidden by JevX';
      return { ...hiddenView(v.action, article, message), scores };
    }

    function paint(article: HTMLElement) {
      const ex = tracked.get(article);
      if (!ex || ex.kind === 'unknown') return;
      if (!running()) {
        clear(article);
        if (ex.kind === 'post') tray.set(ex.post, false);
        return;
      }
      if (ex.kind === 'promoted') {
        const action = settings.behavior.promoted;
        let view: View;
        if (hiddenPromoted.has(article)) {
          view = hiddenView('collapse', article, 'Hidden by you');
        } else if (action === 'show' || revealedPromoted.has(article)) {
          view = { mode: 'none', highlight: 'none', message: '', canReveal: false, scores: '' };
        } else if (action === 'label') {
          view = { mode: 'label', highlight: 'none', message: 'Promoted', canReveal: false, scores: '' };
        } else {
          const message = settings.behavior.showReason ? 'Hidden: promoted post' : 'Hidden by JevX';
          view = hiddenView(action, article, message);
        }
        render(article, view, {
          onReveal: () => {
            hiddenPromoted.delete(article);
            revealedPromoted.add(article);
            paint(article);
          },
          onHide: () => {
            revealedPromoted.delete(article);
            hiddenPromoted.add(article);
            paint(article);
          },
        });
        return;
      }

      const { post } = ex;
      const view = viewFor(article, ex);
      tray.set(post, view.highlight === 'pin');
      render(article, view, {
        onReveal: () => {
          const v = verdicts.get(post.id);
          // Undoing the user's own hide teaches nothing.
          if (!hiddenByUser.delete(post.id) && v && isHidden(v.action) && v.reason?.ruleId) {
            void sendMessage('feedback', { postId: post.id, kind: 'showAnyway' });
          }
          revealed.add(post.id);
          paintPost(post.id);
        },
        onHide: () => {
          hiddenByUser.add(post.id);
          revealed.delete(post.id);
          void sendMessage('feedback', { postId: post.id, kind: 'hideThis' });
          paintPost(post.id);
        },
      });
    }

    function paintPost(id: string) {
      for (const [article, ex] of tracked) {
        if (ex.kind === 'post' && ex.post.id === id) paint(article);
      }
    }

    function enqueue(article: HTMLElement) {
      const ex = tracked.get(article);
      if (ex?.kind !== 'post' || !running() || verdicts.has(ex.post.id) || queued.has(article)) return;
      queued.add(article);
      queue.push(article);
      pump();
    }

    function pump() {
      while (inFlight < settings.limits.queueSize && queue.length > 0) {
        const article = queue.shift()!;
        queued.delete(article);
        const ex = tracked.get(article);
        // Posts that scrolled far away before their turn are skipped; they re-queue when they return.
        if (ex?.kind !== 'post' || !article.isConnected || !near.has(article) || !running()) continue;
        if (verdicts.has(ex.post.id)) {
          paint(article);
          continue;
        }
        inFlight++;
        const version = settings.settingsVersion;
        const { post } = ex;
        sendMessage('judgePost', post)
          .catch((): Verdict => ({ ...NO_DECISION, postId: post.id, source: 'error' }))
          .then((v) => {
            if (version !== settings.settingsVersion) return;
            verdicts.set(post.id, v);
            stale.delete(post.id);
            waitedOut.delete(post.id);
            if (v.source === 'error') {
              ctx.setTimeout(() => {
                // Only drop this error; a newer verdict or a settings change may have replaced it.
                if (verdicts.get(post.id) !== v) return;
                verdicts.delete(post.id);
                enqueue(article);
              }, ERROR_RETRY_MS);
            }
          })
          .finally(() => {
            inFlight--;
            paintPost(post.id);
            if (!verdicts.has(post.id)) enqueue(article);
            pump();
          });
      }
    }

    function track(article: HTMLElement): boolean {
      if (tracked.has(article)) return true;
      const ex = extractPost(article, location);
      if (ex.kind === 'unknown') return false;
      tracked.set(article, ex);
      postsSeen++;
      paint(article);
      nearObserver.observe(article);
      screenObserver.observe(article);
      return true;
    }

    function reportFollowButtons(buttons: Element[]) {
      const fresh: string[] = [];
      for (const button of buttons) {
        const handle = followHandle(button);
        if (!handle || reportedFollows.has(handle.toLowerCase())) continue;
        reportedFollows.add(handle.toLowerCase());
        fresh.push(handle);
      }
      if (fresh.length > 0) void sendMessage('reportFollows', fresh);
    }

    function forget() {
      for (const article of tracked.keys()) {
        if (article.isConnected) continue;
        tracked.delete(article);
        near.delete(article);
        onScreen.delete(article);
        deferred.delete(article);
        nearObserver.unobserve(article);
        screenObserver.unobserve(article);
      }
    }

    function repaintAll() {
      for (const article of tracked.keys()) paint(article);
      for (const article of near) enqueue(article);
    }

    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    function scheduleResume() {
      clearTimeout(resumeTimer);
      const until = settings.behavior.pausedUntil;
      if (until > Date.now() && until !== PAUSED_FOREVER) {
        resumeTimer = setTimeout(repaintAll, until - Date.now() + 50);
      }
    }

    settingsItem.watch((next) => {
      if (!next) return;
      settings = SettingsSchema.parse(next);
      stale = new Map([...stale, ...verdicts]);
      verdicts = new Map();
      if (!isActive(settings)) {
        stale.clear();
        tray.clear();
      }
      scheduleResume();
      repaintAll();
    });

    let healthTimer: ReturnType<typeof setTimeout> | undefined;
    function checkHealthLater() {
      clearTimeout(healthTimer);
      postsSeen = 0;
      healthTimer = setTimeout(() => {
        if (TIMELINE_PATHS.some((r) => r.test(location.pathname)) && running()) {
          void sendMessage('reportHealth', { postsSeen, checkedAt: Date.now() });
        }
      }, HEALTH_DELAY_MS);
    }

    ctx.addEventListener(window, 'wxt:locationchange', () => {
      checkHealthLater();
      repaintAll();
    });
    ctx.setInterval(forget, 30_000);
    ctx.onInvalidated(() => {
      watcher.disconnect();
      nearObserver.disconnect();
      screenObserver.disconnect();
      tray.clear();
      for (const article of tracked.keys()) clear(article);
    });

    scheduleResume();
    checkHealthLater();
    const watcher = watchPage(document.body, { onArticle: track, onFollowButtons: reportFollowButtons });
  },
});
