import * as React from "react"
import {
  parsePassword,
  parseProfile,
  type FieldErrors,
} from "@shared/employee-validation.ts"
import { FormField } from "@/components/shared/form-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  ApiError,
  createEmployee,
  removeAvatar,
  updateEmployee,
  uploadAvatar,
  validateAvatarFile,
} from "@/features/employees/api"
import { EmployeeAvatar } from "@/features/employees/employee-avatar"
import { PasswordField } from "@/features/employees/password-field"
import type { Employee } from "@/features/employees/types"
import { todayIso } from "@/lib/format"

const DEFAULT_DEPARTMENTS = [
  "Management", "Engineering", "Design", "Sales", "Marketing",
  "Operations", "Finance", "HR", "Support",
]
const DEFAULT_DESIGNATIONS = [
  "Founder", "Manager", "Team Lead", "Developer", "Designer",
  "Executive", "Analyst", "Intern",
]

function suggestions(defaults: string[], existing: (string | null)[]) {
  const set = new Set([...defaults, ...existing.filter((v): v is string => !!v)])
  return [...set].sort((a, b) => a.localeCompare(b))
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pass an employee to edit; omit to add a new one. */
  employee?: Employee | null
  /** Existing employees, used to suggest department and designation names. */
  all?: Employee[]
  onSaved: (employee: Employee) => void
}

export function EmployeeFormDialog({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so every opening starts from fresh state. */}
        <EmployeeForm onClose={() => onOpenChange(false)} {...rest} />
      </DialogContent>
    </Dialog>
  )
}

function EmployeeForm({
  employee,
  all = [],
  onSaved,
  onClose,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const editing = Boolean(employee)
  const [values, setValues] = React.useState({
    full_name: employee?.full_name ?? "",
    email: employee?.email ?? "",
    phone: employee?.phone ?? "",
    department: employee?.department ?? "",
    designation: employee?.designation ?? "",
    joining_date: employee?.joining_date ?? todayIso(),
  })
  const [password, setPassword] = React.useState("")
  const [file, setFile] = React.useState<File | null>(null)
  const [errors, setErrors] = React.useState<FieldErrors>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [photoProblem, setPhotoProblem] = React.useState<string | null>(null)

  const preview = React.useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  React.useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }))

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
    if (!picked) return setFile(null)
    const problem = validateAvatarFile(picked)
    setErrors((prev) => {
      const next = { ...prev }
      if (problem) next.photo = problem
      else delete next.photo
      return next
    })
    setFile(problem ? null : picked)
    if (problem) e.target.value = ""
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)

    const profile = parseProfile(values)
    const pw = editing ? null : parsePassword(password)
    const found: FieldErrors = {
      ...(profile.ok ? {} : profile.errors),
      ...(pw && !pw.ok ? pw.errors : {}),
      ...(errors.photo ? { photo: errors.photo } : {}),
    }
    if (!profile.ok || (pw && !pw.ok) || errors.photo) {
      setErrors(found)
      return
    }
    setErrors({})
    setSubmitting(true)

    let saved: Employee
    try {
      saved =
        editing && employee
          ? await updateEmployee(employee.id, profile.value)
          : await createEmployee({ ...profile.value, password })
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setErrors(api?.fields ?? {})
      setFormError(
        api && Object.keys(api.fields).length === 0
          ? api.message
          : api
            ? null
            : "Something went wrong. Please try again."
      )
      setSubmitting(false)
      return
    }

    // The employee is saved at this point; a photo problem must not look like a failure.
    if (file) {
      try {
        const path = await uploadAvatar(saved.id, file)
        const previous = saved.avatar_path
        saved = await updateEmployee(saved.id, { ...profile.value, avatar_path: path })
        if (previous) void removeAvatar(previous)
      } catch (err) {
        onSaved(saved)
        setPhotoProblem(
          err instanceof ApiError ? err.message : "The picture could not be saved."
        )
        setSubmitting(false)
        return
      }
    }
    onSaved(saved)
    onClose()
  }

  if (photoProblem)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Employee saved</DialogTitle>
          <DialogDescription>
            The details were saved, but the profile picture was not: {photoProblem}{" "}
            You can add it again with Edit.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </>
    )

  const departments = suggestions(DEFAULT_DEPARTMENTS, all.map((a) => a.department))
  const designations = suggestions(DEFAULT_DESIGNATIONS, all.map((a) => a.designation))

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit employee" : "Add employee"}</DialogTitle>
        <DialogDescription>
          {editing
            ? `Update the details for ${employee?.full_name}.`
            : "Create the employee's record and sign-in. The employee ID is assigned automatically."}
        </DialogDescription>
      </DialogHeader>

      {formError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}

      <div className="flex items-center gap-3">
        {preview ? (
          <img src={preview} alt="" className="size-10 rounded-full object-cover" />
        ) : employee ? (
          <EmployeeAvatar employee={employee} />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground" aria-hidden>
            Photo
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="employee-photo" className="text-sm font-medium">
            Profile picture <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id="employee-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onPickFile}
            className="text-xs file:mr-2 file:rounded-md file:border file:bg-background file:px-2 file:py-1 file:text-xs"
          />
          {errors.photo && <p className="text-xs text-destructive">{errors.photo}</p>}
        </div>
      </div>

      <FormField label="Full name" name="full_name" error={errors.full_name}>
        <Input value={values.full_name} onChange={set("full_name")} autoComplete="off" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Email"
          name="email"
          error={errors.email}
          description={editing ? "Also changes the sign-in email." : "Used to sign in."}
        >
          <Input type="email" value={values.email} onChange={set("email")} autoComplete="off" />
        </FormField>
        <FormField label="Phone" name="phone" error={errors.phone}>
          <Input type="tel" value={values.phone} onChange={set("phone")} autoComplete="off" />
        </FormField>
        <FormField label="Department" name="department" error={errors.department}>
          <Input value={values.department} onChange={set("department")} list="department-options" autoComplete="off" />
        </FormField>
        <FormField label="Designation" name="designation" error={errors.designation}>
          <Input value={values.designation} onChange={set("designation")} list="designation-options" autoComplete="off" />
        </FormField>
        <FormField label="Joining date" name="joining_date" error={errors.joining_date}>
          <Input type="date" value={values.joining_date} onChange={set("joining_date")} />
        </FormField>
      </div>
      <datalist id="department-options">
        {departments.map((d) => <option key={d} value={d} />)}
      </datalist>
      <datalist id="designation-options">
        {designations.map((d) => <option key={d} value={d} />)}
      </datalist>

      {!editing && (
        <PasswordField value={password} onChange={setPassword} error={errors.password} />
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : editing ? "Save changes" : "Add employee"}
        </Button>
      </DialogFooter>
    </form>
  )
}