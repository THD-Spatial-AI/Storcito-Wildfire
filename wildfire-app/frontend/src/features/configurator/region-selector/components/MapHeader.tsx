import { WorkspaceSelector } from "@/components/workspace";
import { RegionSelector, type AvailableRegion } from "./RegionSelector";
import { Tooltip, TooltipTrigger, TooltipContent } from "@spatialhub/ui";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useTranslation } from "@/i18n";
import type { Workspace } from "@/components/workspace";
import type { FC } from "react";

interface MapHeaderProps {
    allPolygonsCount: number;
    onClearAllPolygons: () => void;
    isLoadingPreference: boolean;
    wsReloadKey: number;
    currentWorkspace: Workspace | null;
    preferredWorkspaceId?: number;
    normalizedWorkspaceId?: number;
    onWorkspaceChange: (workspace: Workspace | null) => void;
    onOpenCreateWorkspace: () => void;
    availableRegions?: AvailableRegion[];
    onRegionSelect?: (region: AvailableRegion) => void;
    /** back to dashboard */
    onBack?: () => void;
}

export const MapHeader: FC<MapHeaderProps> = ({
    allPolygonsCount,
    onClearAllPolygons,
    isLoadingPreference,
    wsReloadKey,
    currentWorkspace,
    preferredWorkspaceId,
    normalizedWorkspaceId,
    onWorkspaceChange,
    onOpenCreateWorkspace,
    availableRegions = [],
    onRegionSelect,
    onBack,
}) => {
    const { t } = useTranslation();
    return (
        // matches results header
        <div className="bg-card border-b border-border px-4 py-1.5 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
                {onBack && (
                    <button
                        type="button"
                        onClick={onBack}
                        className="p-2 hover:bg-muted rounded-lg transition-colors flex-shrink-0"
                        aria-label={t("common.back", "Back")}
                    >
                        <ArrowLeft className="w-5 h-5 text-muted-foreground" />
                    </button>
                )}
                {!isLoadingPreference && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div>
                                <WorkspaceSelector
                                    onWorkspaceChange={onWorkspaceChange}
                                    onCreateWorkspace={onOpenCreateWorkspace}
                                    reloadKey={wsReloadKey}
                                    initialWorkspaceId={normalizedWorkspaceId ?? preferredWorkspaceId ?? undefined}
                                    activeWorkspace={currentWorkspace}
                                />
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            {t("workspace.selectorHint", "Select or create a workspace to organize your models")}
                        </TooltipContent>
                    </Tooltip>
                )}
                {onRegionSelect && availableRegions.length > 0 && (
                    <RegionSelector
                        regions={availableRegions}
                        onRegionSelect={onRegionSelect}
                    />
                )}
                {isLoadingPreference && (
                    <div className="md-fade-in flex items-center gap-2 px-3 py-1.5 border border-border rounded-lg bg-card text-sm">
                        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                        <span className="font-medium text-foreground">{t("model.loadingWorkspace", "Loading workspace...")}</span>
                    </div>
                )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
                {allPolygonsCount > 0 && (
                    <div className="md-fade-in bg-muted border border-border rounded-lg px-2 py-1 flex items-center gap-2">
                        <button
                            onClick={onClearAllPolygons}
                            className="text-xs font-medium text-foreground transition-colors duration-150 hover:text-destructive"
                        >
                            {t('simulation.mapHeader.clearAll')} ({allPolygonsCount})
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
