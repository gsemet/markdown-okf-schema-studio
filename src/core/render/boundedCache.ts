/**
 * A small least-recently-used cache bounded by entry count and by total cost (characters of key
 * plus value), for results that depend only on their key's content: highlighted code, typeset
 * maths, the first heading of a document. A hit never goes stale, so there is nothing to
 * invalidate; the bounds keep a long editing session from growing the heap.
 *
 * A cache that holds the parts of a document is also told when a render of it starts and ends
 * (`startRender`), so that a document larger than the bounds does not evict the parts it reads next:
 *
 * - nothing is evicted while a render runs, and no entry is refused for its cost;
 * - when the render ends, every entry it read or wrote stays, whatever their number or size;
 * - the other entries are then evicted, least recently used first, until they alone fit the bounds;
 * - renders that overlap count as one: eviction waits until none runs, and what any of them used stays;
 * - a render that read and wrote nothing evicts nothing, so the last render that did stays whole.
 *
 * So such a cache holds at most the entries of the last render that used it, plus its bounds. A
 * cache that is never told of a render evicts inside each `set`.
 */
export class BoundedCache<V> {
  private readonly entries = new Map<string, { value: V; cost: number }>();

  private totalCost = 0;

  /** The renders that run now. */
  private renders = 0;

  /** The keys those renders read or wrote. */
  private readonly used = new Set<string>();

  public constructor(
    private readonly maxEntries: number,
    private readonly maxCost: number,
    private readonly costOf: (key: string, value: V) => number = (key) => key.length,
  ) {}

  public get size(): number {
    return this.entries.size;
  }

  /** Starts a render; the caller calls the returned function once, when the render ends or fails. */
  public startRender(): () => void {
    this.renders += 1;
    return () => {
      this.renders -= 1;
      if (this.renders === 0) this.endRenders();
    };
  }

  public get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (entry === undefined) return undefined;
    // Re-insert so the Map order stays least- to most-recently used.
    this.entries.delete(key);
    this.entries.set(key, entry);
    if (this.renders > 0) this.used.add(key);
    return entry.value;
  }

  public set(key: string, value: V): void {
    const cost = this.costOf(key, value);
    if (this.renders === 0 && cost > this.maxCost) return;
    const existing = this.entries.get(key);
    if (existing) {
      this.totalCost -= existing.cost;
      this.entries.delete(key);
    }
    this.entries.set(key, { value, cost });
    this.totalCost += cost;
    if (this.renders > 0) {
      this.used.add(key);
      return;
    }
    for (const [oldest, entry] of this.entries) {
      if (this.entries.size <= this.maxEntries && this.totalCost <= this.maxCost) break;
      this.delete(oldest, entry.cost);
    }
  }

  public clear(): void {
    this.entries.clear();
    this.used.clear();
    this.totalCost = 0;
  }

  private delete(key: string, cost: number): void {
    this.entries.delete(key);
    this.totalCost -= cost;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-015
  // @implements_req SwRS-MDOKFSTUDIO-GFM-007
  /** Evicts, among the entries the renders did not use, what does not fit the bounds. */
  private endRenders(): void {
    if (this.used.size === 0) return;
    let count = 0;
    let cost = 0;
    for (const [key, entry] of this.entries) {
      if (this.used.has(key)) continue;
      // It can never fit: it goes first, so that it does not push the smaller entries out.
      if (entry.cost > this.maxCost) {
        this.delete(key, entry.cost);
      } else {
        count += 1;
        cost += entry.cost;
      }
    }
    for (const [key, entry] of this.entries) {
      if (count <= this.maxEntries && cost <= this.maxCost) break;
      if (this.used.has(key)) continue;
      this.delete(key, entry.cost);
      count -= 1;
      cost -= entry.cost;
    }
    this.used.clear();
  }
}
