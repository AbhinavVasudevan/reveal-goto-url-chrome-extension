const REDIRECT_PATH = "/goto";
const resultEntries = new Set();
const entryByAnchor = new WeakMap();
let scanScheduled = false;

const REVEAL_ROW_STYLES = `
  :host {
    all: initial !important;
    direction: ltr !important;
    display: block !important;
    isolation: isolate !important;
    margin: 6px 0 7px !important;
    max-width: min(100%, 760px) !important;
    transform: none !important;
    unicode-bidi: normal !important;
    writing-mode: horizontal-tb !important;
  }

  *, *::before, *::after {
    box-sizing: border-box !important;
    direction: ltr !important;
    transform: none !important;
    unicode-bidi: normal !important;
    writing-mode: horizontal-tb !important;
  }

  .gfu-row {
    align-items: center !important;
    background: rgba(26, 115, 232, 0.055) !important;
    border: 1px solid rgba(26, 115, 232, 0.16) !important;
    border-radius: 8px !important;
    color: #5f6368 !important;
    display: flex !important;
    font: 12px/1.35 Arial, sans-serif !important;
    gap: 8px !important;
    margin: 0 !important;
    max-width: 100% !important;
    padding: 5px 7px 5px 6px !important;
    width: fit-content !important;
  }

  .gfu-icon {
    align-items: center !important;
    background: #fff !important;
    border: 1px solid #dadce0 !important;
    border-radius: 5px !important;
    color: #202124 !important;
    display: inline-flex !important;
    flex: 0 0 22px !important;
    height: 22px !important;
    justify-content: center !important;
    width: 22px !important;
  }

  .gfu-reveal-icon {
    display: block !important;
    height: 15px !important;
    width: 15px !important;
  }

  .gfu-content {
    align-items: baseline !important;
    display: flex !important;
    gap: 7px !important;
    min-width: 0 !important;
  }

  .gfu-label {
    color: inherit !important;
    flex: 0 0 auto !important;
    font: 600 12px/1.35 Arial, sans-serif !important;
    white-space: nowrap !important;
  }

  .gfu-value {
    color: #1a73e8 !important;
    flex: 1 1 auto !important;
    font: 12px/1.35 Arial, sans-serif !important;
    min-width: 0 !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
  }

  :host([data-state="permission-required"]) .gfu-value,
  :host([data-state="unavailable"]) .gfu-value {
    color: #70757a !important;
    font-style: italic !important;
  }

  .gfu-copy {
    appearance: none !important;
    background: rgba(26, 115, 232, 0.1) !important;
    border: 1px solid transparent !important;
    border-radius: 5px !important;
    color: #1a73e8 !important;
    cursor: pointer !important;
    flex: 0 0 auto !important;
    font: 600 12px/1.2 Arial, sans-serif !important;
    margin: 0 !important;
    padding: 4px 6px !important;
  }

  .gfu-copy:hover {
    background: rgba(26, 115, 232, 0.17) !important;
    border-color: rgba(26, 115, 232, 0.2) !important;
  }

  .gfu-copy:focus-visible {
    outline: 2px solid currentColor !important;
    outline-offset: 2px !important;
  }

  @media (prefers-color-scheme: dark) {
    .gfu-row {
      background: rgba(138, 180, 248, 0.08) !important;
      border-color: rgba(138, 180, 248, 0.2) !important;
      color: #bdc1c6 !important;
    }

    .gfu-value,
    .gfu-copy {
      color: #8ab4f8 !important;
    }

    :host([data-state="permission-required"]) .gfu-value,
    :host([data-state="unavailable"]) .gfu-value {
      color: #9aa0a6 !important;
    }

    .gfu-copy:hover {
      background: rgba(138, 180, 248, 0.24) !important;
      border-color: rgba(138, 180, 248, 0.25) !important;
    }
  }

  @media (max-width: 520px) {
    .gfu-row {
      width: 100% !important;
    }

    .gfu-content {
      align-items: flex-start !important;
      flex-direction: column !important;
      gap: 1px !important;
    }
  }
`;

function isSupportedGoogleHost(hostname) {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "www.google.com" ||
    normalized === "www.google.co.in"
  );
}

