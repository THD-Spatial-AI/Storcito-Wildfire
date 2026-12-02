import { useEffect, useMemo, type FC, type ReactNode } from "react";
import { Check, Flame, Loader2, Map as MapIcon, Save } from "lucide-react";
import { useTranslation } from "@/i18n";
import area from "@turf/area";
import length from "@turf/length";
import { polygon, lineString } from "@turf/helpers";

import { Button } from "@spatialhub/ui";
import { cn } from "@/lib/utils";
import type { AreaSelectState, AreaSelectActions } from "@/features/configurator/types/area-select";
import type { WizardStepsApi } from "@/features/configurator/hooks/area-select/useWizardSteps";

import {
    LAYERS,
    Layer2AreaSelect,
    LayerDateSelect,
    type ConfiguratorContext,
    type AreaStats,
} from "./layers";
import { mapStepPanelWidth } from "./wizard";

interface LayerStepperProps {
    state: AreaSelectState;
    actions: AreaSelectActions;
    allPolygonsCount: number;
    polygonCoordinates?: [number, number][][];
    onStepChange?: (step: number) => void;
    tourRequestedStep?: number | null;
    onTourStepHandled?: () => void;
    wizard: WizardStepsApi;
}

const formatArea = (m2: number) =>
    m2 >= 1_000_000
        ? `${(m2 / 1_000_000).toFixed(2)} km²`
        : m2 >= 10_000
            ? `${(m2 / 10_000).toFixed(2)} ha`
            : `${m2.toFixed(0)} m²`;

