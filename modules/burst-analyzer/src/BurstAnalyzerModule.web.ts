import { registerWebModule, NativeModule } from 'expo';
import type { BurstScoreResult } from './BurstAnalyzer.types';

class BurstAnalyzerModule extends NativeModule<{}> {
  async analyzeBurstGroup(assetIds: string[]): Promise<BurstScoreResult[]> {
    return assetIds.map((assetId) => ({
      assetId,
      score: 0,
      sharpnessScore: 0,
      faceCount: 0,
      faceQuality: null,
    }));
  }

  async getVideoThumbnail(
    _assetId: string,
    _maxDimension: number,
  ): Promise<string | null> {
    return null;
  }
}

export default registerWebModule(BurstAnalyzerModule, 'BurstAnalyzer');
