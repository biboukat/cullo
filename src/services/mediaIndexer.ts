import { Platform } from 'react-native';
import {
  Album,
  AssetField,
  MediaSubtype,
  MediaType,
  Query,
  type AssetMetadata,
} from 'expo-media-library';
import type {
  BurstGroup,
  IndexedAsset,
  LibraryStats,
  MediaDeck,
} from '../types/media';
import {
  getReviewedIds,
  getStagedDeleteMap,
  setCachedIndexedAssets,
  setCachedScreenshotIds,
} from '../storage/mmkv';
import { analyzeAndBuildBurstGroups } from './burstGrouper';

const PAGE_SIZE = 500;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export interface IndexingProgress {
  loadedCount: number;
  phase: 'scanning' | 'grouping' | 'done';
}

export interface IndexingResult {
  assetsById: Record<string, IndexedAsset>;
  decks: MediaDeck[];
  burstGroups: BurstGroup[];
  stats: LibraryStats;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function normalizeTimestampMs(raw: number | null): number {
  if (!raw || raw <= 0) return 0;
  // expo-media-library next returns timestamps in seconds on iOS/Android,
  // while legacy/some platforms may return milliseconds.
  return raw < 1_000_000_000_000 ? raw * 1000 : raw;
}

function normalizeDurationSeconds(raw: number | null): number {
  if (!raw || raw <= 0) return 0;
  // Android MediaStore returns video duration in milliseconds; iOS returns seconds.
  if (Platform.OS === 'android' || raw > 36_000) {
    return raw / 1000;
  }
  return raw;
}

function estimateAssetBytes(
  meta: AssetMetadata,
  durationSeconds: number,
): number {
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const pixels = width * height;

  if (meta.mediaType === MediaType.VIDEO) {
    const duration = Math.max(durationSeconds, 1);
    let bytesPerSecond = 750_000; // ~6 Mbps default (720p or unknown)
    if (pixels >= 3840 * 2160 * 0.9) {
      bytesPerSecond = 4_375_000; // ~35 Mbps (4K)
    } else if (pixels >= 1920 * 1080 * 0.9) {
      bytesPerSecond = 1_750_000; // ~14 Mbps (1080p)
    }
    return Math.round(duration * bytesPerSecond);
  }

  // Photo estimate (~0.28 bytes per pixel for compressed HEIC/JPEG, fallback 2.5 MB)
  if (pixels > 0) {
    return Math.max(250_000, Math.round(pixels * 0.28));
  }
  return 2_500_000;
}

async function fetchScreenshotAlbumIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  try {
    const album = await Album.get('Screenshots');
    if (album) {
      const assets = await album.getAssets();
      for (const a of assets) {
        ids.add(a.id);
      }
      return ids;
    }
  } catch {
    // Album.get throws or returns null on some devices if Screenshots album doesn't exist
  }

  try {
    const allAlbums = await Album.getAll();
    for (const album of allAlbums) {
      const title = await album.getTitle();
      if (title.toLowerCase() === 'screenshots') {
        const assets = await album.getAssets();
        for (const a of assets) {
          ids.add(a.id);
        }
      }
    }
  } catch {
    // Ignore album lookup errors
  }

  return ids;
}

function isScreenshotAsset(
  meta: Pick<AssetMetadata, 'id' | 'filename' | 'mediaSubtypes'>,
  screenshotAlbumIds: Set<string>,
): boolean {
  if (meta.mediaSubtypes?.includes(MediaSubtype.SCREENSHOT)) {
    return true;
  }
  if (screenshotAlbumIds.has(meta.id)) {
    return true;
  }
  const name = meta.filename?.toLowerCase() ?? '';
  return name.startsWith('screenshot') || name.includes('screen_shot');
}

export async function getLatestMediaSignature(): Promise<{
  latestId: string | null;
  latestCreationTime: number | null;
}> {
  try {
    const latest = await new Query()
      .within(AssetField.MEDIA_TYPE, [MediaType.IMAGE, MediaType.VIDEO])
      .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
      .limit(1)
      .exeForMetadata();
    if (latest.length === 0) {
      return { latestId: null, latestCreationTime: null };
    }
    return {
      latestId: latest[0].id,
      latestCreationTime: latest[0].creationTime,
    };
  } catch {
    return { latestId: null, latestCreationTime: null };
  }
}

