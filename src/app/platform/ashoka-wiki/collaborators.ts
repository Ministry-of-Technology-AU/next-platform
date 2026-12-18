import type { CollaborationBannerProps } from '@/components/collaboration-banner';

// Keys match the Collaborator options on Strapi categories.
export const collaborators = {
  MACL: { partners: [{ name: 'MACL' }], tone: 'neutral' },
  Jazbaa: { partners: [{ name: 'Jazbaa' }], tone: 'gold' },
} satisfies Record<string, CollaborationBannerProps>;
