"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { haptic } from "@/lib/haptics"
import { MAX_LONG_ANSWER, MAX_SHORT_ANSWER } from "../../../schema"
import type { AnswerValue, Answers, CustomField } from "../../../types"

interface BookingFieldsProps {
    /** Visible questions only. */
    fields: readonly CustomField[]
    values: Answers
    onChange: (fieldId: string, value: AnswerValue) => void
    /** The question to mark invalid, e.g. from `checkAnswers`. */
    invalidId?: string | null
    idPrefix?: string
}

/** A Slots page's questions as a booker answers them. Shared by the booking page and the wizard preview. */
export function BookingFields({ fields, values, onChange, invalidId = null, idPrefix = "q" }: BookingFieldsProps) {
    return (
        <div className="flex flex-col gap-5">
            {fields.map((field) => {
                const id = `${idPrefix}-${field.id}`
                const invalid = field.id === invalidId ? true : undefined
                const label = (
                    <>
                        {field.label}
                        {!field.required && <span className="font-normal text-muted-foreground"> (optional)</span>}
                    </>
                )
                const value = values[field.id]

                switch (field.type) {
                    case "short_text":
                    case "long_text": {
                        const text = typeof value === "string" ? value : ""
                        return (
                            <div key={field.id} className="flex flex-col gap-2">
                                <Label htmlFor={id}>{label}</Label>
                                {field.type === "short_text" ? (
                                    <Input id={id} value={text} maxLength={MAX_SHORT_ANSWER} aria-invalid={invalid} onChange={(e) => onChange(field.id, e.target.value)} />
                                ) : (
                                    <Textarea id={id} value={text} rows={4} maxLength={MAX_LONG_ANSWER} aria-invalid={invalid} onChange={(e) => onChange(field.id, e.target.value)} />
                                )}
                            </div>
                        )
                    }
                    case "single_choice":
                    case "multi_choice": {
                        const multi = field.type === "multi_choice"
                        const picked = multi ? (Array.isArray(value) ? value : []) : typeof value === "string" ? [value] : []
                        return (
                            <fieldset key={field.id} className="flex flex-col gap-2" aria-invalid={invalid}>
                                <legend className="mb-2 text-sm font-medium">{label}</legend>
                                {(field.options ?? []).map((option, index) => {
                                    const optionId = `${id}-${index}`
                                    const checked = picked.includes(option)
                                    return (
                                        <label
                                            key={option}
                                            htmlFor={optionId}
                                            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10"
                                        >
                                            <input
                                                id={optionId}
                                                type={multi ? "checkbox" : "radio"}
                                                name={id}
                                                checked={checked}
                                                className="size-4 accent-primary"
                                                onChange={() => {
                                                    void haptic.select()
                                                    onChange(field.id, multi ? (checked ? picked.filter((p) => p !== option) : [...picked, option]) : option)
                                                }}
                                            />
                                            {option}
                                        </label>
                                    )
                                })}
                            </fieldset>
                        )
                    }
                    case "checkbox":
                        return (
                            <div key={field.id} className="flex min-h-11 items-start gap-3">
                                <Checkbox
                                    id={id}
                                    checked={value === true}
                                    aria-invalid={invalid}
                                    className="mt-0.5"
                                    onCheckedChange={(checked) => {
                                        void haptic.select()
                                        onChange(field.id, checked === true)
                                    }}
                                />
                                <Label htmlFor={id} className="leading-5">
                                    {label}
                                </Label>
                            </div>
                        )
                }
            })}
        </div>
    )
}
