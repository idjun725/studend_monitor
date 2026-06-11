const form = document.getElementById('form');
const statusEl = document.getElementById('status');
const backendInput = document.getElementById('backendUrl');
const accountInfo = document.getElementById('accountInfo');
const signInBtn = document.getElementById('signIn');
const signOutBtn = document.getElementById('signOut');

function flash(msg) {
  statusEl.textContent = msg;
  setTimeout(() => (statusEl.textContent = ''), 2000);
}

function getToken(interactive) {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(chrome.runtime.lastError || new Error('no token'));
        return;
      }
      resolve(token);
    });
  });
}

async function fetchEmail(token) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('userinfo failed');
  return (await res.json()).email;
}

function renderSignedIn(email) {
  accountInfo.textContent = `Signed in as ${email}`;
  signInBtn.style.display = 'none';
  signOutBtn.style.display = 'inline-block';
}

function renderSignedOut() {
  accountInfo.textContent = 'Not signed in.';
  signInBtn.style.display = 'inline-block';
  signOutBtn.style.display = 'none';
}

chrome.storage.sync.get(['backendUrl', 'studentEmail'], (items) => {
  backendInput.value = items.backendUrl || '';
  if (items.studentEmail) renderSignedIn(items.studentEmail);
  else renderSignedOut();
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  chrome.storage.sync.set({ backendUrl: backendInput.value }, () => flash('Saved.'));
});

signInBtn.addEventListener('click', async () => {
  try {
    const token = await getToken(true);
    const email = await fetchEmail(token);
    chrome.storage.sync.set({ studentEmail: email }, () => {
      renderSignedIn(email);
      flash('Signed in.');
    });
  } catch (e) {
    flash('Sign-in failed: ' + (e.message || e));
  }
});

signOutBtn.addEventListener('click', async () => {
  try {
    const token = await getToken(false);
    chrome.identity.removeCachedAuthToken({ token }, () => {});
  } catch (_) {}
  chrome.storage.sync.remove('studentEmail', () => {
    renderSignedOut();
    flash('Signed out.');
  });
});
