import type { FC, ReactElement } from "react";
import { MapPinned, Pencil, UploadCloud } from "lucide-react";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { AreaInputMode } from "@/features/configurator/types/area-select";

const MODES: ModeOption<AreaInputMode>[] = [
    { id: "region", icon: MapPinned, key: "configurator.area.modeRegion", label: "Region" },
    { id: "draw", icon: Pencil, key: "configurator.area.modeDraw", label: "Draw" },
    { id: "upload", icon: UploadCloud, key: "configurator.area.modeUpload", label: "Upload" },
];

export interface ModeOption<T extends string> {
    id: T;
    icon: typeof Pencil;
    key: string;
    label: string;
}

interface ModeTabsProps<T extends string> {
    modes: ModeOption<T>[];
    value: T;
    onChange: (mode: T) => void;
    dataTour?: string;
}

/** segmented mode switch */
export function ModeTabs<T extends string>({ modes, value, onChange, dataTour }: ModeTabsProps<T>): ReactElement {
    const { t } = useTranslation();
    return (
        <div
            role="tablist"
            className="grid gap-1 rounded-lg bg-muted p-1"
            style={{ gridTemplateColumns: `repeat(${modes.length}, minmax(0, 1fr))` }}
            data-tour={dataTour}
        >
            {modes.map(({ id, icon: Icon, key, label }) => {
                const active = value === id;
                return (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => !active && onChange(id)}
                        className={cn(
                            "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors duration-150",
                            active
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        <Icon className="h-3.5 w-3.5" />
                        {t(key, label)}
                    </button>
                );
            })}
        </div>
    );
}

/** area input switch */
export const AreaModeTabs: FC<{ value: AreaInputMode; onChange: (mode: AreaInputMode) => void }> = ({ value, onChange }) => (
    <ModeTabs modes={MODES} value={value} onChange={onChange} dataTour="area-input-mode" />
);
