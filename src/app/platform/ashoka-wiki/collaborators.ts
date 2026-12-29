import type { CollaborationBannerProps } from '@/components/collaboration-banner';

// Keys must match the exact Collaborator enum values on Strapi wiki-categories.
// Template entries: add `logo`, `role`, `url`, `message`, or custom `colors` / `darkColors` later.
export const collaborators = {
  MAA: { partners: [{ name: 'Ministry of Academic Affairs', logo: 'https://lh3.googleusercontent.com/a/ACg8ocKYDJrNbqaTebUh5sXN_kXNRSvxHAYe3qG6mSrDoh9EcfrnDV6q=s96-c' }], tone: '#ffe7a9' },
  Jazbaa: { partners: [{ name: 'Jazbaa', logo: 'https://lh3.googleusercontent.com/a/ACg8ocKIVdkngOg7Gmuq_mqY_TiCGY7YDSI0RLlkjATE12YmFT6BZ3cU=s96-c' }], tone: 'blue-dark' },
  CLM: { partners: [{ name: 'Campus Life Ministry', logo: 'https://lh3.googleusercontent.com/a/ACg8ocI50RbwSvC9kkUW3332cwLdgbrZmIC7HidcloeHL85z_dP01Sg=s96-c' }], tone: 'blue-dark' },
  EVM: { partners: [{ name: 'Environment Ministry', logo: 'https://lh3.googleusercontent.com/a/ACg8ocKRwjtxTs7n25Y6FXv6cEaXWPs0l60rIQQGnDp5ygT9jCvZHOQ_=s96-c' }], tone: 'neutral' },
  SG: { partners: [{ name: 'The Student Government', logo: 'https://lh3.googleusercontent.com/a/ACg8ocKmE0NwuHcrCX-o3X3AF9Yhxu-dh8idAf_loNITDxVlRG6HfLmv=s96-c' }], tone: 'blue-light' },
  'Sports Min': { partners: [{ name: 'Sports Ministry', logo: 'https://lh3.googleusercontent.com/a/ACg8ocKvC4lU1AHIXrYjdRPtSYoyBR1JAFUp17Pp3aAyw3wLy6Q=s96-c' }], tone: 'cyan' },
  MCWB: { partners: [{ name: 'Ministry of Community Well-Being', logo: 'https://lh3.googleusercontent.com/a/ACg8ocL50q8QLKc7goTgaMCz6bKwQAOXcA49-Xby1FmWYHR4h5T34e4E=s96-c' }], tone: "primary-dark" },
} satisfies Record<string, CollaborationBannerProps>;
