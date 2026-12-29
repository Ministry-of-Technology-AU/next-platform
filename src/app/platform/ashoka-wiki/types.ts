import type { collaborators } from './collaborators';

export interface WikiFolder {
  collaborator?: keyof typeof collaborators | null;
  id: string;
  name: string;
  /** null for top-level folders. */
  parentId: string | null;
}

export interface WikiSummary {
  id: string;
  title: string;
  folderId: string;
  submittedBy: string;
  kind: WikiDocumentBody['kind'];
  tags: string[];
  /** ISO date. */
  updatedAt: string;
}

export interface WikiDocument extends WikiSummary {
  /** Strapi holds at least one of `link` or `content`; both are allowed. */
  body: WikiDocumentBody;
  /** Companion Markdown shown above a link, PDF, or embed when both are provided. */
  markdown?: string;
}

export type WikiDocumentBody =
  | { kind: 'pdf'; url: string }
  | { kind: 'link'; url: string; previewUnavailable?: boolean }
  | { kind: 'embed'; url: string; embedUrl: string }
  /** Strapi classic rich text, which is markdown. */
  | { kind: 'content'; markdown: string };

export interface WikiData {
  folders: WikiFolder[];
  samples?: WikiDocument[];
}

export interface WikiPage {
  documents: WikiSummary[];
  totalPages: number;
}

export const PAGE_SIZE = 12;

/** The landing view. Any other view is a folder id. */
export const FAVOURITES_VIEW = 'favourites';
