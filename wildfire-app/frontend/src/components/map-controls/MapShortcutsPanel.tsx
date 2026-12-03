import { FC } from "react";
import { Keyboard } from "lucide-react";
import { useTranslation } from "@/i18n";

import { PanelCard } from "./PanelCard";
import { useAccessibilityStore } from "@/features/settings/store/accessibility";

interface MapShortcutsPanelProps {
  inline?: boolean;
  position?: string;
  canPlay?: boolean;
  can3D?: boolean;
  hasRiskLayers?: boolean;
  canFullscreen?: boolean;
  canNewModel?: boolean;
}

const KEY_CLASS =
  "inline-flex h-4 min-w-4 items-center justify-center rounded border border-border bg-muted px-1 font-mono text-[9px] text-foreground";

const ShortcutRow: FC<{ keys: string[]; label: string }> = ({ keys, label }) => (
  <li className="flex items-start gap-1.5">
    <span className="flex flex-shrink-0 items-center gap-0.5">
      {keys.map((key) => (
        <kbd key={key} className={KEY_CLASS}>
          {key}
        </kbd>
      ))}
    </span>
    <span className="text-muted-foreground">{label}</span>
  </li>
);

/** shortcut cheat-sheet card */
export const MapShortcutsPanel: FC<MapShortcutsPanelProps> = ({
  inline = false,
  position,
  canPlay = false,
  can3D = false,
  hasRiskLayers = false,
  canFullscreen = false,
  canNewModel = false,
}) => {
  const { t } = useTranslation();
  const enabled = useAccessibilityStore(state => state.singleKeyShortcuts);
  const content = (
    <div className={inline ? "pt-3 text-sm" : "text-[10px]"}>
      {!enabled && <p className="px-2 pt-2 text-muted-foreground">{t("settings.accessibility.shortcutsDisabled")}</p>}
      <ul className="space-y-1 p-2 leading-snug">
        {enabled && <ShortcutRow keys={["+", "−"]} label={t("map.shortcuts.zoom", "Zoom in and out")} />}
        <ShortcutRow keys={["←", "↑", "↓", "→"]} label={t("map.shortcuts.pan", "Move the map")} />
        {enabled && <>
          {canNewModel && <ShortcutRow keys={["N"]} label={t("map.shortcuts.newModel", "New model")} />}
          {canPlay && <ShortcutRow keys={["Space"]} label={t("modelResults.shortcuts.playPause", "Play / pause daily animation")} />}
          {canFullscreen && <ShortcutRow keys={["F"]} label={t("modelResults.shortcuts.fullscreen", "Toggle fullscreen")} />}
          {can3D && <ShortcutRow keys={["T"]} label={t("modelResults.shortcuts.terrain", "Toggle 3D terrain")} />}
          {hasRiskLayers && <ShortcutRow keys={["L"]} label={t("modelResults.shortcuts.toggleLayer", "Show / hide risk layer")} />}
        </>}
      </ul>
      <p className="px-2 pb-2 text-muted-foreground">{t("settings.accessibility.shortcutContext")}</p>
    </div>
  );

  if (inline) return content;

  return (
    <PanelCard
      position={position}
      icon={<Keyboard className="h-3.5 w-3.5" />}
      title={t("map.shortcuts.title", "Keyboard shortcuts")}
      // no keyboard, touch
      className="[@media(pointer:coarse)]:hidden"
    >
      {content}
    </PanelCard>
  );
};
