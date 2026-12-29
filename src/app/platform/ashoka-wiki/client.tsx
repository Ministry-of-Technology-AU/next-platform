'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { loadListing, loadPreview, loadTags } from './_server/actions';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, LayoutGrid, List, Share2, SlidersHorizontal, FolderOpen, Folders, Search, SearchX, X } from 'lucide-react';
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { CollaborationBanner } from '@/components/collaboration-banner';
import { TourStep } from '@/components/guided-tour';
import { collaborators } from './collaborators';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/use-mobile';
import { haptic } from '@/lib/haptics';
import { sharePageLink } from '@/lib/share-page-link';
import { DocumentGrid, DocumentGridSkeleton } from './_components/document-grid';
import { EmptyState } from './_components/empty-state';
import { FolderTree } from './_components/folder-tree';
import { PreviewPane } from './_components/preview-pane';
import { PAGE_SIZE, FAVOURITES_VIEW, type WikiData, type WikiDocument, type WikiPage, type WikiSummary } from './types';
import { loadFavourites, matchesResource, saveFavourites } from './utils';

const ALL_FILES = 'all-files';


function selectDocument(id: string | null) {
  const url = new URL(window.location.href);
  if (id) {
    url.searchParams.set('doc', id);
    window.history.pushState(null, '', url);
  } else if (url.searchParams.has('doc')) {
    url.searchParams.delete('doc');
    window.history.replaceState(null, '', url);
  }
}

function setCategoryParam(id: string | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete('doc');
  if (id) {
    url.searchParams.set('category', id);
  } else {
    url.searchParams.delete('category');
  }
  if (url.toString() !== window.location.href) {
    window.history.pushState(null, '', url);
  }
}

