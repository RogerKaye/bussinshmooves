import Phaser from 'phaser';
import { ALL_COLOR_IDS, BUBBLE_COLORS, BUBBLE_DIAMETER, BUBBLE_RADIUS } from './constants';

export function getBubbleTextureKey(colorId: string): string {
  return `bubble_${colorId}`;
}

/**
 * Procedurally draws glossy arcade bubble sprites (with subtle colorblind-friendly inner icons)
 * and particle textures so the game needs zero external image assets.
 */
export function generateGameTextures(scene: Phaser.Scene): void {
  const size = BUBBLE_DIAMETER + 4;
  const cx = size / 2;
  const cy = size / 2;
  const r = BUBBLE_RADIUS - 1;

  for (const colorId of ALL_COLOR_IDS) {
    const key = getBubbleTextureKey(colorId);
    if (scene.textures.exists(key)) continue;

    const def = BUBBLE_COLORS[colorId];
    const g = scene.add.graphics();

    // Outer shadow / dark base
    g.fillStyle(def.dark, 1);
    g.fillCircle(cx, cy, r);

    // Main body slightly offset up-left for 3D spherical shading
    g.fillStyle(def.main, 1);
    g.fillCircle(cx - 1.5, cy - 2, r - 2.5);

    // Inner bright glow
    g.fillStyle(def.light, 0.45);
    g.fillCircle(cx - 4, cy - 5, r * 0.62);

    // Crisp rim outline
    g.lineStyle(2, def.rim, 0.55);
    g.strokeCircle(cx, cy, r - 1);

    // Subtle colorblind-friendly center emblem
    g.fillStyle(0xffffff, 0.28);
    g.lineStyle(2, 0xffffff, 0.35);
    switch (def.symbol) {
      case 'circle':
        g.fillCircle(cx, cy + 2, 5);
        break;
      case 'diamond':
        g.fillPoints(
          [
            new Phaser.Geom.Point(cx, cy - 5),
            new Phaser.Geom.Point(cx + 6, cy + 1),
            new Phaser.Geom.Point(cx, cy + 7),
            new Phaser.Geom.Point(cx - 6, cy + 1),
          ],
          true
        );
        break;
      case 'triangle':
        g.fillTriangle(cx, cy - 5, cx + 6, cy + 6, cx - 6, cy + 6);
        break;
      case 'star':
        g.fillCircle(cx, cy + 1, 3.5);
        g.strokeCircle(cx, cy + 1, 7);
        break;
      case 'cross':
        g.fillRect(cx - 6, cy - 1, 12, 3.5);
        g.fillRect(cx - 1.75, cy - 5.25, 3.5, 12);
        break;
      case 'ring':
        g.strokeCircle(cx, cy + 1, 6);
        break;
    }

    // Specular glossy highlight (top-left)
    g.fillStyle(0xffffff, 0.85);
    g.fillEllipse(cx - r * 0.34, cy - r * 0.36, r * 0.46, r * 0.28);

    // Secondary small pinpoint highlight
    g.fillStyle(0xffffff, 0.5);
    g.fillCircle(cx - r * 0.12, cy - r * 0.54, 2.2);

    g.generateTexture(key, size, size);
    g.destroy();
  }

  // Soft white spark particle for pop bursts
  if (!scene.textures.exists('spark')) {
    const g = scene.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 6);
    g.generateTexture('spark', 12, 12);
    g.destroy();
  }
}
