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
  /** Strapi holds exactly one of `link` or `content`, never both or neither. */
  body: WikiDocumentBody;
}

export type WikiDocumentBody =
  | { kind: 'pdf' | 'link'; url: string }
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
