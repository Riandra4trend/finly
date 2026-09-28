// Profile fields shared by the first-run profile step and Akun → Profil:
// display name, username with a live availability check (reserved words
// blocked by the server), and an optional photo (uploaded as purpose "avatar").
import type { UsernameAvailability } from '@finly/api-client';
import { useT } from '@finly/i18n/react';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { api, auth } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuthStore } from '@/stores/auth';
import { Avatar, Button, Text, TextField, toast, useTheme } from '@/ui';

import { useAvatarUrl } from './api';

type Check = { state: 'idle' | 'checking' } | { state: 'done'; result: UsernameAvailability } | { state: 'error' };

export interface ProfileValues {
  displayName: string;
  username: string;
  avatarFileId: string | null;
}

export interface ProfileForm {
  values: ProfileValues;
  set: (patch: Partial<ProfileValues>) => void;
  check: Check;
  previewUri: string | null;
  setPreviewUri: (uri: string | null) => void;
  /** Name present and username confirmed available (or unchanged). */
  valid: boolean;
  /** Saves with PATCH /v1/me and updates the session. Throws ApiError. */
  save: () => Promise<void>;
}

/** Local normalisation mirroring the server (lowercase, trimmed). */
function normalise(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@/, '');
}

export function useProfileForm(): ProfileForm {
  const user = useAuthStore((s) => s.user);
  const [values, setValues] = useState<ProfileValues>({
    displayName: user?.displayName ?? '',
    username: user?.username ?? '',
    avatarFileId: (user?.avatarFileId as string | null | undefined) ?? null,
  });
  const [lookup, setLookup] = useState<{ username: string; result: UsernameAvailability | null } | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const username = normalise(values.username);
  const unchanged = Boolean(user?.username) && username === user?.username;

  // Debounced live check. The server decides: it tells "reserved" apart from "invalid" and "taken".
  useEffect(() => {
    if (!username || unchanged) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      auth
        .usernameAvailability(username)
        .then((result) => {
          if (!cancelled) setLookup({ username, result });
        })
        .catch(() => {
          if (!cancelled) setLookup({ username, result: null });
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, unchanged]);

  const check: Check =
    !username || unchanged
      ? { state: 'idle' }
      : lookup?.username !== username
        ? { state: 'checking' }
        : lookup.result
          ? { state: 'done', result: lookup.result }
          : { state: 'error' };

  const available = unchanged || (check.state === 'done' && check.result.available && check.result.username === username);
  const valid = values.displayName.trim().length > 0 && username.length > 0 && available;

  return {
    values,
    set: (patch) => setValues((v) => ({ ...v, ...patch })),
    check,
    previewUri,
    setPreviewUri,
    valid,
    save: async () => {
      const me = await auth.updateMe({
        displayName: values.displayName.trim(),
        username,
        ...(values.avatarFileId !== (user?.avatarFileId ?? null) ? { avatarFileId: values.avatarFileId } : {}),
      });
      await useAuthStore.getState().setUser({ ...useAuthStore.getState().user, ...me });
    },
  };
}

async function pickAndUploadAvatar(): Promise<{ fileId: string; previewUri: string } | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const form = new FormData();
  form.append('purpose', 'avatar');
  const name = asset.fileName ?? 'avatar.jpg';
  if (Platform.OS === 'web') {
    const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
    form.append('file', blob, name);
  } else {
    // React Native's FormData takes { uri, name, type } for files.
    form.append('file', { uri: asset.uri, name, type: asset.mimeType ?? 'image/jpeg' } as unknown as Blob);
  }
  const file = await api.post<{ id: string }>('/v1/files', form, { idempotencyKey: true });
  return { fileId: file.id, previewUri: asset.uri };
}

export function ProfileFields({ form, testID = 'profile' }: { form: ProfileForm; testID?: string }) {
  const { t } = useT('identity');
  const { spacing } = useTheme();
  const [uploading, setUploading] = useState(false);
  const avatar = useAvatarUrl(form.previewUri ? null : form.values.avatarFileId);
  const uri = form.previewUri ?? avatar.data ?? null;
  const username = normalise(form.values.username);

  let usernameHint = t('username.hint');
  let usernameError: string | null = null;
  if (form.check.state === 'checking') usernameHint = t('username.checking');
  if (form.check.state === 'done') {
    const { result } = form.check;
    if (result.available) usernameHint = t('username.available', { username: result.username });
    else usernameError = t(`username.${result.reason ?? 'invalid'}`);
  }

  const pick = async () => {
    setUploading(true);
    try {
      const picked = await pickAndUploadAvatar();
      if (picked) {
        form.set({ avatarFileId: picked.fileId });
        form.setPreviewUri(picked.previewUri);
      }
    } catch (e) {
      toast.error(errorMessage(e, t) || t('onboarding.profile.photoFailed'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar name={form.values.displayName || '?'} uri={uri} size={64} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text variant="label" color="textMuted">
            {t('onboarding.profile.photo')}
          </Text>
          <Button
            variant="secondary"
            size="sm"
            icon="image-outline"
            label={uri ? t('onboarding.profile.changePhoto') : t('onboarding.profile.addPhoto')}
            onPress={() => void pick()}
            loading={uploading}
            testID={`${testID}-photo`}
          />
        </View>
      </View>
      <TextField
        label={t('onboarding.profile.displayName')}
        placeholder={t('onboarding.profile.displayNamePlaceholder')}
        value={form.values.displayName}
        onChangeText={(displayName) => form.set({ displayName })}
        autoComplete="name"
        maxLength={60}
        testID={`${testID}-display-name`}
      />
      <TextField
        label={t('username.label')}
        value={form.values.username}
        onChangeText={(value) => form.set({ username: value.replace(/\s/g, '') })}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        maxLength={21}
        left={<Text color="textMuted">@</Text>}
        hint={usernameError ? undefined : username ? usernameHint : t('username.hint')}
        error={usernameError}
        testID={`${testID}-username`}
      />
    </View>
  );
}
