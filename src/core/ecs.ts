/**
 * Lightweight, allocation-conscious Entity-Component-System (ECS) core.
 * Numeric entity IDs allow deterministic snapshots & future MMO networking.
 */
export type EntityId = number;

export interface TransformComp {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  z: number; // 0 = ground, 1 = air plane, >1 = above camera
}

export interface HealthComp {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldDelay: number;
  pips?: number;
  maxPips?: number;
  invuln: number;
  flash: number;
  poisonTimer: number;
  poisonTick: number;
  poisonDps: number;
}

export interface EcsStore<T> {
  readonly map: Map<EntityId, T>;
  set(id: EntityId, data: T): void;
  get(id: EntityId): T | undefined;
  has(id: EntityId): boolean;
  delete(id: EntityId): void;
  clear(): void;
}

export function createStore<T>(): EcsStore<T> {
  const map = new Map<EntityId, T>();
  return {
    map,
    set: (id, data) => { map.set(id, data); },
    get: (id) => map.get(id),
    has: (id) => map.has(id),
    delete: (id) => { map.delete(id); },
    clear: () => { map.clear(); }
  };
}

export class EcsWorld {
  private nextId = 1;
  private readonly alive = new Set<EntityId>();
  private readonly stores: EcsStore<unknown>[] = [];

  registerStore<T>(store: EcsStore<T>): EcsStore<T> {
    this.stores.push(store as EcsStore<unknown>);
    return store;
  }

  createEntity(): EntityId {
    const id = this.nextId++;
    this.alive.add(id);
    return id;
  }

  destroyEntity(id: EntityId): void {
    if (!this.alive.delete(id)) return;
    for (let i = 0; i < this.stores.length; i++) {
      this.stores[i].delete(id);
    }
  }

  isAlive(id: EntityId): boolean {
    return this.alive.has(id);
  }

  get entityCount(): number {
    return this.alive.size;
  }

  clear(): void {
    this.alive.clear();
    for (let i = 0; i < this.stores.length; i++) {
      this.stores[i].clear();
    }
  }
}
