export function notifyAction(appId: string, title: string, message: string) {
  window.postMessage({ action: 'phoneNotification', data: { appId, title, message } }, '*');
}
