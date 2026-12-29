'use client';

import { Skeleton } from '@/components/ui/skeleton';
import type { WikiSummary } from '../types';
import { DocumentCard } from './document-card';

const GRID_CLASS = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(14rem,calc((100%_-_1.5rem)/3))),1fr))] gap-3';

interface DocumentGridProps {
  documents: WikiSummary[];
  favouriteIds: ReadonlySet<string>;
  list: boolean;
  onOpen: (document: WikiSummary) => void;
  onToggleFavourite: (document: WikiSummary) => void;
}

export function DocumentGrid({ documents, favouriteIds, list, onOpen, onToggleFavourite }: DocumentGridProps) {
  return (
    <div className={list ? "divide-y overflow-hidden rounded-xl border bg-card" : GRID_CLASS}>
      {documents.map((document, index) => (
        <DocumentCard
          key={document.id}
          document={document}
          favourited={favouriteIds.has(document.id)}
          list={list}
          onOpen={onOpen}
          onToggleFavourite={onToggleFavourite}
          isFirst={index === 0}
        />
      ))}
    </div>
  );
}

/** Same grid and card height as the real thing, so nothing shifts when it lands. */
export function DocumentGridSkeleton() {
  return (
    <div className={GRID_CLASS} aria-busy="true">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex min-h-28 flex-col overflow-hidden rounded-xl border bg-card">
          <div className="space-y-1.5 p-3">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
