import { addDoc, collection, doc, serverTimestamp, writeBatch } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { auth, db } from "./firebase-init.js";

function activityFields(kind) {
  return { category: "activity", kind, unread: false, createdAt: serverTimestamp() };
}

export function recordAccountActivity(uid, kind) {
  if (!uid || auth.currentUser?.uid !== uid) return;
  void addDoc(collection(db, "users", uid, "accountFeed"), activityFields(kind))
    .catch(() => console.warn("Aktivitas akun belum dapat dicatat."));
}

export function writeAccountActivity(writer, uid, kind) {
  writer.set(doc(collection(db, "users", uid, "accountFeed")), activityFields(kind));
}

export function queueNotification(writer, uid, type, sourceId, details = {}) {
  writer.set(doc(collection(db, "notificationEvents")), {
    uid, type, sourceId, ...details, createdAt: serverTimestamp()
  });
}

export async function saveHomework(ref, payload, uid, owner, creating = false) {
  const batch = writeBatch(db);
  if (creating) batch.set(ref, payload);
  else batch.update(ref, payload);
  if (owner === uid) queueNotification(batch, uid, "homework", ref.id);
  if (creating) writeAccountActivity(batch, uid, "homework-created");
  await batch.commit();
}
