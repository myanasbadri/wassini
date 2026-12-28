import { t } from '../text.js';

export default function InAppBrowserNotice() {
  return (
    <div role="alert" className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-900">
      <p className="text-lg font-bold">{t.inApp.title}</p>
      <p className="mt-2">{t.inApp.body}</p>
      <p className="mt-2 font-semibold">{t.inApp.guestOk}</p>
    </div>
  );
}
