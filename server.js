const express = require('express');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const admin = require('firebase-admin');

dotenv.config();

const SERVICE_ACCOUNT_PATH = process.env.GOOGLE_APPLICATION_CREDENTIALS
  ? path.resolve(process.env.GOOGLE_APPLICATION_CREDENTIALS)
  : path.join(__dirname, 'serviceAccountKey.json');

function getFirebaseCredential() {
  if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
    // eslint-disable-next-line global-require, import/no-dynamic-require
    const serviceAccount = require(SERVICE_ACCOUNT_PATH);
    return {
      credential: admin.credential.cert(serviceAccount),
      source: SERVICE_ACCOUNT_PATH,
    };
  }

  return {
    credential: admin.credential.applicationDefault(),
    source: 'applicationDefault',
  };
}

if (!admin.apps.length) {
  const firebaseCredential = getFirebaseCredential();
  admin.initializeApp({
    credential: firebaseCredential.credential,
  });

  console.log(`Firebase Admin credential source: ${firebaseCredential.source}`);
}

const app = express();
const PORT = process.env.PORT || 3000;
const FIRESTORE_COLLECTION = process.env.FIRESTORE_COLLECTION || 'familyTrees';
const db = admin.firestore();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function readTree(uid) {
  const docRef = db.collection(FIRESTORE_COLLECTION).doc(uid);
  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    return [];
  }

  const data = snapshot.data() || {};
  return Array.isArray(data.family) ? data.family : [];
}

async function writeTree(uid, family) {
  const docRef = db.collection(FIRESTORE_COLLECTION).doc(uid);
  await docRef.set(
    {
      family,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

function applySync(currentFamily, payload) {
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  const insert = Array.isArray(safePayload.insert) ? safePayload.insert : [];
  const update = Array.isArray(safePayload.update) ? safePayload.update : [];
  const remove = Array.isArray(safePayload.remove) ? safePayload.remove : [];

  const byId = new Map();

  for (const member of currentFamily) {
    if (member && member.id !== undefined && member.id !== null) {
      byId.set(member.id, member);
    }
  }

  for (const id of remove) {
    byId.delete(id);
  }

  for (const member of [...insert, ...update]) {
    if (member && member.id !== undefined && member.id !== null) {
      byId.set(member.id, member);
    }
  }

  return Array.from(byId.values());
}

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Missing Bearer token' });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.user = decoded;
    return next();
  } catch (error) {
    return res.status(401).json({
      error: 'Invalid Firebase token',
      code: error.code || 'auth/token-verification-failed',
      message: error.message || 'Token verification failed',
    });
  }
}

app.get('/api/tree', authMiddleware, async (req, res) => {
  try {
    const family = await readTree(req.user.uid);
    return res.json({ family });
  } catch (error) {
    console.error('Failed to read tree:', error);
    return res.status(500).json({ error: 'Failed to read tree' });
  }
});

app.post('/api/tree/sync', authMiddleware, async (req, res) => {
  try {
    const currentFamily = await readTree(req.user.uid);
    const updatedFamily = applySync(currentFamily, req.body);
    await writeTree(req.user.uid, updatedFamily);
    return res.json({ ok: true, family: updatedFamily });
  } catch (error) {
    console.error('Failed to sync tree:', error);
    return res.status(500).json({ error: 'Failed to sync tree' });
  }
});

app.put('/api/tree', authMiddleware, async (req, res) => {
  try {
    const family = Array.isArray(req.body.family) ? req.body.family : [];
    await writeTree(req.user.uid, family);
    return res.json({ ok: true, family });
  } catch (error) {
    console.error('Failed to save tree:', error);
    return res.status(500).json({ error: 'Failed to save tree' });
  }
});

app.get('/api/me', authMiddleware, (req, res) => {
  res.json({
    uid: req.user.uid,
    email: req.user.email || null,
    name: req.user.name || null,
    picture: req.user.picture || null,
  });
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Using Firestore collection: ${FIRESTORE_COLLECTION}`);
});
