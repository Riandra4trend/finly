// /dev/kit: a gallery of the UI kit for feature streams and the smoke test.
// Development builds only.
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useStepUp } from '@/features/identity/useStepUp';
import { formatMoney } from '@/lib/money';
import {
  Amount,
  AmountInput,
  Avatar,
  Badge,
  Button,
  Card,
  confirm,
  Divider,
  EmptyState,
  ListItem,
  Screen,
  SegmentedControl,
  Sheet,
  SwitchRow,
  Text,
  TextField,
  toast,
  useTheme,
} from '@/ui';

export default function KitScreen() {
  const { spacing } = useTheme();
  const [amount, setAmount] = useState<number | null>(null);
  const [tab, setTab] = useState<'out' | 'in' | 'transfer'>('out');
  const [sheet, setSheet] = useState(false);
  const [on, setOn] = useState(true);
  const { requestStepUp } = useStepUp();
  if (!__DEV__) return <Redirect href="/beranda" />;
  return (
    <Screen title="UI kit" back="/akun" testID="kit-screen">
      <Card title="AmountInput">
        <AmountInput value={amount} onChange={setAmount} testID="kit-amount" />
        <Text testID="kit-amount-value">{amount === null ? 'null' : `${amount} (${formatMoney(amount)})`}</Text>
      </Card>
      <Card title="Amount">
        <Amount value={125000000} testID="kit-amount-display" />
        <Amount value={-5000000} tone="auto" />
        <Amount value={7500000} sign="always" tone="auto" />
        <Amount value="12500050" />
      </Card>
      <Card title="Controls">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'out', label: 'Pengeluaran' },
            { value: 'in', label: 'Pemasukan' },
            { value: 'transfer', label: 'Transfer' },
          ]}
        />
        <TextField label="Catatan" placeholder="Makan siang" hint="Opsional" />
        <TextField label="Dengan error" value="abc" error="Periksa kembali isian kamu." />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Badge label="Lunas" tone="positive" />
          <Badge label="Belum bayar" tone="negative" />
          <Badge label="Menunggu" tone="warning" />
          <Badge label="Info" tone="info" />
          <Badge label="Draft" />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Avatar name="Budi Santoso" />
          <Avatar name="Sari" size={32} />
          <Avatar name="Rina Wati" size={48} />
        </View>
      </Card>
      <Card padded={false} title="ListItem">
        <ListItem left="restaurant-outline" title="Makan malam" subtitle="BCA · 19:42" right={<Amount value={-12500000} tone="auto" />} />
        <Divider inset={spacing.lg} />
        <ListItem left={<Avatar name="Budi Santoso" size={36} />} title="Budi" subtitle="Utang ke kamu" chevron onPress={() => toast.show('Ditekan')} />
        <Divider inset={spacing.lg} />
        <SwitchRow icon="notifications-outline" label="Pengingat" hint="Kirim pengingat tagihan" value={on} onValueChange={setOn} />
        <Divider inset={spacing.lg} />
        <ListItem left="trash-outline" title="Hapus" destructive onPress={() => void confirm({ title: 'Hapus?', destructive: true, confirmLabel: 'Hapus' })} />
      </Card>
      <Card title="Buttons and overlays">
        <Button label="Primary" onPress={() => toast.success('Tersimpan')} testID="kit-toast" />
        <Button label="Secondary" variant="secondary" icon="add" onPress={() => setSheet(true)} />
        <Button label="Ghost" variant="ghost" onPress={() => toast.error('Gagal menyimpan')} />
        <Button label="Danger" variant="danger" onPress={() => void confirm({ title: 'Yakin?', body: 'Tidak bisa dibatalkan.', destructive: true })} />
        <Button label="Loading" loading />
        <Button label="Step-up (PIN)" variant="secondary" testID="kit-step-up" onPress={() => void requestStepUp().then(() => toast.success('OK')).catch(() => undefined)} />
      </Card>
      <Card>
        <EmptyState title="Belum ada data" body="Contoh tampilan kosong." action={{ label: 'Tambah', onPress: () => undefined }} />
      </Card>
      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Contoh sheet" footer={<Button label="Tutup" onPress={() => setSheet(false)} fullWidth />}>
        <Text>Isi sheet.</Text>
      </Sheet>
    </Screen>
  );
}
