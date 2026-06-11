function getBackendUrl() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['backendUrl'], (items) => resolve(items.backendUrl || ''));
  });
}

function getAuthTokenNonInteractive() {
  return new Promise((resolve) => {
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      if (chrome.runtime.lastError || !token) resolve(null);
      else resolve(token);
    });
  });
}

function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs && tabs[0] ? tabs[0] : null);
    });
  });
}

async function report() {
  const backendUrl = await getBackendUrl();
  if (!backendUrl) return;
  const token = await getAuthTokenNonInteractive();
  if (!token) return; // not signed in; user must open options page
  const tab = await getActiveTab();
  if (!tab || !tab.url) return;

  const payload = {
    url: tab.url,
    title: tab.title,
    timestamp: new Date().toISOString(),
  };
  try {
    const res = await fetch(backendUrl.replace(/\/$/, '') + '/report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      // Token rejected by backend — drop the cached one so the next options-page
      // sign-in attempt gets a fresh token.
      chrome.identity.removeCachedAuthToken({ token }, () => {});
    }
  } catch (e) {
    console.error('report error', e);
  }
}

// MV3 service workers get suspended, so setInterval is best-effort. A chrome.alarms
// alarm would be more reliable, but setInterval keeps the demo simple.
setInterval(report, 10000);
report();
