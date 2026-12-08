import { Link } from "react-router"
import { EmptyState } from "@/components/shared/empty-state"
import { buttonVariants } from "@/components/ui/button"

export function NotFoundPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <EmptyState
        className="w-full max-w-md"
        title="Page not found"
        description="The page you are looking for does not exist."
        action={
          <Link to="/" className={buttonVariants({ variant: "outline" })}>
            Back to overview
          </Link>
        }
      />
    </main>
  )
}