import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Loader, UnstyledButton, useMantineColorScheme } from '@mantine/core';
import { useLocales } from '../../providers/LocaleProvider';
import { settings as phoneSettings } from '../../publicConfig';
import {
  applyPhoneUiConfigFromLua,
  getPhoneUiConfigSnapshot,
  usePhoneUiConfigStore,
  type PhoneUiConfig,
} from '../../stores/phoneUiConfig';
import { fetchNui } from '../../utils/fetchNui';
import { BackButton } from '../PillButton/PillButton';
import classes from './SetupFlow.module.css';

type SetupStep = 'hello' | 'language' | 'appearance' | 'passcode' | 'fruit' | 'final';
type FruitMode = 'login' | 'create' | 'reset';

type SetupResponse = {
  ok?: boolean;
  error?: string;
  config?: PhoneUiConfig;
};

type SetupFlowProps = {
  onCompleted: () => void;
};

/** Config.Domain, the part after the name in every Fruit ID email. */
const emailDomain = () => '@' + phoneSettings.domain.replace(/^@/, '');
/** The server keeps 50 characters of an email. */
const maxEmailLocalLength = () => 50 - emailDomain().length;
const PIN_LENGTH = 4;

/** Steps that show the progress bars, in order (hello and final have none). */
const PROGRESS_STEPS: SetupStep[] = ['language', 'appearance', 'passcode', 'fruit'];

/** Greeting + native name per locale code, used on the language cards. */
const LANGUAGE_META: Record<string, { hello: string; name: string }> = {
  en: { hello: 'Hello', name: 'English' },
  nl: { hello: 'Hallo', name: 'Nederlands' },
  pl: { hello: 'Cześć', name: 'Polski' },
  tr: { hello: 'Merhaba', name: 'Türkçe' },
  fr: { hello: 'Bonjour', name: 'Français' },
  de: { hello: 'Hallo', name: 'Deutsch' },
  es: { hello: 'Hola', name: 'Español' },
  it: { hello: 'Ciao', name: 'Italiano' },
  pt: { hello: 'Olá', name: 'Português' },
  sv: { hello: 'Hej', name: 'Svenska' },
  hu: { hello: 'Szia', name: 'Magyar' },
  bs: { hello: 'Zdravo', name: 'Bosanski' },
};

const KEYS: { value: string; letters?: string }[] = [
  { value: '1' },
  { value: '2', letters: 'ABC' },
  { value: '3', letters: 'DEF' },
  { value: '4', letters: 'GHI' },
  { value: '5', letters: 'JKL' },
  { value: '6', letters: 'MNO' },
  { value: '7', letters: 'PQRS' },
  { value: '8', letters: 'TUV' },
  { value: '9', letters: 'WXYZ' },
];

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
  return local.slice(0, maxEmailLocalLength());
}

function buildSyEmail(value: string) {
  const local = normalizeEmailLocalPart(value);
  return local.length > 0 ? local + emailDomain() : '';
}

/** Tap or swipe up (>= 40px) on a full-screen step. */
function useSwipeUp(onSwipe: () => void) {
  const startY = useRef<number | null>(null);
  return {
    onPointerDown: (e: PointerEvent) => {
      startY.current = e.clientY;
    },
    onPointerUp: (e: PointerEvent) => {
      const from = startY.current;
      startY.current = null;
      if (from === null) return;
      const dy = e.clientY - from;
      if (dy <= -40 || Math.abs(dy) < 6) onSwipe();
    },
    onPointerCancel: () => {
      startY.current = null;
    },
  };
}

