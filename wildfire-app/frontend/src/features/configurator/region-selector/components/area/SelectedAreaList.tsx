import type { FC } from "react";
import { MapPin, X } from "lucide-react";
import { useTranslation } from "@/i18n";

interface SelectedAreaListProps {
    items: { id: string; name: string }[];
    details?: string;
    onRemove: (id: string) => void;
    onClear: () => void;
}

/** picked areas chips */
export const SelectedAreaList: FC<SelectedAreaListProps> = ({ items, details, onRemove, onClear }) => {
    const { t } = useTranslation();
    return (
        <div className="md-fade-in space-y-2">
            <ul className="flex flex-wrap gap-1.5">
                {items.map((item) => (
                    <li
                        key={item.id}
                        className="flex max-w-full items-center gap-1 rounded-full border border-border bg-muted py-0.5 pl-2.5 pr-1 text-xs font-medium text-foreground"
                    >
                        <MapPin className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="truncate" title={item.name}>
                            {item.name}
                        </span>
                        <button
                            type="button"
                            onClick={() => onRemove(item.id)}
                            aria-label={t("configurator.area.removeArea", { name: item.name, defaultValue: "Remove {{name}}" })}
                            className="rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    </li>
                ))}
            </ul>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{details}</span>
                {items.length > 1 && (
                    <button
                        type="button"
                        onClick={onClear}
                        className="font-medium transition-colors hover:text-foreground"
                    >
                        {t("configurator.area.clearAll", "Clear all")}
                    </button>
                )}
            </div>
        </div>
    );
};
