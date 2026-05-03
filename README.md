# FamilyTree + Firebase Google Auth (Node.js)

Примерен Node.js app, който използва:
- Firebase Google Authentication
- `familytree2.js` от `https://cdn.balkan.app/familytree2.js`
- Персонален запис на данни за всеки потребител във Firestore (по `uid`)

## 1) Firebase setup

1. Създай Firebase проект.
2. Включи `Authentication -> Sign-in method -> Google`.
3. Създай Firestore database (Production или Test mode).
4. Създай Web App и копирай web config стойностите.
5. Създай Service Account key (JSON) и запази файла като `serviceAccountKey.json` в root.

## 2) Конфигурация

1. Копирай `.env.example` в `.env`.
2. Провери `GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json`.
3. По желание смени `FIRESTORE_COLLECTION` (default: `familyTrees`).
4. Редактирай `public/firebase-config.js` с реалните стойности от Firebase web app.

## 3) Firestore правила и индекси

Файловете `firestore.rules`, `firestore.indexes.json` и `firebase.json` са добавени.

След като си логнат с Firebase CLI:

```bash
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes
```

## 4) Стартиране

```bash
npm install
npm run dev
```

Отвори: `http://localhost:3000`

## Как работи записът

- Всеки user се идентифицира с Firebase ID token.
- Сървърът валидира token-а с Firebase Admin SDK.
- Данните се пазят в Firestore документ: `familyTrees/<uid>` (или в колекцията от `FIRESTORE_COLLECTION`).
- При промяна в дървото се вика:

```js
familyTree.onUpdated(function (args) {
  // args.insert / args.update / args.remove
});
```

и payload-ът се синхронизира към `POST /api/tree/sync`.

## Основна инициализация (използва се и в app.js)

```js
var familyTree = new FamilyTree2(document.getElementById('tree'));
familyTree.readOnly = false;

familyTree.addFamilyMembers([{ id: 1 }]).draw(1);
```
