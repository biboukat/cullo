import { NativeModule, requireNativeModule } from 'expo';
import type { BurstScoreResult } from './BurstAnalyzer.types';

declare class BurstAnalyzerModule extends NativeModule<{}> {
  analyzeBurstGroup(assetIds: string[]): Promise<BurstScoreResult[]>;
  getVideoThumbnail(
    assetId: string,
    maxDimension: number,
  ): Promise<string | null>;
}

export default requireNativeModule<BurstAnalyzerModule>('BurstAnalyzer');
