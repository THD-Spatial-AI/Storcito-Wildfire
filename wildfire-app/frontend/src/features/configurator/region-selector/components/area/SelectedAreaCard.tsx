import type { FC } from "react";
import { CheckCircle2, X } from "lucide-react";
import { useTranslation } from "@/i18n";

interface SelectedAreaCardProps {
    name: string;
    details?: string;
    onClear: () => void;
}

/** chosen area summary */
export const SelectedAreaCard: FC<SelectedAreaCardProps> = ({ name, details, onClear }) => {
    const { t } = useTranslation();
    return (
        <div
            className="md-fade-in flex items-center gap-2.5 rounded-lg border border-border bg-muted px-3 py-2.5"
        >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground" title={name}>
                    {name}
                </p>
                {details && <p className="truncate text-[11px] text-muted-foreground">{details}</p>}
            </div>
            <button
                type="button"
                onClick={onClear}
                aria-label={t("configurator.area.clear", "Clear area")}
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </div>
    );
};
