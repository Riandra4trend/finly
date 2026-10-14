import Ionicons from '@expo/vector-icons/Ionicons';
import type { FC, ReactElement } from 'react';
import { View } from 'react-native';

import type { IconName } from './Icon';

type TIconTileProps = {
  icon: IconName;
  /** Tile fill, usually a tinted colour. */
  background: string;
  /** Icon colour (data colours such as a category's come from the server). */
  color: string;
  size?: number;
  /** "square" for categories and actions, "round" for badges. */
  shape?: 'square' | 'round';
};

const DEFAULT_SIZE = 44;
const ICON_RATIO = 0.5;
const SQUARE_RADIUS_RATIO = 0.3;

/** A rounded tile with a centred icon, as in the category and action tiles of the redesign. */
export const IconTile: FC<TIconTileProps> = (props): ReactElement => {
  const size = props.size ?? DEFAULT_SIZE;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: props.shape === 'round' ? size / 2 : size * SQUARE_RADIUS_RATIO,
        backgroundColor: props.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={props.icon} size={Math.round(size * ICON_RATIO)} color={props.color} />
    </View>
  );
};
