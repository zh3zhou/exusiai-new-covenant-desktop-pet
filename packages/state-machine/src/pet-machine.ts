import type { PetMachineEvent, PresenceMode } from "@apulupie/contracts";
import { and, assign, or, setup, stateIn } from "xstate";

const canPlay = or([stateIn({activity:"IDLE"}), stateIn({activity:"LISTENING"})]);

export interface PetMachineContext {
  readonly formLocked: boolean;
  readonly dragDirection: "left" | "right";
  readonly notice: string | null;
  readonly presenceMode: PresenceMode;
  readonly focusResumePhase: "focusing" | "break";
  readonly resumeActivity: "IDLE" | "THINKING" | "WORKING" | "REVIEWING" | "WAITING_INPUT" | "READY_UNREAD" | "BLOCKED";
}

export const petMachine = setup({
  types: {
    context: {} as PetMachineContext,
    events: {} as PetMachineEvent,
  },
  guards: {
    isJumpNudge: ({ event }) => event.type === "presence.idle.nudge" && event.action === "jumping",
    canSelectAngel: ({ context, event }) =>
      event.type === "user.form.select" &&
      !context.formLocked &&
      event.form === "new-covenant-angel",
    canSelectChild: ({ context, event }) =>
      event.type === "user.form.select" &&
      !context.formLocked &&
      event.form === "child-remiel",
    canSelectApple: ({ context, event }) =>
      event.type === "user.form.select" &&
      !context.formLocked &&
      event.form === "apple-remiel",
    isLockedSelection: ({ context, event }) =>
      event.type === "user.form.select" && context.formLocked,
    isDragStart: ({ event }) =>
      event.type === "user.pet.drag" && event.phase === "start",
    isDragMove: ({ event }) =>
      event.type === "user.pet.drag" && event.phase === "move",
    isDragEnd: ({ event }) => event.type === "user.pet.drag" && event.phase === "end",
    isReviewItem: ({ event }) =>
      event.type === "codex.item.started" && event.kind === "review",
    isCompletedTurn: ({ event }) =>
      event.type === "codex.turn.completed" && event.status === "completed",
    isFailedTurn: ({ event }) =>
      event.type === "codex.turn.completed" && event.status === "failed",
    isCompletedFocusBreak: ({ event }) =>
      event.type === "focus.timer.elapsed" && event.phase === "break",
    isFocusWorkElapsed: ({ event }) =>
      event.type === "focus.timer.elapsed" && event.phase === "focusing",
    isFocusBreakElapsed: ({ event }) =>
      event.type === "focus.timer.elapsed" && event.phase === "break",
    resumesFocusWork: ({ context }) => context.focusResumePhase === "focusing",
    resumeThinking: ({ context }) => context.resumeActivity === "THINKING",
    resumeWorking: ({ context }) => context.resumeActivity === "WORKING",
    resumeReviewing: ({ context }) => context.resumeActivity === "REVIEWING",
    resumeWaitingInput: ({ context }) => context.resumeActivity === "WAITING_INPUT",
    resumeReadyUnread: ({ context }) => context.resumeActivity === "READY_UNREAD",
    resumeBlocked: ({ context }) => context.resumeActivity === "BLOCKED",
    dragEndsInThinking: ({ context, event }) =>
      event.type === "user.pet.drag" && event.phase === "end" && context.resumeActivity === "THINKING",
    dragEndsInWorking: ({ context, event }) =>
      event.type === "user.pet.drag" && event.phase === "end" && context.resumeActivity === "WORKING",
    dragEndsInReviewing: ({ context, event }) =>
      event.type === "user.pet.drag" && event.phase === "end" && context.resumeActivity === "REVIEWING",
    dragEndsInWaitingInput: ({ context, event }) =>
      event.type === "user.pet.drag" && event.phase === "end" && context.resumeActivity === "WAITING_INPUT",
    dragEndsInReadyUnread: ({ context, event }) =>
      event.type === "user.pet.drag" && event.phase === "end" && context.resumeActivity === "READY_UNREAD",
    dragEndsInBlocked: ({ context, event }) =>
      event.type === "user.pet.drag" && event.phase === "end" && context.resumeActivity === "BLOCKED",
  },
  actions: {
    setFormLock: assign({
      formLocked: ({ event, context }) =>
        event.type === "user.form.lock" ? event.locked : context.formLocked,
      notice: () => null,
    }),
    clearNotice: assign({ notice: () => null }),
    rejectLockedFormSelection: assign({
      notice: () => "形态已锁定，请先解锁。",
    }),
    rememberDragDirection: assign({
      dragDirection: ({ event, context }) =>
        event.type === "user.pet.drag" && event.direction
          ? event.direction
          : context.dragDirection,
    }),
    rememberThinking: assign({ resumeActivity: () => "THINKING" as const }),
    rememberWorking: assign({ resumeActivity: () => "WORKING" as const }),
    rememberReviewing: assign({ resumeActivity: () => "REVIEWING" as const }),
    rememberWaitingInput: assign({ resumeActivity: () => "WAITING_INPUT" as const }),
    rememberReadyUnread: assign({ resumeActivity: () => "READY_UNREAD" as const }),
    rememberBlocked: assign({ resumeActivity: () => "BLOCKED" as const }),
    rememberIdle: assign({ resumeActivity: () => "IDLE" as const }),
    setPresenceMode: assign({
      presenceMode: ({ event, context }) =>
        event.type === "user.presence.mode" ? event.mode : context.presenceMode,
    }),
    rememberFocusWork: assign({ focusResumePhase: () => "focusing" as const }),
    rememberFocusBreak: assign({ focusResumePhase: () => "break" as const }),
  },
}).createMachine({
  id: "remiel",
  type: "parallel",
  context: {
    formLocked: false,
    dragDirection: "right",
    notice: null,
    presenceMode: "balanced",
    focusResumePhase: "focusing",
    resumeActivity: "IDLE",
  },
  states: {
    form: {
      id: "remiel-form",
      initial: "NEW_COVENANT_ANGEL",
      states: {
        NEW_COVENANT_ANGEL: {},
        CHILD_REMIEL: {},
        APPLE_REMIEL: {},
      },
      on: {
        "user.form.select": [
          {
            guard: "canSelectAngel",
            target: ".NEW_COVENANT_ANGEL",
            actions: "clearNotice",
          },
          {
            guard: "canSelectChild",
            target: ".CHILD_REMIEL",
            actions: "clearNotice",
          },
          {
            guard: "canSelectApple",
            target: ".APPLE_REMIEL",
            actions: "clearNotice",
          },
          { guard: "isLockedSelection", actions: "rejectLockedFormSelection" },
        ],
        "user.form.lock": { actions: "setFormLock" },
      },
    },
    activity: {
      id: "remiel-activity",
      initial: "BOOTING",
      states: {
        BOOTING: {
          on: { "renderer.animation.completed": { target: "IDLE" } },
        },
        IDLE: {},
        LISTENING: {},
        THINKING: {},
        WORKING: {},
        REVIEWING: {},
        WAITING_INPUT: {},
        READY_UNREAD: {},
        BLOCKED: {},
        DRAGGING: {
          on: {
            "user.pet.drag": [
              { guard: "isDragMove", actions: "rememberDragDirection" },
              { guard: "dragEndsInWaitingInput", target: "#remiel-activity.WAITING_INPUT" },
              { guard: "dragEndsInBlocked", target: "#remiel-activity.BLOCKED" },
              { guard: "dragEndsInReadyUnread", target: "#remiel-activity.READY_UNREAD" },
              { guard: "dragEndsInReviewing", target: "#remiel-activity.REVIEWING" },
              { guard: "dragEndsInWorking", target: "#remiel-activity.WORKING" },
              { guard: "dragEndsInThinking", target: "#remiel-activity.THINKING" },
              { guard: "isDragEnd", target: "#remiel-activity.IDLE" },
            ],
            "codex.turn.started": { actions: "rememberThinking" },
            "codex.item.started": [
              { guard: "isReviewItem", actions: "rememberReviewing" },
              { actions: "rememberWorking" },
            ],
            "codex.approval.requested": { actions: "rememberWaitingInput" },
            "codex.requestUserInput": { actions: "rememberWaitingInput" },
            "codex.approval.resolved": { actions: "rememberThinking" },
            "codex.turn.completed": [
              { guard: "isCompletedTurn", actions: "rememberReadyUnread" },
              { guard: "isFailedTurn", actions: "rememberBlocked" },
            ],
          },
        },
        SLEEPING: {
          on: {
            "user.pet.drag": {},
            "user.dialogue.submit": {},
            "user.activity.open": {},
            "codex.turn.started": { actions: "rememberThinking" },
            "codex.item.started": [
              { guard: "isReviewItem", actions: "rememberReviewing" },
              { actions: "rememberWorking" },
            ],
            "codex.approval.requested": { actions: "rememberWaitingInput" },
            "codex.requestUserInput": { actions: "rememberWaitingInput" },
            "codex.approval.resolved": { actions: "rememberThinking" },
            "codex.turn.completed": [
              { guard: "isCompletedTurn", actions: "rememberReadyUnread" },
              { guard: "isFailedTurn", actions: "rememberBlocked" },
            ],
          },
        },
      },
      on: {
        "user.dialogue.submit": { target: ".THINKING", actions: "rememberThinking" },
        "user.activity.open": {
          guard: or([stateIn({ activity: "READY_UNREAD" }), stateIn({ activity: "BLOCKED" })]),
          target: ".IDLE", actions: "rememberIdle",
        },
        "user.pet.drag": [
          {
            guard: "isDragStart",
            target: ".DRAGGING",
            actions: "rememberDragDirection",
          },
        ],
        "codex.turn.started": { target: ".THINKING", actions: "rememberThinking" },
        "codex.item.started": [
          { guard: "isReviewItem", target: ".REVIEWING", actions: "rememberReviewing" },
          { target: ".WORKING", actions: "rememberWorking" },
        ],
        "codex.approval.requested": { target: ".WAITING_INPUT", actions: "rememberWaitingInput" },
        "codex.requestUserInput": { target: ".WAITING_INPUT", actions: "rememberWaitingInput" },
        "codex.approval.resolved": { target: ".THINKING", actions: "rememberThinking" },
        "codex.turn.completed": [
          { guard: "isCompletedTurn", target: ".READY_UNREAD", actions: "rememberReadyUnread" },
          { guard: "isFailedTurn", target: ".BLOCKED", actions: "rememberBlocked" },
        ],
        "system.locked": { target: ".SLEEPING" },
        "system.suspend": { target: ".SLEEPING" },
        "system.unlocked": [
          { guard: "resumeWaitingInput", target: ".WAITING_INPUT" },
          { guard: "resumeBlocked", target: ".BLOCKED" },
          { guard: "resumeReadyUnread", target: ".READY_UNREAD" },
          { guard: "resumeReviewing", target: ".REVIEWING" },
          { guard: "resumeWorking", target: ".WORKING" },
          { guard: "resumeThinking", target: ".THINKING" },
          { target: ".IDLE" },
        ],
        "system.resume": [
          { guard: "resumeWaitingInput", target: ".WAITING_INPUT" },
          { guard: "resumeBlocked", target: ".BLOCKED" },
          { guard: "resumeReadyUnread", target: ".READY_UNREAD" },
          { guard: "resumeReviewing", target: ".REVIEWING" },
          { guard: "resumeWorking", target: ".WORKING" },
          { guard: "resumeThinking", target: ".THINKING" },
          { target: ".IDLE" },
        ],
      },
    },
    presence: {
      initial: "settled",
      states: {
        petting: {},
        sharing: {},
        playing: {},
        dozing: { on: { "user.pet.activate": "reacting" } },
        settled: {
          on: {
            "user.pet.hover.enter": "hovering",
            "user.pet.activate": "reacting",
            "presence.idle.nudge": [
              { guard: "isJumpNudge", target: "hovering" },
              { target: "reacting" },
            ],
            "codex.turn.completed": {
              guard: "isCompletedTurn",
              target: "celebrating",
            },
            "focus.timer.elapsed": {
              guard: "isCompletedFocusBreak",
              target: "celebrating",
            },
          },
        },
        hovering: {
          on: {
            "user.pet.hover.cancel": "settled",
            "user.pet.activate": "reacting",
            "renderer.presence.completed": "settled",
            "codex.turn.completed": {
              guard: "isCompletedTurn",
              target: "celebrating",
            },
            "focus.timer.elapsed": {
              guard: "isCompletedFocusBreak",
              target: "celebrating",
            },
          },
        },
        reacting: {
          on: {
            "renderer.presence.completed": "settled",
            "codex.turn.completed": {
              guard: "isCompletedTurn",
              target: "celebrating",
            },
            "focus.timer.elapsed": {
              guard: "isCompletedFocusBreak",
              target: "celebrating",
            },
          },
        },
        celebrating: {
          on: {
            "renderer.presence.completed": "settled",
            "user.pet.activate": "reacting",
          },
        },
      },
      on: {
        "user.presence.mode": { actions: "setPresenceMode" },
        "user.pet.goodnight": { guard: and([canPlay, stateIn({focus:"idle"})]), target: ".dozing" },
        "user.pet.ritual": [
          {guard: and([canPlay, ({event}) => event.ritual === "petting"]), target: ".petting"},
          {guard: and([canPlay, ({event}) => event.ritual === "sharing"]), target: ".sharing"},
          {guard: and([canPlay, ({event}) => event.ritual === "playing"]), target: ".playing"},
        ],
        "renderer.presence.completed": { target: ".settled" },
        "user.focus.start": { target: ".settled" },
        "user.pet.hover.cancel": { target: ".settled" },
        "user.pet.drag": { guard: "isDragStart", target: ".settled" },
        "user.dialogue.submit": { target: ".settled" },
        "user.form.select": { target: ".settled" },
        "codex.turn.started": { target: ".settled" },
        "codex.item.started": { target: ".settled" },
        "codex.approval.requested": { target: ".settled" },
        "codex.requestUserInput": { target: ".settled" },
        "system.locked": { target: ".settled" },
        "system.suspend": { target: ".settled" },
      },
    },
    focus: {
      initial: "idle",
      states: {
        idle: {
          on: { "user.focus.start": { target: "focusing", actions: "rememberFocusWork" } },
        },
        focusing: {
          on: {
            "user.focus.pause": { target: "paused", actions: "rememberFocusWork" },
            "focus.timer.elapsed": {
              guard: "isFocusWorkElapsed",
              target: "break",
              actions: "rememberFocusBreak",
            },
            "user.focus.reset": "idle",
          },
        },
        break: {
          on: {
            "user.focus.pause": { target: "paused", actions: "rememberFocusBreak" },
            "focus.timer.elapsed": {
              guard: "isFocusBreakElapsed",
              target: "completed",
            },
            "user.focus.reset": "idle",
          },
        },
        paused: {
          on: {
            "user.focus.resume": [
              { guard: "resumesFocusWork", target: "focusing" },
              { target: "break" },
            ],
            "user.focus.reset": "idle",
          },
        },
        completed: {
          on: {
            "user.focus.start": { target: "focusing", actions: "rememberFocusWork" },
            "user.focus.reset": "idle",
          },
        },
      },
    },
  },
});
