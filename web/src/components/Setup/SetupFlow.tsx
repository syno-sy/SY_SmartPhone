import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Box,
  Button,
  Center,
  Group,
  PasswordInput,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
  UnstyledButton,
  useMantineColorScheme,
} from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import {
  applyPhoneUiConfigFromLua,
  getPhoneUiConfigSnapshot,
  usePhoneUiConfigStore,
  type PhoneUiConfig,
} from '../../stores/phoneUiConfig';
import { fetchNui } from '../../utils/fetchNui';
import PhoneIcon from './PhoneIcon';
import classes from './SetupFlow.module.css';

type SetupStep = 'language' | 'welcome' | 'login' | 'create' | 'passcode' | 'appearance';

type SetupResponse = {
  ok?: boolean;
  error?: string;
  config?: PhoneUiConfig;
};

type SetupFlowProps = {
  onCompleted: () => void;
};

type LanguageOption = { code: string; labelKey: string };

const LANGUAGES: LanguageOption[] = [
  { code: 'en', labelKey: 'setup.language.en' },
  { code: 'nl', labelKey: 'setup.language.nl' },
  { code: 'pl', labelKey: 'setup.language.pl' },
  { code: 'tr', labelKey: 'setup.language.tr' },
];

const DEFAULT_AVATAR = './img/app_details/default.png';
const DEFAULT_EMAIL_SUFFIX = '@sy.in';
const MAX_EMAIL_LOCAL_LENGTH = 44;

type MockConfigPatch = Omit<Partial<PhoneUiConfig>, 'phoneAccount'> & {
  phoneAccount?: Partial<PhoneUiConfig['phoneAccount']>;
};

function makeMockConfig(patch: MockConfigPatch): PhoneUiConfig {
  const base = getPhoneUiConfigSnapshot();
  return {
    ...base,
    ...patch,
    phoneAccount: {
      ...base.phoneAccount,
      ...(patch.phoneAccount ?? {}),
    },
  };
}

function normalizeEmailLocalPart(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const atIndex = trimmed.indexOf('@');
  const local = (atIndex === -1 ? trimmed : trimmed.slice(0, atIndex)).replace(/\s+/g, '');
  return local.slice(0, MAX_EMAIL_LOCAL_LENGTH);
}

function buildSyEmail(value: string) {
  const local = normalizeEmailLocalPart(value);
  return local.length > 0 ? `${local}${DEFAULT_EMAIL_SUFFIX}` : '';
}

function applySetupConfig(
  config: PhoneUiConfig,
  setColorScheme: (value: 'light' | 'dark') => void
) {
  applyPhoneUiConfigFromLua(config);
  setColorScheme(config.darkMode ? 'dark' : 'light');
}

const KEYPAD_ROWS: string[][] = [
  ['1', '2 ABC', '3 DEF'],
  ['4 GHI', '5 JKL', '6 MNO'],
  ['7 PQRS', '8 TUV', '9 WXYZ'],
  ['Skip', '0 +', '⌫'],
];

