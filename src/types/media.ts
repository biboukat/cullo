import type { MediaSubtype, MediaType } from 'expo-media-library';

export type DeckCategory =
  | 'bursts'
  | 'month'
  | 'screenshots'
  | 'large-videos'
  | 'on-this-day';

export interface IndexedAsset {
  id: string;
  filename: string | null;
  mediaType: MediaType;
  width: number;
  height: number;
  duration: number;
  /** Creation timestamp in milliseconds since Unix epoch. */
  creationTimeMs: number;
  isFavorite: boolean;
  mediaSubtypes: MediaSubtype[];
  /** Estimated file size in bytes (computed from metadata without decoding files). */
  estimatedBytes: number;
}

export interface MediaDeck {
  id: string;
  title: string;
  subtitle: string;
  category: DeckCategory;
  assetIds: string[];
  coverAssetId: string | null;
  itemCount: number;
  estimatedBytes: number;
  /** Higher values sort earlier within the same category. */
  sortOrder: number;
}

export interface LibraryStats {
  totalAssets: number;
  totalPhotos: number;
  totalVideos: number;
  totalScreenshots: number;
  totalEstimatedBytes: number;
  stagedCount: number;
  stagedEstimatedBytes: number;
  reviewedCount: number;
}

export type SwipeActionType = 'KEEP' | 'STAGE_DELETE' | 'FAVORITE';

export interface SwipeActionRecord {
  assetId: string;
  action: SwipeActionType;
  estimatedBytes: number;
  timestamp: number;
  wasFavorite?: boolean;
}

export interface BurstAssetScore {
  assetId: string;
  score: number;
  sharpnessScore: number;
  faceCount: number;
  faceQuality: number | null;
  isBestShot: boolean;
}

export interface BurstGroup {
  id: string;
  assetIds: string[];
  bestAssetId: string;
  scoresById: Record<string, BurstAssetScore>;
  reclaimableBytes: number;
  createdAtMs: number;
}
