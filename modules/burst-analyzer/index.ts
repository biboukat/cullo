// Re-export the native module. On web, it will be resolved to BurstAnalyzerModule.web.ts
// and on native platforms to BurstAnalyzerModule.ts
export { default } from './src/BurstAnalyzerModule';
export * from './src/BurstAnalyzer.types';
