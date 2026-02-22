import { useEffect, useMemo, useState } from 'react';
import {
  Avatar,
  Button,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
  useMantineColorScheme,
} from '@mantine/core';
import {
  applyPhoneUiConfigFromLua,
  getPhoneUiConfigSnapshot,
  usePhoneUiConfigStore,
  type PhoneUiConfig,
} from '../../stores/phoneUiConfig';
import { useLocales } from '../../providers/LocaleProvider';
import { fetchNui } from '../../utils/fetchNui';
import PhoneIcon from './PhoneIcon';
import classes from './SetupFlow.module.css';

type SetupStep = 'welcome' | 'login' | 'create' | 'theme';

type SetupResponse = {
  ok?: boolean;
  error?: string;
  config?: PhoneUiConfig;
};

type SetupFlowProps = {
  onCompleted: () => void;
};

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

export default function SetupFlow({ onCompleted }: SetupFlowProps) {
  const { t } = useLocales();
  const { setColorScheme } = useMantineColorScheme();
  const { darkMode, setupEmail, phoneAccount, homePassword } = usePhoneUiConfigStore();

  const [step, setStep] = useState<SetupStep>('welcome');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [createName, setCreateName] = useState(phoneAccount.name);
  const [createAvatar, setCreateAvatar] = useState(phoneAccount.avatar || DEFAULT_AVATAR);
  const [createEmail, setCreateEmail] = useState(normalizeEmailLocalPart(phoneAccount.mail));
  const [createPassword, setCreatePassword] = useState('');

  const [theme, setTheme] = useState<'light' | 'dark'>(darkMode ? 'dark' : 'light');
  const [setupPin, setSetupPin] = useState(homePassword);

  const effectiveCreateAvatar = useMemo(
    () => (createAvatar.trim().length > 0 ? createAvatar.trim() : DEFAULT_AVATAR),
    [createAvatar]
  );

  useEffect(() => {
    const preferredEmail = setupEmail || phoneAccount.mail || '';
    if (preferredEmail.length > 0) {
      setLoginEmail((current) =>
        current.length > 0 ? current : normalizeEmailLocalPart(preferredEmail)
      );
      setCreateEmail((current) =>
        current.length > 0 ? current : normalizeEmailLocalPart(preferredEmail)
      );
    }
  }, [phoneAccount.mail, setupEmail]);

  useEffect(() => {
    setTheme(darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    setSetupPin((homePassword || '').replace(/\D/g, '').slice(0, 4));
  }, [homePassword]);

  const resetError = () => setError('');

  async function submitCreateAccount() {
    const name = createName.trim();
    const avatar = effectiveCreateAvatar;
    const email = buildSyEmail(createEmail);
    const password = createPassword.trim();

    if (!name || !email || !password) {
      setError(t('setup.nameRequired'));
      return;
    }

    setBusy(true);
    setError('');

    const mockConfig = makeMockConfig({
      setupFinished: false,
      setupHasCredentials: true,
      setupEmail: email,
      phoneAccount: {
        name,
        avatar,
        mail: email,
      },
    });

    try {
      const response = await fetchNui<SetupResponse>(
        'phoneUi:setupCreateAccount',
        { name, avatar, email, password },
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
      setStep('theme');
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
      phoneAccount: {
        mail: email,
      },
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
      setStep('theme');
    } catch {
      setError(t('setup.loginFailed'));
    } finally {
      setBusy(false);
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
        { darkMode: isDark, homePassword: pin },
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
      <Paper className={classes.panel}>
        <Stack gap={12} className={classes.section}>
          {step === 'welcome' && (
            <>
              <Title order={3} className={classes.title}>
                {t('setup.welcome')}
              </Title>
              <Text c="dimmed" className={classes.subtitle}>
                {t('setup.welcomeSubtitle')}
              </Text>
              <Button
                className={classes.btnPrimary}
                fullWidth
                mt="md"
                onClick={() => {
                  resetError();
                  setStep('login');
                }}
              >
                {t('setup.setup')}
              </Button>
            </>
          )}

          {step === 'login' && (
            <>
              <PhoneIcon></PhoneIcon>
              <Title order={4} className={classes.title}>
                {t('setup.login')}
              </Title>
              <TextInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.email')}
                value={loginEmail}
                onChange={(event) =>
                  setLoginEmail(normalizeEmailLocalPart(event.currentTarget.value))
                }
                onBlur={(event) =>
                  setLoginEmail(normalizeEmailLocalPart(event.currentTarget.value))
                }
                autoComplete="off"
                placeholder="username"
                rightSection={<Text c="dimmed">@sy.in</Text>}
                rightSectionWidth={60}
              />
              <PasswordInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.password')}
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.currentTarget.value)}
                autoComplete="off"
              />
              <Text
                className={classes.link}
                onClick={() => {
                  resetError();
                  setStep('create');
                }}
              >
                {t('setup.noAccount')}
              </Text>
              <Group grow>
                <Button
                  className={classes.btnSecondary}
                  onClick={() => {
                    resetError();
                    setStep('welcome');
                  }}
                  disabled={busy}
                >
                  {t('setup.back')}
                </Button>
                <Button
                  className={classes.btnPrimary}
                  onClick={() => void submitLogin()}
                  loading={busy}
                >
                  {t('setup.login')}
                </Button>
              </Group>
            </>
          )}

          {step === 'create' && (
            <>
              <Title order={4} className={classes.title}>
                {t('setup.createAccount')}
              </Title>
              <Group justify="center">
                <Avatar src={effectiveCreateAvatar} size={56} radius="xl" />
              </Group>
              <TextInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.name')}
                value={createName}
                onChange={(event) => setCreateName(event.currentTarget.value)}
                autoComplete="off"
              />

              <TextInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.avatarUrl')}
                value={createAvatar}
                onChange={(event) => setCreateAvatar(event.currentTarget.value)}
                autoComplete="off"
              />
              <TextInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.email')}
                value={createEmail}
                onChange={(event) =>
                  setCreateEmail(normalizeEmailLocalPart(event.currentTarget.value))
                }
                onBlur={(event) =>
                  setCreateEmail(normalizeEmailLocalPart(event.currentTarget.value))
                }
                autoComplete="off"
                placeholder="username"
                rightSection={<Text c="dimmed">@sy.in</Text>}
                rightSectionWidth={60}
              />
              <PasswordInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.password')}
                value={createPassword}
                onChange={(event) => setCreatePassword(event.currentTarget.value)}
                autoComplete="off"
              />
              <Group grow>
                <Button
                  className={classes.btnSecondary}
                  variant="default"
                  onClick={() => {
                    resetError();
                    setStep('login');
                  }}
                  disabled={busy}
                >
                  {t('setup.back')}
                </Button>
                <Button
                  className={classes.btnPrimary}
                  onClick={() => void submitCreateAccount()}
                  loading={busy}
                >
                  {t('setup.create')}
                </Button>
              </Group>
            </>
          )}

          {step === 'theme' && (
            <>
              <Title order={4} className={classes.title}>
                {t('setup.chooseTheme')}
              </Title>

              <div className={classes.segmentWrap}>
                <div className={classes.segment}>
                  <button
                    type="button"
                    className={`${classes.segmentBtn} ${theme === 'light' ? classes.segmentBtnActive : ''}`}
                    onClick={() => setTheme('light')}
                  >
                    {t('settings.light')}
                  </button>
                  <button
                    type="button"
                    className={`${classes.segmentBtn} ${theme === 'dark' ? classes.segmentBtnActive : ''}`}
                    onClick={() => setTheme('dark')}
                  >
                    {t('settings.dark')}
                  </button>
                </div>
              </div>

              <PasswordInput
                classNames={{
                  label: classes.iosInputLabel,
                  input: classes.iosField,
                }}
                label={t('setup.phonePin')}
                description={t('setup.phonePinDescription')}
                value={setupPin}
                onChange={(event) =>
                  setSetupPin(event.currentTarget.value.replace(/\D/g, '').slice(0, 4))
                }
                autoComplete="off"
                inputMode="numeric"
                maxLength={4}
                pattern="[0-9]*"
              />

              <Button
                className={classes.bigContinue}
                onClick={() => void completeSetup()}
                loading={busy}
              >
                {t('setup.continue')}
              </Button>
            </>
          )}
        </Stack>
        <Text size="xs" ta="center" c="red">
          {error}
        </Text>
      </Paper>
    </div>
  );
}
