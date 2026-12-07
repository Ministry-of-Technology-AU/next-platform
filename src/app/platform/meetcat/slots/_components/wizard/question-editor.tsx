"use client"

import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { haptic } from "@/lib/haptics"
import { IconButton } from "../../../_components/icon-button"
import { FIELD_TYPE_LABELS } from "../../../data"
import { MAX_FIELDS } from "../../../schema"
import type { CustomFieldType } from "../../../types"
import { CHOICE_TYPES, newFieldId, optionsOf, type FieldDraft } from "./draft"

interface QuestionEditorProps {
    fields: readonly FieldDraft[]
    onChange: (fields: FieldDraft[]) => void
    /** The question that stops the step, marked invalid. */
    invalidId: string | null
}

const TYPES = Object.keys(FIELD_TYPE_LABELS) as CustomFieldType[]

/** Step 5: the questions bookers answer. Up to 15; hidden ones from a linked tool stay locked. */
export function QuestionEditor({ fields, onChange, invalidId }: QuestionEditorProps) {
    const patch = (id: string, change: Partial<FieldDraft>) => onChange(fields.map((f) => (f.id === id ? { ...f, ...change } : f)))
    const move = (index: number, by: -1 | 1) => {
        const next = [...fields]
        const [item] = next.splice(index, 1)
        if (!item) return
        next.splice(index + by, 0, item)
        onChange(next)
    }

    const add = () => {
        void haptic.press()
        const id = newFieldId()
        onChange([...fields, { id, label: "", type: "short_text", required: false, optionsText: "", hidden: false }])
        // Focus the new question's label once it renders.
        window.setTimeout(() => document.getElementById(`field-${id}-label`)?.focus(), 50)
    }

    return (
        <div className="flex flex-col gap-4">
            {fields.length === 0 && (
                <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                    No questions. Bookers only confirm the time. Add one to ask for a phone number, a topic, anything you need.
                </p>
            )}

            <ol className="flex flex-col gap-3">
                {fields.map((field, index) => {
                    if (field.hidden) {
                        return (
                            <li key={field.id} className="flex items-center gap-3 rounded-xl border border-dashed border-border p-4 text-sm">
                                <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <span className="min-w-0 flex-1">
                                    <span className="font-medium">{field.label}</span>
                                    <span className="block text-muted-foreground">Filled in for each invitee by the tool that made this page. Bookers don&apos;t see it.</span>
                                </span>
                            </li>
                        )
                    }
                    const invalid = field.id === invalidId ? true : undefined
                    const choice = CHOICE_TYPES.has(field.type)
                    return (
                        <li key={field.id} className="flex flex-col gap-3 rounded-xl border border-border p-4">
                            <div className="flex items-end gap-2">
                                <div className="flex min-w-0 flex-1 flex-col gap-2">
                                    <Label htmlFor={`field-${field.id}-label`}>Question {index + 1}</Label>
                                    <Input
                                        id={`field-${field.id}-label`}
                                        value={field.label}
                                        maxLength={200}
                                        placeholder="What would you like to talk about?"
                                        aria-invalid={invalid && !field.label.trim() ? true : undefined}
                                        onChange={(e) => patch(field.id, { label: e.target.value })}
                                    />
                                </div>
                                <IconButton label="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                                    <ArrowUp className="size-4" aria-hidden />
                                </IconButton>
                                <IconButton label="Move down" disabled={index === fields.length - 1} onClick={() => move(index, 1)}>
                                    <ArrowDown className="size-4" aria-hidden />
                                </IconButton>
                                <IconButton label="Remove this question" onClick={() => onChange(fields.filter((f) => f.id !== field.id))}>
                                    <Trash2 className="size-4" aria-hidden />
                                </IconButton>
                            </div>

                            <div className="flex flex-wrap items-center gap-4">
                                <Select
                                    value={field.type}
                                    onValueChange={(value) => {
                                        const type = TYPES.find((t) => t === value)
                                        if (!type) return
                                        void haptic.select()
                                        patch(field.id, { type })
                                    }}
                                    onOpenChange={(open) => open && void haptic.tap()}
                                >
                                    <SelectTrigger className="w-40" aria-label={`Answer type for question ${index + 1}`}>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {TYPES.map((type) => (
                                            <SelectItem key={type} value={type}>
                                                {FIELD_TYPE_LABELS[type]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <div className="flex min-h-11 items-center gap-2">
                                    <Checkbox
                                        id={`field-${field.id}-required`}
                                        checked={field.required}
                                        onCheckedChange={(checked) => {
                                            void haptic.select()
                                            patch(field.id, { required: checked === true })
                                        }}
                                    />
                                    <Label htmlFor={`field-${field.id}-required`}>{field.type === "checkbox" ? "Must be ticked" : "Required"}</Label>
                                </div>
                            </div>

                            {choice && (
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor={`field-${field.id}-options`}>Answers to pick from, one per line</Label>
                                    <Textarea
                                        id={`field-${field.id}-options`}
                                        value={field.optionsText}
                                        rows={3}
                                        placeholder={"Option one\nOption two"}
                                        aria-invalid={invalid && optionsOf(field).length < 2 ? true : undefined}
                                        onChange={(e) => patch(field.id, { optionsText: e.target.value })}
                                    />
                                </div>
                            )}
                        </li>
                    )
                })}
            </ol>

            {fields.length < MAX_FIELDS ? (
                <Button type="button" variant="outline" className="self-start" onClick={add}>
                    <Plus className="size-4" aria-hidden />
                    Add a question
                </Button>
            ) : (
                <p className="text-sm text-muted-foreground">That&apos;s the most a page can ask: {MAX_FIELDS} questions.</p>
            )}
        </div>
    )
}
