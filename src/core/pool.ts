/**
 * Generic Object Pool (Rule 12): mandatory for enemies, projectiles, and particles
 * to eliminate garbage-collection frame spikes on mobile devices.
 */
export interface Poolable {
  active: boolean;
}

export class ObjectPool<T extends Poolable> {
  readonly items: T[] = [];
  private readonly freeList: T[] = [];
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  readonly maxSize: number;

  constructor(initial: number, maxSize: number, factory: () => T, resetFn: (item: T) => void) {
    this.maxSize = maxSize;
    this.factory = factory;
    this.resetFn = resetFn;
    for (let i = 0; i < initial; i++) {
      const obj = this.factory();
      obj.active = false;
      this.items.push(obj);
      this.freeList.push(obj);
    }
  }

  acquire(): T | null {
    let obj = this.freeList.pop();
    if (!obj) {
      if (this.items.length >= this.maxSize) return null;
      obj = this.factory();
      this.items.push(obj);
    }
    this.resetFn(obj);
    obj.active = true;
    return obj;
  }

  release(obj: T): void {
    if (!obj.active) return;
    obj.active = false;
    this.freeList.push(obj);
  }

  releaseAll(): void {
    this.freeList.length = 0;
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
      this.freeList.push(this.items[i]);
    }
  }

  get activeCount(): number {
    return this.items.length - this.freeList.length;
  }
}
