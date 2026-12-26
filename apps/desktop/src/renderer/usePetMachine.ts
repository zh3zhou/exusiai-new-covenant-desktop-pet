import {
  PET_FORM_BY_STATE,
  type ActivityState,
  type FocusPhase,
  type FormState,
  type PetForm,
  type PresenceMode,
  type PresenceState,
} from "@apulupie/contracts";
import { petMachine } from "@apulupie/state-machine";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createActor, getInitialSnapshot, getNextSnapshot } from "xstate";

interface InitialPetPreferences {
  form?: PetForm;
  formLocked?: boolean;
  presenceMode?: PresenceMode;
}

// Resolve the same legal events as a manual selection, before either decoder
// sees a form. No actor starts or subscribes during React's render phase.
function restoredActor(initial: InitialPetPreferences) {
  let snapshot = getInitialSnapshot(petMachine);
  if (initial.form) {
    snapshot = getNextSnapshot(petMachine, snapshot, { type: "user.form.select", form: initial.form });
  }
  if (initial.formLocked) {
    snapshot = getNextSnapshot(petMachine, snapshot, { type: "user.form.lock", locked: true });
  }
  if (initial.presenceMode) {
    snapshot = getNextSnapshot(petMachine, snapshot, { type: "user.presence.mode", mode: initial.presenceMode });
  }
  return createActor(petMachine, { snapshot });
}

export function usePetMachine(initial: InitialPetPreferences) {
  const [actor] = useState(() => restoredActor(initial));
  const lease = useRef(0);
  const subscribe = useCallback(
    (notify: () => void) => {
      const subscription = actor.subscribe(notify);
      return () => subscription.unsubscribe();
    },
    [actor],
  );
  const getSnapshot = useCallback(() => actor.getSnapshot(), [actor]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useLayoutEffect(() => {
    const ticket = ++lease.current;
    actor.start();
    actor.send({ type: "renderer.animation.completed" });
    return () => {
      // StrictMode immediately re-acquires the same lease. A real unmount
      // stops the actor and never carries a form lock into a different app.
      queueMicrotask(() => {
        if (ticket === lease.current) actor.stop();
      });
    };
  }, [actor]);

  const value = snapshot.value as {
    form: FormState;
    activity: ActivityState;
    presence: PresenceState;
    focus: FocusPhase;
  };
  return {
    actor,
    form: PET_FORM_BY_STATE[value.form],
    activity: value.activity,
    presenceState: value.presence,
    presenceMode: snapshot.context.presenceMode,
    focusPhase: value.focus,
    dragDirection: snapshot.context.dragDirection,
    formLocked: snapshot.context.formLocked,
    machineNotice: snapshot.context.notice,
  };
}