export async function buildDecksFromAssets(
  indexedAssets: IndexedAsset[],
  screenshotAlbumIds: Set<string>,
  options?: {
    isCancelled?: () => boolean;
    skipNativeBurstAnalysis?: boolean;
  },
): Promise<IndexingResult> {
  const { isCancelled, skipNativeBurstAnalysis } = options ?? {};
  const reviewedIds = getReviewedIds();
  const stagedDeleteMap = getStagedDeleteMap();

  const assetsById: Record<string, IndexedAsset> = {};
  const now = new Date();
  const todayMonth = now.getMonth();
  const todayDate = now.getDate();
  const currentYear = now.getFullYear();

  const onThisDayIds: string[] = [];
  let onThisDayBytes = 0;

  const screenshotIds: string[] = [];
  let screenshotBytes = 0;

  const videoAssets: IndexedAsset[] = [];
  const unreviewedAssets: IndexedAsset[] = [];

  const monthGroups = new Map<
    string,
    { year: number; month: number; assetIds: string[]; estimatedBytes: number }
  >();

  let totalPhotos = 0;
  let totalVideos = 0;
  let totalScreenshots = 0;
  let totalEstimatedBytes = 0;

  for (let i = 0; i < indexedAssets.length; i++) {
    const indexed = indexedAssets[i];
    assetsById[indexed.id] = indexed;
    totalEstimatedBytes += indexed.estimatedBytes;

    if (indexed.mediaType === MediaType.VIDEO) {
      totalVideos += 1;
    } else {
      totalPhotos += 1;
    }

    const isShot = isScreenshotAsset(indexed, screenshotAlbumIds);
    if (isShot) {
      totalScreenshots += 1;
    }

    const isAlreadyHandled =
      reviewedIds.has(indexed.id) || indexed.id in stagedDeleteMap;

    if (!isAlreadyHandled) {
      unreviewedAssets.push(indexed);

      if (isShot) {
        screenshotIds.push(indexed.id);
        screenshotBytes += indexed.estimatedBytes;
      }

      if (indexed.mediaType === MediaType.VIDEO) {
        videoAssets.push(indexed);
      }

      const d = new Date(indexed.creationTimeMs);
      const year = d.getFullYear();
      const month = d.getMonth();
      const day = d.getDate();

      if (month === todayMonth && day === todayDate && year < currentYear) {
        onThisDayIds.push(indexed.id);
        onThisDayBytes += indexed.estimatedBytes;
      }

      const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
      let group = monthGroups.get(monthKey);
      if (!group) {
        group = { year, month, assetIds: [], estimatedBytes: 0 };
        monthGroups.set(monthKey, group);
      }
      group.assetIds.push(indexed.id);
      group.estimatedBytes += indexed.estimatedBytes;
    }
  }

  const burstGroups = await analyzeAndBuildBurstGroups(unreviewedAssets, {
    isCancelled,
    skipNativeAnalysis: skipNativeBurstAnalysis,
  });

  const decks: MediaDeck[] = [];

  if (burstGroups.length > 0) {
    const allBurstAssetIds = burstGroups.flatMap((g) => g.assetIds);
    const totalReclaimableBurstBytes = burstGroups.reduce(
      (sum, g) => sum + g.reclaimableBytes,
      0,
    );
    decks.push({
      id: 'smart-bursts',
      title: 'Smart Bursts',
      subtitle: `${burstGroups.length} burst groups`,
      category: 'bursts',
      assetIds: allBurstAssetIds,
      coverAssetId: burstGroups[0]?.bestAssetId ?? null,
      itemCount: burstGroups.length,
      estimatedBytes: totalReclaimableBurstBytes,
      sortOrder: 4,
    });
  }

  if (onThisDayIds.length > 0) {
    decks.push({
      id: 'smart-on-this-day',
      title: 'On This Day',
      subtitle: `${MONTH_NAMES[todayMonth]} ${todayDate} in past years`,
      category: 'on-this-day',
      assetIds: onThisDayIds,
      coverAssetId: onThisDayIds[0] ?? null,
      itemCount: onThisDayIds.length,
      estimatedBytes: onThisDayBytes,
      sortOrder: 3,
    });
  }

  if (screenshotIds.length > 0) {
    decks.push({
      id: 'smart-screenshots',
      title: 'Screenshots',
      subtitle: 'Receipts, memes & temporary captures',
      category: 'screenshots',
      assetIds: screenshotIds,
      coverAssetId: screenshotIds[0] ?? null,
      itemCount: screenshotIds.length,
      estimatedBytes: screenshotBytes,
      sortOrder: 2,
    });
  }

  if (videoAssets.length > 0) {
    videoAssets.sort((a, b) => b.estimatedBytes - a.estimatedBytes);
    const largeVideoIds = videoAssets.map((v) => v.id);
    const largeVideoBytes = videoAssets.reduce(
      (sum, v) => sum + v.estimatedBytes,
      0,
    );
    decks.push({
      id: 'smart-large-videos',
      title: 'Large Videos',
      subtitle: 'Sorted largest first to free space fast',
      category: 'large-videos',
      assetIds: largeVideoIds,
      coverAssetId: largeVideoIds[0] ?? null,
      itemCount: largeVideoIds.length,
      estimatedBytes: largeVideoBytes,
      sortOrder: 1,
    });
  }

  const sortedMonthEntries = Array.from(monthGroups.entries()).sort(
    ([, a], [, b]) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    },
  );

  for (const [key, group] of sortedMonthEntries) {
    const monthName = MONTH_NAMES[group.month];
    decks.push({
      id: `month-${key}`,
      title: `${monthName} ${group.year}`,
      subtitle: `${group.assetIds.length} ${group.assetIds.length === 1 ? 'item' : 'items'} to review`,
      category: 'month',
      assetIds: group.assetIds,
      coverAssetId: group.assetIds[0] ?? null,
      itemCount: group.assetIds.length,
      estimatedBytes: group.estimatedBytes,
      sortOrder: group.year * 100 + group.month,
    });
  }

  let stagedCount = 0;
  let stagedEstimatedBytes = 0;
  for (const bytes of Object.values(stagedDeleteMap)) {
    stagedCount += 1;
    stagedEstimatedBytes += bytes;
  }

  return {
    assetsById,
    decks,
    burstGroups,
    stats: {
      totalAssets: indexedAssets.length,
      totalPhotos,
      totalVideos,
      totalScreenshots,
      totalEstimatedBytes,
      stagedCount,
      stagedEstimatedBytes,
      reviewedCount: reviewedIds.size,
    },
  };
}

