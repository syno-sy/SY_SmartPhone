import { usePhoneUiConfigStore } from '../stores/phoneUiConfig';
import { digitsOnly } from './Apps/Phone/phoneFormat';

export function PhoneNumber({ value, own = false }: { value?: string; own?: boolean }) {
  const { phoneAccount, quickControls } = usePhoneUiConfigStore();
  if (!value) return null;
  const digits = digitsOnly(value);
  if (!own && (!digits || !/^[+*#()\d.\s-]+$/.test(value))) return value;
  if (quickControls.hideNumber && (own || digits === digitsOnly(phoneAccount.number)))
    return '••••••••';
  return <bdi data-number>{value}</bdi>;
}