export default function SetupFlow({ onCompleted }: SetupFlowProps) {
  const { t, languages, setPreviewLanguage } = useLocales();
  const { setColorScheme } = useMantineColorScheme();
  const { darkMode, setupEmail, phoneAccount, phoneLang, wallpaperSrc } = usePhoneUiConfigStore();

  const [step, setStep] = useState<SetupStep>('hello');
  const [fruitMode, setFruitMode] = useState<FruitMode>('login');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState(phoneLang);

  const [theme, setTheme] = useState<'light' | 'dark'>(darkMode ? 'dark' : 'light');
  const [dynamicAppearance, setDynamicAppearance] = useState(false);
  const [setupPin, setSetupPin] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [answer, setAnswer] = useState('');
  const [name, setName] = useState(phoneAccount.name);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordAgain, setShowPasswordAgain] = useState(false);

  const effectiveAvatar = phoneAccount.avatar?.trim() || phoneSettings.defaultProfilePhoto;

  useEffect(() => () => setPreviewLanguage(null), [setPreviewLanguage]);

  useEffect(() => {
    const preferredEmail = setupEmail || phoneAccount.mail || '';
    if (preferredEmail.length > 0) {
      setEmail((c) => (c.length > 0 ? c : normalizeEmailLocalPart(preferredEmail)));
    }
  }, [phoneAccount.mail, setupEmail]);

  // Auto-advance once the passcode is complete.
  useEffect(() => {
    if (step !== 'passcode' || setupPin.length < PIN_LENGTH) return;
    const id = window.setTimeout(() => setStep('fruit'), 280);
    return () => window.clearTimeout(id);
  }, [setupPin, step]);

  const go = (target: SetupStep) => {
    setError('');
    setStep(target);
  };

  const back = () => {
    if (busy) return;
    const order: SetupStep[] = ['hello', ...PROGRESS_STEPS];
    const index = order.indexOf(step);
    if (step === 'fruit' && fruitMode === 'create') {
      setError('');
      setFruitMode('login');
      return;
    }
    if (index <= 0) return;
    const target = order[index - 1];
    // Re-enter the code when coming back; a full code would auto-advance straight away.
    if (target === 'passcode') setSetupPin('');
    go(target);
  };

  async function submitSetup(
    action: string,
    payload: Record<string, string | boolean>,
    mockConfig: PhoneUiConfig,
    errorMessage: string,
    onSuccess: () => void
  ) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetchNui<SetupResponse>(action, payload, {
        ok: true,
        config: mockConfig,
      });
      if (response?.ok !== true || !response.config) {
        setError(response?.error || errorMessage);
        return;
      }
      applyPhoneUiConfigFromLua(response.config);
      setColorScheme(response.config.darkMode ? 'dark' : 'light');
      onSuccess();
    } catch {
      setError(errorMessage);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function submitCreateAccount() {
    const trimmedName = name.trim();
    const mail = buildSyEmail(email);
    const pass = password.trim();
    if (!trimmedName || !mail || !pass) {
      setError(t('setup.nameRequired'));
      return;
    }
    if (pass !== passwordAgain.trim()) {
      setError(t('setup.passwordsDoNotMatch'));
      return;
    }
    if (!answer.trim()) {
      setError(t('setup.answerRequired'));
      return;
    }
    return submitSetup(
      'phoneUi:setupCreateAccount',
      {
        name: trimmedName,
        avatar: effectiveAvatar,
        email: mail,
        password: pass,
        securityAnswer: answer.trim(),
      },
      makeMockConfig({
        setupFinished: false,
        setupHasCredentials: true,
        setupEmail: mail,
        phoneAccount: { name: trimmedName, avatar: effectiveAvatar, mail },
      }),
      t('setup.failedCreateAccount'),
      () => go('final')
    );
  }

  function submitLogin() {
    const mail = buildSyEmail(email);
    const pass = password.trim();
    if (!mail || !pass) {
      setError(t('setup.emailPasswordRequired'));
      return;
    }
    return submitSetup(
      'phoneUi:setupLogin',
      { email: mail, password: pass },
      makeMockConfig({
        setupFinished: false,
        setupHasCredentials: true,
        setupEmail: mail,
        phoneAccount: { mail },
      }),
      t('setup.loginFailed'),
      () => go('final')
    );
  }

  // A forgotten password: the security answer sets a new one, then setup goes on as after login.
  function submitReset() {
    const mail = buildSyEmail(email);
    const pass = password.trim();
    if (!mail || !pass || !answer.trim()) {
      setError(t('setup.resetRequired'));
      return;
    }
    if (pass !== passwordAgain.trim()) {
      setError(t('setup.passwordsDoNotMatch'));
      return;
    }
    return submitSetup(
      'phoneUi:setupResetPassword',
      { email: mail, password: pass, securityAnswer: answer.trim() },
      makeMockConfig({
        setupFinished: false,
        setupHasCredentials: true,
        setupEmail: mail,
        phoneAccount: { mail },
      }),
      t('setup.resetFailed'),
      () => go('final')
    );
  }

  function completeSetup() {
    const isDark = theme === 'dark';
    const pin = setupPin.replace(/\D/g, '').slice(0, PIN_LENGTH);
    const mockConfig = makeMockConfig({
      darkMode: isDark,
      homePassword: pin,
      phoneLang: selectedLanguage,
      setupFinished: true,
      setupHasCredentials: true,
      setupEmail:
        buildSyEmail(email) || buildSyEmail(setupEmail) || buildSyEmail(phoneAccount.mail),
      phoneAccount: {
        avatar: effectiveAvatar,
        name: name.trim() || phoneAccount.name,
      },
    });
    return submitSetup(
      'phoneUi:setupComplete',
      {
        darkMode: isDark,
        dynamicAppearance,
        homePassword: pin,
        phoneLang: selectedLanguage,
      },
      mockConfig,
      t('setup.failedCompleteSetup'),
      onCompleted
    );
  }

  function pressKey(value: string) {
    if (value === 'del') {
      setSetupPin((p) => p.slice(0, -1));
      return;
    }
    if (value === 'skip') {
      setSetupPin('');
      go('fruit');
      return;
    }
    setSetupPin((p) => (p.length < PIN_LENGTH ? p + value : p));
  }

  const helloSwipe = useSwipeUp(() => go('language'));
  const finalSwipe = useSwipeUp(() => {
    if (!busy) void completeSetup();
  });

  const progressIndex = PROGRESS_STEPS.indexOf(step);

  const topBar = (
    <div className={classes.top}>
      <BackButton disabled={busy} onClick={back} />
      <div className={classes.progress} aria-hidden>
        {PROGRESS_STEPS.map((s, i) => (
          <i key={s} data-on={i <= progressIndex || undefined} />
        ))}
      </div>
      <span className={classes.backGhost} aria-hidden />
    </div>
  );

  const head = (icon: ReactNode, title: string, desc?: string) => (
    <div className={classes.head}>
      {icon}
      <h2 className={classes.title}>{title}</h2>
      {desc && <p className={classes.desc}>{desc}</p>}
    </div>
  );

  const errorLine = error ? (
    <p className={classes.error} role="alert">
      {error}
    </p>
  ) : null;

  const renderPreview = (mode: 'light' | 'dark') => (
    <span
      className={classes.preview}
      data-mode={mode}
      style={{ backgroundImage: `url(${wallpaperSrc})` }}
    >
      <span className={classes.previewIsland} />
      <span className={classes.previewTime}>4:20</span>
      <span className={classes.previewDock}>
        <i />
        <i />
        <i />
        <i />
      </span>
    </span>
  );

  let content: ReactNode;

  switch (step) {
    case 'hello':
      content = (
        <div className={`${classes.step} ${classes.swipeStep}`} {...helloSwipe}>
          <span className={classes.helloWord}>hello</span>
          <div className={classes.swipe}>
            <span className={classes.swipeArrow}>
              <Icon icon="solar:alt-arrow-up-linear" />
            </span>
            <p>{t('setup.swipeToSetup')}</p>
          </div>
        </div>
      );
      break;

    case 'language':
      content = (
        <div className={`${classes.step} ${classes.padded}`}>
          {topBar}
          {head(
            <span className={classes.headIcon}>
              <Icon icon="solar:global-linear" />
            </span>,
            t('setup.chooseLanguage')
          )}
          <div className={classes.langs}>
            {languages.map((code) => {
              const meta = LANGUAGE_META[code];
              const labelKey = `setup.language.${code}`;
              const translated = t(labelKey);
              return (
                <UnstyledButton
                  key={code}
                  className={classes.lang}
                  data-on={selectedLanguage === code || undefined}
                  onClick={() => {
                    setSelectedLanguage(code);
                    setPreviewLanguage(code);
                  }}
                >
                  <b>{meta?.hello ?? code.toUpperCase()}</b>
                  <span>{meta?.name ?? (translated === labelKey ? code : translated)}</span>
                </UnstyledButton>
              );
            })}
          </div>
          <UnstyledButton className={classes.primary} onClick={() => go('appearance')}>
            {t('setup.continue')}
          </UnstyledButton>
        </div>
      );
      break;

    case 'appearance':
      content = (
        <div className={`${classes.step} ${classes.padded}`}>
          {topBar}
          {head(
            <span className={classes.headIcon}>
              <Icon icon="solar:pallete-2-linear" />
            </span>,
            t('setup.appearance'),
            t('setup.appearanceSubtitle')
          )}
          <div className={classes.themes}>
            {(['light', 'dark'] as const).map((mode) => (
              <UnstyledButton
                key={mode}
                className={classes.theme}
                data-on={theme === mode || undefined}
                onClick={() => setTheme(mode)}
              >
                {renderPreview(mode)}
                <span className={classes.themeName}>
                  <Icon icon={mode === 'light' ? 'solar:sun-2-linear' : 'solar:moon-linear'} />
                  {t(mode === 'light' ? 'setup.light' : 'setup.dark')}
                </span>
                <span className={classes.radio}>
                  {theme === mode && <Icon icon="mingcute:check-fill" />}
                </span>
              </UnstyledButton>
            ))}
          </div>
          <UnstyledButton
            className={`${classes.card} ${classes.toggleRow}`}
            onClick={() => setDynamicAppearance((v) => !v)}
            role="switch"
            aria-checked={dynamicAppearance}
          >
            <span className={classes.toggleText}>
              <b>{t('setup.dynamic')}</b>
              <small>{t('setup.dynamicDesc')}</small>
            </span>
            <span className={classes.switch} data-on={dynamicAppearance || undefined}>
              <i />
            </span>
          </UnstyledButton>
          <UnstyledButton className={classes.primary} onClick={() => go('passcode')}>
            {t('setup.continue')}
          </UnstyledButton>
        </div>
      );
      break;

    case 'passcode':
      content = (
        <div className={`${classes.step} ${classes.padded} ${classes.passcodeStep}`}>
          {topBar}
          {head(
            <span className={classes.headIcon}>
              <Icon icon="solar:lock-keyhole-minimalistic-linear" />
            </span>,
            t('setup.createPasscode'),
            t('setup.passcodeSubtitle')
          )}
          <div className={classes.dots} aria-label={`${setupPin.length}/${PIN_LENGTH}`}>
            {Array.from({ length: PIN_LENGTH }, (_, i) => (
              <i key={i} data-on={i < setupPin.length || undefined} />
            ))}
          </div>
          <div className={classes.keypad}>
            {KEYS.map((key) => (
              <UnstyledButton
                key={key.value}
                className={classes.key}
                onClick={() => pressKey(key.value)}
              >
                <span className={classes.keyNum}>{key.value}</span>
                {key.letters && <span className={classes.keyLetters}>{key.letters}</span>}
              </UnstyledButton>
            ))}
            <UnstyledButton
              className={`${classes.key} ${classes.keyText}`}
              onClick={() => pressKey('skip')}
            >
              <span className={classes.keySkip}>{t('setup.skip')}</span>
            </UnstyledButton>
            <UnstyledButton className={classes.key} onClick={() => pressKey('0')}>
              <span className={classes.keyNum}>0</span>
            </UnstyledButton>
            <UnstyledButton
              className={`${classes.key} ${classes.keyText}`}
              aria-label="Delete"
              onClick={() => pressKey('del')}
            >
              <Icon icon="solar:backspace-linear" className={classes.keyIcon} />
            </UnstyledButton>
          </div>
        </div>
      );
      break;

    case 'fruit': {
      const creating = fruitMode === 'create';
      const resetting = fruitMode === 'reset';
      // Creating and resetting both set a password and answer the security question.
      const newPassword = creating || resetting;
      content = (
        <form
          className={`${classes.step} ${classes.padded} ${classes.fruitStep}`}
          onSubmit={(event) => {
            event.preventDefault();
            void (creating ? submitCreateAccount() : resetting ? submitReset() : submitLogin());
          }}
        >
          {topBar}
          {head(
            <span className={classes.fruit}>
              <Icon icon="fluent-emoji-high-contrast:grapes" />
            </span>,
            t(
              creating
                ? 'setup.createFruitIdTitle'
                : resetting
                  ? 'setup.resetTitle'
                  : 'setup.fruitId'
            ),
            t('setup.fruitIdSubtitle')
          )}
          <div className={`${classes.card} ${classes.fields}`}>
            {creating && (
              <label className={classes.field}>
                <input
                  value={name}
                  autoComplete="name"
                  placeholder={t('setup.yourName')}
                  onChange={(e) => setName(e.currentTarget.value)}
                />
              </label>
            )}
            <label className={classes.field}>
              <input
                value={email}
                autoComplete="username"
                placeholder={t('setup.yourEmail')}
                onChange={(e) => setEmail(normalizeEmailLocalPart(e.currentTarget.value))}
              />
              <span className={classes.domain}>{emailDomain()}</span>
            </label>
            <label className={classes.field}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                autoComplete={newPassword ? 'new-password' : 'current-password'}
                placeholder={t(resetting ? 'setup.newPassword' : 'setup.yourPassword')}
                onChange={(e) => setPassword(e.currentTarget.value)}
              />
              <UnstyledButton
                className={classes.eye}
                aria-label="Toggle password visibility"
                onClick={() => setShowPassword((v) => !v)}
              >
                <Icon icon={showPassword ? 'solar:eye-closed-linear' : 'solar:eye-linear'} />
              </UnstyledButton>
            </label>
            {newPassword && (
              <label className={classes.field}>
                <input
                  type={showPasswordAgain ? 'text' : 'password'}
                  value={passwordAgain}
                  autoComplete="new-password"
                  placeholder={t('setup.yourPasswordAgain')}
                  onChange={(e) => setPasswordAgain(e.currentTarget.value)}
                />
                <UnstyledButton
                  className={classes.eye}
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPasswordAgain((v) => !v)}
                >
                  <Icon icon={showPasswordAgain ? 'solar:eye-closed-linear' : 'solar:eye-linear'} />
                </UnstyledButton>
              </label>
            )}
            {newPassword && (
              <label className={classes.field}>
                <input
                  value={answer}
                  maxLength={50}
                  autoComplete="off"
                  aria-label={phoneSettings.securityQuestion}
                  placeholder={phoneSettings.securityQuestion}
                  onChange={(e) => setAnswer(e.currentTarget.value)}
                />
              </label>
            )}
          </div>
          <div className={classes.links}>
            <UnstyledButton
              type="button"
              disabled={busy}
              onClick={() => {
                setError('');
                setFruitMode(creating || resetting ? 'login' : 'create');
              }}
            >
              {t(creating || resetting ? 'setup.haveAccount' : 'setup.noAccount')}
            </UnstyledButton>
            {fruitMode === 'login' && (
              <UnstyledButton
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setFruitMode('reset');
                }}
              >
                {t('setup.forgotPassword')}
              </UnstyledButton>
            )}
          </div>
          <p className={classes.info}>{t('setup.fruitIdRequired')}</p>
          {errorLine}
          <UnstyledButton type="submit" className={classes.primary} disabled={busy}>
            {busy ? (
              <Loader size="sm" color="dark" />
            ) : (
              t(
                creating ? 'setup.createFruitId' : resetting ? 'setup.resetPassword' : 'setup.login'
              )
            )}
          </UnstyledButton>
        </form>
      );
      break;
    }

    case 'final':
      content = (
        <div className={`${classes.step} ${classes.swipeStep}`} {...finalSwipe}>
          <span className={classes.finalCheck}>
            <Icon icon="mingcute:check-fill" />
          </span>
          <h1 className={classes.finalTitle}>{t('setup.welcome')}</h1>
          {errorLine}
          <div className={classes.swipe}>
            {busy ? (
              <Loader size="sm" color="gray" />
            ) : (
              <span className={classes.swipeArrow}>
                <Icon icon="solar:alt-arrow-up-linear" />
              </span>
            )}
            <p>{t('setup.swipeToOpen')}</p>
          </div>
        </div>
      );
      break;
  }

  return (
    <div className={classes.root}>
      <div className={classes.aura} aria-hidden>
        <i />
        <i />
      </div>
      <div key={step} className={classes.stepWrap}>
        {content}
      </div>
    </div>
  );
}
