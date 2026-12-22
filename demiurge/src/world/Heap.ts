/** Binary min-heap of (key, value) pairs over typed arrays: no allocation after construction. */
export class Heap {
  size = 0;
  /** Key of the last popped item. */
  key = 0;
  private readonly keys: Float32Array;
  private readonly values: Int32Array;

  constructor(capacity: number) {
    this.keys = new Float32Array(capacity + 1);
    this.values = new Int32Array(capacity + 1);
  }

  clear(): void {
    this.size = 0;
  }

  push(key: number, value: number): void {
    const { keys, values } = this;
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (keys[parent] <= key) break;
      keys[i] = keys[parent];
      values[i] = values[parent];
      i = parent;
    }
    keys[i] = key;
    values[i] = value;
  }

  pop(): number {
    const { keys, values } = this;
    const top = values[0];
    this.key = keys[0];
    const n = --this.size;
    const key = keys[n];
    const value = values[n];
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= n) break;
      if (child + 1 < n && keys[child + 1] < keys[child]) child++;
      if (keys[child] >= key) break;
      keys[i] = keys[child];
      values[i] = values[child];
      i = child;
    }
    keys[i] = key;
    values[i] = value;
    return top;
  }
}
