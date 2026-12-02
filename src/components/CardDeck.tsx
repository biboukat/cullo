import React, { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import type { IndexedAsset, SwipeActionType } from '../types/media';
import { SwipeCard } from './SwipeCard';

interface CardDeckProps {
  /** At most 3 assets (Current, Next, Back) passed from useSwipeQueue. */
  visibleAssets: IndexedAsset[];
  undoEntranceAction: SwipeActionType | null;
  programmaticSwipe: { assetId: string; action: SwipeActionType } | null;
  swipesEnabled?: boolean;
  onSwipeBlocked?: () => void;
  onCommitSwipe: (assetId: string, action: SwipeActionType) => void;
}

export function CardDeck({
  visibleAssets,
  undoEntranceAction,
  programmaticSwipe,
  swipesEnabled = true,
  onSwipeBlocked,
  onCommitSwipe,
}: CardDeckProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const dragProgress = useSharedValue(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    }
  };

  // Render in reverse order (Back -> Next -> Current) so Current sits on top cleanly
  const cardsToRender = visibleAssets.slice(0, 3);

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {size.width > 0 &&
        size.height > 0 &&
        [...cardsToRender].reverse().map((asset) => {
          const stackIndex = cardsToRender.findIndex((a) => a.id === asset.id);
          return (
            <SwipeCard
              key={asset.id}
              asset={asset}
              stackIndex={stackIndex}
              cardWidth={size.width}
              cardHeight={size.height}
              dragProgress={dragProgress}
              undoEntranceAction={stackIndex === 0 ? undoEntranceAction : null}
              programmaticSwipe={stackIndex === 0 ? programmaticSwipe : null}
              swipesEnabled={swipesEnabled}
              onSwipeBlocked={onSwipeBlocked}
              onCommitSwipe={onCommitSwipe}
            />
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
