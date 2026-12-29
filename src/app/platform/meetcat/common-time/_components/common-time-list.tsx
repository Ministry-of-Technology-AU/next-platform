"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { haptic } from "@/lib/haptics"
import type { CommonTimeSummary } from "../../types"
import { CommonTimeCard } from "./common-time-card"

/** Over when its last date is before today. Weekly polls never end. */
function isPast(item: CommonTimeSummary, todayKey: string): boolean {
    return item.dateMode === "dates" && item.endDate !== null && item.endDate.slice(0, 10) < todayKey
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="flex flex-col gap-3" aria-label={title}>
            <h3 className="!text-left !text-sm font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
            <ul className="grid auto-rows-fr items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</ul>
        </section>
    )
}

/** "My CommonTimes" as a grid of cards, newest first: active ones, then past ones. */
export function CommonTimeList({ items }: { items: CommonTimeSummary[] }) {
    const router = useRouter()
    const [deleting, setDeleting] = useState<CommonTimeSummary | null>(null)
    const [busy, setBusy] = useState(false)

    const copyLink = async (item: CommonTimeSummary) => {
        try {
            await navigator.clipboard.writeText(`${window.location.origin}/platform/meetcat/common-time/${item.slug ?? item.uid}`)
            void haptic.confirm()
            toast.success("Link copied")
        } catch {
            void haptic.error()
            toast.error("Couldn't copy the link. Open the CommonTime and copy it there.")
        }
    }

    const confirmDelete = async () => {
        if (!deleting) return
        void haptic.press()
        setBusy(true)
        try {
            const response = await fetch(`/api/platform/meetcat/common-time/${deleting.uid}`, { method: "DELETE" })
            if (!response.ok) {
                const result = (await response.json().catch(() => null)) as { error?: string } | null
                void haptic.error()
                toast.error(result?.error ?? "Couldn't delete it. Try again in a minute.")
                return
            }
            void haptic.confirm()
            toast.success(`Deleted "${deleting.title}"`)
            setDeleting(null)
            router.refresh()
        } catch (error) {
            platform.error("CommonTime list: delete failed", error)
            void haptic.error()
            toast.error("Couldn't delete it. Check your connection and try again.")
        } finally {
            setBusy(false)
        }
    }

    // Local calendar date, compared with the stored UTC-midnight date keys.
    const todayKey = format(new Date(), "yyyy-MM-dd")
    const active = items.filter((item) => !isPast(item, todayKey))
    const past = items.filter((item) => isPast(item, todayKey))

    const card = (item: CommonTimeSummary) => (
        <li key={item.uid} className="h-full">
            <CommonTimeCard item={item} past={isPast(item, todayKey)} onCopyLink={(i) => void copyLink(i)} onDelete={setDeleting} />
        </li>
    )

    return (
        <>
            <div className="flex flex-col gap-8">
                {active.length > 0 && <Section title="Active">{active.map(card)}</Section>}
                {past.length > 0 && <Section title="Past">{past.map(card)}</Section>}
            </div>

            <Dialog open={deleting !== null} onOpenChange={(open) => !open && !busy && setDeleting(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete “{deleting?.title}”?</DialogTitle>
                        <DialogDescription>
                            This deletes the CommonTime and everyone&apos;s answers. The link stops working. This cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline" disabled={busy} onClick={() => void haptic.tap()}>
                                Keep it
                            </Button>
                        </DialogClose>
                        <Button variant="destructive" disabled={busy} onClick={() => void confirmDelete()}>
                            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

