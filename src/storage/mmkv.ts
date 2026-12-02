import { createMMKV, type MMKV } from 'react-native-mmkv';
import type { IndexedAsset, SwipeActionRecord } from '../types/media';

const STORAGE_ID = 'cullo-storage';

export const storage: MMKV = createMMKV({ id: STORAGE_ID });

const KEYS = {
  REVIEWED_IDS: 'reviewed_ids',
  STAGED_DELETE_MAP: 'staged_delete_map',
  SWIPE_HISTORY: 'swipe_history',
  FREE_SWIPES_USED: 'free_swipes_used',
  ONBOARDING_COMPLETE: 'onboarding_complete',
  TOTAL_RECLAIMED_BYTES: 'total_reclaimed_bytes',
  IS_PRO: 'is_pro',
  BURST_SCORE_CACHE: 'burst_score_cache',
  INDEXED_ASSETS_CACHE: 'indexed_assets_cache',
  INDEXED_SCREENSHOT_IDS_CACHE: 'indexed_screenshot_ids_cache',
} as const;

export const FREE_SWIPE_LIMIT = 200;

function readJson<T>(key: string, fallback: T): T {
  const raw = storage.getString(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  storage.set(key, JSON.stringify(value));
}

export function getReviewedIds(): Set<string> {
  const arr = readJson<string[]>(KEYS.REVIEWED_IDS, []);
  return new Set(arr);
}

export function addReviewedId(assetId: string): void {
  const set = getReviewedIds();
  set.add(assetId);
  writeJson(KEYS.REVIEWED_IDS, Array.from(set));
}

export function addReviewedIds(assetIds: string[]): void {
  if (assetIds.length === 0) return;
  const set = getReviewedIds();
  for (const id of assetIds) {
    set.add(id);
  }
  writeJson(KEYS.REVIEWED_IDS, Array.from(set));
}

export function removeReviewedId(assetId: string): void {
  const set = getReviewedIds();
  if (set.delete(assetId)) {
    writeJson(KEYS.REVIEWED_IDS, Array.from(set));
  }
}

export function getStagedDeleteMap(): Record<string, number> {
  return readJson<Record<string, number>>(KEYS.STAGED_DELETE_MAP, {});
}

export function stageAssetForDeletion(assetId: string, estimatedBytes: number): void {
  const map = getStagedDeleteMap();
  map[assetId] = estimatedBytes;
  writeJson(KEYS.STAGED_DELETE_MAP, map);
}

export function unstageAssetForDeletion(assetId: string): void {
  const map = getStagedDeleteMap();
  if (assetId in map) {
    delete map[assetId];
    writeJson(KEYS.STAGED_DELETE_MAP, map);
  }
}

export function clearStagedDeletions(assetIds?: string[]): void {
  if (!assetIds) {
    storage.remove(KEYS.STAGED_DELETE_MAP);
    return;
  }
  const map = getStagedDeleteMap();
  for (const id of assetIds) {
    delete map[id];
  }
  writeJson(KEYS.STAGED_DELETE_MAP, map);
}

export function getSwipeHistory(): SwipeActionRecord[] {
  return readJson<SwipeActionRecord[]>(KEYS.SWIPE_HISTORY, []);
}

export function appendSwipeHistory(record: SwipeActionRecord): void {
  const history = getSwipeHistory();
  history.push(record);
  // Cap persisted undo history to last 200 actions to keep MMKV reads fast
  const trimmed = history.length > 200 ? history.slice(-200) : history;
  writeJson(KEYS.SWIPE_HISTORY, trimmed);
}

export function popSwipeHistory(): SwipeActionRecord | undefined {
  const history = getSwipeHistory();
  const last = history.pop();
  if (last) {
    writeJson(KEYS.SWIPE_HISTORY, history);
  }
  return last;
}

export function getFreeSwipesUsed(): number {
  return storage.getNumber(KEYS.FREE_SWIPES_USED) ?? 0;
}

export function incrementFreeSwipesUsed(): number {
  const next = getFreeSwipesUsed() + 1;
  storage.set(KEYS.FREE_SWIPES_USED, next);
  return next;
}

export function hasCompletedOnboarding(): boolean {
  return storage.getBoolean(KEYS.ONBOARDING_COMPLETE) ?? false;
}

export function setOnboardingComplete(value: boolean): void {
  storage.set(KEYS.ONBOARDING_COMPLETE, value);
}

export function getTotalReclaimedBytes(): number {
  return storage.getNumber(KEYS.TOTAL_RECLAIMED_BYTES) ?? 0;
}

export function addReclaimedBytes(bytes: number): number {
  const next = getTotalReclaimedBytes() + Math.max(0, bytes);
  storage.set(KEYS.TOTAL_RECLAIMED_BYTES, next);
  return next;
}

export function getIsPro(): boolean {
  return storage.getBoolean(KEYS.IS_PRO) ?? false;
}

export function setIsPro(value: boolean): void {
  storage.set(KEYS.IS_PRO, value);
}

export function hasReachedFreeSwipeLimit(): boolean {
  return !getIsPro() && getFreeSwipesUsed() >= FREE_SWIPE_LIMIT;
}

export interface CachedBurstScore {
  score: number;
  sharpnessScore: number;
  faceCount: number;
  faceQuality: number | null;
}

export function getBurstScoreCache(): Record<string, CachedBurstScore> {
  return readJson<Record<string, CachedBurstScore>>(
    KEYS.BURST_SCORE_CACHE,
    {},
  );
}

export function mergeBurstScoreCache(
  entries: Array<{ assetId: string } & CachedBurstScore>,
): void {
  if (entries.length === 0) return;
  const cache = getBurstScoreCache();
  for (const entry of entries) {
    cache[entry.assetId] = {
      score: entry.score,
      sharpnessScore: entry.sharpnessScore,
      faceCount: entry.faceCount,
      faceQuality: entry.faceQuality,
    };
  }
  writeJson(KEYS.BURST_SCORE_CACHE, cache);
}

export function getCachedIndexedAssets(): IndexedAsset[] {
  return readJson<IndexedAsset[]>(KEYS.INDEXED_ASSETS_CACHE, []);
}

export function setCachedIndexedAssets(assets: IndexedAsset[]): void {
  writeJson(KEYS.INDEXED_ASSETS_CACHE, assets);
}

export function getCachedScreenshotIds(): string[] {
  return readJson<string[]>(KEYS.INDEXED_SCREENSHOT_IDS_CACHE, []);
}

export function setCachedScreenshotIds(ids: string[]): void {
  writeJson(KEYS.INDEXED_SCREENSHOT_IDS_CACHE, ids);
}
