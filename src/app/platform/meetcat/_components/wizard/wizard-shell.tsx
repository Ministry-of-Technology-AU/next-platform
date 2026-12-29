"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { Eye, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { haptic } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import { StepRail } from "./step-rail"

export interface WizardStep {
    id: string
    title: string
    /** One line under the step title saying what this step decides. */
    hint?: string
    content: ReactNode
    /** Why the step can't be left yet, or null when it is complete. */
    error: string | null
    /** Below `lg`, show the preview under the fields instead of behind the Preview button. */
    previewInline?: boolean
    /** Replaces the shared preview on this step, e.g. the grid editor on an availability step. */
    preview?: ReactNode
    previewTitle?: string
}

interface WizardShellProps {
    steps: readonly WizardStep[]
    preview: ReactNode
    previewTitle: string
    submitLabel: string
    submittingLabel: string
    submitting: boolean
    onSubmit: () => void
    /** Shown on the left of the footer, e.g. a Cancel link. */
    secondaryAction?: ReactNode
}

const DESKTOP_QUERY = "(min-width: 1024px)"

function subscribeDesktop(onChange: () => void): () => void {
    const mql = window.matchMedia(DESKTOP_QUERY)
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
}

/** True at Tailwind's `lg` and up. False on the server, so the first paint is the mobile layout. */
function useIsDesktop(): boolean {
    return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => false)
}

/**
 * MeetCat's step-by-step shell (PRD §4, shared wizard shell). Desktop: steps and fields on the
 * left, live preview on the right. Below `lg`: one step per screen, Back and Next stuck to the
 * bottom, preview in a drawer. Ctrl/Cmd+Enter moves on, and submits on the last step.
 */
export function WizardShell({ steps, preview: sharedPreview, previewTitle: sharedPreviewTitle, submitLabel, submittingLabel, submitting, onSubmit, secondaryAction }: WizardShellProps) {
    const [index, setIndex] = useState(0)
    const [direction, setDirection] = useState<1 | -1>(1)
    const [showError, setShowError] = useState(false)
    const stepRef = useRef<HTMLDivElement>(null)
    const reduceMotion = useReducedMotion()
    const isDesktop = useIsDesktop()
    const mountedRef = useRef(false)

    const current = steps[index]
    const isLast = index === steps.length - 1
    const firstInvalid = steps.findIndex((s) => s.error !== null)
    const reachable = firstInvalid === -1 ? steps.length - 1 : firstInvalid

    const goTo = useCallback(
        (target: number) => {
            if (target === index || target < 0 || target >= steps.length) return
            setDirection(target > index ? 1 : -1)
            setShowError(false)
            setIndex(target)
            void haptic.select()
        },
        [index, steps.length],
    )

    const next = useCallback(() => {
        if (!current || submitting) return
        if (current.error) {
            setShowError(true)
            void haptic.error()
            // Focus the first field the step marked invalid, or the step itself.
            const invalid = stepRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")
            ;(invalid ?? stepRef.current)?.focus()
            return
        }
        if (isLast) {
            void haptic.press()
            onSubmit()
            return
        }
        goTo(index + 1)
    }, [current, goTo, index, isLast, onSubmit, submitting])

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                next()
            }
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [next])

    // Move focus to the new step's heading so screen readers and keyboards follow along.
    // Not on first load: the page shouldn't jump.
    useEffect(() => {
        if (!mountedRef.current) {
            mountedRef.current = true
            return
        }
        stepRef.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus()
    }, [index])

    if (!current) return null

    const preview = current.preview ?? sharedPreview
    const previewTitle = current.previewTitle ?? sharedPreviewTitle
    const offset = reduceMotion ? 0 : 12 * direction

    return (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="flex min-w-0 flex-col gap-6">
                <StepRail titles={steps.map((s) => s.title)} current={index} reachable={reachable} onSelect={goTo} />

                <div ref={stepRef} tabIndex={-1} className="outline-none">
                    <AnimatePresence mode="wait" initial={false}>
                        <motion.section
                            key={current.id}
                            aria-labelledby={`step-${current.id}`}
                            initial={{ opacity: 0, x: offset }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -offset }}
                            transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
                            className="flex flex-col gap-5"
                        >
                            <div>
                                <h2 id={`step-${current.id}`} data-step-heading tabIndex={-1} className="!text-left !text-2xl font-bold outline-none">
                                    {current.title}
                                </h2>
                                {current.hint && <p className="mt-1 text-sm text-muted-foreground">{current.hint}</p>}
                            </div>
                            {current.content}
                            <p role="alert" className={cn("text-sm text-destructive", !(showError && current.error) && "sr-only")}>
                                {showError && current.error ? current.error : ""}
                            </p>
                        </motion.section>
                    </AnimatePresence>
                </div>

                {!isDesktop && current.previewInline && <div className="min-w-0">{preview}</div>}

                <div className="sticky bottom-0 z-20 -mx-4 flex items-center gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
                    {index > 0 ? (
                        <Button type="button" variant="outline" onClick={() => goTo(index - 1)} disabled={submitting}>
                            Back
                        </Button>
                    ) : (
                        secondaryAction
                    )}
                    {!isDesktop && !current.previewInline && (
                        <Drawer onOpenChange={(open) => open && void haptic.tap()}>
                            <DrawerTrigger asChild>
                                <Button type="button" variant="ghost">
                                    <Eye className="size-4" aria-hidden />
                                    Preview
                                </Button>
                            </DrawerTrigger>
                            <DrawerContent>
                                <DrawerHeader>
                                    <DrawerTitle>{previewTitle}</DrawerTitle>
                                </DrawerHeader>
                                <div className="max-h-[70vh] overflow-y-auto px-4 pb-6">{preview}</div>
                            </DrawerContent>
                        </Drawer>
                    )}
                    <Button type="button" className="ml-auto" onClick={next} disabled={submitting}>
                        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                        {isLast ? (submitting ? submittingLabel : submitLabel) : "Next"}
                    </Button>
                </div>
            </div>

            {isDesktop && (
                <aside aria-label={previewTitle} className="min-w-0">
                    <Card className="sticky top-4">
                        <CardContent className="flex flex-col gap-3 p-6">
                            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{previewTitle}</p>
                            {preview}
                        </CardContent>
                    </Card>
                </aside>
            )}
        </div>
    )
}
