import type { FC, ReactElement } from 'react';

import { IconTile, useTheme } from '@/ui';

import { categoryIcon } from '../format';
import { lighten, withAlpha } from '../visuals';

type TCategoryTileProps = {
  /** Category icon code (from the server); a transfer shows the swap icon. */
  icon?: string | null;
  color?: string | null;
  transfer?: boolean;
  size?: number;
};

const DARK_TINT = 0.18;
const LIGHT_TINT = 0.14;
const DARK_LIGHTEN = 0.28;

/** The rounded category tile of the transaction rows and report lists. */
export const CategoryTile: FC<TCategoryTileProps> = (props): ReactElement => {
  const { colors, scheme } = useTheme();
  const base = props.transfer ? colors.info : (props.color ?? colors.textMuted);
  const dark = scheme === 'dark';
  return (
    <IconTile
      icon={props.transfer ? 'swap-horizontal' : categoryIcon(props.icon)}
      background={withAlpha(base, dark ? DARK_TINT : LIGHT_TINT)}
      color={dark ? lighten(base, DARK_LIGHTEN) : base}
      size={props.size}
    />
  );
};
