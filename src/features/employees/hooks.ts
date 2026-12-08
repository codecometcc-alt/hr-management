import * as React from "react"
import { getAvatarUrl, getEmployee, listEmployees } from "@/features/employees/api"
import type { Employee } from "@/features/employees/types"

type ListState = { employees: Employee[] | null; error: string | null }

/** All employees the caller may see (admin: everyone). */
export function useEmployees() {
  const [state, setState] = React.useState<ListState>({
    employees: null,
    error: null,
  })
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    let cancelled = false
    listEmployees().then(
      (employees) => !cancelled && setState({ employees, error: null }),
      (e: Error) =>
        !cancelled &&
        setState((prev) => ({ employees: prev.employees, error: e.message }))
    )
    return () => {
      cancelled = true
    }
  }, [version])

  const reload = React.useCallback(() => setVersion((v) => v + 1), [])

  /** Applies a saved employee locally so the list updates without a refetch. */
  const upsert = React.useCallback((saved: Employee) => {
    setState((prev) => {
      const list = prev.employees ?? []
      const exists = list.some((e) => e.id === saved.id)
      const next = exists
        ? list.map((e) => (e.id === saved.id ? saved : e))
        : [...list, saved]
      next.sort((a, b) => a.full_name.localeCompare(b.full_name))
      return { employees: next, error: null }
    })
  }, [])

  return {
    employees: state.employees,
    error: state.error,
    loading: state.employees === null && state.error === null,
    reload,
    upsert,
  }
}

type OneState = { id: string; employee: Employee | null; error: string | null }

export function useEmployee(id: string | undefined) {
  const [state, setState] = React.useState<OneState | null>(null)

  React.useEffect(() => {
    if (!id) return
    let cancelled = false
    getEmployee(id).then(
      (employee) => !cancelled && setState({ id, employee, error: null }),
      (e: Error) =>
        !cancelled && setState({ id, employee: null, error: e.message })
    )
    return () => {
      cancelled = true
    }
  }, [id])

  const current = state && state.id === id ? state : null
  const setEmployee = React.useCallback(
    (employee: Employee) => setState({ id: employee.id, employee, error: null }),
    []
  )

  return {
    employee: current?.employee ?? null,
    error: current?.error ?? null,
    loading: Boolean(id) && current === null,
    setEmployee,
  }
}

/** Resolves a private profile picture to a short-lived signed URL. */
export function useAvatarUrl(path: string | null) {
  const [resolved, setResolved] = React.useState<{
    path: string
    url: string | null
  } | null>(null)

  React.useEffect(() => {
    if (!path) return
    let cancelled = false
    getAvatarUrl(path).then(
      (url) => !cancelled && setResolved({ path, url }),
      () => !cancelled && setResolved({ path, url: null })
    )
    return () => {
      cancelled = true
    }
  }, [path])

  return path && resolved?.path === path ? resolved.url : null
}