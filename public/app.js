import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
} from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';

const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const userInfo = document.getElementById('userInfo');
const treeContainer = document.getElementById('tree');

const firebaseConfig = window.firebaseWebConfig;
function isPlaceholder(value) {
  return typeof value === 'string' && value.includes('YOUR_');
}

function validateFirebaseConfig(config) {
  if (!config || typeof config !== 'object') {
    return 'Липсва Firebase конфигурация в public/firebase-config.js';
  }

  const requiredFields = ['apiKey', 'authDomain', 'projectId', 'appId'];
  for (const field of requiredFields) {
    if (!config[field] || isPlaceholder(config[field])) {
      return `Невалидна Firebase стойност за ${field} в public/firebase-config.js`;
    }
  }

  return null;
}

const configError = validateFirebaseConfig(firebaseConfig);
if (configError) {
  userInfo.textContent = configError;
  throw new Error(configError);
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

let familyTree = null;

async function authHeaders(user) {
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function fetchTree(user) {
  const response = await fetch('/api/tree', {
    headers: await authHeaders(user),
  });

  if (!response.ok) {
    let details = '';
    try {
      const payload = await response.json();
      details = payload?.message || payload?.error || '';
    } catch {
      details = '';
    }

    const errorMessage = details
      ? `Неуспешно зареждане на дървото: ${details}`
      : 'Неуспешно зареждане на дървото';
    throw new Error(errorMessage);
  }

  return response.json();
}

async function syncTree(user, args) {
  const response = await fetch('/api/tree/sync', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(args),
  });

  if (!response.ok) {
    let details = '';
    try {
      const payload = await response.json();
      details = payload?.message || payload?.error || '';
    } catch {
      details = '';
    }

    const errorMessage = details
      ? `Неуспешен sync към сървъра: ${details}`
      : 'Неуспешен sync към сървъра';
    throw new Error(errorMessage);
  }
}

function initTree(user, family) {
  treeContainer.innerHTML = '';

  familyTree = new FamilyTree2(treeContainer);
  familyTree.readOnly = false;

  const initialFamily = Array.isArray(family) && family.length ? family : [{ id: 1 }];

  familyTree.addFamilyMembers(initialFamily).draw(initialFamily[0].id);

  familyTree.onUpdated(async (args) => {
    try {
      await syncTree(user, args);
    } catch (error) {
      console.error(error);
      alert('Грешка при запис на промените.');
    }
  });

  if (!family || family.length === 0) {
    syncTree(user, { insert: initialFamily, update: [], remove: [] }).catch(console.error);
  }
}

loginBtn.addEventListener('click', async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    console.error(error);
    alert('Грешка при Google вход.');
  }
});

logoutBtn.addEventListener('click', async () => {
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    userInfo.textContent = 'Не сте влезли.';
    loginBtn.hidden = false;
    logoutBtn.hidden = true;
    treeContainer.innerHTML = '';
    familyTree = null;
    return;
  }

  userInfo.textContent = `Влезли сте като ${user.displayName || user.email}`;
  loginBtn.hidden = true;
  logoutBtn.hidden = false;

  try {
    const { family } = await fetchTree(user);
    initTree(user, family);
  } catch (error) {
    console.error(error);
    alert(error.message || 'Неуспешно инициализиране на дървото.');
  }
});
