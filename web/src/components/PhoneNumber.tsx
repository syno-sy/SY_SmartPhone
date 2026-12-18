import { usePhoneUiConfigStore } from '../stores/phoneUiConfig';
import { digitsOnly, formatPhoneNumber } from '../utils/phoneNumber';

export function PhoneNumber({
  value,
  own = false,
  firstName,
  label,
}: {
  value?: string;
  own?: boolean;
  firstName?: boolean;
  label?: (number: string) => string;
}) {
  const { phoneAccount, quickControls } = usePhoneUiConfigStore();
  if (!value) return null;
  const render = label ?? ((text: string) => text);
  const digits = digitsOnly(value);
  if (!own && (!digits || !/^[+*#()\d.\s-]+$/.test(value)))
    return render(firstName ? value.split(' ')[0] : value);
  if (quickControls.hideNumber && (own || digits === digitsOnly(phoneAccount.number)))
    return render('••••••••');
  return <bdi data-number>{render(formatPhoneNumber(value))}</bdi>;
}
