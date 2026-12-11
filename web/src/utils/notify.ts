/**
 * Banner for something the user just did in an app ("Note sent to Ana"). Respects the app's
 * notification settings; not kept in the Notification Center. Every app action uses this.
 */
export function notifyAction(appId: string, title: string, message: string) {
  window.postMessage(
    { action: 'phoneNotification', data: { appId, title, message, transient: true } },
    '*'
  );
}
