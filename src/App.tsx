import { RouterProvider } from "react-router/dom"
import { router } from "@/app/router"
import { AuthProvider } from "@/features/auth/auth-provider"
import { AppToaster } from "@/features/notifications/app-toaster"

export function App() {
  return (
    <>
      <AppToaster />
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </>
  )
}

export default App