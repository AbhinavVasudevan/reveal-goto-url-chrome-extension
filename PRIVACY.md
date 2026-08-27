# Privacy Policy for Goto URL Viewer

Effective date: 28 August 2026

Goto URL Viewer reveals the final destination behind supported Google Search `/goto` links. This policy explains what the extension handles to do that job.

## Information handled

When you use Google Search on a supported domain, the extension reads the Google `/goto` URL attached to a search result. When you enable destination lookups, it follows that link to determine the final destination URL.

URLs can contain information supplied by a website, including search terms or tracking parameters. The extension handles those URLs only to show you the destination and to copy it when you press **Copy**.

## How information is used and shared

The extension does not have a developer-operated server. It does not send URLs, browsing history, or personal information to the developer, an analytics provider, or an advertising service.

To resolve a result, the extension makes a request to Google and may reach the destination website. This is necessary to follow the redirect chain. Google and the destination website may log that request under their own policies. The lookup is made without cookies and with no referrer.

## Storage and retention

Resolved URLs are held only in the extension's in-memory cache for up to ten minutes. Failed lookups are held briefly to avoid repeated requests. The cache is cleared when the extension service worker stops. The extension does not use cloud storage, browser sync, analytics, or a database.

## Permissions

The extension runs on Google Search at `google.com` and `google.co.in`. It asks for optional access to destination sites only after you choose **Enable destination lookups**. That access is used solely to follow the Google `/goto` links shown on the current search page.

You can remove this access at any time from Chrome's extension settings, or remove the extension entirely.

## Changes to this policy

If the extension's data handling changes, this policy will be updated before the related release is published.

## Contact

For privacy questions, open an issue in this repository.
