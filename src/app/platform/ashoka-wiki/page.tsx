import { redirect } from 'next/navigation';
import { requireAuth } from '@/lib/auth';
import { MessageCircleQuestionMark } from 'lucide-react';
import DeveloperCredits from '@/components/developer-credits';
import { NewToolBanner } from '@/components/new-tool-banner';
import PageTitle from '@/components/page-title';
import { TourManager } from './_components/tour-manager';
import { getInitialWikiData } from './_server/data';
import { PlatformResourcesClient } from './client';

export const dynamic = 'force-dynamic';

export default async function PlatformResourcesPage() {
  if (!('user' in await requireAuth())) redirect('/unauthorized');
  const data = await getInitialWikiData().catch(() => null);

  return (
    <>
      <NewToolBanner
        title="Ashoka Wiki is new. Tell us what resources to add or if something looks wrong."
        feedbackPageName="Ashoka Wiki"
        className="mt-[-24px] mb-6"
      />
      <TourManager />

      <div className="mx-auto w-full max-w-[90rem] px-3 sm:px-6 lg:px-8">
        <PageTitle
          icon={MessageCircleQuestionMark}
          text="Ashoka Wiki"
          subheading="Handbooks, requirement sheets and study material from across Ashoka, in one place. Favourite what you need and it opens first."
          className="mb-6"
        />

        <PlatformResourcesClient initialData={data} />

        <DeveloperCredits developers={[{ name: 'Shashwat Bhajanka' }, { name: 'Soham Tulsyan', profileUrl: 'https://sohamtulsyan.me' }, { name: 'Aditya Kanodia' }]} />
      </div>
    </>
  );
}
