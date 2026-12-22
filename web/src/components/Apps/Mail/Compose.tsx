import { lazy, Suspense, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  ActionIcon,
  Button,
  Group,
  Stack,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { usePhoneDrawer } from '../../../providers/PhoneDrawerProvider';
import { settings } from '../../../publicConfig';
import { notifyAction } from '../../../utils/notify';
import { ContactPicker } from '../../ContactPicker/ContactPicker';
import { GalleryPicker } from '../../GalleryPicker/GalleryPicker';
import { MediaPreview } from '../../MediaGrid/MediaGrid';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import { BackButton, PillButton } from '../../PillButton/PillButton';
import { mail, sendMail, type Draft } from './mail';
import classes from './Mail.module.css';

const Camera = lazy(() => import('../Camera/Camera'));

export default function Compose({
  email,
  initial,
  back,
  sent,
}: {
  email: string;
  initial: Draft;
  back: () => void;
  sent: () => void;
}) {
  const { t } = useLocales();
  const { openDrawer, closeDrawer } = usePhoneDrawer();
  const [to, setTo] = useState(initial.recipients);
  const [address, setAddress] = useState('');
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [files, setFiles] = useState(initial.files);
  const [camera, setCamera] = useState(false);
  const [gallery, setGallery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fixed = !!initial.reply;
  function recipients(text: string) {
    const values = [
      ...new Set([
        ...to,
        ...text
          .toLowerCase()
          .split(/[,;\s]+/)
          .filter(Boolean),
      ]),
    ];
    if (
      values.length > 10 ||
      values.some(
        (item) =>
          item.length > 50 || item === email.toLowerCase() || !/^[^@\s]+@[^@\s]+$/.test(item)
      )
    ) {
      setError('recipient');
      return;
    }
    setError('');
    return values;
  }
  function add(text: string) {
    const values = recipients(text);
    if (values) {
      setTo(values);
      setAddress('');
    }
  }
  function contacts() {
    openDrawer({
      title: t('phone.contacts'),
      height: '85%',
      withCloseButton: true,
      children: (
        <ContactPicker
          send={async (contact) => {
            const result = await mail(
              'lookup',
              { number: contact.number },
              { ok: true, email: contact.name.toLowerCase().replaceAll(' ', '.') + settings.domain }
            );
            closeDrawer();
            if (result.email) add([address, result.email].join(','));
            else setError('noEmail');
            return true;
          }}
        />
      ),
    });
  }
  async function send() {
    const values = recipients(address);
    if (!values?.length || busy) return;
    setBusy(true);
    const result = await sendMail({
      recipients: values,
      subject: subject.trim(),
      body: body.trim(),
      files,
      reply: initial.reply,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'failed');
      return;
    }
    notifyAction('mail', t('apps.mail'), t('mail.sentOk'));
    if (Array.isArray(result.failed) && result.failed.length) {
      setTo(result.failed);
      setAddress('');
      setError('partial');
      return;
    }
    sent();
  }
  if (camera)
    return (
      <Suspense fallback={null}>
        <Camera
          onCancel={() => setCamera(false)}
          onCapture={(file) => {
            setFiles((current) => [...current, file]);
            setCamera(false);
          }}
        />
      </Suspense>
    );
  return (
    <>
      <PhoneAppPage
        className={classes.page}
        header={
          <Group className={classes.header} justify="space-between">
            <BackButton onClick={back} disabled={busy} />
            <Text fw={650}>{t('mail.compose')}</Text>
            <PillButton
              accent
              icon="solar:plain-bold"
              aria-label={t('mail.send')}
              disabled={
                busy ||
                (!to.length && !address.trim()) ||
                (!subject.trim() && !body.trim() && !files.length)
              }
              onClick={send}
            />
          </Group>
        }
      >
        <Stack gap="sm">
          <Group gap="xs">
            <Text c="dimmed" size="sm">
              {t('mail.from')}
            </Text>
            <Text size="sm" truncate flex={1}>
              {email}
            </Text>
          </Group>
          <Group gap={5}>
            {to.map((item) => (
              <Button
                radius="xl"
                size="compact-xs"
                variant="light"
                key={item}
                disabled={fixed || busy}
                rightSection={!fixed && <Icon icon="solar:close-circle-bold" />}
                onClick={() => setTo(to.filter((v) => v !== item))}
              >
                {item}
              </Button>
            ))}
          </Group>
          {!fixed && (
            <TextInput
              label={t('mail.to')}
              placeholder={t('mail.address')}
              value={address}
              autoCapitalize="none"
              autoComplete="off"
              disabled={busy}
              onChange={(e) => setAddress(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (['Enter', ',', ';'].includes(e.key)) {
                  e.preventDefault();
                  add(address);
                }
                if (e.key === 'Backspace' && !address) setTo(to.slice(0, -1));
              }}
              rightSection={
                <ActionIcon
                  variant="transparent"
                  aria-label={t('phone.contacts')}
                  onClick={contacts}
                >
                  <Icon icon="solar:user-plus-bold" />
                </ActionIcon>
              }
            />
          )}
          <TextInput
            label={t('mail.subject')}
            value={subject}
            disabled={busy}
            maxLength={160}
            onChange={(e) => setSubject(e.currentTarget.value)}
          />
          <Textarea
            placeholder={t('mail.body')}
            aria-label={t('mail.body')}
            value={body}
            disabled={busy}
            maxLength={8000}
            autosize
            minRows={7}
            onChange={(e) => setBody(e.currentTarget.value)}
          />
          <Group gap="xs">
            <PillButton
              disabled={busy || files.length >= 5}
              icon="solar:gallery-bold"
              onClick={() => setGallery(true)}
            >
              {t('apps.photos')}
            </PillButton>
            <PillButton
              disabled={busy || files.length >= 5}
              icon="solar:camera-bold"
              onClick={() => setCamera(true)}
            >
              {t('apps.camera')}
            </PillButton>
            <Text size="xs" c="dimmed" ml="auto">
              {files.length}/5
            </Text>
          </Group>
          {error && (
            <Text role="alert" size="sm" c="red">
              {t('mail.' + error)}
            </Text>
          )}
          <Group gap="xs">
            {files.map((file, i) => (
              <UnstyledButton
                key={i}
                className={classes.file}
                aria-label={t('mail.remove')}
                onClick={() => setFiles(files.filter((_, index) => index !== i))}
              >
                <MediaPreview item={file} />
                <Icon icon="solar:close-circle-bold" />
              </UnstyledButton>
            ))}
          </Group>
        </Stack>
      </PhoneAppPage>
      {gallery && (
        <GalleryPicker
          max={5 - files.length}
          exclude={files.map((file) => file.src)}
          onClose={() => setGallery(false)}
          onAdd={(items) =>
            setFiles((current) =>
              [...current, ...items.map(({ type, src }) => ({ type, src }))].slice(0, 5)
            )
          }
        />
      )}
    </>
  );
}
