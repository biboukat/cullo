import { MediaSubtype, MediaType } from 'expo-media-library';
import BurstAnalyzer, {
  type BurstScoreResult,
} from '../../modules/burst-analyzer';
import {
  getBurstScoreCache,
  mergeBurstScoreCache,
  type CachedBurstScore,
} from '../storage/mmkv';
import type { BurstAssetScore, BurstGroup, IndexedAsset } from '../types/media';

const BURST_WINDOW_MS = 5_000;
const BATCH_ASSET_LIMIT = 24;

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Groups unreviewed photos taken within < 5 seconds of each other.
 * Minimum 2 photos per burst group.
 */
export function detectBurstClusters(
  photos: IndexedAsset[],
): IndexedAsset[][] {
  if (photos.length < 2) return [];

  const candidates = photos
    .filter(
      (a) =>
        a.mediaType === MediaType.IMAGE &&
        !a.mediaSubtypes.includes(MediaSubtype.SCREENSHOT),
    )
    .sort((a, b) => a.creationTimeMs - b.creationTimeMs);

  if (candidates.length < 2) return [];

  const clusters: IndexedAsset[][] = [];
  let current: IndexedAsset[] = [candidates[0]];

  for (let i = 1; i < candidates.length; i++) {
    const prev = current[current.length - 1];
    const curr = candidates[i];
    if (curr.creationTimeMs - prev.creationTimeMs < BURST_WINDOW_MS) {
      current.push(curr);
    } else {
      if (current.length >= 2) {
        clusters.push(current);
      }
      current = [curr];
    }
  }

  if (current.length >= 2) {
    clusters.push(current);
  }

  return clusters;
}

async function safeAnalyzeBatch(
  assetIds: string[],
): Promise<BurstScoreResult[]> {
  try {
    return await BurstAnalyzer.analyzeBurstGroup(assetIds);
  } catch {
    // Graceful fallback if running in an environment without the native module
    return assetIds.map((assetId) => ({
      assetId,
      score: 0,
      sharpnessScore: 0,
      faceCount: 0,
      faceQuality: null,
    }));
  }
}

/**
 * Scores detected burst clusters using the native BurstAnalyzer module
 * in small background batches, caching results in MMKV.
 */
export async function analyzeAndBuildBurstGroups(
  unreviewedAssets: IndexedAsset[],
  options?: { isCancelled?: () => boolean; skipNativeAnalysis?: boolean },
): Promise<BurstGroup[]> {
  const clusters = detectBurstClusters(unreviewedAssets);
  if (clusters.length === 0) return [];

  const cache: Record<string, CachedBurstScore> = getBurstScoreCache();

  if (!options?.skipNativeAnalysis) {
    // Collect all uncached asset IDs across clusters
    const uncachedIds: string[] = [];
    for (const cluster of clusters) {
      for (const asset of cluster) {
        if (!(asset.id in cache)) {
          uncachedIds.push(asset.id);
        }
      }
    }

    // Score uncached assets in small batches
    for (let i = 0; i < uncachedIds.length; i += BATCH_ASSET_LIMIT) {
      if (options?.isCancelled?.()) {
        throw new Error('Burst analysis cancelled');
      }

      const batch = uncachedIds.slice(i, i + BATCH_ASSET_LIMIT);
      const scored = await safeAnalyzeBatch(batch);

      for (const item of scored) {
        cache[item.assetId] = {
          score: item.score,
          sharpnessScore: item.sharpnessScore,
          faceCount: item.faceCount,
          faceQuality: item.faceQuality,
        };
      }
      mergeBurstScoreCache(scored);

      await yieldToMainThread();
    }
  }

  const groups: BurstGroup[] = clusters.map((cluster, idx) => {
    let bestAssetId = cluster[0].id;
    let bestScore = -Infinity;

    for (const asset of cluster) {
      const s = cache[asset.id]?.score ?? 0;
      if (s > bestScore) {
        bestScore = s;
        bestAssetId = asset.id;
      }
    }

    const scoresById: Record<string, BurstAssetScore> = {};
    let reclaimableBytes = 0;

    for (const asset of cluster) {
      const cached = cache[asset.id] ?? {
        score: 0,
        sharpnessScore: 0,
        faceCount: 0,
        faceQuality: null,
      };
      const isBestShot = asset.id === bestAssetId;
      scoresById[asset.id] = {
        assetId: asset.id,
        ...cached,
        isBestShot,
      };
      if (!isBestShot) {
        reclaimableBytes += asset.estimatedBytes;
      }
    }

    return {
      id: `burst-${cluster[0].creationTimeMs}-${idx}`,
      assetIds: cluster.map((a) => a.id),
      bestAssetId,
      scoresById,
      reclaimableBytes,
      createdAtMs: cluster[0].creationTimeMs,
    };
  });

  // Sort newest burst groups first
  groups.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return groups;
}
