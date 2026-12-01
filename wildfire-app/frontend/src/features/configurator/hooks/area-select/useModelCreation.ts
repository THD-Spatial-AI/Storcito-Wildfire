import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { modelService } from "@/features/model-dashboard";
import {
  useCreateModelMutation,
  useUpdateModelMutation2,
} from "@/features/model-dashboard";
import { useWorkspaceStore } from "@/components/workspace";
import { clampBuffer } from "@/features/configurator/constants/buffer-distance";
import type { CalculationMode, UseAreaSelectProps } from "@/features/configurator/types/area-select";
import {
  asRecord,
  extractPolygonsFromModelCoordinates,
  getAreaInputModeFromConfig,
  getDateInputValue,
  getSelectedRegionCountryFromConfig,
  getSelectedRegionNameFromConfig,
  getUploadedGeoJsonNameFromConfig,
  lookupRegionForPolygons,
} from "./utils";
import type { AreaSelectStateApi } from "./useAreaSelectState";
import type { MapDrawingApi } from "./useMapDrawing";


const DASHBOARD_ROUTE = "/app/model-dashboard";
const resultsRoute = (id: number) => `/app/model-results/${id}`;

// default engine layers
const DEFAULT_LAYERS = {
  weather_overlay: true,
  terrain_analysis: true,
  historical_fires: true,
};

// default dynamic mode
const calculationModeFromConfig = (cfg: Record<string, unknown>): CalculationMode =>
  asRecord(cfg.parameters)?.calculation_mode === "static" ? "static" : "dynamic";

// region and country
const resolveLocation = async (
  polygons: [number, number][][],
  regionName?: string,
  regionCountry?: string,
) => {
  if (regionName && regionCountry) return { region: regionName, country: regionCountry };
  const resolved = await lookupRegionForPolygons(polygons);
  return { region: regionName || resolved.region, country: regionCountry || resolved.country };
};

interface BuildModelInput {
  title: string;
  fromDate: string;
  toDate: string;
  calculationMode: CalculationMode;
  workspaceId?: number;
  region: string;
  country: string;
  polygons: [number, number][][];
  bufferDistance: number;
  areaInputMode: string;
  uploadedGeoJsonName?: string;
  regionName?: string;
  regionCountry?: string;
  originalConfig?: Record<string, unknown>;
}

// model payload
const buildModelData = (input: BuildModelInput) => {
  const isRegion = input.areaInputMode === "region";
  return {
    title: input.title,
    from_date: input.fromDate,
    to_date: input.toDate,
    workspace_id: input.workspaceId,
    region: input.region,
    country: input.country,
    coordinates: {
      type: "MultiPolygon",
      coordinates: input.polygons.map((polygon) => [polygon]),
    },
    config: {
      ...(input.originalConfig ?? {}),
      buffer_distance: input.bufferDistance,
      parameters: {
        ...(asRecord(input.originalConfig?.parameters) ?? {}),
        calculation_mode: input.calculationMode,
        optional_layers: DEFAULT_LAYERS,
        // use nightly map
        force_compute: false,
      },
      area_input: {
        method: input.areaInputMode,
        uploaded_geojson_name: input.uploadedGeoJsonName ?? null,
        selected_region_name: isRegion ? (input.regionName ?? null) : null,
        selected_region_country: isRegion ? (input.regionCountry ?? null) : null,
      },
    } as Record<string, unknown>,
  };
};

interface UseModelCreationOptions extends Pick<
  UseAreaSelectProps,
  "onCancel" | "editMode" | "existingModelId"
> {
  state: AreaSelectStateApi;
  drawing: MapDrawingApi;
  onError?: (message: string) => void;
  /** translated fallbacks */
  errorMessages?: {
    save?: string;
    create?: string;
    startCalculation?: string;
    customArea?: string;
  };
}

const describeError = (error: unknown, fallback: string): string => {
  const response = (error as { response?: { data?: { error?: string; message?: string } } })
    ?.response;
  const serverMessage = response?.data?.error ?? response?.data?.message;
  if (typeof serverMessage === "string" && serverMessage.trim()) return serverMessage.trim();
  const message = (error as { message?: string })?.message;
  if (typeof message === "string" && message.trim()) return `${fallback} (${message.trim()})`;
  return fallback;
};

