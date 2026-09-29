// Opt-in contact discovery (F2, ADR-044): the user picks or types numbers,
// the app normalizes them to E.164 on the device, and the server matches them
// with keyed hashes. Nothing about non-users is stored. Picker-first: no
// address-book upload; on the web the Contact Picker API is used when the
// browser has it. (A native contact picker is deferred: expo-contacts would
// need READ_CONTACTS on Android, which ADR-044 avoids.)
import type { ContactMatchResult, UserCard } from '@finly/validation';
import { CONTACT_DISCOVERY_LIMITS, normalizePhone } from '@finly/validation';
import { useT } from '@finly/i18n/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { invalidateSocial, socialApi, socialKeys } from '@/features/social/api';
import { handle, RelationshipBadge, UserAvatar } from '@/features/social/components';
import { Button, Card, Divider, ListItem, QueryState, Screen, SectionHeader, Text, TextField, toast, useTheme } from '@/ui';

type ContactsNavigator = Navigator & { contacts?: { select(props: string[], options?: { multiple?: boolean }): Promise<{ tel?: string[] }[]> } };

function webContactPicker(): ContactsNavigator['contacts'] | null {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return null;
  return (navigator as ContactsNavigator).contacts ?? null;
}

function MatchRow({ user }: { user: UserCard }) {
  const { t } = useT('social');
  const queryClient = useQueryClient();
  const [relationship, setRelationship] = useState(user.relationship);
  const [sending, setSending] = useState(false);
  const add = async () => {
    setSending(true);
    try {
      const res = await socialApi.sendRequest({ userId: user.id });
      setRelationship(res.status === 'accepted' ? 'friend' : 'request_sent');
      toast.success(res.status === 'accepted' ? t('add.addedFriend', { name: user.displayName }) : t('add.sent'));
      invalidateSocial(queryClient);
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setSending(false);
    }
  };
  return (
    <ListItem
      title={user.displayName}
      subtitle={handle(user)}
      left={<UserAvatar user={user} size={36} />}
      right={
        relationship === 'none' ? (
          <Button label={t('add.send')} size="sm" loading={sending} onPress={() => void add()} testID={`contacts-add-${user.username ?? user.id}`} />
        ) : (
          <RelationshipBadge relationship={relationship} />
        )
      }
    />
  );
}

export default function ContactsScreen() {
  const { t } = useT('social');
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: socialKeys.discovery, queryFn: socialApi.discoveryStatus });
  const [numbers, setNumbers] = useState('');
  const [result, setResult] = useState<ContactMatchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = webContactPicker();

  const consent = async () => {
    try {
      queryClient.setQueryData(socialKeys.discovery, await socialApi.discoveryConsent());
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const withdraw = async () => {
    try {
      queryClient.setQueryData(socialKeys.discovery, await socialApi.discoveryWithdraw());
      setResult(null);
      toast.success(t('contacts.withdrawn'));
    } catch (e) {
      toast.error(errorMessage(e, t));
    }
  };

  const pick = async () => {
    if (!picker) return;
    try {
      const picked = await picker.select(['tel'], { multiple: true });
      const tels = picked.flatMap((c) => c.tel ?? []);
      setNumbers((prev) => [prev.trim(), ...tels].filter(Boolean).join('\n'));
    } catch {
      // Cancelled.
    }
  };

  const match = async () => {
    const lines = numbers.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
    // Normalized on the device (E.164); only these reach the server.
    const phones = [...new Set(lines.map((l) => normalizePhone(l)).filter((p): p is string => p !== null))];
    const invalid = lines.length - lines.filter((l) => normalizePhone(l) !== null).length;
    if (phones.length === 0) {
      setError(t('contacts.noNumbers'));
      return;
    }
    if (phones.length > CONTACT_DISCOVERY_LIMITS.perRequest) {
      setError(t('contacts.tooMany'));
      return;
    }
    setBusy(true);
    try {
      const res = await socialApi.matchContacts(phones);
      setResult(res);
      queryClient.setQueryData(socialKeys.discovery, { consented: true, remainingToday: res.remainingToday });
      if (invalid > 0) toast.show(t('contacts.invalidNumbers', { count: invalid }));
    } catch (e) {
      toast.error(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('contacts.title')} back="/friends/add" testID="friends-contacts-screen">
      <Text variant="body" color="textMuted">
        {t('contacts.intro')}
      </Text>
      <Card>
        <View style={{ gap: spacing.sm }}>
          {(['privacy1', 'privacy2', 'privacy3', 'privacy4'] as const).map((k) => (
            <View key={k} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Text color="primary">•</Text>
              <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
                {t(`contacts.${k}`)}
              </Text>
            </View>
          ))}
        </View>
      </Card>
      <QueryState query={status}>
        {(s) =>
          !s.consented ? (
            <Button label={t('contacts.consent')} onPress={() => void consent()} testID="contacts-consent" />
          ) : (
            <View style={{ gap: spacing.md }}>
              <TextField
                label={t('contacts.numbers')}
                hint={t('contacts.numbersHint')}
                value={numbers}
                onChangeText={(v) => {
                  setNumbers(v);
                  setError(null);
                }}
                multiline
                keyboardType="phone-pad"
                error={error}
                testID="contacts-numbers"
              />
              {picker ? <Button label={t('contacts.pick')} icon="people-outline" variant="secondary" onPress={() => void pick()} /> : null}
              <Button label={t('contacts.search')} onPress={() => void match()} loading={busy} testID="contacts-search" />
              <Text variant="caption" color="textMuted">
                {t('contacts.remaining', { count: result?.remainingToday ?? s.remainingToday })}
              </Text>
              {result ? (
                result.matches.length > 0 ? (
                  <>
                    <SectionHeader title={t('contacts.results')} />
                    <Card padded={false} testID="contacts-results">
                      {result.matches.map((m, i) => (
                        <View key={m.user.id}>
                          {i > 0 ? <Divider inset={spacing.lg} /> : null}
                          <MatchRow user={m.user} />
                        </View>
                      ))}
                    </Card>
                  </>
                ) : (
                  <Text variant="body" color="textMuted" testID="contacts-no-match">
                    {t('contacts.noMatch')}
                  </Text>
                )
              ) : null}
              <Button label={t('contacts.withdraw')} variant="ghost" size="sm" onPress={() => void withdraw()} />
            </View>
          )
        }
      </QueryState>
    </Screen>
  );
}
