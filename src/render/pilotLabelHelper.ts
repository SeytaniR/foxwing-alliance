import { Container, Text } from 'pixi.js';

/**
 * Cached PixiJS nameplate group for allied & enemy aircraft pilots.
 * Updates text/fill strictly on change to eliminate per-frame canvas rasterization spikes.
 */
export class PilotLabelGroup {
  readonly container = new Container();
  private readonly map = new Map<number, Text>();

  set(id: number, x: number, y: number, text: string, color: string, alpha = 0.92): void {
    let tx = this.map.get(id);
    if (!tx) {
      tx = new Text({
        text,
        resolution: 2,
        style: {
          fontFamily: 'sans-serif',
          fontSize: 16,
          fontWeight: '800',
          fill: color,
          stroke: { color: '#071018', width: 3.6 }
        }
      });
      tx.anchor.set(0.5, 0);
      this.map.set(id, tx);
      this.container.addChild(tx);
    } else {
      if (tx.text !== text) tx.text = text;
      if (tx.style.fill !== color) tx.style.fill = color;
    }
    tx.visible = true;
    tx.alpha = alpha;
    tx.position.set(x, y);
  }

  prune(seen: Set<number>): void {
    for (const [id, tx] of this.map) {
      if (!seen.has(id)) {
        tx.parent?.removeChild(tx);
        tx.destroy();
        this.map.delete(id);
      }
    }
  }

  hideAll(): void {
    for (const tx of this.map.values()) tx.visible = false;
  }
}
