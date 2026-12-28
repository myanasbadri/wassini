/** True inside the Facebook or Messenger in-app browsers, where Google login may be refused. */
export function isFacebookInAppBrowser(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  return /FBAN|FBAV|FB_IAB|FB4A|FBIOS|Messenger|MESSENGER/i.test(ua);
}
