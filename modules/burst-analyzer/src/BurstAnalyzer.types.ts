export interface BurstScoreResult {
  assetId: string;
  /** Overall normalized quality score (higher is sharper/better). */
  score: number;
  /** Raw Laplacian variance sharpness metric. */
  sharpnessScore: number;
  /** Number of faces detected (0 if none or unsupported). */
  faceCount: number;
  /** Average Apple Vision face capture quality (0..1) when faces are present. */
  faceQuality: number | null;
}
