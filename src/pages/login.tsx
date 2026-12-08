import * as React from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/shared/form-field"
import { appName } from "@/config/app"
import { useAuth } from "@/features/auth/auth-context"

export function LoginPage() {
  const { signIn, notice } = useAuth()
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError("Enter your email and password.")
      return
    }
    setBusy(true)
    setError(null)
    const result = await signIn(email.trim(), password)
    // On success GuestOnly redirects away, so only failures land here.
    if (result.error) {
      setError(result.error)
      setBusy(false)
    }
  }

  const message = error ?? notice

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 px-4 py-10">
      <title>{`Sign in · ${appName}`}</title>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-lg">{appName}</CardTitle>
          <CardDescription>Sign in to continue.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            {message && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {message}
              </p>
            )}
            <FormField label="Email" name="email">
              <Input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
            <FormField label="Password" name="password">
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FormField>
            <Button type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}