export const useModelCreation = ({
  state,
  drawing,
  onCancel,
  editMode = false,
  existingModelId,
  onError,
  errorMessages,
}: UseModelCreationOptions) => {
  const navigate = useNavigate();
  const params = useParams();
  const modelId = editMode ? existingModelId || Number.parseInt(params.id || "0", 10) : undefined;

  const createModelMutation = useCreateModelMutation();
  const updateModelMutation = useUpdateModelMutation2();
  const currentWorkspace = useWorkspaceStore((s) => s.currentWorkspace);

  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const [savingAction, setSavingAction] = useState<"save" | "run" | null>(null);
  const [isLoadingModel, setIsLoadingModel] = useState(false);

  const {
    modelName,
    fromDate,
    toDate,
    bufferDistance,
    calculationMode,
    dateSelectionValid,
    areaInputMode,
    uploadedGeoJsonName,
    originalConfig,
    setModelName,
    setBufferDistanceRaw,
    setOriginalConfig,
    setAreaInputModeRaw,
    setUploadedGeoJsonName,
    setFromDate,
    setToDate,
    setCalculationModeRaw,
  } = state;

  const {
    allPolygons,
    loadedCoordinates,
    setAllPolygons,
    setLoadedCoordinates,
    selectedRegionName,
    setSelectedRegionName,
    selectedRegionCountry,
    setSelectedRegionCountry,
    isResolvingRegion,
  } = drawing;

  // edit-mode load
  useEffect(() => {
    if (!editMode || !modelId) return;
    let cancelled = false;
    setIsLoadingModel(true);
    (async () => {
      try {
        const response = await modelService.getModelById(modelId);
        if (cancelled || !response.success || !response.data) return;
        const model = response.data;
        if (model.title) setModelName(model.title);
        const cfg = asRecord(model.config);
        if (cfg) {
          setOriginalConfig(cfg);
          if (typeof cfg.buffer_distance === "number") {
            setBufferDistanceRaw(clampBuffer(cfg.buffer_distance));
          }
          const loadedAreaMode = getAreaInputModeFromConfig(cfg);
          if (loadedAreaMode) setAreaInputModeRaw(loadedAreaMode);
          const loadedGeoJsonName = getUploadedGeoJsonNameFromConfig(cfg);
          if (loadedGeoJsonName) setUploadedGeoJsonName(loadedGeoJsonName);
          setSelectedRegionName(getSelectedRegionNameFromConfig(cfg));
          setSelectedRegionCountry(getSelectedRegionCountryFromConfig(cfg));
          setCalculationModeRaw(calculationModeFromConfig(cfg));
        }
        const loadedFrom = getDateInputValue(model.from_date) ?? getDateInputValue(model.to_date);
        const loadedTo = getDateInputValue(model.to_date) ?? loadedFrom;
        if (loadedFrom && loadedTo) {
          setFromDate(loadedFrom);
          setToDate(loadedTo);
        }
        const polys = extractPolygonsFromModelCoordinates(model.coordinates);
        if (polys.length > 0) setLoadedCoordinates(polys);
      } catch {
        /* ignore load errors */
      } finally {
        if (!cancelled) setIsLoadingModel(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode, modelId]);

  useEffect(() => {
    if (editMode && loadedCoordinates && loadedCoordinates.length > 0) {
      setAllPolygons(loadedCoordinates);
    }
  }, [editMode, loadedCoordinates, setAllPolygons]);

  const handleCancel = useCallback((): void => {
    if (onCancel) {
      onCancel();
      return;
    }
    navigate(DASHBOARD_ROUTE);
  }, [onCancel, navigate]);

  const regionPending = areaInputMode === "region" && (!selectedRegionName || isResolvingRegion);
  const canSave = dateSelectionValid && allPolygons.length > 0 && !regionPending;

  // save, maybe run
  const persist = useCallback(async (run: boolean): Promise<void> => {
    // one save time
    if (!canSave || savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setSavingAction(run ? "run" : "save");
    try {
      const { region, country } = await resolveLocation(
        allPolygons,
        areaInputMode === "region" ? selectedRegionName : undefined,
        areaInputMode === "region" ? selectedRegionCountry : undefined,
      );

      const areaLabel =
        (areaInputMode === "region" && selectedRegionName) || region || (errorMessages?.customArea ?? "Custom area");
      // name or area
      const title = modelName.trim() || areaLabel;
      const modelData = buildModelData({
        title,
        fromDate,
        toDate,
        calculationMode,
        workspaceId: currentWorkspace?.id,
        region,
        country,
        polygons: allPolygons,
        bufferDistance,
        areaInputMode,
        uploadedGeoJsonName,
        regionName: selectedRegionName,
        regionCountry: selectedRegionCountry,
        originalConfig,
      });

      let savedModelId: number | undefined;
      if (editMode && modelId) {
        await updateModelMutation.mutateAsync({ id: modelId, data: modelData });
        savedModelId = modelId;
      } else {
        const created = await createModelMutation.mutateAsync(modelData);
        savedModelId = created?.data?.id;
      }
      if (!savedModelId || !run) {
        navigate(DASHBOARD_ROUTE, { state: { workspaceId: currentWorkspace?.id } });
        return;
      }

      try {
        await modelService.startCalculation(savedModelId);
      } catch (error) {
        onError?.(
          describeError(
            error,
            errorMessages?.startCalculation ??
              "The model was saved, but the map could not be prepared."
          )
        );
        navigate(DASHBOARD_ROUTE, { state: { workspaceId: currentWorkspace?.id } });
        return;
      }

      navigate(resultsRoute(savedModelId));
    } catch (error) {
      onError?.(
        describeError(
          error,
          editMode
            ? errorMessages?.save ?? "The model could not be saved. Please try again."
            : errorMessages?.create ?? "The model could not be created. Please try again."
        )
      );
    } finally {
      savingRef.current = false;
      setIsSaving(false);
      setSavingAction(null);
    }
  }, [
    canSave,
    fromDate,
    toDate,
    calculationMode,
    modelName,
    bufferDistance,
    editMode,
    modelId,
    allPolygons,
    areaInputMode,
    uploadedGeoJsonName,
    selectedRegionName,
    selectedRegionCountry,
    currentWorkspace?.id,
    originalConfig,
    updateModelMutation,
    createModelMutation,
    navigate,
    onError,
    errorMessages,
  ]);

  const handleSave = useCallback(() => persist(true), [persist]);
  const handleSaveOnly = useCallback(() => persist(false), [persist]);

  return {
    isSaving,
    savingAction,
    isLoadingModel,
    handleSave,
    handleSaveOnly,
    handleCancel,
  };
};
