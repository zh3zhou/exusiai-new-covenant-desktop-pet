import type { Ritual } from "@apulupie/contracts";
import { Icon } from "./Icon";

/** Desktop-only accents, never baked into the transparent Codex sprites. */
export function Reaction({ ritual, text, active }: { ritual: Ritual; text: string; active:boolean }) {
  return <div role="status" className="reaction" data-kind={ritual}>
    <div className="caption">{text}</div>
    {active && <div aria-hidden="true" className="gesture-mark">
      <Icon size={24} name={ritual==="sharing"?"pie":ritual==="playing"?"play":"heart"}/>
    </div>}
  </div>;
}
