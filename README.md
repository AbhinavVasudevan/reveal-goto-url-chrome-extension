# Goto URL Viewer

Google Search has started sending some result links through an opaque `google.com/goto?url=...` address. That means the address shown when you hover or copy a result is Google's wrapper, not the page you are about to open.

Goto URL Viewer puts the destination back in view. It follows the redirect, shows the final URL below the result, and gives you a one-click copy button.

## What it does

- Reveals the final destination of supported Google `/goto` result links.
- Shows the full address, including the path and query string.
- Copies the final URL without opening the result.
- Works on Google Search at `google.com` and `google.co.in`.

The extension leaves the original search result alone. It does not redirect your browser or replace Google's link.

## Why it asks for site access

A Google result can lead to any website. After you turn on destination lookups, Chrome grants optional access so the extension can follow the exact `/goto` link shown in your search results and identify where it ends up.

That request is used only for this feature. The lookup is made without cookies, no destination-page content is read, and nothing is sent to a developer-controlled server.

## Install from source

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Select **Load unpacked** and choose this folder.
5. Run a Google search, open the extension, and select **Enable destination lookups**.
6. Approve Chrome's optional site-access prompt.

The final URL rows appear as Google results load. Use **Copy** to put the complete address on your clipboard.

## A couple of useful details

- Results are resolved one at a time to avoid hammering Google's redirect endpoint.
- A successful lookup is held only in memory for up to ten minutes. Failed lookups are held briefly, then tried again if needed.
- Google and destination websites can vary redirects by region, device, or signed-in state. The extension shows the URL returned for the search page you are using; it does not guess.
- Google's result markup changes often. If a result no longer resolves, open an issue with the search page, browser version, and a screenshot if you can share one.

## Privacy

See [Privacy Policy](PRIVACY.md). In short: there are no accounts, analytics, tracking scripts, or developer-operated servers. The extension processes the Google result URL and final destination locally to show you the link.

## License

All rights reserved unless a license is added to this repository.
