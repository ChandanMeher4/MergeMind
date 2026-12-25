export const PIPELINE_STAGES = [
  { id: 'fetch', label: 'Fetch diff' },
  { id: 'chunk', label: 'Chunk files' },
  { id: 'rag', label: 'Retrieve context' },
  { id: 'analyze', label: 'Analyze changes' },
  { id: 'suggest', label: 'Generate suggestions' },
  { id: 'publish', label: 'Publish review' },
];

export function deriveStageIndex(progress = 0, status = '') {
  const s = (status || '').toLowerCase();
  if (s.includes('publish') || s.includes('final report') || progress >= 95) return 5;
  if (s.includes('inline') || s.includes('suggestion') || progress >= 90) return 4;
  if (s.includes('analyz') || progress >= 30) return 3;
  if (s.includes('summar') || progress >= 25) return 2;
  if (s.includes('prepar') || s.includes('chunk') || progress >= 20) return 1;
  if (progress > 0) return 0;
  return -1;
}
