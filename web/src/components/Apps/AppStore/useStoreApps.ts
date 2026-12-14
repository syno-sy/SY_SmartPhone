import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneModal } from '../../../providers/PhoneModalProvider';
import {
  getPhoneUiConfigSnapshot,
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
} from '../../../stores/phoneUiConfig';
import { notifyAction } from '../../../utils/notify';
import { STORE_APPS } from '../registry';

export function useStoreApps() {
  const { t } = useLocales();
  const { openConfirmModal } = usePhoneModal();
  const { storeApps } = usePhoneUiConfigStore();
  async function change(id: string, install: boolean) {
    if (!STORE_APPS.some((app) => app.id === id)) return;
    const name = t('apps.' + id);
    if (
      !install &&
      !(await openConfirmModal({
        title: t('store.remove', { name }),
        description: t('store.confirm'),
        confirmLabel: t('common.delete'),
        danger: true,
      }))
    )
      return;
    const current = getPhoneUiConfigSnapshot().storeApps;
    if (current.includes(id) === install) return;
    updatePhoneUiConfig({
      storeApps: install ? [...current, id] : current.filter((value) => value !== id),
    });
    notifyAction(
      'appstore',
      t('apps.appstore'),
      t(install ? 'store.added' : 'store.removed', { name })
    );
  }
  return { storeApps, change };
}
