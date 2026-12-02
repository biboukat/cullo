import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addListener,
  presentPermissionsPicker,
  usePermissions,
  type PermissionResponse,
} from 'expo-media-library';
import {
  buildDecksFromAssets,
  getLatestMediaSignature,
  indexMediaLibrary,
  type IndexingProgress,
} from '../services/mediaIndexer';
import {
  getCachedIndexedAssets,
  getCachedScreenshotIds,
} from '../storage/mmkv';
import type {
  BurstGroup,
  IndexedAsset,
  LibraryStats,
  MediaDeck,
} from '../types/media';

const EMPTY_STATS: LibraryStats = {
  totalAssets: 0,
  totalPhotos: 0,
  totalVideos: 0,
  totalScreenshots: 0,
  totalEstimatedBytes: 0,
  stagedCount: 0,
  stagedEstimatedBytes: 0,
  reviewedCount: 0,
};

export interface UseMediaDecksResult {
  decks: MediaDeck[];
  burstGroups: BurstGroup[];
  assetsById: Record<string, IndexedAsset>;
  stats: LibraryStats;
  isIndexing: boolean;
  progress: IndexingProgress;
  error: string | null;
  permissionResponse: PermissionResponse | null;
  requestPermission: () => Promise<PermissionResponse>;
  openLimitedPicker: () => Promise<void>;
  refresh: (options?: { force?: boolean }) => Promise<void>;
}

export function useMediaDecks(): UseMediaDecksResult {
  const [permissionResponse, requestPermission] = usePermissions({
    writeOnly: false,
    granularPermissions: ['photo', 'video'],
  });

  const [decks, setDecks] = useState<MediaDeck[]>([]);
  const [burstGroups, setBurstGroups] = useState<BurstGroup[]>([]);
  const [assetsById, setAssetsById] = useState<Record<string, IndexedAsset>>(
    {},
  );
  const [stats, setStats] = useState<LibraryStats>(EMPTY_STATS);
  const [isIndexing, setIsIndexing] = useState(false);
  const [progress, setProgress] = useState<IndexingProgress>({
    loadedCount: 0,
    phase: 'done',
  });
  const [error, setError] = useState<string | null>(null);

  const runIdRef = useRef(0);

  const hydrateFromCache = useCallback(async (): Promise<boolean> => {
    const cachedAssets = getCachedIndexedAssets();
    if (cachedAssets.length === 0) {
      return false;
    }

    const screenshotIds = new Set(getCachedScreenshotIds());
    const result = await buildDecksFromAssets(cachedAssets, screenshotIds, {
      skipNativeBurstAnalysis: true,
    });

    setAssetsById(result.assetsById);
    setDecks(result.decks);
    setBurstGroups(result.burstGroups);
    setStats(result.stats);
    return true;
  }, []);

  const runFullIndexing = useCallback(async () => {
    const runId = ++runIdRef.current;
    const isCancelled = () => runId !== runIdRef.current;

    setIsIndexing(true);
    setError(null);
    setProgress({ loadedCount: 0, phase: 'scanning' });

    try {
      const result = await indexMediaLibrary({
        onProgress: (p) => {
          if (!isCancelled()) {
            setProgress(p);
          }
        },
        isCancelled,
      });

      if (!isCancelled()) {
        setAssetsById(result.assetsById);
        setDecks(result.decks);
        setBurstGroups(result.burstGroups);
        setStats(result.stats);
      }
    } catch (err) {
      if (!isCancelled()) {
        const message =
          err instanceof Error ? err.message : 'Failed to index media library';
        setError(message);
      }
    } finally {
      if (!isCancelled()) {
        setIsIndexing(false);
      }
    }
  }, []);

  const refresh = useCallback(
    async (options?: { force?: boolean }) => {
      if (options?.force) {
        await runFullIndexing();
        return;
      }

      const hydrated = await hydrateFromCache();
      if (!hydrated) {
        await runFullIndexing();
      }
    },
    [hydrateFromCache, runFullIndexing],
  );

  const isGranted = permissionResponse?.status === 'granted';

  useEffect(() => {
    if (!isGranted) {
      return;
    }

    let active = true;

    const init = async () => {
      const hydrated = await hydrateFromCache();
      if (!active) return;

      if (!hydrated) {
        await runFullIndexing();
        return;
      }

      // Lightweight differential check in background: only re-index if new media arrived
      const cached = getCachedIndexedAssets();
      const latest = await getLatestMediaSignature();
      if (!active) return;

      if (latest.latestId && latest.latestId !== cached[0]?.id) {
        await runFullIndexing();
      }
    };

    void init();

    const subscription = addListener(() => {
      void runFullIndexing();
    });

    return () => {
      active = false;
      runIdRef.current += 1;
      subscription.remove();
    };
  }, [isGranted, hydrateFromCache, runFullIndexing]);

  const openLimitedPicker = useCallback(async () => {
    await presentPermissionsPicker(['photo', 'video']);
    await runFullIndexing();
  }, [runFullIndexing]);

  return {
    decks,
    burstGroups,
    assetsById,
    stats,
    isIndexing,
    progress,
    error,
    permissionResponse,
    requestPermission,
    openLimitedPicker,
    refresh,
  };
}
