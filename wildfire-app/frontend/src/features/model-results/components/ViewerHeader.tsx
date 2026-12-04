import { FC } from "react";
import { ArrowLeft, Calendar, Loader2, Map as MapIcon, MapPin, RefreshCw, Table2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "@/i18n";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@spatialhub/ui";
import { WorkspaceSelector, type Workspace } from "@/components/workspace";
import type { Model } from "@/features/model-dashboard";
import type { ModelDateStepper } from "../hooks/useModelDateStepper";
import type { ResultsView } from "@/features/settings/store/accessibility";

interface ViewerHeaderProps {
  model: Model | null;
  dateRange: string | null;
  loading: boolean;
  isLoadingPreference: boolean;
  selectedWorkspace: Workspace | null;
  currentWorkspace: Workspace | null;
  preferredWorkspaceId: number | null;
  workspaceModels: Model[];
  selectedModelId: number | null;
  isLoadingModels: boolean;
  wsReloadKey: number;
  hasRiskLayers: boolean;
  layerOpacity: number;
  onWorkspaceChange: (workspace: Workspace | null) => void;
  onCreateWorkspace: () => void;
  onModelChange: (modelId: string) => void;
  onOpacityChange: (opacity: number) => void;
  onRefresh: () => void;
  dateStepper?: ModelDateStepper;
  resultsView: ResultsView;
  onResultsViewChange: (view: ResultsView) => void;
}

const VIEWS = [
  { id: "map", icon: MapIcon, key: "modelResults.layer.viewMap", label: "Map" },
  { id: "table", icon: Table2, key: "settings.accessibility.tableView", label: "Table" },
] as const;

// map or table
const ResultsViewSwitch: FC<{ value: ResultsView; onChange: (view: ResultsView) => void }> = ({ value, onChange }) => {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t("settings.accessibility.resultsView")} className="inline-flex h-8 items-center rounded-lg border border-border bg-card p-0.5">
      {VIEWS.map(({ id, icon: Icon, key, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          aria-label={t(key, label)}
          onClick={() => value !== id && onChange(id)}
          className={`inline-flex h-full cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
            value === id ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {/* text on wide */}
          <span className="hidden lg:inline">{t(key, label)}</span>
        </button>
      ))}
    </div>
  );
};

// viewer top bar
export const ViewerHeader: FC<ViewerHeaderProps> = ({
  model,
  dateRange,
  loading,
  isLoadingPreference,
  selectedWorkspace,
  currentWorkspace,
  preferredWorkspaceId,
  workspaceModels,
  selectedModelId,
  isLoadingModels,
  wsReloadKey,
  hasRiskLayers,
  layerOpacity,
  onWorkspaceChange,
  onCreateWorkspace,
  onModelChange,
  onOpacityChange,
  onRefresh,
  dateStepper,
  resultsView,
  onResultsViewChange,
}) => {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const locale = i18n?.language ?? "en";
  const formatDay = (day: string) =>
    new Date(`${day}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  return (
    <header className="bg-card border-b border-border flex-shrink-0">
      <div className="px-4 py-1.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/app/model-dashboard")}
            className="p-2 hover:bg-muted rounded-lg transition-colors flex-shrink-0"
            aria-label={t("common.back", "Back")}
          >
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
          </button>

          {isLoadingPreference ? (
            <div className="flex items-center gap-2 px-3 py-1.5 border border-border rounded-lg bg-card text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              <span className="font-medium text-foreground">
                {t("modelResults.loadingWorkspace", "Loading workspace…")}
              </span>
            </div>
          ) : (
            <>
              <WorkspaceSelector
                onWorkspaceChange={onWorkspaceChange}
                onCreateWorkspace={onCreateWorkspace}
                reloadKey={wsReloadKey}
                initialWorkspaceId={model?.workspace?.id ?? preferredWorkspaceId ?? undefined}
                activeWorkspace={selectedWorkspace ?? currentWorkspace}
              />

              {selectedWorkspace && (
                <Select
                  value={selectedModelId?.toString() ?? ""}
                  onValueChange={onModelChange}
                  disabled={isLoadingModels || workspaceModels.length === 0}
                >
                  <SelectTrigger className="w-[220px] h-9">
                    <SelectValue
                      placeholder={
                        isLoadingModels
                          ? t("modelResults.loadingModels", "Loading models…")
                          : workspaceModels.length === 0
                            ? t("modelResults.noCompletedModels", "No completed models")
                            : t("modelResults.selectModel", "Select a model")
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {workspaceModels.map((m) => (
                      <SelectItem key={m.id} value={m.id.toString()}>
                        {m.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </>
          )}

          {model && (
            <div className="hidden md:flex items-center gap-4 text-sm text-muted-foreground border-l border-border pl-4 min-w-0">
              {model.region && (
                // keep name visible
                <span
                  className="flex min-w-[5.5rem] items-center gap-1"
                  title={model.region.split(", ").map((part) => t(`locations.${part}`, part)).join(", ")}
                >
                  <MapPin className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">
                    {model.region
                      .split(", ")
                      .map((part) => t(`locations.${part}`, part))
                      .join(", ")}
                  </span>
                </span>
              )}
              {dateStepper?.currentDate ? (
                // day switching lives
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <Calendar className="w-4 h-4 flex-shrink-0" />
                  {formatDay(dateStepper.pendingDate ?? dateStepper.currentDate)}
                </span>
              ) : (
                dateRange && (
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <Calendar className="w-4 h-4 flex-shrink-0" />
                    {dateRange}
                  </span>
                )
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <ResultsViewSwitch value={resultsView} onChange={onResultsViewChange} />
          {hasRiskLayers && (
            <div className="h-8 px-3 inline-flex items-center gap-2 text-xs border border-border rounded-lg bg-card">
              <label htmlFor="mr-opacity" className="font-medium text-foreground">
                {t("modelResults.layer.opacity", "Opacity")}
              </label>
              <input
                id="mr-opacity"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={layerOpacity}
                onChange={(e) => onOpacityChange(Number.parseFloat(e.target.value))}
                className="w-24 h-1.5 bg-muted rounded-lg appearance-none cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #ea580c 0%, #ea580c ${layerOpacity * 100}%, var(--muted) ${layerOpacity * 100}%, var(--muted) 100%)`,
                }}
                aria-label="Layer opacity"
              />
              <span className="w-9 text-right font-medium text-muted-foreground">
                {Math.round(layerOpacity * 100)}%
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefresh}
            className="h-8 px-3 inline-flex items-center gap-2 border border-border bg-card hover:bg-muted rounded-lg transition-colors text-xs font-medium text-foreground"
            aria-label={t("common.refresh", "Refresh")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh", "Refresh")}
          </button>
        </div>
      </div>
    </header>
  );
};