function getGoogleGotoHref(anchor) {
  const rawHref = anchor.href || anchor.getAttribute("href");
  if (!rawHref) {
    return null;
  }

  try {
    const url = new URL(rawHref, location.href);
    const isHttp = url.protocol === "https:" || url.protocol === "http:";
    if (
      !isHttp ||
      !isSupportedGoogleHost(url.hostname) ||
      url.pathname !== REDIRECT_PATH ||
      !url.searchParams.has("url")
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function copyText(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.documentElement.append(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  return copied ? Promise.resolve() : Promise.reject(new Error("Copy failed"));
}

function createRevealIcon() {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.classList.add("gfu-reveal-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  const eye = document.createElementNS(svgNamespace, "path");
  eye.setAttribute("d", "M1.6 12S5.5 4.25 12 4.25 22.4 12 22.4 12 18.5 19.75 12 19.75 1.6 12 1.6 12Z");
  eye.setAttribute("fill", "currentColor");

  const iris = document.createElementNS(svgNamespace, "circle");
  iris.setAttribute("cx", "12");
  iris.setAttribute("cy", "12");
  iris.setAttribute("r", "4.45");
  iris.setAttribute("fill", "#fff");

  const pupil = document.createElementNS(svgNamespace, "circle");
  pupil.setAttribute("cx", "12");
  pupil.setAttribute("cy", "12");
  pupil.setAttribute("r", "2.75");
  pupil.setAttribute("fill", "currentColor");

  svg.append(eye, iris, pupil);
  return svg;
}

function createRow() {
  const row = document.createElement("goto-url-viewer-result");
  row.setAttribute("data-google-final-url", "");
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Revealed final URL");

  const shadow = row.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = REVEAL_ROW_STYLES;

  const container = document.createElement("div");
  container.className = "gfu-row";

  const icon = document.createElement("span");
  icon.className = "gfu-icon";
  icon.append(createRevealIcon());

  const content = document.createElement("span");
  content.className = "gfu-content";

  const label = document.createElement("span");
  label.className = "gfu-label";
  label.textContent = "Final URL";

  const value = document.createElement("span");
  value.className = "gfu-value";
  value.textContent = "Resolving…";
  content.append(label, value);

  const copyButton = document.createElement("button");
  copyButton.className = "gfu-copy";
  copyButton.type = "button";
  copyButton.textContent = "Copy";
  copyButton.hidden = true;
  copyButton.setAttribute("aria-label", "Copy final URL");

  container.append(icon, content, copyButton);
  shadow.append(style, container);
  return { row, value, copyButton };
}

function showStatus(entry, status) {
  const { row, value, copyButton } = entry;
  row.dataset.state = status;
  copyButton.hidden = true;
  copyButton.onclick = null;

  if (status === "permission-required") {
    value.textContent = "Click Goto URL Viewer, then enable destination lookups.";
    value.removeAttribute("title");
    return;
  }

  value.textContent = "Couldn’t resolve this result.";
  value.title = "Google or the destination site did not complete the redirect lookup.";
  copyButton.hidden = false;
  copyButton.textContent = "Retry";
  copyButton.setAttribute("aria-label", "Retry final URL lookup");
  copyButton.onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    resolveEntry(entry);
  };
}

function showResolvedUrl(entry, finalUrl) {
  const { row, value, copyButton } = entry;
  row.dataset.state = "resolved";
  value.textContent = finalUrl;
  value.title = finalUrl;
  copyButton.hidden = false;
  copyButton.textContent = "Copy";
  copyButton.setAttribute("aria-label", "Copy final URL");
  copyButton.onclick = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    try {
      await copyText(finalUrl);
      copyButton.textContent = "Copied";
      window.setTimeout(() => {
        copyButton.textContent = "Copy";
      }, 1_500);
    } catch {
      copyButton.textContent = "Copy failed";
      window.setTimeout(() => {
        copyButton.textContent = "Copy";
      }, 1_500);
    }
  };
}

function resolveEntry(entry) {
  entry.value.textContent = "Resolving…";
  entry.value.removeAttribute("title");
  entry.copyButton.hidden = true;

  chrome.runtime.sendMessage(
    { type: "resolve-google-goto", redirectUrl: entry.redirectUrl },
    (response) => {
      if (chrome.runtime.lastError || !entry.anchor.isConnected) {
        return;
      }

      if (response?.status === "resolved" && typeof response.finalUrl === "string") {
        showResolvedUrl(entry, response.finalUrl);
      } else {
        showStatus(entry, response?.status || "unavailable");
      }
    }
  );
}

function addResult(anchor, redirectUrl) {
  if (entryByAnchor.has(anchor) || !anchor.querySelector("h3")) {
    return;
  }

  const { row, value, copyButton } = createRow();
  // Google's title block is transformed in several result formats (notably
  // video and music cards). Insert after its complete result block instead,
  // keeping this UI out of Google's animated/transformed DOM.
  const resultBlock = anchor.parentElement;
  if (resultBlock?.parentElement) {
    resultBlock.insertAdjacentElement("afterend", row);
  } else {
    anchor.insertAdjacentElement("afterend", row);
  }

  const entry = { anchor, redirectUrl, row, value, copyButton };
  entryByAnchor.set(anchor, entry);
  resultEntries.add(entry);
  resolveEntry(entry);
}

function cleanUpEntries() {
  for (const entry of resultEntries) {
    if (!entry.anchor.isConnected || !entry.row.isConnected) {
      resultEntries.delete(entry);
    }
  }
}

function scanSearchResults() {
  scanScheduled = false;
  cleanUpEntries();

  for (const anchor of document.querySelectorAll("a[href]")) {
    const redirectUrl = getGoogleGotoHref(anchor);
    if (redirectUrl) {
      addResult(anchor, redirectUrl);
    }
  }
}

function scheduleScan() {
  if (scanScheduled) {
    return;
  }

  scanScheduled = true;
  window.requestAnimationFrame(scanSearchResults);
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "destination-access-granted") {
    return;
  }

  for (const entry of resultEntries) {
    if (entry.anchor.isConnected) {
      resolveEntry(entry);
    }
  }
});

new MutationObserver(scheduleScan).observe(document.documentElement, {
  childList: true,
  subtree: true
});

// An extension reload does not remove DOM written by the previous script.
// Remove those legacy rows before rendering the isolated replacement.
document.querySelectorAll("[data-google-final-url]").forEach((row) => row.remove());

scheduleScan();
