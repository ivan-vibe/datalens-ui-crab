import type {GetEntryResponse} from 'shared/schema';

import {getSdk} from './schematic-sdk';

// One-shot prefetch only: the promise is consumed by the first dashboard load.
// No TTL/result cache is kept after that, so stale entry data cannot leak into later visits.
const prefetchedEntries = new Map<string, Promise<GetEntryResponse | undefined>>();
const MAX_PREFETCHED_ENTRIES = 32;
/**
 * Warm the entry request on hover/focus. The dashboard page still loads through the normal
 * ActionPanel flow; this only removes the extra entry round-trip when the user clicks quickly.
 */
export function prefetchEntry(entryId: string): Promise<GetEntryResponse | undefined> {
    const cached = prefetchedEntries.get(entryId);
    if (cached) {
        return cached;
    }

    const promise = getSdk()
        .sdk.us.getEntry({entryId, includePermissionsInfo: true})
        .catch(() => undefined);

    // A long hover session over a big workbook must not grow the map forever.
    if (prefetchedEntries.size >= MAX_PREFETCHED_ENTRIES) {
        const oldestEntryId = prefetchedEntries.keys().next().value;
        if (oldestEntryId !== undefined) {
            prefetchedEntries.delete(oldestEntryId);
        }
    }
    prefetchedEntries.set(entryId, promise);
    promise.then((entry) => {
        if (!entry && prefetchedEntries.get(entryId) === promise) {
            prefetchedEntries.delete(entryId);
        }
    });

    return promise;
}

export function getPrefetchedEntry(entryId: string): Promise<GetEntryResponse | undefined> | undefined {
    const promise = prefetchedEntries.get(entryId);
    if (!promise) {
        return undefined;
    }
    // Consume exactly once; subsequent visits perform a fresh entry request.
    prefetchedEntries.delete(entryId);
    return promise;
}
