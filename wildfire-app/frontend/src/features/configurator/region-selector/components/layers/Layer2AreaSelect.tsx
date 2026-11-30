import type { FC } from "react";
import { Info } from "lucide-react";
import { useTranslation } from "@/i18n";

import { BoundaryHierarchyFilter } from "@/features/admin-boundaries";
import { AreaLimitNotice, useAreaScope } from "@/features/area-access";
import { AreaModeTabs, SelectedAreaCard, SelectedAreaList, UploadPanel } from "../area";
import type { ConfiguratorContext } from "./types";

const Hint: FC<{ children: string }> = ({ children }) => (
    <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
        <Info className="mt-px h-3 w-3 shrink-0" />
        {children}
    </p>
);

export const Layer2AreaSelect: FC<{ ctx: ConfiguratorContext }> = ({ ctx }) => {
    const { t } = useTranslation();
    const { state, actions, allPolygonsCount, areaStats } = ctx;
    const area = useAreaScope();
    const mode = state.areaInputMode;
    const hasArea = allPolygonsCount > 0 && !state.isResolvingRegion;
    const regions = state.selectedRegions;

    const areaName =
        (mode === "region" && state.selectedRegionName) ||
        (mode === "upload" && state.uploadedGeoJsonName) ||
        t("configurator.area.drawnArea", "Drawn area");
    const areaDetails = areaStats ? `${areaStats.area} · ${areaStats.perimeter}` : undefined;

    return (
        <div className="space-y-3">
            <AreaLimitNotice />
            <AreaModeTabs value={mode} onChange={actions.setAreaInputMode} />

            {mode === "region" && (
                <div className="space-y-2">
                    {/* wait for scope */}
                    {area.ready && <BoundaryHierarchyFilter
                        filterItems={area.scope?.filterItems}
                        canApply={area.scope?.canApply}
                        activeName={regions.at(-1)?.name}
                        onApply={actions.selectBoundary}
                        onError={() =>
                            actions.handleRegionSelectionError(
                                t("boundaries.loadFailed", "Could not load this boundary. Try again or click on the map."),
                            )
                        }
                    />}
                    <Hint>
                        {t(
                            "configurator.area.multiHint",
                            "Pick several provinces or municipalities, or click them on the map. Click again to remove.",
                        )}
                    </Hint>
                </div>
            )}

            {mode === "draw" && (
                <Hint>
                    {t("configurator.area.drawHint", "Click on the map to add points. Click the first point to close the shape.")}
                </Hint>
            )}

            {mode === "upload" && (
                <UploadPanel error={state.geoJsonUploadError} onFile={(file) => void actions.handleGeoJsonUpload(file)} />
            )}

            {hasArea &&
                (mode === "region" && regions.length > 0 ? (
                    <SelectedAreaList
                        items={regions}
                        details={areaDetails}
                        onRemove={actions.removeRegion}
                        onClear={actions.handleClearAllPolygons}
                    />
                ) : (
                    <SelectedAreaCard name={areaName} details={areaDetails} onClear={actions.handleClearAllPolygons} />
                ))}
        </div>
    );
};
