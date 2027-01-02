/* Data-only FCM messages are displayed only for the current local account binding. */
const appScope = new URL(self.registration.scope);
const bindingCache = "wongmit-push:" + appScope.pathname;
const bindingUrl = new URL(".push-binding", appScope).href;

async function currentBinding() {
  const stored = await (await caches.open(bindingCache)).match(bindingUrl);
  return stored ? stored.json() : null;
}

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    if ((await currentBinding())?.id !== event.notification.data?.binding) return;
    const target = new URL("#pemberitahuan", appScope).href;
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).pathname === appScope.pathname ||
      new URL(client.url).pathname === appScope.pathname + "index.html");
    if (existing) {
      await existing.navigate(target);
      await existing.focus();
    } else await clients.openWindow(target);
  })());
});

importScripts(
  "./js/firebase-public-config.js",
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js"
);
firebase.initializeApp(self.wongMitFirebaseConfig);
firebase.messaging().onBackgroundMessage(async ({ data }) => {
  if (!data?.binding || !data.tag || (await currentBinding())?.id !== data.binding) return;
  const tag = "wongmit-" + data.binding + "-" + data.tag;
  if ((await self.registration.getNotifications({ tag })).length) return;
  await self.registration.showNotification("WONG MIT", {
    body: "Ada pemberitahuan baru. Buka WONG MIT untuk melihat detailnya.",
    icon: new URL("assets/logo-aplikasi.png", appScope).href,
    tag,
    data: { binding: data.binding }
  });
  // A logout may have occurred between the binding check and showNotification.
  if ((await currentBinding())?.id !== data.binding) {
    (await self.registration.getNotifications({ tag })).forEach(notification => notification.close());
  }
});
