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
  const fixedFrame = document.body.kind === 'pdf' || document.body.kind === 'embed';
  const heightClass = fixedFrame
    ? document.markdown
      ? 'min-h-[40rem]'
      : 'h-[calc(100vh-9rem)] min-h-[32rem]'
    : '';
  return (
    <div className={`flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-lg ${heightClass}`}>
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

        {(document.body.kind === 'pdf' || document.body.kind === 'embed') && (
          <Button asChild variant="outline" className="h-11 sm:h-9" onClick={() => void haptic.press()}>
            <a
              href={document.body.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={document.body.kind === 'pdf' ? 'Open PDF in a new tab' : 'Open original resource in a new tab'}
            >
              <ExternalLink /> <span className="hidden sm:inline">{document.body.kind === 'pdf' ? 'Open PDF' : 'Open original'}</span>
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

      {document.markdown && (
        <div className={`overflow-y-auto rounded-xl border bg-card ${fixedFrame ? 'max-h-[40vh] shrink-0' : 'max-h-[calc(100vh-14rem)]'}`}>
          <RichTextViewer markdown={document.markdown} />
        </div>
      )}

      {document.body.kind === 'link' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-4">
          <div className="min-w-0 space-y-1">
            {document.body.previewUnavailable && (
              <>
                <p className="text-sm font-medium text-foreground">Can&apos;t preview this doc</p>
                <p className="text-xs text-muted-foreground">
                  It may require signing in to your Ashoka Google account or disallow embedding.
                </p>
              </>
            )}
            <span className="block break-all text-sm text-muted-foreground">{new URL(document.body.url).host}</span>
          </div>
          <Button asChild onClick={() => void haptic.press()}>
            <a href={document.body.url} target="_blank" rel="noopener noreferrer">
              Open resource <ExternalLink />
            </a>
          </Button>
        </div>
      ) : (
        <div className={`overflow-hidden rounded-xl border bg-muted ${fixedFrame ? (document.markdown ? 'h-[calc(100vh-16rem)] min-h-[28rem]' : 'min-h-0 flex-1') : 'max-h-[calc(100vh-14rem)] overflow-y-auto bg-card'}`}>
          {document.body.kind === 'content' ? (
            <RichTextViewer markdown={document.body.markdown} />
          ) : (
            <iframe
              src={document.body.kind === 'embed' ? document.body.embedUrl : document.body.url}
              title={`Preview of ${document.title}`}
              className="size-full"
              allow="fullscreen"
            />
          )}
        </div>
      )}
    </div>
  );
}