const formatPerimeter = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(0)} m`);

// numbered card section
const Section: FC<{
    index: number;
    title: string;
    summary?: string;
    done: boolean;
    className?: string;
    children: ReactNode;
}> = ({
    index,
    className,
    title,
    summary,
    done,
    children,
}) => (
    <section className={cn("md-rise relative space-y-3 rounded-xl border border-border/70 bg-card p-3 shadow-sm", className)}>
        <h3 className="flex items-center gap-2">
            <span
                className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold transition-colors duration-200",
                    done ? "bg-muted-foreground text-background" : "bg-muted text-muted-foreground",
                )}
            >
                {done ? <Check className="size-3.5" /> : index}
            </span>
            <span className="text-sm font-semibold tracking-tight text-foreground">{title}</span>
            {summary && (
                <span className="ml-auto truncate pl-2 text-[11px] font-medium text-muted-foreground" title={summary}>
                    {summary}
                </span>
            )}
        </h3>
        {children}
    </section>
);

export const LayerStepper: FC<LayerStepperProps> = ({
    state,
    actions,
    allPolygonsCount,
    polygonCoordinates = [],
    onStepChange,
    tourRequestedStep,
    onTourStepHandled,
    wizard,
}) => {
    const { step, setStep } = wizard;
    const { t, i18n } = useTranslation();

    useEffect(() => {
        onStepChange?.(step);
    }, [onStepChange, step]);

    useEffect(() => {
        if (tourRequestedStep == null) return;
        setStep(tourRequestedStep);
        onTourStepHandled?.();
    }, [onTourStepHandled, setStep, tourRequestedStep]);

    const areaStats = useMemo<AreaStats | null>(() => {
        let totalArea = 0;
        let totalPerimeter = 0;
        for (const coords of polygonCoordinates) {
            if (!coords || coords.length < 3) continue;
            try {
                const closed = [...coords, coords[0]];
                totalArea += area(polygon([closed]));
                totalPerimeter += length(lineString(closed), { units: "kilometers" }) * 1000;
            } catch {
                // skip bad ring
            }
        }
        if (totalArea === 0) return null;
        return {
            area: formatArea(totalArea),
            perimeter: formatPerimeter(totalPerimeter),
            regions: polygonCoordinates.length,
        };
    }, [polygonCoordinates]);

    const ctx: ConfiguratorContext = { state, actions, allPolygonsCount, areaStats };

    const areaBlocking = useMemo<string | null>(() => {
        if (state.areaInputMode === "region" && state.isResolvingRegion) {
            return t("configurator.layer2.regionResolving", "Finding administrative boundary…");
        }
        if (state.areaInputMode === "region" && (!state.selectedRegionName || allPolygonsCount === 0)) {
            return state.regionSelectionError ?? t(
                "configurator.layer2.blockingSelectBoundary",
                "Pick a province or municipality, or click one on the map, to continue.",
            );
        }
        if (allPolygonsCount === 0 || (state.areaInputMode === "upload" && !state.uploadedGeoJsonName)) {
            return state.areaInputMode === "upload"
                ? t("configurator.layer2.blockingUploadGeoJson", "Upload a GeoJSON boundary file or switch back to draw.")
                : t("configurator.layer2.blockingDrawArea", "Draw an area on the map to continue.");
        }
        return null;
    }, [
        state.areaInputMode,
        state.isResolvingRegion,
        state.selectedRegionName,
        state.regionSelectionError,
        state.uploadedGeoJsonName,
        allPolygonsCount,
        t,
    ]);

    const dateBlocking = state.dateSelectionValid
        ? null
        : t("configurator.date.blocking", "Pick a date to continue.");

    const blockingReason = areaBlocking ?? dateBlocking;
    // buttons while saving
    const canSave = blockingReason === null;
    const busy = state.isSaving;
    const blockingIsError = Boolean(blockingReason && state.areaInputMode === "region" && state.regionSelectionError);

    const currentLayer = LAYERS[step - 1] ?? LAYERS[0];
    // model name field
    const autoName =
        (state.areaInputMode === "region" && state.selectedRegionName) ||
        (state.areaInputMode === "upload" && state.uploadedGeoJsonName) ||
        t("configurator.save.customArea", "Custom area");
    const areaSummary =
        areaBlocking === null
            ? state.selectedRegions.length > 1
                ? t("configurator.area.countSummary", { count: state.selectedRegions.length, defaultValue: "{{count}} areas" })
                : areaStats?.area
            : undefined;
    const shortDay = (day: string) =>
        new Date(`${day}T00:00:00`).toLocaleDateString(i18n?.language ?? "en", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
    const period = [state.fromDate, state.toDate].filter((day, i, all) => i === 0 || day !== all[0]);
    const dateSummary = dateBlocking === null ? period.map(shortDay).join(" – ") : undefined;

    return (
        <div
            data-tour="configurator-panel"
            style={{ width: `${mapStepPanelWidth()}px` }}
            className="md-scope pointer-events-auto absolute left-0 top-0 z-30 flex h-full max-w-full flex-col overflow-hidden border-r border-border bg-muted shadow-xl"
        >
            <header className="md-rise flex items-center gap-3 border-b border-border bg-background px-4 py-3 [@media(pointer:coarse)]:gap-2.5 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:py-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background shadow-sm">
                    <Flame className="size-4" />
                </span>
                <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold leading-tight tracking-tight text-foreground">
                        {t(currentLayer.titleKey, currentLayer.title)}
                    </h2>
                    <p className="truncate text-xs text-muted-foreground">
                        {t(currentLayer.subtitleKey, currentLayer.subtitle)}
                    </p>
                </div>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-3 [@media(pointer:coarse)]:space-y-2.5 [@media(pointer:coarse)]:p-2.5">
                <div className="md-rise rounded-xl border border-border/70 bg-card p-3 shadow-sm">
                    <label
                        htmlFor="model-name"
                        className="mb-1.5 flex items-center justify-between text-sm font-semibold tracking-tight text-foreground"
                    >
                        {t("configurator.name.label", "Model name")}
                        <span className="text-[11px] font-normal text-muted-foreground">
                            {t("configurator.name.optional", "Optional")}
                        </span>
                    </label>
                    <input
                        id="model-name"
                        type="text"
                        value={state.modelName}
                        onChange={(event) => actions.setModelName(event.target.value)}
                        maxLength={120}
                        placeholder={autoName}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-[color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    />
                    {/* click example names */}
                    {!state.modelName.trim() && (
                        <div className="md-fade-in mt-2 flex min-w-0 flex-nowrap items-center gap-1.5 [@media(pointer:coarse)]:flex-wrap">
                            <span className="shrink-0 text-[11px] text-muted-foreground">
                                {t("configurator.layer1.suggestedNamesLabel", "Quick picks")}:
                            </span>
                            {[1, 2].map((n) => {
                                const example = t(`configurator.layer1.suggestedName${n}`);
                                return (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => actions.setModelName(example)}
                                        title={example}
                                        className="min-w-0 truncate rounded-full border [@media(pointer:coarse)]:shrink-0 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:py-1 border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-muted-foreground/40 hover:bg-muted hover:text-foreground"
                                    >
                                        {example}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <Section
                    index={1}
                    title={t("configurator.registry.areaTitle", "Area")}
                    summary={areaSummary}
                    done={areaBlocking === null}
                    // dropdowns above date
                    className="z-20"
                >
                    <Layer2AreaSelect ctx={ctx} />
                </Section>

                <Section
                    index={2}
                    title={t("configurator.registry.dateTitle", "Date")}
                    summary={dateSummary}
                    done={dateBlocking === null}
                    className="z-10"
                >
                    <LayerDateSelect ctx={ctx} />
                </Section>
            </div>

            <footer className="w-full shrink-0 space-y-2.5 border-t border-border bg-background px-3 py-3">
                {blockingReason && (
                    <p
                        className={cn(
                            "md-fade-in text-[11px] leading-snug",
                            blockingIsError ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground",
                        )}
                    >
                        {blockingReason}
                    </p>
                )}
                {/* touch one row */}
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        onClick={() => void actions.handleSaveOnly()}
                        disabled={!canSave}
                        aria-busy={busy}
                        className={cn("h-10 flex-1 cursor-pointer rounded-lg text-xs font-medium", busy && "pointer-events-none")}
                    >
                        {state.savingAction === "save" ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <Save className="size-4" />
                        )}
                        {t("configurator.stepper.save", "Save")}
                    </Button>
                    <Button
                        onClick={() => void actions.handleSave()}
                        disabled={!canSave}
                        aria-busy={busy}
                        className={cn("h-10 flex-1 cursor-pointer rounded-lg border-0 bg-primary [@media(pointer:coarse)]:flex-[1.4] text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90", busy && "pointer-events-none")}
                        data-tour="save-button"
                    >
                        {state.savingAction === "run" ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <MapIcon className="size-4" />
                        )}
                        {t("configurator.stepper.showMap", "Show map")}
                    </Button>
                    <button
                        type="button"
                        onClick={actions.handleCancel}
                        className="order-last basis-full text-center text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground [@media(pointer:coarse)]:order-first [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:basis-auto [@media(pointer:coarse)]:rounded-lg [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:text-xs [@media(pointer:coarse)]:hover:bg-muted"
                    >
                        {t("configurator.stepper.introCancel", "Cancel")}
                    </button>
                </div>
            </footer>
        </div>
    );
};
