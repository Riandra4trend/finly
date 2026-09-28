// Create a circle (F7): name, emoji or photo, type, join approval and friends to add.
import type { CircleType } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { newIdempotencyKey } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi, useFriends } from '@/features/social/api';
import { ChoiceChips, CheckRow, CircleAvatar, EMOJI_CHOICES, handle, UserAvatar } from '@/features/social/components';
import { pickAndUploadCirclePhoto } from '@/features/social/photo';
import { Button, Card, Divider, SectionHeader, Screen, SwitchRow, Text, TextField, toast, useTheme } from '@/ui';

const TYPES: CircleType[] = ['friends', 'trip', 'household', 'office', 'other'];

export default function NewCircleScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const friends = useFriends();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string>('🍜');
  const [customEmoji, setCustomEmoji] = useState('');
  const [type, setType] = useState<CircleType>('friends');
  const [photo, setPhoto] = useState<{ fileId: string; previewUri: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(newIdempotencyKey);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const choosePhoto = async () => {
    setUploading(true);
    try {
      const picked = await pickAndUploadCirclePhoto();
      if (picked) setPhoto(picked);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!name.trim()) {
      setError(t('create.nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const created = await socialApi.createCircle(
        { name: name.trim(), emoji, photoFileId: photo?.fileId ?? null, type, requiresApproval, memberIds: [...selected] },
        idempotencyKey,
      );
      invalidateSocial(queryClient);
      toast.success(t('create.created'));
      if (created.skipped.length > 0) toast.show(t('create.skipped', { count: created.skipped.length }), { durationMs: 6000 });
      router.replace(`/circles/${created.id}`);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title={t('create.title')}
      back="/circle"
      testID="circle-new-screen"
      footer={<Button label={t('create.submit')} onPress={() => void submit()} loading={saving} disabled={uploading} fullWidth testID="circle-new-submit" />}
    >
      <View style={{ alignItems: 'center' }}>
        <CircleAvatar emoji={emoji} photoUrl={photo?.previewUri ?? null} type={type} size={72} />
      </View>
      <TextField
        label={t('create.name')}
        placeholder={t('create.namePlaceholder')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setError(null);
        }}
        maxLength={60}
        error={error}
        testID="circle-new-name"
      />

      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textMuted">
          {t('create.type')}
        </Text>
        <ChoiceChips options={TYPES.map((v) => ({ value: v, label: t(`types.${v}`) }))} value={type} onChange={setType} testIDPrefix="circle-new-type" />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textMuted">
          {t('create.emoji')}
        </Text>
        <ChoiceChips options={EMOJI_CHOICES.map((e) => ({ value: e, label: e }))} value={emoji} onChange={setEmoji} />
        <TextField
          label={t('create.emojiCustom')}
          value={customEmoji}
          onChangeText={(v) => {
            setCustomEmoji(v);
            if (v.trim()) setEmoji(v.trim());
          }}
          maxLength={16}
        />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textMuted">
          {t('create.photo')}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={uploading ? t('create.uploading') : t('create.choosePhoto')} icon="image-outline" variant="secondary" size="sm" loading={uploading} onPress={() => void choosePhoto()} />
          {photo ? <Button label={t('create.removePhoto')} variant="ghost" size="sm" onPress={() => setPhoto(null)} /> : null}
        </View>
      </View>

      <Card padded={false}>
        <SwitchRow label={t('create.requiresApproval')} hint={t('create.requiresApprovalHint')} value={requiresApproval} onValueChange={setRequiresApproval} />
      </Card>

      <SectionHeader title={t('create.addFriends')} />
      <Text variant="caption" color="textMuted">
        {t('create.addFriendsHint')}
      </Text>
      {friends.data && friends.data.items.length > 0 ? (
        <Card padded={false}>
          {friends.data.items.map((f, i) => (
            <View key={f.user.id}>
              {i > 0 ? <Divider inset={spacing.lg} /> : null}
              <CheckRow
                title={f.user.displayName}
                subtitle={handle(f.user)}
                left={<UserAvatar user={f.user} size={36} />}
                checked={selected.has(f.user.id)}
                onToggle={() => toggle(f.user.id)}
                testID={`circle-new-friend-${f.user.username ?? f.user.id}`}
              />
            </View>
          ))}
        </Card>
      ) : (
        <Text variant="caption" color="textMuted">
          {t('create.noFriends')}
        </Text>
      )}
    </Screen>
  );
}
