// Categories (F11): the default Indonesian set plus the user's own, with
// sub-categories, icons and colours. Add, edit (defaults too, per user) and
// archive. System categories never appear here.
import { useT } from '@finly/i18n/react';
import type { CategoryView } from '@finly/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { invalidateMoney, moneyApi, useCategories } from '@/features/money/api';
import { CategoryIcon, Chip } from '@/features/money/components/Visuals';
import { moneyErrorMessage } from '@/features/money/errors';
import { CATEGORY_COLORS, CATEGORY_ICON_CODES, categoryName } from '@/features/money/format';
import { Badge, Button, Card, Divider, ListItem, QueryState, Screen, SegmentedControl, Sheet, SwitchRow, Text, TextField, toast, useTheme } from '@/ui';

type Kind = 'expense' | 'income';

interface Editing {
  category: CategoryView | null;
  kind: Kind;
}

function EditSheet({ editing, all, onClose }: { editing: Editing | null; all: CategoryView[]; onClose: () => void }) {
  const { t, locale } = useT('money');
  const { colors, spacing, radius } = useTheme();
  const c = editing?.category ?? null;
  const [nameId, setNameId] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [icon, setIcon] = useState('dots');
  const [color, setColor] = useState(CATEGORY_COLORS[0] ?? '#9E9E9E');
  const [parentId, setParentId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<Editing | null>(null);
  if (seen !== editing) {
    setSeen(editing);
    setNameId(c?.nameId ?? '');
    setNameEn(c?.nameEn ?? '');
    setIcon(c?.icon ?? 'dots');
    setColor(c?.color ?? CATEGORY_COLORS[0] ?? '#9E9E9E');
    setParentId(c?.parentId ?? null);
  }
  if (!editing) return null;
  const parents = all.filter((p) => p.kind === editing.kind && !p.parentId && !p.isSystem && !p.isArchived && p.id !== c?.id);
  const canChangeParent = !c || !c.isDefault;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await invalidateMoney();
      toast.success(t('categories.saved'));
      onClose();
    } catch (error) {
      toast.error(moneyErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(() =>
      c
        ? moneyApi.updateCategory(c.id, { nameId: nameId.trim(), ...(nameEn.trim() ? { nameEn: nameEn.trim() } : {}), icon, color, ...(canChangeParent ? { parentId } : {}) })
        : moneyApi.createCategory({ kind: editing.kind, nameId: nameId.trim(), ...(nameEn.trim() ? { nameEn: nameEn.trim() } : {}), icon, color, parentId }),
    );

  return (
    <Sheet
      visible
      onClose={onClose}
      title={c ? t('categories.edit') : t('categories.add')}
      testID="category-edit-sheet"
      footer={
        <>
          <Button label={t('common:actions.save')} onPress={() => void save()} loading={busy} disabled={!nameId.trim()} fullWidth testID="category-save" />
          {c && !['lainnya', 'pemasukan_lainnya'].includes(c.code) ? (
            <Button
              label={c.isArchived ? t('categories.unarchive') : t('categories.archive')}
              variant="ghost"
              icon="archive-outline"
              onPress={() => void run(() => moneyApi.archiveCategory(c.id, !c.isArchived))}
              fullWidth
              testID="category-archive"
            />
          ) : null}
        </>
      }
    >
      <TextField label={t('categories.name')} value={nameId} onChangeText={setNameId} maxLength={40} testID="category-name" />
      <TextField label={t('categories.nameEn')} value={nameEn} onChangeText={setNameEn} maxLength={40} />
      {canChangeParent ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('categories.parent')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Chip label={t('categories.noParent')} selected={parentId === null} onPress={() => setParentId(null)} />
            {parents.map((p) => (
              <Chip key={p.id} label={categoryName(p, locale)} selected={parentId === p.id} onPress={() => setParentId(p.id)} />
            ))}
          </View>
        </View>
      ) : null}
      <Text variant="label" color="textMuted">
        {t('categories.icon')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {CATEGORY_ICON_CODES.map((code) => (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityLabel={code}
            accessibilityState={{ selected: icon === code }}
            onPress={() => setIcon(code)}
            style={{ padding: 4, borderRadius: radius.pill, borderWidth: 2, borderColor: icon === code ? colors.primary : 'transparent' }}
          >
            <CategoryIcon icon={code} color={color} size={36} />
          </Pressable>
        ))}
      </View>
      <Text variant="label" color="textMuted">
        {t('categories.color')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {CATEGORY_COLORS.map((hex) => (
          <Pressable
            key={hex}
            accessibilityRole="button"
            accessibilityLabel={hex}
            accessibilityState={{ selected: color === hex }}
            onPress={() => setColor(hex)}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: hex, borderWidth: 3, borderColor: color === hex ? colors.text : 'transparent' }}
          />
        ))}
      </View>
    </Sheet>
  );
}

export default function CategoriesScreen() {
  const { t, locale } = useT('money');
  const { spacing } = useTheme();
  const [kind, setKind] = useState<Kind>('expense');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const query = useCategories(true);

  return (
    <Screen
      title={t('categories.title')}
      back="/akun"
      testID="categories-screen"
      headerRight={<Button label={t('rules.title')} size="sm" variant="ghost" onPress={() => router.push('/categories/rules')} />}
      footer={<Button label={t('categories.add')} icon="add" onPress={() => setEditing({ category: null, kind })} fullWidth testID="categories-add" />}
    >
      <SegmentedControl<Kind>
        value={kind}
        onChange={setKind}
        options={[
          { value: 'expense', label: t('categories.expense') },
          { value: 'income', label: t('categories.income') },
        ]}
      />
      <QueryState query={query}>
        {(all) => {
          const visible = all.filter((c) => c.kind === kind && !c.isSystem && (showArchived || !c.isArchived));
          const ids = new Set(visible.map((c) => c.id));
          const parents = visible.filter((c) => !c.parentId || !ids.has(c.parentId));
          return (
            <Card padded={false}>
              {parents.map((p, i) => (
                <View key={p.id}>
                  {i > 0 ? <Divider /> : null}
                  <ListItem
                    left={<CategoryIcon icon={p.icon} color={p.color} />}
                    title={categoryName(p, locale)}
                    right={p.isArchived ? <Badge label={t('categories.archived')} /> : p.isDefault ? null : undefined}
                    onPress={() => setEditing({ category: p, kind })}
                    testID={`category-row-${p.code}`}
                  />
                  {visible
                    .filter((c) => c.parentId === p.id)
                    .map((child) => (
                      <View key={child.id} style={{ paddingLeft: spacing.xl }}>
                        <ListItem
                          left={<CategoryIcon icon={child.icon} color={child.color} size={28} />}
                          title={categoryName(child, locale)}
                          right={child.isArchived ? <Badge label={t('categories.archived')} /> : undefined}
                          onPress={() => setEditing({ category: child, kind })}
                          testID={`category-row-${child.code}`}
                        />
                      </View>
                    ))}
                </View>
              ))}
            </Card>
          );
        }}
      </QueryState>
      <Card padded={false}>
        <SwitchRow label={t('categories.showArchived')} value={showArchived} onValueChange={setShowArchived} icon="archive-outline" />
      </Card>
      <EditSheet editing={editing} all={query.data ?? []} onClose={() => setEditing(null)} />
    </Screen>
  );
}
