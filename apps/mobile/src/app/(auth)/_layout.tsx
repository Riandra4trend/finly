import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BrandPanel } from '@/features/auth/BrandPanel';
import { useLayout } from '@/ui';

export default function AuthLayout() {
  const { windowClass } = useLayout();
  const stack = <Stack screenOptions={{ headerShown: false }} />;
  // Desktop: the brand panel on the left, the sign-in steps on the right.
  if (windowClass !== 'expanded') return stack;
  return (
    <View style={styles.row}>
      <BrandPanel />
      <View style={styles.form}>{stack}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  form: { flex: 1, maxWidth: 640 },
});
