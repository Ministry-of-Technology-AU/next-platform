'use client';

import { FileText, Link2, NotebookText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { WikiSummary } from '../types';
import { formatUpdated, tagStyle } from '../utils';
import { FavouriteButton } from './favourite-button';

interface DocumentCardProps {
  document: WikiSummary;
  favourited: boolean;
  list: boolean;
  onOpen: (document: WikiSummary) => void;
  onToggleFavourite: (document: WikiSummary) => void;
  isFirst?: boolean;
}

export function DocumentCard({ document, favourited, list, onOpen, onToggleFavourite, isFirst }: DocumentCardProps) {
  const Icon = document.kind === 'pdf' || document.kind === 'embed' ? FileText : document.kind === 'link' ? Link2 : NotebookText;

  return (
    <article
      data-tour-target={isFirst ? 'ashoka-wiki-document-card' : undefined}
      className={cn(
        'relative grid grid-cols-[auto_minmax(0,1fr)_auto] min-w-0 items-center gap-x-2 gap-y-2 bg-card transition-colors',
        list
          ? 'px-3 py-2 hover:bg-muted/40'
          : 'rounded-xl border p-3 hover:border-primary/40',
      )}
    >
      <span className={cn(
        'col-start-1 row-start-1 grid place-items-center rounded-lg border bg-muted/50',
        list ? 'row-span-2 size-9' : 'size-8',
      )}>
        <Icon aria-hidden className="size-5 text-muted-foreground" />
      </span>
      <h3 className="col-start-2 row-start-1 min-w-0 text-left! text-sm! font-semibold! leading-snug!">
        {/* Stretched button: the whole card opens the preview, the heart sits above it. */}
        <button
          type="button"
          onClick={() => {
            void haptic.press();
            onOpen(document);
          }}
          className="block w-full break-words text-left outline-none after:absolute after:inset-0 focus-visible:after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
        >
          {document.title}
        </button>
      </h3>
      <FavouriteButton
        title={document.title}
        favourited={favourited}
        onToggle={() => onToggleFavourite(document)}
        tourTarget={isFirst ? 'ashoka-wiki-favourite' : undefined}
        className={cn('relative z-10 col-start-3 row-start-1', list && 'row-span-2')}
      />
      <div className={cn(
        'flex min-w-0 flex-wrap items-center justify-between gap-2',
        list ? 'col-start-2 row-start-2' : 'col-span-full row-start-2 self-end',
      )}>
        <div className="flex flex-wrap gap-1">
          {document.tags.map((tag, index) => (
            <Badge key={tag} variant="outline" className={tagStyle(tag, index)}>
              {tag}
            </Badge>
          ))}
        </div>
        <time dateTime={document.updatedAt} className="ml-auto text-xs text-muted-foreground">
          {formatUpdated(document.updatedAt)}
        </time>
      </div>
    </article>
  );
}
