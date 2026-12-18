'use client';

import { ArrowLeft, ExternalLink, Share2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { sharePageLink } from '@/lib/share-page-link';
import { haptic } from '@/lib/haptics';
import type { WikiDocument } from '../types';
import { formatUpdated, tagStyle } from '../utils';
import { FavouriteButton } from './favourite-button';
import { RichTextViewer } from './rich-text-viewer';

interface PreviewPaneProps {
  document: WikiDocument;
  favourited: boolean;
  onToggleFavourite: () => void;
  onClose: () => void;
}

/** Full-width viewer. It takes the place of the card grid until it is closed. */
export function PreviewPane({ document, favourited, onToggleFavourite, onClose }: PreviewPaneProps) {
  return (
    <div className={`flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-lg ${document.body.kind === 'link' ? '' : 'h-[calc(100vh-9rem)] min-h-[32rem]'}`}>
      <div className="flex items-center flex-wrap gap-2">
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          <h2 className="text-left! break-words text-base! font-semibold! leading-snug! sm:text-lg!">{document.title}</h2>
        </div>

        <Button
          size="icon"
          variant="outline"
          className="rounded-full bg-background"
          aria-label="Share resource"
          title="Share resource"
          onClick={() => void sharePageLink(document.title, { doc: document.id }, 'Resource link copied')}
        >
          <Share2 />
        </Button>

        <FavouriteButton title={document.title} favourited={favourited} onToggle={onToggleFavourite} />

        {document.body.kind === 'pdf' && (
          <Button asChild variant="outline" className="h-11 sm:h-9" onClick={() => void haptic.press()}>
            <a href={document.body.url} target="_blank" rel="noopener noreferrer" aria-label="Open PDF in a new tab">
              <ExternalLink /> <span className="hidden sm:inline">Open PDF</span>
            </a>
          </Button>
        )}

        <Button
          variant="outline"
          className="h-11 sm:h-9"
          onClick={() => {
            void haptic.tap();
            onClose();
          }}
          aria-label="Close and go back to documents"
        >
          <ArrowLeft /> <span className="hidden sm:inline">Back</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {document.tags.map((tag, index) => (
          <Badge key={tag} variant="outline" className={tagStyle(tag, index)}>
            {tag}
          </Badge>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">Updated {formatUpdated(document.updatedAt)}</span>
      </div>

      <p className="-mt-2 text-sm text-muted-foreground">
        This resource was submitted by <span className="font-medium text-foreground">{document.submittedBy}</span>.
      </p>

      {document.body.kind === 'link' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-4">
          <span className="break-all text-sm">{new URL(document.body.url).host}</span>
          <Button asChild onClick={() => void haptic.press()}>
            <a href={document.body.url} target="_blank" rel="noopener noreferrer">
              Open resource <ExternalLink />
            </a>
          </Button>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-hidden rounded-xl border bg-muted">
          {document.body.kind === 'content' ? (
            <div className="size-full overflow-y-auto bg-card">
              <RichTextViewer markdown={document.body.markdown} />
            </div>
          ) : (
            <iframe src={document.body.url} title={`Preview of ${document.title}`} className="size-full" />
          )}
        </div>
      )}
    </div>
  );
}
