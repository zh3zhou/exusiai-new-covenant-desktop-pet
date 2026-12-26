import { createActor } from "xstate";
import { describe, expect, it } from "vitest";
import { petMachine } from "../src";

function readyPet() {
  const actor = createActor(petMachine).start();
  actor.send({type: "renderer.animation.completed"});
  return actor;
}

describe("little rituals don't interfere with work", () => {
  it("accepts intentional play during a hover and cancels on drag", () => {
    const pet = readyPet();
    pet.send({type:"user.pet.hover.enter"});
    pet.send({type:"user.pet.ritual", ritual:"petting"});
    expect(pet.getSnapshot().value).toMatchObject({presence:"petting"});
    pet.send({type:"user.pet.drag",phase:"start"});
    expect(pet.getSnapshot().value).toMatchObject({presence:"settled",activity:"DRAGGING"});
  });
  it("opening chat doesn't silently swallow a pending action or stop real work", () => {
    const pet = readyPet();
    pet.send({type:"codex.turn.started"});
    pet.send({type:"user.activity.open"});
    expect(pet.getSnapshot().value).toMatchObject({activity:"THINKING"});
    pet.send({type:"codex.approval.requested"});
    pet.send({type:"user.activity.open"});
    pet.send({type:"user.pet.ritual",ritual:"sharing"});
    expect(pet.getSnapshot().value).toMatchObject({activity:"WAITING_INPUT",presence:"settled"});
  });
  it("does not wake a sleeping pet for a late answer or pointer release", () => {
    const pet = readyPet();
    pet.send({type:"system.locked"});
    pet.send({type:"user.pet.drag",phase:"end"});
    pet.send({type:"codex.turn.completed",status:"completed"});
    expect(pet.getSnapshot().value).toMatchObject({activity:"SLEEPING"});
    pet.send({type:"system.unlocked"});
    expect(pet.getSnapshot().value).toMatchObject({activity:"READY_UNREAD"});
  });
});
