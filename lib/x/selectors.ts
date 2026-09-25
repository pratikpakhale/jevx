/**
 * Every assumption JevX makes about X's markup lives here, so a DOM change
 * on X is a one-file fix.
 */
export const SEL = {
  article: 'article[data-testid="tweet"]',
  cell: '[data-testid="cellInnerDiv"]',
  text: '[data-testid="tweetText"]',
  actionBar: '[role="group"]',
  /** Quoted posts render as a clickable card inside the outer article. */
  quoteCard: 'div[role="link"]',
  promotedWrapper: '[data-testid="placementTracking"]',
  unfollowButton: '[data-testid$="-unfollow"]',
} as const;

export const STATUS_PATH = /^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/;

/** Pages whose content JevX never reads. */
export const SKIPPED_PATHS = [/^\/messages/, /^\/i\/chat/, /^\/settings/];

export const PROMOTED_LABELS = new Set(['Ad', 'Promoted']);

export const REPLYING_TO = 'Replying to';

/** Home-timeline paths where zero detected posts means our selectors broke. */
export const TIMELINE_PATHS = [/^\/home$/];
