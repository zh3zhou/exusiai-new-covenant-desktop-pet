/** No arbitrary positions: native code owns anchor, speed, work area and expiry. */
export interface WanderHost {
  beginWander(direction: -1 | 1, speed: number): Promise<number>;
  stepWander(session: number): Promise<boolean>;
  cancelWander(session?: number): Promise<void>;
}

export class WanderSession {
  private generation = 0;
  private session: number | null = null;
  private steppingGeneration: number | null = null;
  constructor(private host: WanderHost) {}

  async begin(direction: -1 | 1, speed: number): Promise<boolean> {
    const generation = ++this.generation;
    const session = await this.host.beginWander(direction, speed);
    if (generation !== this.generation) {
      await this.host.cancelWander(session);
      return false;
    }
    this.session = session;
    return true;
  }

  async step(): Promise<boolean> {
    if (this.session === null || this.steppingGeneration === this.generation) return false;
    const generation = this.generation;
    this.steppingGeneration = generation;
    try {
      const active = await this.host.stepWander(this.session);
      return generation === this.generation && active;
    } finally {
      if (this.steppingGeneration === generation) this.steppingGeneration = null;
    }
  }

  async cancel(): Promise<void> {
    ++this.generation;
    const session = this.session;
    this.session = null;
    // Do not cancel an unrelated newer native session with a late token.
    if (session !== null) await this.host.cancelWander(session);
  }
}
