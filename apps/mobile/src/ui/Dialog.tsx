// Confirmation dialogs that work on web too (Alert.alert does not):
//   if (await confirm({ title: 'Hapus transaksi?', confirmLabel: 'Hapus', destructive: true })) …
// <DialogHost /> is mounted once in the root layout.
import { useT } from '@finly/i18n/react';
import { create } from 'zustand';

import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface DialogState {
  current: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null;
}

const useDialogStore = create<DialogState>()(() => ({ current: null }));

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    useDialogStore.getState().current?.resolve(false);
    useDialogStore.setState({ current: { ...options, resolve } });
  });
}

export function DialogHost() {
  const { t } = useT();
  const current = useDialogStore((s) => s.current);
  const close = (ok: boolean) => {
    current?.resolve(ok);
    useDialogStore.setState({ current: null });
  };
  return (
    <Sheet
      visible={current !== null}
      onClose={() => close(false)}
      title={current?.title}
      presentation="dialog"
      testID="confirm-dialog"
      footer={
        <>
          <Button
            label={current?.confirmLabel ?? t('actions.confirm')}
            variant={current?.destructive ? 'danger' : 'primary'}
            onPress={() => close(true)}
            fullWidth
            testID="confirm-dialog-ok"
          />
          <Button label={current?.cancelLabel ?? t('actions.cancel')} variant="ghost" onPress={() => close(false)} fullWidth />
        </>
      }
    >
      {current?.body ? (
        <Text variant="body" color="textMuted">
          {current.body}
        </Text>
      ) : null}
    </Sheet>
  );
}
