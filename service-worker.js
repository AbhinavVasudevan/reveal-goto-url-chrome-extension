const CACHE_TTL_MS = 10 * 60 * 1000;
const FAILURE_CACHE_TTL_MS = 15 * 1000;
const LOOKUP_TIMEOUT_MS = 12_000;
const MAX_REDIRECT_URL_LENGTH = 8_192;
const MAX_GOOGLE_RESPONSE_BYTES = 64 * 1024;
const MAX_CONCURRENT_LOOKUPS = 1;
const LOOKUP_GAP_MS = 350;
const DESTINATION_ORIGINS = ["http://*/*", "https://*/*"];

const cache = new Map();
const inFlight = new Map();
const lookupQueue = [];
let activeLookupCount = 0;

function isSupportedGoogleHost(hostname) {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "www.google.com" ||
    normalized === "www.google.co.in"
  );
}

function getGoogleGotoUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.length > MAX_REDIRECT_URL_LENGTH) {
    return null;
  }

  try {
    const url = new URL(rawUrl);
    const isHttp = url.protocol === "https:" || url.protocol === "http:";

    if (!isHttp || !isSupportedGoogleHost(url.hostname) || url.pathname !== "/goto") {
      return null;
    }

    return url.searchParams.has("url") ? url : null;
  } catch {
    return null;
  }
}

function getSafeFinalUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

async function hasDestinationAccess() {
  return chrome.permissions.contains({ origins: DESTINATION_ORIGINS });
}

async function readSmallResponseBody(response) {
  const reader = response.body?.getReader();
  if (!reader) {
    return "";
  }

  const decoder = new TextDecoder();
  let text = "";
  let bytesRead = 0;

  try {
    while (bytesRead < MAX_GOOGLE_RESPONSE_BYTES) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      bytesRead += value.byteLength;
      if (bytesRead > MAX_GOOGLE_RESPONSE_BYTES) {
        break;
      }

      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally {
    reader.cancel().catch(() => {});
  }
}

function decodeHtmlAttribute(value) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#([0-9]+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)));
}

function extractDestinationUrl(html, baseUrl) {
  // Google currently returns a small "302 Moved" HTML page containing this
  // anchor when /goto is requested programmatically. Parse only that anchor;
  // do not interpret or render any returned HTML.
  const hrefMatch = html.match(/<a\\b[^>]*\\bhref\\s*=\\s*(["'])(.*?)\\1/i);
  if (!hrefMatch) {
    return null;
  }

  try {
    return getSafeFinalUrl(new URL(decodeHtmlAttribute(hrefMatch[2]), baseUrl).href);
  } catch {
    return null;
  }
}

async function fetchGoogleDestination(redirectUrl, signal) {
  const response = await fetch(redirectUrl, {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal
  });

  const finalResponseUrl = getSafeFinalUrl(response.url);
  if (!finalResponseUrl) {
    return null;
  }

  // When Google sends an actual HTTP redirect, fetch() gives us the final URL.
  if (!getGoogleGotoUrl(finalResponseUrl)) {
    response.body?.cancel().catch(() => {});
    return finalResponseUrl;
  }

  // Google may instead return a small 302-style HTML document that contains
  // the real destination in an anchor. That is the behavior behind the new
  // opaque /goto links shown in the browser status bar.
  const html = await readSmallResponseBody(response);
  return extractDestinationUrl(html, finalResponseUrl);
}

async function resolveRedirect(redirectUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);

  try {
    const finalUrl = await fetchGoogleDestination(redirectUrl, controller.signal);

    return finalUrl
      ? { status: "resolved", finalUrl }
      : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timeout);
  }
}

function processLookupQueue() {
  while (activeLookupCount < MAX_CONCURRENT_LOOKUPS && lookupQueue.length > 0) {
    const { redirectUrl, resolve } = lookupQueue.shift();
    activeLookupCount += 1;

    resolveRedirect(redirectUrl)
      .then(resolve)
      .catch(() => resolve({ status: "unavailable" }))
      .finally(() => {
        activeLookupCount -= 1;
        setTimeout(processLookupQueue, LOOKUP_GAP_MS);
      });
  }
}

function queueRedirectLookup(redirectUrl) {
  return new Promise((resolve) => {
    lookupQueue.push({ redirectUrl, resolve });
    processLookupQueue();
  });
}

async function resolveWithCache(redirectUrl) {
  const now = Date.now();
  const cached = cache.get(redirectUrl);
  if (cached && cached.expiresAt > now) {
    return cached.result;
  }

  if (inFlight.has(redirectUrl)) {
    return inFlight.get(redirectUrl);
  }

  // Google intentionally made these links costly to resolve. Serialising our
  // lightweight lookups avoids a burst of requests that can trigger a 429 or
  // temporary challenge, while still resolving the visible results in order.
  const lookup = queueRedirectLookup(redirectUrl)
    .then((result) => {
      cache.set(redirectUrl, {
        result,
        expiresAt: Date.now() + (result.status === "resolved" ? CACHE_TTL_MS : FAILURE_CACHE_TTL_MS)
      });
      return result;
    })
    .finally(() => inFlight.delete(redirectUrl));

  inFlight.set(redirectUrl, lookup);
  return lookup;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "resolve-google-goto") {
    return;
  }

  const senderUrl = sender?.url ? new URL(sender.url) : null;
  const redirectUrl = getGoogleGotoUrl(message.redirectUrl);

  if (!senderUrl || !isSupportedGoogleHost(senderUrl.hostname) || !redirectUrl) {
    sendResponse({ status: "invalid-request" });
    return;
  }

  (async () => {
    if (!(await hasDestinationAccess())) {
      sendResponse({ status: "permission-required" });
      return;
    }

    sendResponse(await resolveWithCache(redirectUrl.href));
  })().catch(() => sendResponse({ status: "unavailable" }));

  return true;
});
