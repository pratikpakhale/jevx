# JevX

A Chrome extension that cleans up your X timeline. You describe what you don't want to see
in plain English, and TypeSafe's Jev model checks each post against your rules. You use your
own API key, and nothing goes through a JevX server.

[![JevX demo: a post hidden by an "ai news" rule on the X timeline](docs/demo-poster.jpg)](docs/demo.mp4)

<sub>Click to watch the demo (1 min).</sub>

## Features

- **Plain-English rules.** "Written mainly to provoke anger", "Promotes a memecoin", and so on.
  Each rule has a threshold and an action:
  - **Hide rules** can label, blur, collapse or remove a post.
  - **Highlight rules** can add a gold border or pin the post to a floating list.
- **Templates.** Rage bait, engagement bait, AI slop, crypto shilling, self-promotion and deep
  technical insight. Each one becomes an ordinary rule you can edit.
- **Test a rule** against any pasted text before it goes live.
- **No flicker.** Posts are judged before they scroll into view. A short placeholder (at most
  1.5 s) keeps a post that ends up hidden from flashing on screen.
- **Cheap to tweak.** Answers are cached per post and rule, so changing a threshold, action or
  scope re-decides from the cache without calling Jev again.
- **Accounts.** Always-show list, auto-mute for repeat offenders, and an option to skip
  accounts you follow.
- **Corrections.** You can show any hidden post, and every post gets a "Hide" button. Turn on
  learning and these corrections nudge each rule's threshold.
- **Digest.** A per-day list of what was hidden and why.
- **Spend control.** Per-day usage and estimated cost, a daily call cap, and a monthly budget
  alert.
- **Fails open.** If there's no key, the cap is reached or the API errors, posts stay visible.

## Privacy

- Your API key is stored in the extension's local storage. It is sent only to
  `api.typesafe.ai` and is never included in exported settings.
- For each post, JevX sends the post's text. It also sends the author's handle and the quoted
  post's text unless you turn those off under **API & privacy**. Nothing else about you or your
  account leaves the browser.
- Promoted posts are handled on the page and are never sent.
- Verdicts, the digest and usage stats are kept locally in IndexedDB.

Permissions: `storage` and `unlimitedStorage` for settings and the verdict cache, host access
to `api.typesafe.ai`, and a content script on `x.com` and `twitter.com`.

## Install from source

Requires Node 22.12+ (Node 24 recommended) and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick
`dist/chrome-mv3`. The settings page opens on first install. Paste a key from
[console.typesafe.ai](https://console.typesafe.ai/keys) and you're set.

## Development

```sh
pnpm dev        # launches Chrome with the extension and hot reload
pnpm test       # unit tests (Vitest)
pnpm compile    # type check
pnpm zip        # packaged build for the Chrome Web Store
```

Built with [WXT](https://wxt.dev), React, Tailwind CSS, Dexie and Zod.

## License

[MIT](LICENSE)

JevX is not affiliated with or endorsed by X Corp.
