// Email forwarding setup (F1; SPEC 3.3): the per-user Finly address (copy,
// rotate), what Finly does with mail, guided Gmail and Outlook steps, the
// forwarding-confirmation code when detection is on, recent mail with its
// verification badge, "Hapus email mentah", and a development upload.
import { useT } from '@finly/i18n/react';
import type { InboundEmailOutcome } from '@finly/validation';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { View } from 'react-native';

import { captureSetupApi, captureSetupKeys, fileForm, useEmailForwarding, useForwardingConfirmation } from '@/features/capture-setup/api';
import { demoEmailRaw } from '@/features/capture-setup/demo';
import { formatDateTime } from '@/features/money/format';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/queryClient';
import { useAuthStore } from '@/stores/auth';
import { Badge, Button, Card, confirm, Divider, ListItem, QueryState, Screen, Text, toast, useTheme } from '@/ui';

function Steps({ title, steps, note }: { title: string; steps: string[]; note?: string }) {
  const { spacing } = useTheme();
  return (
    <Card title={title}>
      <View style={{ gap: spacing.xs }}>
        {steps.map((s, i) => (
          <Text key={s} variant="body">
            {i + 1}. {s}
          </Text>
        ))}
      </View>
      {note ? (
        <Text variant="small" color="textMuted">
          {note}
        </Text>
      ) : null}
    </Card>
  );
}

function ConfirmationCard({ enabled }: { enabled: boolean }) {
  const { t } = useT('capture-setup');
  const { spacing } = useTheme();
  const confirmation = useForwardingConfirmation(enabled);
  if (!enabled) {
    return (
      <Card title={t('email.confirmTitle')} testID="email-confirmation">
        <Text variant="caption" color="textMuted">
          {t('email.confirmOff')}
        </Text>
      </Card>
    );
  }
  const data = confirmation.data;
  return (
    <Card title={t('email.confirmTitle')} testID="email-confirmation">
      {data?.code || data?.link ? (
        <View style={{ gap: spacing.sm }}>
          {data.code ? (
            <>
              <Text variant="heading" selectable testID="email-confirmation-code">
                {t('email.confirmCode', { code: data.code })}
              </Text>
              <Button
                label={t('email.copyCode')}
                size="sm"
                variant="secondary"
                icon="copy-outline"
                onPress={() => {
                  void Clipboard.setStringAsync(data.code ?? '');
                  toast.success(t('common:actions.copied'));
                }}
              />
            </>
          ) : null}
          {data.link ? <Button label={t('email.openLink')} size="sm" variant="secondary" icon="open-outline" onPress={() => void WebBrowser.openBrowserAsync(data.link ?? '')} /> : null}
        </View>
      ) : (
        <Text variant="caption" color="textMuted">
          {t('email.confirmWaiting')}
        </Text>
      )}
    </Card>
  );
}

