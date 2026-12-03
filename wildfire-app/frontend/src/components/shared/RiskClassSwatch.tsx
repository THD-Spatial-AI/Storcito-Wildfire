import { useAccessibilityStore } from '@/features/settings/store/accessibility';
import { RISK_PALETTES } from '@/lib/riskPalette';

const INK = 'rgba(31,41,55,.8)';
const PATTERNS = [
  `radial-gradient(circle, ${INK} 1px, transparent 2px)`,
  `repeating-linear-gradient(0deg, ${INK} 0 2px, transparent 2px 12px)`,
  `repeating-linear-gradient(135deg, ${INK} 0 2px, transparent 2px 12px)`,
  `repeating-linear-gradient(45deg, ${INK} 0 2px, transparent 2px 12px), repeating-linear-gradient(135deg, ${INK} 0 2px, transparent 2px 12px)`,
  `repeating-linear-gradient(0deg, ${INK} 0 2px, transparent 2px 8px), repeating-linear-gradient(90deg, ${INK} 0 2px, transparent 2px 8px)`,
];

export function RiskClassSwatch({ level, className = '' }: { level: number; className?: string }) {
  const { palette, riskPatterns } = useAccessibilityStore();
  return <span aria-hidden className={`inline-block h-4 w-5 shrink-0 rounded border border-black/20 ${className}`}
    style={{ backgroundColor: RISK_PALETTES[palette][level - 1], backgroundImage: riskPatterns ? PATTERNS[level - 1] : undefined,
      backgroundSize: riskPatterns && level === 1 ? '12px 12px' : undefined }} />;
}
