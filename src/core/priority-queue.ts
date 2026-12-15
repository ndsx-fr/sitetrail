/** Binary min-heap: O(log n) push and pop instead of sorting the whole queue per page. */
export class PriorityQueue<T> {
  private readonly heap: T[] = [];

  constructor(private readonly priority: (item: T) => number) {}

  get size(): number {
    return this.heap.length;
  }

  push(item: T): void {
    const heap = this.heap;
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.priority(heap[parent] as T) <= this.priority(heap[i] as T)) break;
      [heap[parent], heap[i]] = [heap[i] as T, heap[parent] as T];
      i = parent;
    }
  }

  pop(): T | undefined {
    const heap = this.heap;
    const top = heap[0];
    const last = heap.pop();
    if (heap.length === 0 || last === undefined) return top;
    heap[0] = last;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      let smallest = i;
      if (left < heap.length && this.priority(heap[left] as T) < this.priority(heap[smallest] as T))
        smallest = left;
      if (
        right < heap.length &&
        this.priority(heap[right] as T) < this.priority(heap[smallest] as T)
      )
        smallest = right;
      if (smallest === i) break;
      [heap[smallest], heap[i]] = [heap[i] as T, heap[smallest] as T];
      i = smallest;
    }
    return top;
  }
}
