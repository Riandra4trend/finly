// Editor step 2 "Peserta": circle (members preselected) or friends, guests
// with an optional phone number, and who paid (default me with the full
// amount, optionally several payers) and from which account.
import type { SplitResult } from '@finly/domain';
import { useT } from '@finly/i18n/react';
import { BILL_LIMITS, normalizePhone, type BillContext } from '@finly/validation';
import { useState } from 'react';
import { View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { Amount, AmountInput, Avatar, Badge, Button, Card, Divider, IconButton, ListItem, SectionHeader, Sheet, SwitchRow, Text, TextField, useTheme } from '@/ui';

import { addParticipants, isAutoPayer, payTarget, removeParticipant, setPayers, type Draft } from '../draft';
import { Chip, ChipRow } from './Chip';

interface Props {
  draft: Draft;
  split: SplitResult;
  context: BillContext | undefined;
  meId: string | undefined;
  update: (fn: (d: Draft) => Draft) => void;
}

function GuestSheet({ visible, onClose, onAdd }: { visible: boolean; onClose: () => void; onAdd: (name: string, phone: string | null) => void }) {
  const { t } = useT('bills');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    if (!name.trim()) return setError(t('people.guestInvalidName'));
    const normalized = phone.trim() ? normalizePhone(phone) : null;
    if (phone.trim() && !normalized) return setError(t('people.guestInvalidPhone'));
    onAdd(name.trim(), normalized);
    setName('');
    setPhone('');
    setError(null);
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('people.guestTitle')}
      testID="bill-guest-sheet"
      footer={<Button label={t('common:actions.add')} onPress={submit} fullWidth testID="bill-guest-save" />}
    >
      <TextField label={t('people.guestName')} placeholder={t('people.guestNamePlaceholder')} value={name} onChangeText={setName} maxLength={60} autoFocus testID="bill-guest-name" />
      <TextField label={t('people.guestPhone')} hint={t('people.guestPhoneHint')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" testID="bill-guest-phone" />
      {error ? (
        <Text variant="small" color="negative" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

function FriendsSheet({
  visible,
  onClose,
  context,
  draft,
  onAdd,
}: {
  visible: boolean;
  onClose: () => void;
  context: BillContext | undefined;
  draft: Draft;
  onAdd: (people: BillContext['friends']) => void;
}) {
  const { t } = useT('bills');
  const [picked, setPicked] = useState<string[]>([]);
  const present = new Set(draft.participants.map((p) => p.userId));
  // Friends, plus members of the bill's circle who were removed earlier.
  const circle = context?.circles.find((c) => c.id === draft.circleId);
  const people = [...(context?.friends ?? []), ...(circle?.members ?? []).filter((m) => !(context?.friends ?? []).some((f) => f.id === m.id))].filter(
    (p) => p.id !== context?.me.id && !present.has(p.id),
  );
  const toggle = (id: string) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('people.friendsTitle')}
      testID="bill-friends-sheet"
      footer={
        <Button
          label={t('common:actions.add')}
          disabled={picked.length === 0}
          onPress={() => {
            onAdd(people.filter((p) => picked.includes(p.id)));
            setPicked([]);
          }}
          fullWidth
          testID="bill-friends-save"
        />
      }
    >
      {people.length === 0 ? (
        <Text variant="caption" color="textMuted">
          {t('people.noFriends')}
        </Text>
      ) : (
        people.map((p) => (
          <ListItem
            key={p.id}
            title={p.displayName}
            subtitle={p.username ? `@${p.username}` : undefined}
            left={<Avatar name={p.displayName} uri={p.avatarUrl} size={36} />}
            right={<Badge label={picked.includes(p.id) ? '✓' : '+'} tone={picked.includes(p.id) ? 'primary' : 'neutral'} />}
            onPress={() => toggle(p.id)}
            accessibilityLabel={p.displayName}
            testID={`bill-friend-${p.username ?? p.id}`}
          />
        ))
      )}
    </Sheet>
  );
}

export function PeopleStep({ draft, split, context, meId, update }: Props) {
  const { t } = useT('bills');
  const { spacing } = useTheme();
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const circles = (context?.circles ?? []).filter((c) => c.canCreateBills || c.id === draft.circleId);
  const accounts = context?.accounts ?? [];
  const auto = isAutoPayer(draft, meId);
  const target = payTarget(draft, split);
  const paid = draft.payers.reduce((a, p) => a + p.amountPaidMinor, 0);
  const myPayer = draft.payers.find((p) => p.participantId === meId);
  const users = draft.participants.filter((p) => p.userId);

  const pickCircle = (circleId: string | null) => {
    const circle = context?.circles.find((c) => c.id === circleId);
    update((d) => {
      let next: Draft = { ...d, circleId };
      if (circle) {
        next = addParticipants(
          { ...next, roundingUnitMinor: circle.settings.roundingUnit },
          circle.members.map((m) => ({ userId: m.id, displayName: m.displayName, avatarUrl: m.avatarUrl })),
        );
      }
      return next;
    });
  };

  const setMyAccount = (ledgerAccountId: string | null) =>
    update((d) => setPayers(d, d.payers.map((p) => (p.participantId === meId ? { ...p, ledgerAccountId } : p))));

  const setMulti = (multi: boolean) =>
    update((d) => {
      if (!meId) return d;
      const mine = { participantId: meId, amountPaidMinor: target, ledgerAccountId: myPayer?.ledgerAccountId ?? accounts[0]?.id ?? null };
      return { ...setPayers(d, target > 0 ? [mine] : []), multiPayer: multi };
    });

  const setPaid = (participantId: string, amount: number | null) =>
    update((d) => {
      const rest = d.payers.filter((p) => p.participantId !== participantId);
      if (!amount) return setPayers(d, rest);
      const existing = d.payers.find((p) => p.participantId === participantId);
      return setPayers(d, [...rest, { participantId, amountPaidMinor: amount, ledgerAccountId: existing?.ledgerAccountId ?? null }]);
    });

  return (
    <View style={{ gap: spacing.lg }}>
      <SectionHeader title={t('people.circle')} />
      <ChipRow>
        <Chip label={t('people.noCircle')} selected={!draft.circleId} onPress={() => pickCircle(null)} testID="bill-circle-none" />
        {circles.map((c) => (
          <Chip key={c.id} label={`${c.emoji ? `${c.emoji} ` : ''}${c.name}`} selected={draft.circleId === c.id} onPress={() => pickCircle(c.id)} testID={`bill-circle-${c.id}`} />
        ))}
      </ChipRow>

      <SectionHeader title={`${t('people.participants')} (${draft.participants.length})`} />
      <Card padded={false} testID="bill-participants">
        {draft.participants.map((p, i) => {
          const isMe = p.id === meId;
          return (
            <View key={p.id}>
              {i > 0 ? <Divider inset={64} /> : null}
              <ListItem
                title={isMe ? `${p.displayName} (${t('people.you')})` : p.displayName}
                subtitle={p.userId ? undefined : [t('people.guest'), p.guestPhone].filter(Boolean).join(' · ')}
                left={<Avatar name={p.displayName} uri={p.avatarUrl} size={36} />}
                right={
                  isMe ? null : (
                    <IconButton
                      icon="close-circle-outline"
                      accessibilityLabel={t('people.remove', { name: p.displayName })}
                      onPress={() => update((d) => removeParticipant(d, p.id))}
                      testID={`bill-participant-remove-${i}`}
                    />
                  )
                }
                testID={`bill-participant-${i}`}
              />
            </View>
          );
        })}
      </Card>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={t('people.addFriends')} icon="person-add-outline" variant="secondary" onPress={() => setFriendsOpen(true)} style={{ flex: 1 }} testID="bill-add-friends" />
        <Button label={t('people.addGuest')} icon="person-outline" variant="secondary" onPress={() => setGuestOpen(true)} style={{ flex: 1 }} testID="bill-add-guest" />
      </View>
      {draft.participants.length >= BILL_LIMITS.participants ? (
        <Text variant="small" color="warning">
          {t('editor.limitParticipants', { max: BILL_LIMITS.participants })}
        </Text>
      ) : null}

      <SectionHeader title={t('people.payers')} />
      <Card padded={false}>
        <SwitchRow label={t('people.multiPayer')} value={!auto} onValueChange={setMulti} disabled={users.length < 2} testID="bill-multi-payer" />
      </Card>
      {auto ? (
        <Card>
          <Text variant="bodyStrong">{t('people.iPaidAll')}</Text>
          <Amount value={target} variant="subheading" alwaysVisible />
          <Text variant="label" color="textMuted">
            {t('people.payingAccount')}
          </Text>
          {accounts.length === 0 ? (
            <Text variant="caption" color="textMuted">
              {t('people.noAccounts')}
            </Text>
          ) : (
            <ChipRow>
              {accounts.map((a) => (
                <Chip key={a.id} label={a.name} selected={myPayer?.ledgerAccountId === a.id} onPress={() => setMyAccount(a.id)} testID={`bill-account-${a.id}`} />
              ))}
              <Chip label={t('people.noAccount')} selected={!myPayer?.ledgerAccountId} onPress={() => setMyAccount(null)} testID="bill-account-none" />
            </ChipRow>
          )}
        </Card>
      ) : (
        <Card>
          {users.map((p) => {
            const payer = draft.payers.find((x) => x.participantId === p.id);
            return (
              <AmountInput
                key={p.id}
                label={t('people.paidAmount', { name: p.id === meId ? t('people.you') : p.displayName })}
                value={payer?.amountPaidMinor ?? null}
                onChange={(v) => setPaid(p.id, v)}
                keypad={false}
                testID={`bill-payer-amount-${p.userId}`}
              />
            );
          })}
          {myPayer && accounts.length > 0 ? (
            <>
              <Text variant="label" color="textMuted">
                {t('people.payingAccount')}
              </Text>
              <ChipRow>
                {accounts.map((a) => (
                  <Chip key={a.id} label={a.name} selected={myPayer.ledgerAccountId === a.id} onPress={() => setMyAccount(a.id)} />
                ))}
              </ChipRow>
            </>
          ) : null}
          <Text variant="caption" color={paid === target ? 'positive' : 'warning'} testID="bill-payers-status">
            {paid === target
              ? t('people.payersMatch')
              : paid < target
                ? t('people.payersRemaining', { amount: formatMoney(target - paid) })
                : t('people.payersOver', { amount: formatMoney(paid - target) })}
          </Text>
        </Card>
      )}

      <FriendsSheet
        visible={friendsOpen}
        onClose={() => setFriendsOpen(false)}
        context={context}
        draft={draft}
        onAdd={(people) => {
          update((d) => addParticipants(d, people.map((p) => ({ userId: p.id, displayName: p.displayName, avatarUrl: p.avatarUrl }))));
          setFriendsOpen(false);
        }}
      />
      <GuestSheet
        visible={guestOpen}
        onClose={() => setGuestOpen(false)}
        onAdd={(name, phone) => {
          update((d) => addParticipants(d, [{ userId: null, displayName: name, avatarUrl: null, guestPhone: phone }]));
          setGuestOpen(false);
        }}
      />
    </View>
  );
}
