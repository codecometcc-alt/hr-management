import { Settings } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { LoadingScreen } from "@/components/shared/loading-screen"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAttendanceSettings } from "@/features/attendance/hooks"
import { AttendanceSettingsForm } from "@/features/attendance/settings-form"

export function AdminSettingsPage() {
  const { settings, error, setSettings } = useAttendanceSettings()
  return (
    <>
      <PageHeader title="Settings" description="Company and application settings." />
      <Card>
        <CardHeader>
          <CardTitle>Attendance rules</CardTitle>
          <CardDescription>Working hours, breaks and lateness.</CardDescription>
        </CardHeader>
        <CardContent>
          {error && <EmptyState icon={Settings} title="Could not load settings" description={error} />}
          {!settings && !error && <LoadingScreen label="Loading settings…" />}
          {settings && <AttendanceSettingsForm settings={settings} onSaved={setSettings} />}
        </CardContent>
      </Card>
    </>
  )
}