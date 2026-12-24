// Firebase との通信だけを受け持つ部分（cloud.js の元。cloud-src/build.mjs でまとめる）
//   tenants/sbi-<口座>/members/{uid}   利用者と権限（owner / editor / viewer）
//   tenants/sbi-<口座>/state/current   保存内容（rev は保存ごとに +1。ずれた保存は拒否＝競合）
//   tenants/sbi-<口座>/history/{id}    保存前の状態（自動で残る）
// Verdia と同じ Firebase を使うが、保存先（sbi- 付き）もログインの記録（アプリ名 sbi-demo）も別
import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, initializeAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer, initializeFirestore, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore';

// Web アプリ用の公開設定（秘密情報ではない。データはセキュリティルールで守る）
const CONFIG = {
  apiKey: 'AIzaSyDoMMJ34iwVgyem9mTlcCjO_c6a1M6XASk', authDomain: 'verdia-cloud-sync.firebaseapp.com', projectId: 'verdia-cloud-sync',
  storageBucket: 'verdia-cloud-sync.firebasestorage.app', messagingSenderId: '674177936564', appId: '1:674177936564:web:41457470382f1e726bbbe1',
};

function kind(e) {
  const c = (e && e.code) || '';
  if (c === 'permission-denied') return 'denied';
  if (c === 'unavailable' || c === 'deadline-exceeded' || c === 'cancelled') return 'offline';
  if (c === 'aborted' || c === 'failed-precondition') return 'conflict';
  return 'error';
}

function create(user) {
  if (!/^[a-z0-9]+$/.test(user)) throw new Error('bad user');
  const app = initializeApp(CONFIG, 'sbi-demo');
  const auth = initializeAuth(app, { persistence: browserLocalPersistence });
  const db = initializeFirestore(app, {});
  if (__EMULATOR__) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', __EMULATOR__);
  }
  const base = 'tenants/sbi-' + user, stateRef = doc(db, base + '/state/current'), hist = collection(db, base + '/history');
  // 今のルールの形（data.account と data.txns が必要）に合わせ、中身は文字列で持つ
  const pack = (body) => ({ account: { app: 'sbi-demo', user }, txns: [], body });
  const unpack = (d) => (d && d.account && d.account.app === 'sbi-demo' && d.account.user === user && typeof d.body === 'string' ? d.body : null);
  const remote = (s) => { if (!s.exists()) return null; const d = s.data(); return { rev: Number(d.rev) || 0, body: unpack(d.data), device: String(d.device || ''), at: d.updatedAt && d.updatedAt.toDate ? d.updatedAt.toDate().toISOString() : '' }; };
  const h = (rev, reason, data, device) => ({ rev, reason, data, design: null, device, savedBy: auth.currentUser.uid, savedAt: serverTimestamp() });
  const put = async (baseRev, body, device, reason) => {
    try {
      await runTransaction(db, async (tx) => {
        const cur = await tx.get(stateRef), rev = cur.exists() ? Number(cur.data().rev) : 0;
        if (rev !== baseRev) throw Object.assign(new Error('conflict'), { code: 'aborted' });
        if (cur.exists()) tx.set(doc(hist), h(rev, reason, cur.data().data, cur.data().device || ''));
        tx.set(stateRef, { rev: rev + 1, data: pack(body), design: null, device, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() });
      });
      return 'ok';
    } catch (e) { return kind(e); }
  };
  return {
    onUser: (cb) => onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email || '' } : null)),
    signIn: (email, pw) => signInWithEmailAndPassword(auth, email, pw),
    signOut: () => signOut(auth),
    // 登録がなければ null。通信できないときは例外
    role: async (uid) => {
      try { const s = await getDocFromServer(doc(db, base + '/members/' + uid)); return s.exists() ? String(s.data().role || '') : null; }
      catch (e) { if (kind(e) === 'denied') return null; throw e; }
    },
    // サーバーから届いた内容だけを渡す（手元の控えは使わない）
    watch: (cb, onErr) => onSnapshot(stateRef, { includeMetadataChanges: true }, (s) => { if (!s.metadata.fromCache && !s.metadata.hasPendingWrites) cb(remote(s)); }, (e) => onErr(kind(e))),
    get: async () => remote(await getDocFromServer(stateRef)),
    put,
    addHistory: async (rev, body, device, reason) => { try { await addDoc(hist, h(rev, reason, pack(body), device)); return 'ok'; } catch (e) { return kind(e); } },
    history: async () => (await getDocsFromServer(query(hist, orderBy('savedAt', 'desc'), limit(20)))).docs.map((d) => { const x = d.data(); return { rev: Number(x.rev) || 0, reason: String(x.reason || ''), device: String(x.device || ''), at: x.savedAt && x.savedAt.toDate ? x.savedAt.toDate().toISOString() : '', body: unpack(x.data) }; }),
  };
}
window.SbiCloud = { create };
