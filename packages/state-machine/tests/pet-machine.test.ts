import { createActor } from "xstate";
import { describe, expect, it } from "vitest";

import { selectHighestPriorityActivity } from "../src/activity-priority";
import { petMachine } from "../src/pet-machine";

function startPet() {
  const actor = createActor(petMachine);
  actor.start();
  return actor;
}

describe("petMachine form authority", () => {
  it("starts in the work form and changes only on a user form event", () => {
    const actor = startPet();
    expect(actor.getSnapshot().value).toMatchObject({ form: "NEW_COVENANT_ANGEL" });

    actor.send({ type: "codex.turn.started" });
    expect(actor.getSnapshot().value).toMatchObject({ form: "NEW_COVENANT_ANGEL" });

    actor.send({ type: "user.form.select", form: "child-remiel" });
    expect(actor.getSnapshot().value).toMatchObject({ form: "CHILD_REMIEL" });
  });

  it("blocks form switching while locked and exposes a local notice", () => {
    const actor = startPet();
    actor.send({ type: "user.form.lock", locked: true });
    actor.send({ type: "user.form.select", form: "apple-remiel" });

    expect(actor.getSnapshot().value).toMatchObject({ form: "NEW_COVENANT_ANGEL" });
    expect(actor.getSnapshot().context.notice).toBe("形态已锁定，请先解锁。");

    actor.send({ type: "user.form.lock", locked: false });
    actor.send({ type: "user.form.select", form: "apple-remiel" });
    expect(actor.getSnapshot().value).toMatchObject({ form: "APPLE_REMIEL" });
  });
});

describe("petMachine activity mapping", () => {
  it("maps Codex lifecycle events to user-visible activity", () => {
    const actor = startPet();
    actor.send({ type: "codex.turn.started" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "THINKING" });

    actor.send({ type: "codex.item.started", kind: "fileChange" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "WORKING" });

    actor.send({ type: "codex.item.started", kind: "review" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "REVIEWING" });

    actor.send({ type: "codex.approval.requested" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "WAITING_INPUT" });

    actor.send({ type: "codex.turn.completed", status: "completed" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "READY_UNREAD" });

    actor.send({ type: "codex.turn.completed", status: "failed" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "BLOCKED" });
  });

  it("tracks drag direction without changing form", () => {
    const actor = startPet();
    actor.send({ type: "user.form.select", form: "child-remiel" });
    actor.send({ type: "user.pet.drag", phase: "start", direction: "left" });
    expect(actor.getSnapshot().value).toMatchObject({
      form: "CHILD_REMIEL",
      activity: "DRAGGING",
    });
    expect(actor.getSnapshot().context.dragDirection).toBe("left");
  });

  it("updates direction while dragging and restores the previous activity", () => {
    const actor = startPet();
    actor.send({ type: "codex.item.started", kind: "fileChange" });
    actor.send({ type: "user.pet.drag", phase: "start", direction: "right" });
    actor.send({ type: "user.pet.drag", phase: "move", direction: "left" });

    expect(actor.getSnapshot().value).toMatchObject({ activity: "DRAGGING" });
    expect(actor.getSnapshot().context.dragDirection).toBe("left");

    actor.send({ type: "user.pet.drag", phase: "end" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "WORKING" });
  });

  it("keeps the drag visible while remembering a newer Codex activity", () => {
    const actor = startPet();
    actor.send({ type: "renderer.animation.completed" });
    actor.send({ type: "user.pet.drag", phase: "start", direction: "right" });
    actor.send({ type: "codex.approval.requested" });

    expect(actor.getSnapshot().value).toMatchObject({ activity: "DRAGGING" });
    actor.send({ type: "user.pet.drag", phase: "end" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "WAITING_INPUT" });
  });

  it.each([
    ["codex.approval.requested", "WAITING_INPUT"],
    ["completed", "READY_UNREAD"],
    ["failed", "BLOCKED"],
  ] as const)("restores pending activity after lock for %s", (scenario, expected) => {
    const actor = startPet();
    if (scenario === "codex.approval.requested") {
      actor.send({ type: scenario });
    } else {
      actor.send({ type: "codex.turn.completed", status: scenario });
    }
    actor.send({ type: "system.locked" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "SLEEPING" });
    actor.send({ type: "system.unlocked" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: expected });
  });

  it("restores active work after suspend and resume", () => {
    const actor = startPet();
    actor.send({ type: "codex.item.started", kind: "fileChange" });
    actor.send({ type: "system.suspend" });
    actor.send({ type: "system.resume" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "WORKING" });
  });
});

