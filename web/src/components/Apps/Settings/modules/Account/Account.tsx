import { useEffect, useMemo, useState } from 'react';
import { useLocales } from '../../../../../providers/LocaleProvider';
import {
  Avatar,
  Box,
  Button,
  Group,
  Stack,
  Text,
  TextInput,
  useMantineColorScheme,
} from '@mantine/core';
import {
  updatePhoneUiConfig,
  usePhoneUiConfigStore,
  type PhoneAccount,
} from '../../../../../stores/phoneUiConfig';
import { setStatusBarOverride } from '../../../../../stores/statusBar';
import SettingsModuleHeader from '../../SettingsModuleHeader';
import SettingsModulePaper from '../../SettingsModulePaper';

function normalizeAccountForm(account: PhoneAccount): PhoneAccount {
  return {
    avatar: account.avatar?.trim() || './img/app_details/default.png',
    name: account.name.trim(),
    number: account.number.trim(),
    mail: account.mail.trim(),
  };
}

function Account({ onBack }: { onBack: () => void }) {
  const { t } = useLocales();
  const { colorScheme } = useMantineColorScheme();
  const { phoneAccount } = usePhoneUiConfigStore();
  const [form, setForm] = useState<PhoneAccount>(phoneAccount);

  useEffect(() => {
    setStatusBarOverride(colorScheme === 'dark' ? 'light' : 'dark');
    return () => setStatusBarOverride(null);
  }, [colorScheme]);

  useEffect(() => {
    setForm(phoneAccount);
  }, [phoneAccount.avatar, phoneAccount.mail, phoneAccount.name, phoneAccount.number]);

  const nextPhoneAccount = useMemo(
    () => normalizeAccountForm({ ...phoneAccount, ...form }),
    [form, phoneAccount]
  );

  const hasChanges = useMemo(
    () =>
      nextPhoneAccount.avatar !== phoneAccount.avatar ||
      nextPhoneAccount.name !== phoneAccount.name ||
      nextPhoneAccount.number !== phoneAccount.number ||
      nextPhoneAccount.mail !== phoneAccount.mail,
    [nextPhoneAccount, phoneAccount]
  );

  function updateField<K extends keyof PhoneAccount>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function saveAccount() {
    updatePhoneUiConfig({ phoneAccount: nextPhoneAccount });
  }

  function resetForm() {
    setForm(phoneAccount);
  }

  return (
    <Box p="sm" h="100%" w="100%" bg={colorScheme === 'dark' ? 'black' : 'white'} pt="xl">
      <SettingsModuleHeader title={t('settings.account')} onBack={onBack} />

      <SettingsModulePaper title={t('settings.profile')}>
        <Stack w="100%" gap="xs">
          <Group justify="center" mt={2} mb={6}>
            <Avatar src={nextPhoneAccount.avatar} size="xl" />
          </Group>
          <TextInput
            label={t('contacts.avatarUrl')}
            placeholder="https://example.com/avatar.png"
            value={form.avatar}
            onChange={(event) => updateField('avatar', event.currentTarget.value)}
          />
          <TextInput
            label={t('setup.name')}
            placeholder={t('contacts.yourDisplayName')}
            value={form.name}
            onChange={(event) => updateField('name', event.currentTarget.value)}
          />
          <TextInput
            label={t('contacts.phoneNumber')}
            placeholder="5551234"
            value={form.number}
            onChange={(event) => updateField('number', event.currentTarget.value)}
          />
          <TextInput
            label={t('setup.email')}
            placeholder="name@syphone.in"
            value={form.mail}
            onChange={(event) => updateField('mail', event.currentTarget.value)}
          />
        </Stack>
      </SettingsModulePaper>

      <Group mt="sm" grow>
        <Button onClick={saveAccount} disabled={!hasChanges}>
          {t('common.save')}
        </Button>
        <Button variant="light" onClick={resetForm} disabled={!hasChanges}>
          {t('settings.reset')}
        </Button>
      </Group>

      <Text size="xs" c="dimmed" mt="xs">
        {t('settings.accountInfoStored')}
      </Text>
    </Box>
  );
}

export default Account;
