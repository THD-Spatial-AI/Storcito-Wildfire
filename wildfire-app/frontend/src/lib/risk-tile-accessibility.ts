import type TileWMS from 'ol/source/TileWMS';
import type ImageTile from 'ol/ImageTile';
import { RISK_PALETTES } from './riskPalette';
import { useAccessibilityStore, type RiskPalette } from '@/features/settings/store/accessibility';

const RGB_PALETTES = Object.fromEntries(Object.entries(RISK_PALETTES).map(([key, colours]) => [
  key, colours.map(colour => [1, 3, 5].map(offset => Number.parseInt(colour.slice(offset, offset + 2), 16))),
])) as Record<RiskPalette, number[][]>;

/** identify classified pixels */
export function riskClassForPixel(red: number, green: number, blue: number, alpha: number, palette: RiskPalette): number {
  if (alpha === 0) return 0;
  const index = RGB_PALETTES[palette].findIndex(rgb =>
    (rgb[0] - red) ** 2 + (rgb[1] - green) ** 2 + (rgb[2] - blue) ** 2 <= 144);
  return index < 0 ? 0 : index + 1;
}

/** distinct class patterns */
export function riskPatternAt(level: number, x: number, y: number): boolean {
  switch (level) {
    case 1: return (x % 12 - 6) ** 2 + (y % 12 - 6) ** 2 <= 2;
    case 2: return y % 12 < 2;
    case 3: return (x + y) % 12 < 2;
    case 4: return (x + y) % 12 < 2 || ((x - y) % 12 + 12) % 12 < 2;
    case 5: return x % 8 < 2 || y % 8 < 2;
    default: return false;
  }
}

type RiskImage = HTMLImageElement | HTMLCanvasElement | ImageBitmap | OffscreenCanvas;

/** decorate classified tiles */
export function decorateRiskImage(image: RiskImage): RiskImage {
  const { riskLabels, riskPatterns, palette } = useAccessibilityStore.getState();
  if (!riskLabels && !riskPatterns) return image;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) return image;
  try {
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const classes = new Uint8Array(canvas.width * canvas.height);
    const scale = Math.max(1, canvas.width / 256);
    for (let index = 0; index < classes.length; index++) {
      const offset = index * 4;
      const level = riskClassForPixel(pixels.data[offset], pixels.data[offset + 1], pixels.data[offset + 2], pixels.data[offset + 3], palette);
      classes[index] = level;
      if (riskPatterns && riskPatternAt(level, Math.floor(index % canvas.width / scale), Math.floor(Math.floor(index / canvas.width) / scale))) {
        pixels.data[offset] = 31;
        pixels.data[offset + 1] = 41;
        pixels.data[offset + 2] = 55;
      }
    }
    if (riskPatterns) context.putImageData(pixels, 0, 0);
    if (riskLabels) {
      context.font = `bold ${12 * scale}px sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 3 * scale;
      context.strokeStyle = '#ffffff';
      context.fillStyle = '#111827';
      const gap = Math.round(64 * scale);
      const radius = Math.round(9 * scale);
      for (let y = Math.floor(gap / 2); y < canvas.height - radius; y += gap) {
        for (let x = Math.floor(gap / 2); x < canvas.width - radius; x += gap) {
          const level = classes[y * canvas.width + x];
          if (!level) continue;
          let inside = true;
          for (let dy = -radius; dy <= radius && inside; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
              if (classes[(y + dy) * canvas.width + x + dx] !== level) { inside = false; break; }
            }
          }
          if (!inside) continue;
          context.strokeText(String(level), x, y);
          context.fillText(String(level), x, y);
        }
      }
    }
    return canvas;
  } catch {
    return image;
  }
}

/** accessible wms tiles */
export function configureRiskTileAccessibility(source: TileWMS): void {
  source.setTileLoadFunction((tile, url) => {
    const target = (tile as ImageTile).getImage() as HTMLImageElement;
    const { riskLabels, riskPatterns } = useAccessibilityStore.getState();
    if (!riskLabels && !riskPatterns) { target.src = url; return; }
    const original = new Image();
    original.crossOrigin = 'anonymous';
    original.onload = () => {
      const decorated = decorateRiskImage(original);
      target.src = decorated instanceof HTMLCanvasElement ? decorated.toDataURL() : url;
    };
    original.onerror = () => { target.src = url; };
    original.src = url;
  });
}