export async function indexMediaLibrary(options?: {
  onProgress?: (progress: IndexingProgress) => void;
  isCancelled?: () => boolean;
}): Promise<IndexingResult> {
  const { onProgress, isCancelled } = options ?? {};

  const screenshotAlbumIds = await fetchScreenshotAlbumIds();
  if (isCancelled?.()) {
    throw new Error('Indexing cancelled');
  }

  const allMetadata: AssetMetadata[] = [];
  let offset = 0;

  while (true) {
    if (isCancelled?.()) {
      throw new Error('Indexing cancelled');
    }

    const page = await new Query()
      .within(AssetField.MEDIA_TYPE, [MediaType.IMAGE, MediaType.VIDEO])
      .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
      .limit(PAGE_SIZE)
      .offset(offset)
      .exeForMetadata();

    if (page.length === 0) {
      break;
    }

    allMetadata.push(...page);
    offset += page.length;

    onProgress?.({ loadedCount: allMetadata.length, phase: 'scanning' });

    if (page.length < PAGE_SIZE) {
      break;
    }

    await yieldToMainThread();
  }

  if (isCancelled?.()) {
    throw new Error('Indexing cancelled');
  }

  onProgress?.({ loadedCount: allMetadata.length, phase: 'grouping' });
  await yieldToMainThread();

  const indexedAssets: IndexedAsset[] = allMetadata.map((meta) => {
    const creationTimeMs =
      normalizeTimestampMs(meta.creationTime) ||
      normalizeTimestampMs(meta.modificationTime) ||
      Date.now();
    const durationSeconds = normalizeDurationSeconds(meta.duration);
    const estimatedBytes = estimateAssetBytes(meta, durationSeconds);

    return {
      id: meta.id,
      filename: meta.filename,
      mediaType: meta.mediaType,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      duration: durationSeconds,
      creationTimeMs,
      isFavorite: meta.isFavorite,
      mediaSubtypes: meta.mediaSubtypes ?? [],
      estimatedBytes,
    };
  });

  setCachedIndexedAssets(indexedAssets);
  setCachedScreenshotIds(Array.from(screenshotAlbumIds));

  const result = await buildDecksFromAssets(indexedAssets, screenshotAlbumIds, {
    isCancelled,
    skipNativeBurstAnalysis: false,
  });

  onProgress?.({ loadedCount: allMetadata.length, phase: 'done' });
  return result;
}
