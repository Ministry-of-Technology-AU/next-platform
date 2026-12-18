import { toast } from 'sonner';
import { haptic } from '@/lib/haptics';

export async function sharePageLink(title: string, params: Record<string, string>, copiedMessage: string) {
  void haptic.tap();
  const link = new URL(window.location.pathname, window.location.origin);
  link.search = new URLSearchParams(params).toString();
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title, url: link.href });
      return;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(link.href);
    toast.success(copiedMessage);
  } catch {
    toast.error('Could not copy the link. Copy it from the address bar.');
  }
}