export default function EmailForwardingScreen() {
  const { t, locale } = useT('capture-setup');
  const { spacing } = useTheme();
  const tz = useAuthStore((s) => s.user?.timezone);
  const query = useEmailForwarding();
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: captureSetupKeys.email }), queryClient.invalidateQueries({ queryKey: ['review'] })]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (error) {
      toast.error(errorMessage(error, t));
    } finally {
      setBusy(null);
    }
  };

  const showOutcome = (outcome: InboundEmailOutcome) => {
    const message = t(`email.devResult.${outcome.outcome}`, { reason: outcome.reason ?? '' });
    if (outcome.outcome === 'accepted' || outcome.outcome === 'confirmation') toast.success(message);
    else toast.show(message);
  };

  return (
    <Screen title={t('email.title')} back="/capture/setup" onRefresh={refresh} testID="email-forwarding-screen">
      <QueryState query={query}>
        {(view) => (
          <>
            <Card title={t('email.addressTitle')} testID="email-address-card">
              <Text variant="bodyStrong" selectable testID="email-address">
                {view.address}
              </Text>
              <Text variant="caption" color="textMuted">
                {t('email.addressHint')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Button
                  label={t('email.copy')}
                  size="sm"
                  icon="copy-outline"
                  onPress={() => {
                    void Clipboard.setStringAsync(view.address);
                    toast.success(t('email.copied'));
                  }}
                  testID="email-copy"
                />
                <Button
                  label={t('email.rotate')}
                  size="sm"
                  variant="secondary"
                  icon="refresh-outline"
                  loading={busy === 'rotate'}
                  onPress={() =>
                    void run('rotate', async () => {
                      const ok = await confirm({ title: t('email.rotateConfirm'), body: t('email.rotateBody'), confirmLabel: t('email.rotate') });
                      if (!ok) return;
                      queryClient.setQueryData(captureSetupKeys.email, await captureSetupApi.rotateAddress());
                      toast.success(t('email.rotated'));
                    })
                  }
                  testID="email-rotate"
                />
              </View>
            </Card>

            <Card title={t('email.rulesTitle')}>
              <Text variant="body">• {t('email.rule1')}</Text>
              <Text variant="body">• {t('email.rule2')}</Text>
              <Text variant="body">• {t('email.rule3', { days: view.retentionDays })}</Text>
            </Card>

            <Card title={t('email.sendersTitle')} testID="email-senders">
              {view.allowedSenders.length === 0 ? (
                <Text variant="caption" color="textMuted">
                  {t('email.noSenders')}
                </Text>
              ) : (
                view.allowedSenders.map((s) => (
                  <View key={s.sourceCode} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Text variant="bodyStrong">{s.name}</Text>
                    <Text variant="caption" color="textMuted">
                      {s.domains.join(', ')}
                    </Text>
                    {s.isDemo ? <Badge label={t('email.demoBadge')} tone="info" /> : null}
                  </View>
                ))
              )}
            </Card>

            <Steps title={t('email.gmailTitle')} steps={[t('email.gmail1'), t('email.gmail2'), t('email.gmail3'), t('email.gmail4')]} note={t('email.gmailNote')} />
            <ConfirmationCard enabled={view.confirmationDetection} />
            <Steps title={t('email.outlookTitle')} steps={[t('email.outlook1'), t('email.outlook2'), t('email.outlook3')]} />

            <Card title={t('email.recentTitle')} padded={false} testID="email-recent">
              {view.recent.length === 0 ? (
                <View style={{ padding: spacing.lg }}>
                  <Text variant="caption" color="textMuted">
                    {t('email.noRecent')}
                  </Text>
                </View>
              ) : (
                view.recent.map((m, i) => (
                  <View key={m.id}>
                    {i > 0 ? <Divider inset={spacing.lg} /> : null}
                    <ListItem
                      title={m.sourceName ?? m.senderDomain}
                      subtitle={`${formatDateTime(m.receivedAt, tz, locale)} · ${
                        m.status === 'parsed' ? t('email.statusParsed') : m.status === 'unparsed' ? t('email.statusUnparsed') : t('email.statusFailed')
                      }`}
                      left="mail-outline"
                      right={<Badge label={m.verified ? t('email.verified') : t('email.unverified')} tone={m.verified ? 'positive' : 'warning'} />}
                      onPress={m.status === 'parsed' ? () => router.push('/review') : undefined}
                      testID={`email-recent-${i}`}
                    />
                  </View>
                ))
              )}
            </Card>

            {view.recent.some((m) => m.rawAvailable) ? (
              <Button
                label={t('email.purgeRaw')}
                variant="secondary"
                icon="trash-outline"
                loading={busy === 'purge'}
                onPress={() =>
                  void run('purge', async () => {
                    const { purged } = await captureSetupApi.purgeEmailRaw();
                    toast.success(t('email.purged', { count: purged }));
                    await refresh();
                  })
                }
                testID="email-purge-raw"
              />
            ) : null}

            {view.devUpload ? (
              <Card title={t('email.devTitle')} testID="email-dev">
                <Text variant="caption" color="textMuted">
                  {t('email.devBody')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button
                    label={t('email.devDemo')}
                    size="sm"
                    icon="flask-outline"
                    loading={busy === 'demo'}
                    onPress={() =>
                      void run('demo', async () => {
                        showOutcome(await captureSetupApi.devInboundRaw(demoEmailRaw(view.address)));
                        await refresh();
                      })
                    }
                    testID="email-dev-demo"
                  />
                  <Button
                    label={t('email.devUpload')}
                    size="sm"
                    variant="secondary"
                    icon="cloud-upload-outline"
                    loading={busy === 'upload'}
                    onPress={() =>
                      void run('upload', async () => {
                        const picked = await DocumentPicker.getDocumentAsync({ type: ['message/rfc822', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
                        const asset = picked.canceled ? null : picked.assets[0];
                        if (!asset) return;
                        showOutcome(await captureSetupApi.devInboundFile(await fileForm({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType, file: asset.file ?? null }, 'file')));
                        await refresh();
                      })
                    }
                    testID="email-dev-upload"
                  />
                </View>
              </Card>
            ) : null}
          </>
        )}
      </QueryState>
    </Screen>
  );
}
