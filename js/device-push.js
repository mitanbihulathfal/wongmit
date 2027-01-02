import { deleteDoc, doc, getDocFromServer, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { app, auth, db } from "./firebase-init.js";

const scope = new URL("../", import.meta.url);
const storeName = "wongmit-push:" + scope.pathname;
const bindingUrl = new URL(".push-binding", scope).href;
let pending = Promise.resolve();

function serial(work) {
  const run = () => navigator.locks ? navigator.locks.request(storeName, work) : work();
  const result = pending.then(run);
  pending = result.catch(() => {});
  return result;
}

function supported() {
  return window.isSecureContext && "Notification" in window && "serviceWorker" in navigator && "caches" in window;
}

async function binding() {
  if (!supported()) return null;
  const cache = await caches.open(storeName);
  const response = await cache.match(bindingUrl);
  return response ? response.json() : null;
}

async function putBinding(value) {
  const cache = await caches.open(storeName);
  await cache.put(bindingUrl, new Response(JSON.stringify(value)));
}

async function messagingSdk() {
  const sdk = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js");
  if (!await sdk.isSupported()) throw new Error("Browser ini belum mendukung notifikasi perangkat.");
  return { sdk, messaging: sdk.getMessaging(app) };
}

function deviceRef(value) {
  return doc(db, "users", value.uid, "pushDevices", value.id);
}

async function muteDevice(value) {
  // Clear the worker binding before any network operation, including offline logout.
  await (await caches.open(storeName)).delete(bindingUrl);
  const removal = value && auth.currentUser?.uid === value.uid
    ? deleteDoc(deviceRef(value)).catch(() => {}) : Promise.resolve();
  try {
    const worker = await navigator.serviceWorker.getRegistration(scope.href);
    const closeNotifications = async () => {
      (await worker?.getNotifications() || []).forEach(notification => notification.close());
    };
    const unsubscribe = async () => {
      if (value) await (await worker?.pushManager.getSubscription())?.unsubscribe();
    };
    await Promise.allSettled([closeNotifications(), unsubscribe()]);
  } catch { /* The binding is already muted locally. */ }
  await Promise.race([removal, new Promise(resolve => setTimeout(resolve, 1200))]);
}

async function publicVapid() {
  const config = await getDocFromServer(doc(db, "settings", "notifications"));
  const key = config.data()?.vapidPublicKey;
  if (typeof key !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(key)) {
    throw new Error("Notifikasi perangkat belum dikonfigurasi.");
  }
  return key;
}

async function getDeviceToken(vapidKey) {
  const { sdk, messaging } = await messagingSdk();
  const registration = await navigator.serviceWorker.register(new URL("firebase-messaging-sw.js", scope), { scope: scope.pathname });
  if (registration.active?.state !== "activated") {
    const worker = registration.installing || registration.waiting || registration.active;
    if (!worker) throw new Error("Service worker notifikasi belum siap. Coba lagi.");
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Service worker notifikasi belum siap. Coba lagi.")), 10000);
      function finish(error) {
        clearTimeout(timer);
        worker.removeEventListener("statechange", check);
        if (error) reject(error);
        else resolve();
      }
      function check() {
        if (worker.state === "activated") finish();
        if (worker.state === "redundant") finish(new Error("Service worker notifikasi gagal dipasang."));
      }
      worker.addEventListener("statechange", check);
      check();
    });
  }
  const token = await sdk.getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error("Registrasi perangkat gagal. Coba lagi.");
  return token;
}

export function enableDevicePush(uid) {
  if (!supported()) return Promise.reject(new Error("Browser ini belum mendukung notifikasi perangkat."));
  // Call permission synchronously from the settings button to retain user activation.
  const permission = Notification.permission === "default" ? Notification.requestPermission() : Promise.resolve(Notification.permission);
  return permission.then(result => {
    if (result !== "granted") throw new Error("Izin notifikasi perangkat belum diberikan.");
    return serial(async () => {
      if (auth.currentUser?.uid !== uid) throw new Error("Akun telah berubah. Buka kembali pengaturan.");
      const old = await binding();
      if (old?.uid === uid) return;
      if (old) await muteDevice(old);
      const vapidKey = await publicVapid();
      const token = await getDeviceToken(vapidKey);
      if (auth.currentUser?.uid !== uid) throw new Error("Akun telah berubah. Buka kembali pengaturan.");
      const value = { uid, id: crypto.randomUUID(), checkedAt: Date.now() };
      await setDoc(deviceRef(value), { token, updatedAt: serverTimestamp() });
      try {
        await putBinding(value);
      } catch (error) {
        void deleteDoc(deviceRef(value)).catch(() => {});
        throw error;
      }
    });
  });
}

export function disableDevicePush(uid) {
  if (!supported()) return Promise.resolve();
  return serial(async () => {
    const current = await binding();
    if (current?.uid === uid) await muteDevice(current);
  });
}

export function clearOtherDeviceBinding(uid) {
  if (!supported()) return Promise.resolve();
  return serial(async () => {
    const current = await binding();
    if (current && current.uid !== uid) await muteDevice(current);
  });
}

export function syncDevicePush(uid) {
  if (!supported()) return Promise.resolve();
  return serial(async () => {
    const current = await binding();
    if (!current) return;
    if (current.uid !== uid || Notification.permission !== "granted") {
      await muteDevice(current);
      return;
    }
    if (Date.now() - current.checkedAt < 86400000) return;
    const vapidKey = await publicVapid();
    const token = await getDeviceToken(vapidKey);
    if (auth.currentUser?.uid !== uid) return;
    const saved = await getDocFromServer(deviceRef(current));
    if (saved.data()?.token !== token) {
      await setDoc(deviceRef(current), { token, updatedAt: serverTimestamp() });
    }
    await putBinding({ ...current, checkedAt: Date.now() });
  });
}

export function initDevicePushSettings(profile) {
  const enable = document.querySelector("#devicePushEnable");
  const disable = document.querySelector("#devicePushDisable");
  const status = document.querySelector("#devicePushStatus");
  async function display() {
    enable.disabled = disable.disabled = true;
    if (!supported()) {
      status.textContent = "Browser ini belum mendukung notifikasi perangkat. Pemberitahuan dalam aplikasi tetap tersedia.";
      return;
    }
    const active = (await binding())?.uid === profile.uid && Notification.permission === "granted";
    enable.disabled = active || Notification.permission === "denied";
    disable.disabled = !active;
    status.textContent = active ? "Notifikasi aktif pada browser ini." : Notification.permission === "denied"
      ? "Izin diblokir. Ubah izin notifikasi situs melalui pengaturan browser."
      : "Notifikasi perangkat nonaktif pada browser ini.";
  }
  const takeAction = async (action) => {
    enable.disabled = disable.disabled = true;
    status.textContent = "Memperbarui pengaturan perangkat…";
    try {
      await action(profile.uid);
      await display();
    } catch (error) {
      await display().catch(() => {});
      status.textContent = error.code ? "Pengaturan perangkat belum tersimpan. Coba lagi." :
        error.message || "Pengaturan perangkat belum tersimpan. Coba lagi.";
    }
  };
  enable.addEventListener("click", () => takeAction(enableDevicePush));
  disable.addEventListener("click", () => takeAction(disableDevicePush));
  display().catch(() => { status.textContent = "Status perangkat belum dapat dimuat."; });
}
