import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/shared/form-field"
import { generatePassword } from "@/features/employees/password"

type PasswordFieldProps = {
  label?: string
  value: string
  onChange: (value: string) => void
  error?: string
}

/** Plain-text on purpose: the admin needs to read it out to the employee. */
export function PasswordField({
  label = "Password",
  value,
  onChange,
  error,
}: PasswordFieldProps) {
  return (
    <FormField
      label={label}
      name="password"
      error={error}
      description="At least 8 characters. Share it with the employee privately."
    >
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange(generatePassword())}
        >
          Generate
        </Button>
      </div>
    </FormField>
  )
}