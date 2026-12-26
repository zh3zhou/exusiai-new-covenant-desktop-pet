import { CODEX_V2_ATLAS, createAnimationCommand, type AnimationCommand } from "@apulupie/animation-runtime";
import type { FocusPhase, PresenceState } from "@apulupie/contracts";
import { useLayoutEffect, useRef, useState } from "react";
import { PUBLIC_PET_ATLAS_URLS } from "./petAtlas";
import type { ActivityId, FormId } from "./types";
import { usePetGesture, type PetGestureProps } from "./usePetGesture";
import { usePetPlayback } from "./usePetPlayback";
import { stageRegistration } from "../application/stageRegistration";

interface PetStageProps extends PetGestureProps {
  command?: AnimationCommand;
  onAnimationComplete?: (sequence: number) => void;
  form: FormId;
  activity: ActivityId;
  presenceState?: PresenceState;
  focusPhase?: FocusPhase;
  reducedMotion: boolean;
  onReady: () => void;
}

type StaticAtlasStatus = "loading" | "ready" | "error";

interface StaticAtlasState {
  readonly requestedForm: FormId;
  readonly displayedForm: FormId | null;
  readonly status: StaticAtlasStatus;
}

function EmergencyPet({ form }: { form: FormId }) {
  if (form === "apple-remiel") {
    return (
      <svg className="pet-emergency-fallback" viewBox="0 0 192 208" data-last-resort="true" aria-hidden="true">
        <path d="M100 42c2-17 10-24 19-28" fill="none" stroke="#382a37" strokeWidth="9" strokeLinecap="round" />
        <path d="M108 30c18-13 34-7 39 3-15 9-29 10-39-3Z" fill="#7bc984" stroke="#382a37" strokeWidth="4" />
        <path d="M96 48c43-22 77 12 72 65-4 47-30 76-72 76s-68-29-72-76c-5-53 29-87 72-65Z" fill="#e96878" stroke="#382a37" strokeWidth="6" />
        <path d="M48 106c10-31 30-47 48-47s38 16 48 47v48H48Z" fill="#f7f1ed" />
        <circle cx="75" cy="115" r="7" fill="#e5b84e" stroke="#382a37" strokeWidth="4" />
        <path d="M113 114c10 0 16 6 16 13" fill="none" stroke="#382a37" strokeWidth="5" strokeLinecap="round" />
      </svg>
    );
  }

  if (form === "child-remiel") {
    return (
      <svg className="pet-emergency-fallback" viewBox="0 0 192 208" data-last-resort="true" aria-hidden="true">
        <ellipse cx="96" cy="23" rx="35" ry="9" fill="none" stroke="#f3d878" strokeWidth="5" />
        <path d="M42 191 58 79h76l16 112-54-26Z" fill="#282936" stroke="#171923" strokeWidth="6" strokeLinejoin="round" />
        <circle cx="96" cy="72" r="40" fill="#f7efe9" stroke="#382a37" strokeWidth="6" />
        <path d="M55 71c3-37 24-48 45-46 25 2 40 20 38 49-18-7-29-19-37-33-8 17-25 27-46 30Z" fill="#c94f56" />
        <circle cx="78" cy="80" r="6" fill="#e4b64e" stroke="#382a37" strokeWidth="3" />
        <circle cx="112" cy="80" r="6" fill="#e4b64e" stroke="#382a37" strokeWidth="3" />
        <path d="M86 100c7 6 14 6 21 0" fill="none" stroke="#382a37" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg className="pet-emergency-fallback" viewBox="0 0 192 208" data-last-resort="true" aria-hidden="true">
      <ellipse cx="96" cy="18" rx="38" ry="9" fill="none" stroke="#f1ede0" strokeWidth="5" />
      <path d="M66 105 16 76l30 66 35 8M126 105l50-29-30 66-35 8" fill="#f5f0e5" stroke="#3b3541" strokeWidth="5" strokeLinejoin="round" />
      <path d="M68 107 47 166l49 31 49-31-21-59Z" fill="#252632" stroke="#171923" strokeWidth="6" />
      <circle cx="96" cy="75" r="39" fill="#f7efe9" stroke="#382a37" strokeWidth="6" />
      <path d="M57 74c2-36 26-49 48-45 23 4 37 23 32 48-18-7-28-21-34-34-10 16-25 26-46 31Z" fill="#d84b55" />
      <circle cx="78" cy="82" r="6" fill="#d9a347" stroke="#382a37" strokeWidth="3" />
      <circle cx="112" cy="82" r="6" fill="#d9a347" stroke="#382a37" strokeWidth="3" />
      <path d="M86 101c7 5 14 5 21 0" fill="none" stroke="#382a37" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function PetStage(props: PetStageProps) {
  const {
    form, activity, presenceState = "settled", focusPhase = "idle", dragDirection,
    reducedMotion, onReady, onAnimationComplete,
  } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const gesture = usePetGesture(hostRef, props);
  const [staticAtlas, setStaticAtlas] = useState<StaticAtlasState>({
    requestedForm: form,
    displayedForm: null,
    status: "loading",
  });
  useLayoutEffect(() => {
    setStaticAtlas((current) => current.requestedForm === form
      ? current
      : {
          requestedForm: form,
          displayedForm: current.displayedForm,
          status: current.displayedForm === form ? "ready" : "loading",
        });
  }, [form]);
  const command = props.command ?? createAnimationCommand({
    sequence: 0, form, activity, presence: presenceState, focus: focusPhase, dragDirection,
  });
  const status = staticAtlas.requestedForm === form ? staticAtlas.status : "loading";
  const { pixiVisible, timedOut, cropRef, imageRef } = usePetPlayback(hostRef, {
    command, form, activity, reducedMotion,
    staticForm: staticAtlas.displayedForm,
    staticError: status === "error",
    onReady, onAnimationComplete,
  });

  const loaded = (valid: boolean) => {
    setStaticAtlas((current) => current.requestedForm !== form ? current : {
      requestedForm: form,
      displayedForm: valid ? form : current.displayedForm,
      status: valid ? "ready" : "error",
    });
  };
  const hasStaticAtlas = staticAtlas.displayedForm !== null;
  // Keep the old registration until the next atlas has actually decoded.
  const registration = stageRegistration(staticAtlas.displayedForm ?? form);
  const staticAtlasStatus = timedOut && status === "loading" ? "error" : status;
  const rendererMode = pixiVisible ? "pixi"
    : hasStaticAtlas ? "static-atlas"
    : staticAtlasStatus === "error" ? "emergency" : "static-loading";

  return (
    <div
      ref={hostRef}
      className="pet-stage"
      role="button"
      tabIndex={0}
      aria-label="蕾缪乐桌宠。点击打开或收起对话。"
      aria-description={props.onPetting ? "按住不动可以摸摸，拖动可以移动桌宠。" : undefined}
      {...gesture}
      data-renderer-mode={rendererMode}
      data-static-atlas-status={staticAtlasStatus}
      data-playback-clip={command.clip}
      data-playback-loop={command.loop ? "true" : "false"}
    >
      <div
        className={`pet-static-fallback${pixiVisible ? " is-pixi-ready" : ""}${hasStaticAtlas ? " is-atlas-ready" : ""}`}
        style={{ transform: `translate(-50%, -50%) translateY(${registration.offsetY}px) scale(${registration.scale})` }}
        aria-hidden="true"
      >
        {staticAtlasStatus === "error" && !hasStaticAtlas && <EmergencyPet form={form} />}
        <div ref={cropRef} className={`pet-static-atlas-crop${hasStaticAtlas ? " is-ready" : ""}`}>
          {staticAtlas.displayedForm !== null && (
            <img
              key={staticAtlas.displayedForm}
              ref={imageRef}
              data-atlas-displayed="true"
              src={PUBLIC_PET_ATLAS_URLS[staticAtlas.displayedForm]}
              alt=""
              draggable={false}
              width={CODEX_V2_ATLAS.width}
              height={CODEX_V2_ATLAS.height}
            />
          )}
          {staticAtlas.displayedForm !== form && status !== "error" && (
            <img
              key={form}
              data-atlas-preload="true"
              src={PUBLIC_PET_ATLAS_URLS[form]}
              alt=""
              draggable={false}
              width={CODEX_V2_ATLAS.width}
              height={CODEX_V2_ATLAS.height}
              className="pet-static-atlas-preload"
              onLoad={({ currentTarget }) => loaded(
                currentTarget.naturalWidth === CODEX_V2_ATLAS.width
                  && currentTarget.naturalHeight === CODEX_V2_ATLAS.height,
              )}
              onError={() => loaded(false)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
