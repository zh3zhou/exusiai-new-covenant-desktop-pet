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
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { createActor } from "xstate";

interface InitialPetPreferences {
  form?: PetForm;
  formLocked?: boolean;
  presenceMode?: PresenceMode;
}

// The companion has one app-wide state authority. Keeping the actor at module
// scope also avoids React StrictMode's development-only effect cleanup from
// permanently stopping an actor that cannot be restarted.
const petActor = createActor(petMachine);
petActor.start();

export function usePetMachine(initial: InitialPetPreferences) {
  const actor = useMemo(() => petActor, []);
  const subscribe = useCallback(
    (notify: () => void) => {
      const subscription = actor.subscribe(notify);
      return () => subscription.unsubscribe();
    },
    [actor],
  );
  const getSnapshot = useCallback(() => actor.getSnapshot(), [actor]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    actor.send({ type: "renderer.animation.completed" });
    if (initial.form && initial.form !== "new-covenant-angel") {
      actor.send({ type: "user.form.select", form: initial.form });
    }
    if (initial.formLocked) {
      actor.send({ type: "user.form.lock", locked: true });
    }
    if (initial.presenceMode) {
      actor.send({ type: "user.presence.mode", mode: initial.presenceMode });
    }
  }, [actor, initial.form, initial.formLocked, initial.presenceMode]);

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
