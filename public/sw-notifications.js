// Handles click-to-open and real Web Push payloads (iOS APNs & Android FCM)
// for Family Chat notifications and incoming voice/video calls.
// Loaded via workbox.importScripts.

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var notifData = event.notification.data || {};
  var action = event.action || '';
  var isCall = notifData.type === 'incoming_call' && notifData.callId;
  var targetUrl = notifData.url || '/?chat=true';

  if (isCall) {
    var sep = targetUrl.indexOf('?') >= 0 ? '&' : '?';
    if (targetUrl.indexOf('call=') < 0) {
      targetUrl += sep + 'call=' + encodeURIComponent(notifData.callId);
      sep = '&';
    }
    if (action === 'answer' || action === 'decline') {
      targetUrl += sep + 'callAction=' + encodeURIComponent(action);
    }
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        var origin = self.location.origin;
        for (var i = 0; i < clientList.length; i++) {
          var client = clientList[i];
          if (client.url && client.url.indexOf(origin) === 0 && 'focus' in client) {
            return client.focus().then(function (focused) {
              try {
                if (isCall) {
                  focused.postMessage({
                    type: 'INCOMING_CALL_ACTION',
                    callId: notifData.callId,
                    roomId: notifData.roomId || '',
                    kind: notifData.kind || 'voice',
                    callerName: notifData.callerName || '',
                    action: action === 'answer' || action === 'decline' ? action : 'open',
                  });
                } else {
                  focused.postMessage({ type: 'OPEN_FAMILY_CHAT' });
                }
              } catch (e) {
                // Ignore messaging errors on closing clients
              }
              return focused;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

self.addEventListener('push', function (event) {
  var payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch (e) {
      try {
        payload = { body: event.data.text() };
      } catch (e2) {
        payload = {};
      }
    }
  }

  var isIncomingCall = payload.type === 'incoming_call' && Boolean(payload.callId);
  var title =
    payload.title ||
    (isIncomingCall
      ? payload.kind === 'video'
        ? 'تماس تصویری ورودی'
        : 'تماس صوتی ورودی'
      : 'پیام جدید در چت خانواده');
  var body =
    payload.body ||
    (isIncomingCall
      ? (payload.callerName || 'عضو خانواده') + ' در حال تماس با شماست...'
      : 'یک پیام جدید دریافت کردید');
  var url = payload.url || '/?chat=true';
  var tag = isIncomingCall
    ? 'seddiqi-chat-call-' + String(payload.callId)
    : payload.tag || 'seddiqi-family-chat';
  var unreadCount = typeof payload.unreadCount === 'number' ? payload.unreadCount : undefined;

  if (isIncomingCall) {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then(function (clientList) {
          var origin = self.location.origin;
          var hasVisibleClient = false;
          for (var i = 0; i < clientList.length; i++) {
            var client = clientList[i];
            if (
              client.url &&
              client.url.indexOf(origin) === 0 &&
              (client.visibilityState === 'visible' || client.focused)
            ) {
              hasVisibleClient = true;
              try {
                client.postMessage({
                  type: 'INCOMING_CALL',
                  callId: payload.callId,
                  roomId: payload.roomId || '',
                  kind: payload.kind || 'voice',
                  callerName: payload.callerName || '',
                });
              } catch (e) {
                // Ignore closed client
              }
            }
          }
          // If the app is already open and visible on screen, suppress the toast
          // so the full-screen incoming call UI takes over cleanly like a phone call.
          if (hasVisibleClient) {
            return undefined;
          }

          var callUrl = url;
          if (callUrl.indexOf('call=') < 0) {
            callUrl += (callUrl.indexOf('?') >= 0 ? '&' : '?') + 'call=' + encodeURIComponent(payload.callId);
          }
          var notifOptions = {
            body: body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            dir: 'rtl',
            lang: 'fa',
            tag: tag,
            renotify: true,
            requireInteraction: true,
            vibrate: [600, 250, 600, 250, 600, 250, 600],
            actions: [
              { action: 'answer', title: 'پاسخ' },
              { action: 'decline', title: 'رد تماس' },
            ],
            data: {
              url: callUrl,
              type: 'incoming_call',
              callId: payload.callId,
              roomId: payload.roomId || '',
              kind: payload.kind || 'voice',
              callerName: payload.callerName || '',
            },
          };
          return self.registration.showNotification(title, notifOptions).catch(function () {
            // Fallback for platforms (e.g. older iOS WebKit) that reject actions/vibrate options
            delete notifOptions.actions;
            delete notifOptions.vibrate;
            return self.registration.showNotification(title, notifOptions);
          });
        })
    );
    return;
  }

  // Regular chat messages stay as notifications.
  // On iOS 16.4+ Safari PWAs, showNotification MUST always run inside waitUntil,
  // independent of setAppBadge so badge errors can never suppress the notification.
  var notifPromise = self.registration.showNotification(title, {
    body: body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'fa',
    tag: tag,
    renotify: true,
    requireInteraction: Boolean(payload.requireInteraction),
    data: { url: url },
  });

  var badgePromise = Promise.resolve();
  try {
    if (
      typeof unreadCount === 'number' &&
      self.navigator &&
      typeof self.navigator.setAppBadge === 'function'
    ) {
      badgePromise = (
        unreadCount > 0
          ? self.navigator.setAppBadge(unreadCount)
          : self.navigator.clearAppBadge()
      ).catch(function () {});
    }
  } catch (e) {
    badgePromise = Promise.resolve();
  }

  event.waitUntil(Promise.all([notifPromise, badgePromise]));
});
