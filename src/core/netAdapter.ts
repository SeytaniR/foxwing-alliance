/**
 * Network transport abstraction (Rule 8).
 * Offline uses LocalTransport; future MMO mode plugs in RemoteTransport
 * pointing to the authoritative Node/TypeScript server on the Oracle VPS Free tier.
 */
export interface InputCommand {
  tick: number;
  hasDir: boolean;
  dirX: number;
  dirY: number;
  magnitude: number;
  boost: boolean;
  dash: boolean;
  special: boolean;
  skill1: boolean;
  skill2: boolean;
}

export interface SimulationTransport {
  readonly mode: 'offline' | 'online';
  sendCommand(cmd: InputCommand): void;
  disconnect(): void;
}

export class LocalTransport implements SimulationTransport {
  readonly mode = 'offline' as const;
  private latest: InputCommand = {
    tick: 0, hasDir: false, dirX: 1, dirY: 0, magnitude: 1,
    boost: false, dash: false, special: false, skill1: false, skill2: false
  };

  sendCommand(cmd: InputCommand): void {
    this.latest = cmd;
  }

  getLatest(): InputCommand {
    return this.latest;
  }

  disconnect(): void { /* no-op offline */ }
}

/**
 * Placeholder adapter for the future authoritative MMO server (Oracle Cloud Free VPS).
 */
export class RemoteTransportStub implements SimulationTransport {
  readonly mode = 'online' as const;
  constructor(public readonly endpoint: string) {}
  sendCommand(_cmd: InputCommand): void { /* Future WebSocket packet */ }
  disconnect(): void { /* Future socket close */ }
}
