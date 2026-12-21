import { useLocales } from '../providers/LocaleProvider';
import { fetchNui } from '../utils/fetchNui';
import { notifyAction } from '../utils/notify';
import { digitsOnly } from '../utils/phoneNumber';

export function useStaffCall(app: string, title: string) {
  const { t } = useLocales();
  return async (target: { name: string; phone?: string }) => {
    if (!target.phone) return;
    const r = await fetchNui(
      'CallContact',
      { ContactData: { name: target.name, number: digitsOnly(target.phone) }, Anonymous: false },
      { CanCall: true, IsOnline: true, InCall: false }
    ).catch(() => null);
    if (!r?.CanCall || !r.IsOnline || r.InCall)
      notifyAction(
        app,
        title,
        t(
          r?.InCall
            ? 'phone.alreadyInCall'
            : !r?.IsOnline
              ? 'phone.numberOffline'
              : 'phone.unableToCall'
        )
      );
    else if (import.meta.env.DEV) notifyAction(app, title, target.name);
  };
}