export default function SetupFlow({ onCompleted }: SetupFlowProps) {
  const { t } = useLocales();
  const { setColorScheme } = useMantineColorScheme();
  const { darkMode, setupEmail, phoneAccount, homePassword } = usePhoneUiConfigStore();

  const [step, setStep] = useState<SetupStep>('language');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [passcodeFromStep, setPasscodeFromStep] = useState<SetupStep>('login');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [createName, setCreateName] = useState(phoneAccount.name);
  const [createEmail, setCreateEmail] = useState(normalizeEmailLocalPart(phoneAccount.mail));
  const [createPassword, setCreatePassword] = useState('');
  const [createPasswordConfirm, setCreatePasswordConfirm] = useState('');

  const [theme, setTheme] = useState<'light' | 'dark'>(darkMode ? 'dark' : 'light');
  const [dynamicMode, setDynamicMode] = useState(false);
  const [setupPin, setSetupPin] = useState((homePassword || '').replace(/\D/g, '').slice(0, 4));

  const effectiveCreateAvatar = useMemo(
    () =>
      phoneAccount.avatar && phoneAccount.avatar.trim().length > 0
        ? phoneAccount.avatar.trim()
        : DEFAULT_AVATAR,
    [phoneAccount.avatar]
  );

  useEffect(() => {
    const preferredEmail = setupEmail || phoneAccount.mail || '';
    if (preferredEmail.length > 0) {
      setLoginEmail((c) => (c.length > 0 ? c : normalizeEmailLocalPart(preferredEmail)));
      setCreateEmail((c) => (c.length > 0 ? c : normalizeEmailLocalPart(preferredEmail)));
    }
  }, [phoneAccount.mail, setupEmail]);

  useEffect(() => {
    setTheme(darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    setSetupPin((homePassword || '').replace(/\D/g, '').slice(0, 4));
  }, [homePassword]);

  const resetError = () => setError('');

  const goBack = (target: SetupStep) => {
    resetError();
    setStep(target);
  };

  async function submitCreateAccount() {
    const name = createName.trim();
    const email = buildSyEmail(createEmail);
    const password = createPassword.trim();

    if (!name || !email || !password) {
      setError(t('setup.nameRequired'));
      return;
    }
    if (password !== createPasswordConfirm.trim()) {
      setError(t('setup.passwordsDoNotMatch'));
      return;
    }

    setBusy(true);
    setError('');
    const mockConfig = makeMockConfig({
      setupFinished: false,
      setupHasCredentials: true,
      setupEmail: email,
      phoneAccount: { name, avatar: effectiveCreateAvatar, mail: email },
    });

    try {
      const response = await fetchNui<SetupResponse>(
        'phoneUi:setupCreateAccount',
        { name, avatar: effectiveCreateAvatar, email, password },
        { ok: true, config: mockConfig }
      );
      if (response?.ok !== true || !response.config) {
        setError(response?.error || t('setup.failedCreateAccount'));
        return;
      }
      applySetupConfig(response.config, setColorScheme);
      setCreateEmail(normalizeEmailLocalPart(email));
      setLoginEmail(normalizeEmailLocalPart(email));
      setLoginPassword('');
      setPasscodeFromStep('create');
      setStep('passcode');
    } catch {
      setError(t('setup.failedCreateAccount'));
    } finally {
      setBusy(false);
    }
  }

  async function submitLogin() {
    const email = buildSyEmail(loginEmail);
    const password = loginPassword.trim();
    if (!email || !password) {
      setError(t('setup.emailPasswordRequired'));
      return;
    }

    setBusy(true);
    setError('');
    const mockConfig = makeMockConfig({
      setupFinished: false,
      setupHasCredentials: true,
      setupEmail: email,
      phoneAccount: { mail: email },
    });

    try {
      const response = await fetchNui<SetupResponse>(
        'phoneUi:setupLogin',
        { email, password },
        { ok: true, config: mockConfig }
      );
      if (response?.ok !== true || !response.config) {
        setError(response?.error || t('setup.invalidCredentials'));
        return;
      }
      applySetupConfig(response.config, setColorScheme);
      setLoginEmail(normalizeEmailLocalPart(email));
      setPasscodeFromStep('login');
      setStep('passcode');
    } catch {
      setError(t('setup.loginFailed'));
    } finally {
      setBusy(false);
    }
  }

  function handlePasscodeKey(key: string) {
    if (key === 'Skip') {
      setSetupPin('');
      setStep('appearance');
      return;
    }
    if (key === '⌫') {
      setSetupPin((p) => p.slice(0, -1));
      return;
    }
    const digit = key.split(' ')[0];
    if (/^\d$/.test(digit) && setupPin.length < 4) {
      setSetupPin((p) => p + digit);
    }
  }

  async function completeSetup() {
    setBusy(true);
    setError('');
    const isDark = theme === 'dark';
    const pin = setupPin.replace(/\D/g, '').slice(0, 4);
    const mockConfig = makeMockConfig({
      darkMode: isDark,
      homePassword: pin,
      phoneLang: selectedLanguage,
      setupFinished: true,
      setupHasCredentials: true,
      setupEmail:
        buildSyEmail(createEmail) ||
        buildSyEmail(loginEmail) ||
        buildSyEmail(setupEmail) ||
        buildSyEmail(phoneAccount.mail),
      phoneAccount: {
        avatar: effectiveCreateAvatar,
        name: createName.trim() || phoneAccount.name,
      },
    });

    try {
      const response = await fetchNui<SetupResponse>(
        'phoneUi:setupComplete',
        { darkMode: isDark, homePassword: pin, phoneLang: selectedLanguage },
        { ok: true, config: mockConfig }
      );
      if (response?.ok !== true || !response.config) {
        setError(response?.error || t('setup.failedCompleteSetup'));
        return;
      }
      applySetupConfig(response.config, setColorScheme);
      onCompleted();
    } catch {
      setError(t('setup.failedCompleteSetup'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={classes.root}>
      <div className={classes.panel}>
        {/* Language */}
        {step === 'language' && (
          <Stack gap={0} className={classes.section}>
            <Center mt="xl" mb="md">
              <Icon icon="solar:globe-bold" width={56} height={56} color="#0a84ff" />
            </Center>
            {LANGUAGES.map((lang) => (
              <UnstyledButton
                key={lang.code}
                className={classes.languageRow}
                onClick={() => {
                  setSelectedLanguage(lang.code);
                  setStep('welcome');
                }}
              >
                <Text size="md" fw={500}>
                  {t(lang.labelKey)}
                </Text>
                <Icon
                  icon={
                    selectedLanguage === lang.code
                      ? 'solar:check-read-bold'
                      : 'solar:arrow-right-linear'
                  }
                  width={20}
                  color={selectedLanguage === lang.code ? '#0a84ff' : '#888'}
                />
              </UnstyledButton>
            ))}
          </Stack>
        )}

        {/* Fruit ID Login */}
        {step === 'login' && (
          <Stack gap="md" className={classes.section}>
            <UnstyledButton className={classes.backRow} onClick={() => goBack('welcome')}>
              <Icon icon="solar:arrow-left-linear" width={18} height={18} color="#0a84ff" />
              <Text size="sm" c="#0a84ff" ml={4}>
                {t('setup.back')}
              </Text>
            </UnstyledButton>
            <Center>
              <PhoneIcon />
            </Center>
            <Title order={3} ta="center" fw={700}>
              {t('setup.fruitId')}
            </Title>
            <Text size="sm" c="dimmed" ta="center">
              {t('setup.fruitIdSubtitle')}
            </Text>
            <TextInput
              classNames={{ input: classes.iosField }}
              value={loginEmail}
              onChange={(e) => setLoginEmail(normalizeEmailLocalPart(e.currentTarget.value))}
              onBlur={(e) => setLoginEmail(normalizeEmailLocalPart(e.currentTarget.value))}
              placeholder="username"
              rightSection={
                <Text c="dimmed" size="sm">
                  @sy.in
                </Text>
              }
              rightSectionWidth={70}
            />
            <PasswordInput
              classNames={{ input: classes.iosField }}
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.currentTarget.value)}
              placeholder="••••••"
            />
            <Text
              className={classes.link}
              ta="center"
              onClick={() => {
                resetError();
                setStep('create');
              }}
            >
              {t('setup.noAccount')}
            </Text>
            <Text size="xs" c="dimmed" ta="center" style={{ maxWidth: 260 }}>
              {t('setup.fruitIdRequired')}
            </Text>
            <Button
              className={classes.btnPrimary}
              fullWidth
              onClick={() => void submitLogin()}
              loading={busy}
            >
              {t('setup.login')}
            </Button>
          </Stack>
        )}

        {/* Fruit ID Create */}
        {step === 'create' && (
          <Stack gap="md" className={classes.section}>
            <UnstyledButton className={classes.backRow} onClick={() => goBack('login')}>
              <Icon icon="solar:arrow-left-linear" width={18} height={18} color="#0a84ff" />
              <Text size="sm" c="#0a84ff" ml={4}>
                {t('setup.back')}
              </Text>
            </UnstyledButton>
            <Center>
              <PhoneIcon />
            </Center>
            <Title order={3} ta="center" fw={700}>
              {t('setup.fruitId')}
            </Title>
            <Text size="sm" c="dimmed" ta="center">
              {t('setup.fruitIdSubtitle')}
            </Text>
            <TextInput
              classNames={{ input: classes.iosField }}
              value={createEmail}
              onChange={(e) => setCreateEmail(normalizeEmailLocalPart(e.currentTarget.value))}
              onBlur={(e) => setCreateEmail(normalizeEmailLocalPart(e.currentTarget.value))}
              placeholder="username"
              rightSection={
                <Text c="dimmed" size="sm">
                  @sy.in
                </Text>
              }
              rightSectionWidth={70}
            />
            <PasswordInput
              classNames={{ input: classes.iosField }}
              value={createPassword}
              onChange={(e) => setCreatePassword(e.currentTarget.value)}
              placeholder="••••••"
            />
            <PasswordInput
              classNames={{ input: classes.iosField }}
              value={createPasswordConfirm}
              onChange={(e) => setCreatePasswordConfirm(e.currentTarget.value)}
              placeholder="••••••"
            />
            <TextInput
              classNames={{ input: classes.iosField }}
              value={createName}
              onChange={(e) => setCreateName(e.currentTarget.value)}
              placeholder={t('setup.name')}
            />
            <Text
              className={classes.link}
              ta="center"
              onClick={() => {
                resetError();
                setStep('login');
              }}
            >
              {t('setup.haveAccount')}
            </Text>
            <Button
              className={classes.btnPrimary}
              fullWidth
              onClick={() => void submitCreateAccount()}
              loading={busy}
            >
              {t('setup.createFruitId')}
            </Button>
          </Stack>
        )}

        {/* Create Passcode */}
        {step === 'passcode' && (
          <Stack gap="md" className={classes.section}>
            <UnstyledButton className={classes.backRow} onClick={() => goBack(passcodeFromStep)}>
              <Icon icon="solar:arrow-left-linear" width={18} height={18} color="#0a84ff" />
              <Text size="sm" c="#0a84ff" ml={4}>
                {t('setup.back')}
              </Text>
            </UnstyledButton>
            <Center>
              <Icon icon="solar:lock-keyhole-bold" width={56} height={56} color="#0a84ff" />
            </Center>
            <Title order={3} ta="center" fw={700}>
              {t('setup.createPasscode')}
            </Title>
            <Text size="sm" c="dimmed" ta="center">
              {t('setup.passcodeSubtitle')}
            </Text>
            <Group justify="center" gap={12} mt="md">
              {[0, 1, 2, 3].map((i) => (
                <Box
                  key={i}
                  className={classes.passcodeDot}
                  style={{
                    background: i < setupPin.length ? 'rgba(255,255,255,0.9)' : 'transparent',
                  }}
                />
              ))}
            </Group>
            <div className={classes.keypad}>
              {KEYPAD_ROWS.map((row, ri) => (
                <Group key={ri} justify="center" gap={8}>
                  {row.map((cell) => (
                    <UnstyledButton
                      key={cell}
                      className={cell === 'Skip' ? classes.keypadBtnSkip : classes.keypadBtn}
                      onClick={() => handlePasscodeKey(cell)}
                    >
                      <Text size="sm" fw={600}>
                        {cell}
                      </Text>
                    </UnstyledButton>
                  ))}
                </Group>
              ))}
            </div>
            {setupPin.length === 4 && (
              <Button
                className={classes.btnPrimary}
                fullWidth
                onClick={() => setStep('appearance')}
              >
                {t('setup.continue')}
              </Button>
            )}
          </Stack>
        )}

        {/* Appearance */}
        {step === 'appearance' && (
          <Stack gap="md" className={classes.section}>
            <UnstyledButton className={classes.backRow} onClick={() => goBack('passcode')}>
              <Icon icon="solar:arrow-left-linear" width={18} height={18} color="#0a84ff" />
              <Text size="sm" c="#0a84ff" ml={4}>
                {t('setup.back')}
              </Text>
            </UnstyledButton>
            <Title order={3} ta="center" fw={700}>
              {t('setup.appearance')}
            </Title>
            <Text size="sm" c="dimmed" ta="center">
              {t('setup.appearanceSubtitle')}
            </Text>
            <Group justify="center" gap="md">
              <UnstyledButton
                className={`${classes.themeCard} ${theme === 'light' ? classes.themeCardActive : ''}`}
                onClick={() => setTheme('light')}
              >
                <Box className={classes.themePreview} style={{ background: '#f5f5f5' }}>
                  <Text size="xs" c="dark">
                    4:20
                  </Text>
                  <Group gap={4} mt={8}>
                    <Box w={24} h={12} style={{ background: '#e0e0e0', borderRadius: 6 }} />
                    <Box w={24} h={12} style={{ background: '#bbdefb', borderRadius: 6 }} />
                  </Group>
                </Box>
                <Box className={classes.radioOuter}>
                  {theme === 'light' && <Box className={classes.radioInner} />}
                </Box>
              </UnstyledButton>
              <UnstyledButton
                className={`${classes.themeCard} ${theme === 'dark' ? classes.themeCardActive : ''}`}
                onClick={() => setTheme('dark')}
              >
                <Box className={classes.themePreview} style={{ background: '#1a1a1a' }}>
                  <Text size="xs" c="gray.3">
                    4:20
                  </Text>
                  <Group gap={4} mt={8}>
                    <Box w={24} h={12} style={{ background: '#333', borderRadius: 6 }} />
                    <Box w={24} h={12} style={{ background: '#1e3a5f', borderRadius: 6 }} />
                  </Group>
                </Box>
                <Box className={classes.radioOuter}>
                  {theme === 'dark' && <Box className={classes.radioInner} />}
                </Box>
              </UnstyledButton>
            </Group>
            <Group justify="space-between" align="center">
              <Text size="sm">{t('setup.dynamic')}</Text>
              <Switch
                checked={dynamicMode}
                onChange={(e) => setDynamicMode(e.currentTarget.checked)}
              />
            </Group>
            <Button
              className={classes.btnPrimary}
              fullWidth
              onClick={() => void completeSetup()}
              loading={busy}
            >
              {t('setup.continue')}
            </Button>
          </Stack>
        )}
        {/* Welcome */}
        {step === 'welcome' && (
          <Stack gap={0} align="center" justify="center" className={classes.welcomeSection}>
            <Title order={3} className={classes.welcomeTitle}>
              {t('setup.welcome')}
            </Title>
            <Text
              className={classes.clickToOpen}
              onClick={() => {
                resetError();
                setStep('login');
              }}
            >
              {t('setup.clickToOpen')}
            </Text>
          </Stack>
        )}
        {error && (
          <Text size="xs" c="red" ta="center" mt="sm">
            {error}
          </Text>
        )}
      </div>
    </div>
  );
}
