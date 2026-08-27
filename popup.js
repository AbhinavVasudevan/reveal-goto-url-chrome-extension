const DESTINATION_ORIGINS = ["http://*/*", "https://*/*"];

const status = document.querySelector("#status");
const accessButton = document.querySelector("#access-button");

async function hasDestinationAccess() {
  return chrome.permissions.contains({ origins: DESTINATION_ORIGINS });
}

async function refreshGoogleSearchTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "destination-access-granted" });
  } catch {
    // The active tab is not a supported Google Search page. That is fine.
  }
}

async function render() {
  if (await hasDestinationAccess()) {
    status.textContent = "Destination lookups are enabled. Google results will reveal their final URLs automatically.";
    accessButton.hidden = true;
    await refreshGoogleSearchTab();
    return;
  }

  status.textContent = "Enable optional access so the viewer can follow a Google result to any final destination.";
  accessButton.hidden = false;
}

accessButton.addEventListener("click", async () => {
  accessButton.disabled = true;
  const granted = await chrome.permissions.request({ origins: DESTINATION_ORIGINS });
  accessButton.disabled = false;

  if (!granted) {
    status.textContent = "Destination access was not granted. Google’s wrapped links cannot be reliably resolved.";
    return;
  }

  await render();
});

render();
