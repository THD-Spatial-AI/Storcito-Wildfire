import { useCallback, useEffect, useState } from "react";
import { settingsService } from "@/features/settings";
import { DEFAULT_BUFFER_DISTANCE } from "@/features/configurator/constants/buffer-distance";
import { webservicesService } from "@/features/admin-dashboard";
import type {
  AreaInputMode,
  CalculationMode,
  DateRangeSelection,
} from "@/features/configurator/types/area-select";

const formatDate = ({ year, month, day }: { year: number; month: number; day: number }) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

// fire season october
const inFireSeason = (day: string) => {
  const month = Number(day.slice(5, 7));
  return month >= 5 && month <= 10;
};

const uniqueSorted = (dates: string[]) => [...new Set(dates)].filter(inFireSeason).sort();

// each start day
export const daysBetween = (start: string, end: string): string[] => {
  const days: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const stop = new Date(`${end}T00:00:00Z`);
  while (cursor <= stop && days.length < 400) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
};

// picked dates fit
const isDateSelectionValid = (
  mode: CalculationMode,
  fromDate: string,
  toDate: string,
  staticDates: string[],
  dynamicDates: string[],
) => {
  if (!fromDate || !toDate || fromDate > toDate) return false;
  if (mode === "static") return fromDate === toDate && staticDates.includes(fromDate);
  const available = new Set(dynamicDates);
  return daysBetween(fromDate, toDate).every((day) => available.has(day));
};

interface UseAreaSelectStateOptions {
  editMode: boolean;
}

export const useAreaSelectState = ({ editMode }: UseAreaSelectStateOptions) => {
  const [modelName, setModelName] = useState<string>("");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [bufferDistance, setBufferDistanceRaw] = useState<number>(DEFAULT_BUFFER_DISTANCE);
  const [availablePrecomputedDates, setAvailablePrecomputedDates] = useState<string[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [availableStaticDates, setAvailableStaticDates] = useState<string[]>([]);
  const [calculationMode, setCalculationModeRaw] = useState<CalculationMode>("dynamic");
  const [isLoadingDates, setIsLoadingDates] = useState(true);
  const [originalConfig, setOriginalConfig] = useState<Record<string, unknown> | undefined>(
    undefined
  );

  const [areaInputMode, setAreaInputModeRaw] = useState<AreaInputMode>("region");
  const [uploadedGeoJsonName, setUploadedGeoJsonName] = useState<string | undefined>();
  const [geoJsonUploadError, setGeoJsonUploadError] = useState<string | undefined>();

  const [isDrawing, setIsDrawing] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  const [showAreaSelectTour, setShowAreaSelectTour] = useState(false);

  const setAreaInputMode = useCallback((mode: AreaInputMode) => {
    setAreaInputModeRaw(mode);
    setGeoJsonUploadError(undefined);
  }, []);

  const handleUpdateRange = useCallback((e: DateRangeSelection) => {
    setFromDate(formatDate(e.start));
    setToDate(formatDate(e.end));
  }, []);

  // days with maps
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const load = async (attempt: number) => {
      let failed = false;
      const fetchDates = (request: () => Promise<string[]>) =>
        request().catch(() => {
          failed = true;
          return [] as string[];
        });
      const [precomputed, withData, hottest] = await Promise.all([
        fetchDates(() => webservicesService.getAvailablePrecomputedDates()),
        fetchDates(() => webservicesService.getAvailableDynamicDates()),
        fetchDates(() => webservicesService.getAvailableStaticDates()),
      ]);
      if (cancelled) return;
      const ready = uniqueSorted(precomputed);
      const all = uniqueSorted([...withData, ...ready]);
      // engine busy restarting
      if ((failed || all.length === 0) && attempt < 5) {
        timer = window.setTimeout(() => void load(attempt + 1), 2_000 * attempt);
        return;
      }
      setAvailablePrecomputedDates(ready);
      setAvailableDates(all);
      setAvailableStaticDates([...new Set(hottest)].sort());
      setIsLoadingDates(false);
    };
    void load(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const dateSelectionValid = isDateSelectionValid(
    calculationMode,
    fromDate,
    toDate,
    availableStaticDates,
    availableDates,
  );

  // default day mode
  const defaultDay = useCallback(
    (mode: CalculationMode) =>
      mode === "static"
        ? availableStaticDates.at(-1)
        : (availablePrecomputedDates.at(-1) ?? availableDates.at(-1)),
    [availableDates, availablePrecomputedDates, availableStaticDates],
  );

  // no valid preselect
  useEffect(() => {
    if (isLoadingDates || dateSelectionValid) return;
    if (editMode && fromDate) return;
    const day = defaultDay(calculationMode);
    if (!day) return;
    setFromDate(day);
    setToDate(day);
  }, [calculationMode, dateSelectionValid, defaultDay, editMode, fromDate, isLoadingDates]);

  const setCalculationMode = useCallback(
    (mode: CalculationMode) => {
      setCalculationModeRaw(mode);
      const day = defaultDay(mode);
      setFromDate(day ?? "");
      setToDate(day ?? "");
    },
    [defaultDay],
  );

  useEffect(() => {
    if (editMode) return;
    let cancelled = false;
    (async () => {
      try {
        const data = (await settingsService.getAllSettings()) as Record<string, unknown>;
        if (!cancelled && data && !data.area_select_tour_completed) {
          setTimeout(() => !cancelled && setShowAreaSelectTour(true), 1000);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editMode]);

  useEffect(() => {
    const handleRestartTour = () => setShowAreaSelectTour(true);
    globalThis.addEventListener("restart-area-select-tour", handleRestartTour);
    return () => globalThis.removeEventListener("restart-area-select-tour", handleRestartTour);
  }, []);

  const handleTourComplete = useCallback(() => {
    setShowAreaSelectTour(false);
    void settingsService.markAreaSelectTourCompleted();
  }, []);

  const handleTourSkip = useCallback(() => {
    setShowAreaSelectTour(false);
    void settingsService.markAreaSelectTourCompleted();
  }, []);

  return {
    // form fields
    modelName,
    setModelName,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    bufferDistance,
    setBufferDistanceRaw,
    availablePrecomputedDates,
    availableDates,
    availableStaticDates,
    calculationMode,
    setCalculationMode,
    setCalculationModeRaw,
    dateSelectionValid,
    isLoadingDates,
    originalConfig,
    setOriginalConfig,
    // area input
    areaInputMode,
    setAreaInputMode,
    setAreaInputModeRaw,
    uploadedGeoJsonName,
    setUploadedGeoJsonName,
    geoJsonUploadError,
    setGeoJsonUploadError,
    // drawing flags
    isDrawing,
    setIsDrawing,
    cursorPos,
    setCursorPos,
    // tour
    showAreaSelectTour,
    setShowAreaSelectTour,
    handleUpdateRange,
    handleTourComplete,
    handleTourSkip,
  };
};

export type AreaSelectStateApi = ReturnType<typeof useAreaSelectState>;
