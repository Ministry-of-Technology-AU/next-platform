import "server-only";

/**
 * Per-page lock for read-modify-write on a MeetCat record (availability saves now, bookings
 * later). In-process: the platform runs as one Next.js instance (PRD §13). Calls for the same
 * key run one after another; different keys don't wait on each other.
 */
const tails = new Map<string, Promise<unknown>>();

export async function withPageLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = tails.get(key) ?? Promise.resolve();
    const run = previous.then(task);
    const tail = run.catch(() => undefined);
    tails.set(key, tail);
    try {
        return await run;
    } finally {
        if (tails.get(key) === tail) tails.delete(key);
    }
}
