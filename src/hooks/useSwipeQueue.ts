import { useCallback, useEffect, useMemo, useState } from 'react';
import { Asset } from 'expo-media-library';
import {
  addReviewedId,
  appendSwipeHistory,
  getReviewedIds,
  getStagedDeleteMap,
  incrementFreeSwipesUsed,
  popSwipeHistory,
  removeReviewedId,
  stageAssetForDeletion,
  unstageAssetForDeletion,
} from '../storage/mmkv';
import type {
  IndexedAsset,
  SwipeActionRecord,
  SwipeActionType,
} from '../types/media';

function computeStagedTotals(map: Record<string, number>): {
  count: number;
  bytes: number;
} {
  let count = 0;
  let bytes = 0;
  for (const val of Object.values(map)) {
    count += 1;
    bytes += val;
  }
  return { count, bytes };
}

interface UseSwipeQueueParams {
  initialAssetIds: string[];
  assetsById: Record<string, IndexedAsset>;
}

export interface UseSwipeQueueResult {
  visibleAssets: IndexedAsset[];
  remainingCount: number;
  totalCount: number;
  completedCount: number;
  stagedCount: number;
  stagedBytes: number;
  canUndo: boolean;
  isFinished: boolean;
  commitSwipe: (assetId: string, action: SwipeActionType) => void;
  undoLastSwipe: () => SwipeActionRecord | null;
  refreshStagedTotals: () => void;
}

export function useSwipeQueue({
  initialAssetIds,
  assetsById,
}: UseSwipeQueueParams): UseSwipeQueueResult {
  const [remainingIds, setRemainingIds] = useState<string[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [undoStack, setUndoStack] = useState<SwipeActionRecord[]>([]);
  const [stagedTotals, setStagedTotals] = useState(() =>
    computeStagedTotals(getStagedDeleteMap()),
  );

  useEffect(() => {
    const reviewed = getReviewedIds();
    const staged = getStagedDeleteMap();
    const filtered = initialAssetIds.filter(
      (id) => !reviewed.has(id) && !(id in staged) && Boolean(assetsById[id]),
    );
    setRemainingIds(filtered);
    setTotalCount(filtered.length);
    setUndoStack([]);
    setStagedTotals(computeStagedTotals(staged));
  }, [initialAssetIds, assetsById]);

  const refreshStagedTotals = useCallback(() => {
    setStagedTotals(computeStagedTotals(getStagedDeleteMap()));
  }, []);

  const commitSwipe = useCallback(
    (assetId: string, action: SwipeActionType) => {
      const asset = assetsById[assetId];
      const estimatedBytes = asset?.estimatedBytes ?? 0;
      const wasFavorite = asset?.isFavorite ?? false;

      const record: SwipeActionRecord = {
        assetId,
        action,
        estimatedBytes,
        timestamp: Date.now(),
        wasFavorite,
      };

      // Persist immediately in MMKV
      if (action === 'STAGE_DELETE') {
        stageAssetForDeletion(assetId, estimatedBytes);
      } else if (action === 'KEEP') {
        addReviewedId(assetId);
      } else if (action === 'FAVORITE') {
        addReviewedId(assetId);
        // Toggle system favorite in the background without blocking UI
        void new Asset(assetId).setFavorite(true).catch(() => {
          // Ignore if OS/limited access prevents favorite mutation
        });
      }

      appendSwipeHistory(record);
      incrementFreeSwipesUsed();

      setRemainingIds((prev) =>
        prev[0] === assetId ? prev.slice(1) : prev.filter((id) => id !== assetId),
      );
      setUndoStack((prev) => [...prev, record]);
      setStagedTotals(computeStagedTotals(getStagedDeleteMap()));
    },
    [assetsById],
  );

  const undoLastSwipe = useCallback((): SwipeActionRecord | null => {
    if (undoStack.length === 0) {
      return null;
    }

    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    popSwipeHistory();

    if (last.action === 'STAGE_DELETE') {
      unstageAssetForDeletion(last.assetId);
    } else if (last.action === 'KEEP') {
      removeReviewedId(last.assetId);
    } else if (last.action === 'FAVORITE') {
      removeReviewedId(last.assetId);
      if (!last.wasFavorite) {
        void new Asset(last.assetId).setFavorite(false).catch(() => {
          // Ignore revert error
        });
      }
    }

    setRemainingIds((prev) =>
      prev.includes(last.assetId) ? prev : [last.assetId, ...prev],
    );
    setStagedTotals(computeStagedTotals(getStagedDeleteMap()));

    return last;
  }, [undoStack]);

  // Strictly mount at most 3 cards in the DOM (Current, Next, Back)
  const visibleAssets = useMemo(() => {
    const slice: IndexedAsset[] = [];
    for (let i = 0; i < Math.min(3, remainingIds.length); i++) {
      const asset = assetsById[remainingIds[i]];
      if (asset) slice.push(asset);
    }
    return slice;
  }, [remainingIds, assetsById]);

  const completedCount = Math.max(0, totalCount - remainingIds.length);

  return {
    visibleAssets,
    remainingCount: remainingIds.length,
    totalCount,
    completedCount,
    stagedCount: stagedTotals.count,
    stagedBytes: stagedTotals.bytes,
    canUndo: undoStack.length > 0,
    isFinished: totalCount > 0 && remainingIds.length === 0,
    commitSwipe,
    undoLastSwipe,
    refreshStagedTotals,
  };
}