describe("orthogonal presence and focus", () => {
  it("runs one hover reaction at a time and cancels it before dragging", () => {
    const actor = startPet();
    actor.send({ type: "renderer.animation.completed" });

    actor.send({ type: "user.pet.hover.enter" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "IDLE", presence: "hovering" });

    actor.send({ type: "user.pet.hover.enter" });
    expect(actor.getSnapshot().value).toMatchObject({ presence: "hovering" });

    actor.send({ type: "user.pet.hover.cancel" });
    expect(actor.getSnapshot().value).toMatchObject({ presence: "settled" });

    actor.send({ type: "user.pet.hover.enter" });
    actor.send({ type: "renderer.presence.completed" });
    expect(actor.getSnapshot().value).toMatchObject({ presence: "settled" });
  });

  it("lets click activation replace an in-flight hover reaction", () => {
    const actor = startPet();
    actor.send({ type: "renderer.animation.completed" });
    actor.send({ type: "user.pet.hover.enter" });
    actor.send({ type: "user.pet.activate" });

    expect(actor.getSnapshot().value).toMatchObject({ activity: "IDLE", presence: "reacting" });
  });

  it("reacts without changing authoritative Codex activity", () => {
    const actor = startPet();
    actor.send({ type: "renderer.animation.completed" });
    actor.send({ type: "user.pet.activate" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "IDLE", presence: "reacting" });

    actor.send({ type: "renderer.presence.completed" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "IDLE", presence: "settled" });
  });

  it("celebrates a completed turn only until the renderer acknowledges it", () => {
    const actor = startPet();
    actor.send({ type: "codex.turn.completed", status: "completed" });
    expect(actor.getSnapshot().value).toMatchObject({
      activity: "READY_UNREAD",
      presence: "celebrating",
    });
    actor.send({ type: "renderer.presence.completed" });
    expect(actor.getSnapshot().value).toMatchObject({ presence: "settled" });
  });

  it("runs a configurable local focus flow independently of activity", () => {
    const actor = startPet();
    actor.send({ type: "renderer.animation.completed" });
    actor.send({ type: "user.focus.start" });
    expect(actor.getSnapshot().value).toMatchObject({ activity: "IDLE", focus: "focusing" });
    actor.send({ type: "user.focus.pause" });
    expect(actor.getSnapshot().value).toMatchObject({ focus: "paused" });
    actor.send({ type: "user.focus.resume" });
    expect(actor.getSnapshot().value).toMatchObject({ focus: "focusing" });
    actor.send({ type: "focus.timer.elapsed", phase: "focusing" });
    expect(actor.getSnapshot().value).toMatchObject({ focus: "break" });
    actor.send({ type: "focus.timer.elapsed", phase: "break" });
    expect(actor.getSnapshot().value).toMatchObject({ focus: "completed", presence: "celebrating" });
  });

  it("stores the requested presence mode without granting it activity authority", () => {
    const actor = startPet();
    actor.send({ type: "user.presence.mode", mode: "lively" });
    actor.send({ type: "codex.approval.requested" });
    expect(actor.getSnapshot().context.presenceMode).toBe("lively");
    expect(actor.getSnapshot().value).toMatchObject({ activity: "WAITING_INPUT" });
  });
});

describe("activity priority", () => {
  it("uses needs-input, blocked, ready, working, idle order", () => {
    expect(selectHighestPriorityActivity(["IDLE", "WORKING", "READY_UNREAD"])).toBe(
      "READY_UNREAD",
    );
    expect(selectHighestPriorityActivity(["READY_UNREAD", "BLOCKED", "WAITING_INPUT"])).toBe(
      "WAITING_INPUT",
    );
  });
});
