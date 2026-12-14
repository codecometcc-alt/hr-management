import { Crown, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { Team } from "@/features/team-tasks/types"

export function TeamCard({ team, myId }: { team: Team; myId: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="size-4" /> Team ({team.members.length})
        </CardTitle>
        <CardDescription>
          {team.submit_mode === "leader" ? "The leader submits for the team." : "Any member can submit for the team."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {team.members.map((m) => (
            <li key={m.employee_id} className="flex items-center gap-2 py-2 text-sm">
              <span className="truncate">{m.full_name}</span>
              {m.employee_id === myId && <Badge variant="outline">You</Badge>}
              {m.employee_id === team.leader_id && <Crown className="size-4 text-warning" aria-label="Team leader" />}
              <span className="ml-auto text-muted-foreground tabular-nums">
                {m.awarded_points !== null ? `${m.awarded_points} awarded` : `${m.reward_points} possible`}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