export function PlatformResourcesClient({ initialData }: { initialData: WikiData | null }) {
  const { folders = [], samples } = initialData ?? {};
  const searchParams = useSearchParams();
  const selectedId = searchParams.get('doc');
  const categoryParam = searchParams.get('category');
  const initialCategory = categoryParam && folders.some((f) => f.id === categoryParam) ? categoryParam : null;
  const [availableTags, setAvailableTags] = useState<string[] | null | undefined>(() =>
    samples && Array.from(new Set(samples.flatMap((d) => d.tags))).sort(),
  );
  const reduceMotion = useReducedMotion();
  const duration = reduceMotion ? 0 : 0.18;
  const [result, setResult] = useState<WikiPage | null>();
  const [preview, setPreview] = useState<WikiDocument | null>();
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<string>(initialCategory ?? (samples ? ALL_FILES : FAVOURITES_VIEW));
  const mobile = useIsMobile();
  const [layoutOverride, setList] = useState<boolean | null>(null);
  const list = layoutOverride ?? mobile;
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const listRef = useRef<HTMLElement>(null);
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = samples ? [] : loadFavourites();
    const urlCategory = new URL(window.location.href).searchParams.get('category');
    const hasValidCategory = !!urlCategory && folders.some((f) => f.id === urlCategory);
    setFavouriteIds(saved);
    if (!saved.length && !hasValidCategory) setView(ALL_FILES);
    setHydrated(true);
  // Only run on mount / sample mode change so folder navigation doesn't re-read localStorage.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples]);

  useEffect(() => {
    const onPopState = () => {
      const id = new URL(window.location.href).searchParams.get('category');
      if (id && folders.some((f) => f.id === id)) {
        setView(id);
      } else {
        setView(ALL_FILES);
      }
      setPage(1);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [folders]);

  useEffect(() => {
    if (hydrated && !samples) saveFavourites(favouriteIds);
  }, [favouriteIds, hydrated, samples]);

  const favouriteSet = useMemo(() => new Set(favouriteIds), [favouriteIds]);
  const selected = preview?.id === selectedId ? preview : null;
  const searching = query.trim().length > 0;
  const favourites = !searching && view === FAVOURITES_VIEW ? favouriteIds : undefined;
  const folderFilter = searching || view === ALL_FILES || view === FAVOURITES_VIEW ? null : view;
  const shown = result?.documents ?? [];
  const totalPages = result?.totalPages ?? 0;
  const currentPage = page;

  useEffect(() => {
    if (!selectedId) {
      setPreview(undefined);
      return;
    }
    if (samples) {
      setPreview(samples.find((doc) => doc.id === selectedId) ?? null);
      return;
    }
    let active = true;
    setPreview(undefined);
    void loadPreview(selectedId).then((data) => {
      if (active) setPreview(data);
    }).catch(() => { if (active) setPreview(null); });
    return () => { active = false; };
  }, [selectedId, samples]);

  useEffect(() => {
    if (!initialData || !hydrated || selectedId) return;
    if (samples) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const matches = samples.filter((doc) => {
        if (favourites && !favourites.includes(doc.id)) return false;
        if (folderFilter && doc.folderId !== folderFilter &&
            !initialData.folders.some((f) => f.id === doc.folderId && f.parentId === folderFilter)) return false;
        return matchesResource(doc.title, doc.tags, words, tags);
      });
      const totalPages = Math.ceil(matches.length / PAGE_SIZE);
      if (page > Math.max(1, totalPages)) setPage(Math.max(1, totalPages));
      setResult({ documents: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), totalPages });
      return;
    }
    if (favourites?.length === 0) {
      setResult({ documents: [], totalPages: 0 });
      return;
    }
    let active = true;
    setResult(undefined);
    const timer = window.setTimeout(() => {
      void loadListing({ page, folder: folderFilter, query, tags, favourites }).then((data) => {
        if (!active) return;
        if (data && page > Math.max(1, data.totalPages)) setPage(Math.max(1, data.totalPages));
        else setResult(data);
      }).catch(() => { if (active) setResult(null); });
    }, searching ? 300 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [initialData, samples, hydrated, selectedId, favourites, folderFilter, query, tags, page, searching, retry]);

  const changePage = (next: number) => {
    void haptic.tap();
    setPage(next);
    listRef.current?.scrollIntoView({ block: 'start' });
  };

  const folderId = selected?.folderId ?? view;
  const folder = folders.find((item) => item.id === folderId);
  const banner = folder?.collaborator && (selected || !searching) ? collaborators[folder.collaborator] : null;
  const parent = folders.find((item) => item.id === folder?.parentId);
  const trail = [{ id: ALL_FILES, name: 'All files' }];
  if (searching && !selected) {
    trail.push({ id: 'search', name: `Results for “${query.trim()}”` });
  } else if (folder) {
    if (parent) trail.push(parent);
    trail.push(folder);
  } else if (view !== ALL_FILES) {
    trail.push({ id: 'saved', name: 'Favourites' });
  }

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
    setPage(1);
  };

  const selectView = (next: string) => {
    const isFolder = next !== ALL_FILES && next !== FAVOURITES_VIEW && folders.some((f) => f.id === next);
    setView(next);
    setTags([]);
    setFiltersOpen(false);
    setCategoryParam(isFolder ? next : null);
    setFoldersOpen(false);
    closeSearch();
  };

  const breadcrumbs = (
    <Breadcrumb className="min-w-0 flex-1" aria-label="Wiki location">
      <BreadcrumbList className="text-sm font-medium sm:text-base">
        {trail.map((item, index) => (
          <Fragment key={item.id}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem className="min-w-0 max-w-full">
              {index === trail.length - 1 && !selected ? (
                <BreadcrumbPage className="font-semibold [overflow-wrap:anywhere]">{item.name}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink asChild>
                  <button
                    type="button"
                    className="min-h-9 text-left hover:underline focus-visible:underline"
                    onClick={() => {
                      void haptic.tap();
                      selectView(item.id);
                    }}
                  >
                    {item.name}
                  </button>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );

  const toggleFavourite = (document: WikiSummary) =>
    setFavouriteIds((prev) => (prev.includes(document.id) ? prev.filter((id) => id !== document.id) : [...prev, document.id]));

  // "/" opens search, Escape closes the preview. Neither fires while typing in a field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => searchRef.current?.focus());
      } else if (event.key === 'Escape' && !typing) {
        selectDocument(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!initialData) return (
    <EmptyState icon={FolderOpen} title="Wiki unavailable" description="Could not load the folders."
      action={<Button onClick={() => window.location.reload()}>Try again</Button>} />
  );

  let body: React.ReactNode;
  if (result === null) {
    body = <EmptyState icon={FolderOpen} title="Could not load documents" description="Please try again."
      action={<Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>} />;
  } else if (!result) {
    body = <DocumentGridSkeleton />;
  } else if (shown.length === 0) {
    body = tags.length ? (
      <EmptyState icon={SearchX} title="No matching documents" description="Try fewer tags."
        action={<Button variant="outline" onClick={() => setTags([])}>Clear filters</Button>} />
    ) : searching ? (
      <EmptyState icon={SearchX} title="No matches" description="Nothing matches that search. Try a subject name, like Economics, or a shorter word." />
    /* Restore the dedicated empty favourites state after the marketing period.
    ) : view === FAVOURITES_VIEW ? (
      <EmptyState
        icon={Heart}
        title="No favourites yet"
        description="Press the heart on any document and it will wait for you here. Go on, start browsing."
        action={
          <Button className="button-animated" onClick={() => selectView(ALL_FILES)}>
            <FolderOpen /> Start browsing
          </Button>
        }
      />
    */
    ) : view === FAVOURITES_VIEW ? (
      <Button variant="outline" onClick={() => selectView(ALL_FILES)}>Browse all files</Button>
    ) : (
      <EmptyState icon={FolderOpen} title="Nothing here yet" description="No documents have been added to this folder. Check the other folders in the sidebar." />
    );
  } else {
    body = (
      <DocumentGrid
        documents={shown}
        favouriteIds={favouriteSet}
        list={list}
        onOpen={(d) => selectDocument(d.id)}
        onToggleFavourite={toggleFavourite}
      />
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-[17rem_minmax(0,1fr)] md:items-start md:gap-6">
      <TourStep
        id="ashoka-wiki-folders"
        order={10}
        title="Browse folders"
        content="Open Favourites or choose a folder to see its documents."
        position={mobile ? 'bottom' : 'right'}
        selector={mobile ? '[data-tour-target="ashoka-wiki-folders-mobile"]' : '[data-tour-target="ashoka-wiki-folders-desktop"]'}
      />
      {!selectedId && (
        <>
          <TourStep
            id="ashoka-wiki-search"
            order={20}
            title="Search all folders"
            content="Press Search or type / to find documents by name or tag across every folder."
            position="bottom"
            selector='[data-tour-target="ashoka-wiki-search"]'
          />
          <TourStep
            id="ashoka-wiki-filters"
            order={30}
            title="Filter by tags"
            content="Press Filter by tags to narrow the list to documents matching every tag you select."
            position="bottom"
            selector='[data-tour-target="ashoka-wiki-filters"]'
          />
          <TourStep
            id="ashoka-wiki-layout"
            order={40}
            title="Switch layout"
            content="Choose grid view or list view to change how documents appear."
            position="bottom"
            selector='[data-tour-target="ashoka-wiki-layout"]'
          />
        </>
      )}
      {!selectedId && shown.length > 0 && (
        <>
          <TourStep
            id="ashoka-wiki-document-card"
            order={50}
            title="Open a document"
            content="Select a document card to open its preview or external link."
            position="bottom"
            selector='[data-tour-target="ashoka-wiki-document-card"]'
          />
          <TourStep
            id="ashoka-wiki-favourite"
            order={60}
            title="Save your favourites"
            content="Press the heart button on any card to add it to Favourites so it opens first next time."
            position="left"
            selector='[data-tour-target="ashoka-wiki-favourite"]'
          />
        </>
      )}

      <aside
        data-tour-target="ashoka-wiki-folders-desktop"
        className="hidden max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl border bg-card p-3 shadow-sm md:sticky md:top-4 md:block"
      >
        <FolderTree folders={folders} view={searching ? '' : view} favouriteCount={favouriteIds.length} onSelect={selectView} />
      </aside>

      <Sheet open={foldersOpen} onOpenChange={setFoldersOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto p-3">
          <SheetHeader className="sr-only">
            <SheetTitle>Folders</SheetTitle>
            <SheetDescription>Choose a folder to see its documents.</SheetDescription>
          </SheetHeader>
          <FolderTree folders={folders} view={searching ? '' : view} favouriteCount={favouriteIds.length} onSelect={selectView} />
        </SheetContent>
      </Sheet>

      <section ref={listRef} className="min-w-0 scroll-mt-16">
        <div className="mb-2 flex items-center justify-between gap-3 border-b pb-3">
          {breadcrumbs}
          {!selectedId && folder && (
            <Button
              size="icon"
              variant="outline"
              className="size-10 shrink-0 rounded-full bg-background sm:size-8"
              aria-label={`Share ${folder.name} category`}
              title={`Share ${folder.name}`}
              onClick={() => void sharePageLink(folder.name, { category: folder.id }, 'Category link copied')}
            >
              <Share2 className="size-4" />
            </Button>
          )}
          {!selectedId && (
            <ToggleGroup
              type="single"
              aria-label="Document layout"
              data-tour-target="ashoka-wiki-layout"
              value={list ? 'list' : 'grid'}
              className="shrink-0 rounded-lg border bg-muted/50 p-0.5 text-muted-foreground"
              onValueChange={(value) => {
                if (!value) return;
                void haptic.tap();
                setList(value === 'list');
              }}
            >
              {(['grid', 'list'] as const).map((mode) => (
                <ToggleGroupItem
                  key={mode}
                  value={mode}
                  aria-label={mode === 'grid' ? 'Grid view' : 'List view'}
                  className="size-10 rounded-md data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm sm:size-8"
                >
                  {mode === 'grid' ? <LayoutGrid /> : <List />}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>
        {banner && <CollaborationBanner {...banner} className="mb-3" />}
        {selectedId && !selected ? (
          preview === null ? (
            <EmptyState icon={SearchX} title="Document unavailable" description="Check the link or try again later."
              action={<Button onClick={() => selectDocument(null)}>Back to documents</Button>} />
          ) : <DocumentGridSkeleton />
        ) : selected ? (
          <PreviewPane
            document={selected}
            favourited={favouriteSet.has(selected.id)}
            onToggleFavourite={() => toggleFavourite(selected)}
            onClose={() => selectDocument(null)}
          />
        ) : (
          <>
            <div className="relative mb-4 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                aria-label="Folders"
                data-tour-target="ashoka-wiki-folders-mobile"
                className="size-10 sm:w-auto md:hidden"
                onClick={() => {
                  void haptic.tap();
                  setFoldersOpen(true);
                }}
              >
                <Folders /> <span className="hidden sm:inline">Folders</span>
              </Button>
              {(searching || view !== ALL_FILES) && (
                <Button
                  variant="ghost"
                  className="px-2 text-muted-foreground"
                  onClick={() => {
                    void haptic.tap();
                    if (searching) {
                      closeSearch();
                      setTags([]);
                    } else {
                      selectView(parent?.id ?? ALL_FILES);
                    }
                  }}
                >
                  <ArrowLeft /> Back
                </Button>
              )}
              <span className="flex-1" />
              <Button
                variant="ghost"
                size="icon"
                title="Filter by tags"
                data-tour-target="ashoka-wiki-filters"
                className="relative size-10 rounded-full text-muted-foreground aria-expanded:bg-muted aria-expanded:text-foreground sm:size-8"
                aria-label={`Filter by tags, ${tags.length} selected`}
                aria-expanded={filtersOpen}
                aria-controls="wiki-tags"
                onClick={() => {
                  void haptic.tap();
                  if (!filtersOpen && !availableTags) {
                    setAvailableTags(undefined);
                    void loadTags().then(setAvailableTags).catch(() => setAvailableTags(null));
                  }
                  setFiltersOpen(!filtersOpen);
                }}
              >
                <motion.span
                  className="inline-flex"
                  animate={{ rotate: filtersOpen && !reduceMotion ? 90 : 0 }}
                  transition={{ duration, ease: 'easeOut' }}
                >
                  <SlidersHorizontal />
                </motion.span>
                {tags.length > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full border bg-card px-1 text-[10px] text-foreground">
                    {tags.length}
                  </span>
                )}
              </Button>
              <AnimatePresence initial={false} mode="popLayout">
                {searchOpen ? (
                  <motion.div key="search" className="flex w-full items-center gap-1 lg:w-auto"
                    initial={{ opacity: 0, x: reduceMotion ? 0 : 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: reduceMotion ? 0 : 8 }}
                    transition={{ duration, ease: 'easeOut' }}>

                    <Input
                      ref={searchRef}
                      type="search"
                      maxLength={100}
                      autoFocus
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(1);
                      }}
                      onKeyDown={(e) => e.key === 'Escape' && closeSearch()}
                      placeholder="Search by name or subject"
                      aria-label="Search documents"
                      className="h-11 min-w-0 flex-1 sm:h-9 lg:w-56"
                    />
                    <Button variant="ghost" size="icon" className="size-11 sm:size-9" onClick={closeSearch} aria-label="Close search">
                      <X />
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div key="trigger" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration }}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        data-tour-target="ashoka-wiki-search"
                        className="size-10 rounded-full text-muted-foreground sm:size-8"
                        onClick={() => {
                          void haptic.tap();
                          setSearchOpen(true);
                        }}
                        aria-label="Search documents"
                        aria-keyshortcuts="/"
                      >
                        <Search />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Search (press /)</TooltipContent>
                  </Tooltip>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <AnimatePresence initial={false}>
              {filtersOpen && (
                <motion.div id="wiki-tags" className="overflow-hidden"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration, ease: 'easeOut' }}>
                  <div className="mb-4 rounded-xl border p-3">
                    <div className="mb-2 flex items-center justify-between text-sm text-muted-foreground">
                      {availableTags === undefined ? 'Loading tags…'
                        : availableTags === null ? 'Could not load tags. Reopen filters to retry.'
                        : availableTags.length ? 'Match all selected tags' : 'No tags yet'}
                      {tags.length > 0 && (
                        <Button variant="ghost" size="sm" onClick={() => {
                          void haptic.tap();
                          setTags([]);
                          setPage(1);
                        }}>Clear filters</Button>
                      )}
                    </div>
                    <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                      {availableTags?.map((tag) => {
                        const active = tags.includes(tag);
                        return (
                          <Button
                            key={tag}
                            size="sm"
                            variant="ghost"
                            className="rounded-full border aria-pressed:border-foreground/50 aria-pressed:bg-muted"
                            disabled={!active && tags.length >= 20}
                            aria-pressed={active}
                            onClick={() => {
                              void haptic.tap();
                              setTags(active ? tags.filter((t) => t !== tag) : [...tags, tag]);
                              setPage(1);
                            }}
                          >
                            {tag}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div aria-live="polite">{body}</div>
            {totalPages > 1 && (
              <nav aria-label="Document pages" className="mt-5 flex items-center justify-center gap-3">
                <Button variant="outline" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}>
                  Previous
                </Button>
                <span aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
                  {currentPage} / {totalPages}
                </span>
                <Button variant="outline" disabled={currentPage === totalPages} onClick={() => changePage(currentPage + 1)}>
                  Next
                </Button>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
