import type { ActivityState } from "@apulupie/contracts";

/** Priority used when several app-managed Codex threads report activity. */
export const ACTIVITY_PRIORITY: Readonly<Record<ActivityState, number>> = {
  BOOTING: 0,
  IDLE: 10,
  LISTENING: 15,
  THINKING: 20,
  WORKING: 20,
  REVIEWING: 20,
  READY_UNREAD: 30,
  BLOCKED: 40,
  WAITING_INPUT: 50,
  DRAGGING: 60,
  SLEEPING: 70,
};

export function selectHighestPriorityActivity(
  activities: readonly ActivityState[],
): ActivityState {
  return activities.reduce<ActivityState>(
    (selected, candidate) =>
      ACTIVITY_PRIORITY[candidate] > ACTIVITY_PRIORITY[selected] ? candidate : selected,
    "IDLE",
  );
}
