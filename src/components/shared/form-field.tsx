import * as React from "react"
import { Field } from "@base-ui/react/field"
import { cn } from "@/lib/utils"

type FormFieldProps = {
  label: string
  description?: string
  /** When set, the field is marked invalid and the message is shown. */
  error?: string
  name?: string
  className?: string
  /** The control, e.g. <Input />. It is wired to the label automatically. */
  children: React.ReactNode
}

export function FormField({
  label,
  description,
  error,
  name,
  className,
  children,
}: FormFieldProps) {
  return (
    <Field.Root
      name={name}
      invalid={Boolean(error)}
      className={cn("flex flex-col gap-1.5", className)}
    >
      <Field.Label className="text-sm font-medium">{label}</Field.Label>
      {children}
      {description && (
        <Field.Description className="text-xs text-muted-foreground">
          {description}
        </Field.Description>
      )}
      <Field.Error match={Boolean(error)} className="text-xs text-destructive">
        {error}
      </Field.Error>
    </Field.Root>
  )
}