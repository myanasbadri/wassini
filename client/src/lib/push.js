import { api } from './api.js';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

/** 'unsupported' | 'ios_needs_install' | 'denied' | 'granted' | 'default' */
export function pushState() {
  if (isIos() && !isStandalone()) return 'ios_needs_install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || !VAPID) return 'unsupported';
  return Notification.permission;
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Must be called from a tap (user gesture). */
export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission;
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID) }));
  await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
  return 'granted';
}
