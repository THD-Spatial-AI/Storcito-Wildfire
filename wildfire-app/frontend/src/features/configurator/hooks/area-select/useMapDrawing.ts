import { useCallback, useRef, useState } from 'react';
import { extractPolygonsFromGeoJSON } from './utils';
import type { AreaSelectStateApi } from './useAreaSelectState';
import type { AdministrativeRegionResult } from '@/features/interactive-map';

/** one picked boundary */
export interface SelectedRegion {
    id: string;
    name: string;
    country?: string;
    polygons: [number, number][][];
    /** ids containing boundaries */
    ancestors: string[];
}

export interface RegionSelectOptions {
    /** click removes area */
    toggle?: boolean;
    ancestors?: string[];
}

interface UseMapDrawingOptions {
    state: AreaSelectStateApi;
}

export const useMapDrawing = ({ state }: UseMapDrawingOptions) => {
    const {
        setAreaInputModeRaw,
        setUploadedGeoJsonName,
        setGeoJsonUploadError,
    } = state;

    const [allPolygons, setAllPolygons] = useState<[number, number][][]>([]);
    const [loadedCoordinates, setLoadedCoordinates] = useState<[number, number][][] | undefined>();
    const [clearTrigger, setClearTrigger] = useState(0);
    const [selectedRegionName, setSelectedRegionName] = useState<string | undefined>();
    const [selectedRegionCountry, setSelectedRegionCountry] = useState<string | undefined>();
    const [isResolvingRegion, setIsResolvingRegion] = useState(false);
    const [regionSelectionError, setRegionSelectionError] = useState<string | undefined>();
    const [selectedRegions, setSelectedRegionsState] = useState<SelectedRegion[]>([]);

    // latest values ref
    const regionsRef = useRef<SelectedRegion[]>([]);
    const polygonsRef = useRef(allPolygons);
    polygonsRef.current = allPolygons;
    const nameRef = useRef(selectedRegionName);
    nameRef.current = selectedRegionName;

    const setSelectedRegions = useCallback((regions: SelectedRegion[]) => {
        regionsRef.current = regions;
        setSelectedRegionsState(regions);
    }, []);

    const resetRegionSelection = useCallback(() => {
        setSelectedRegions([]);
        setSelectedRegionName(undefined);
        setSelectedRegionCountry(undefined);
        setIsResolvingRegion(false);
        setRegionSelectionError(undefined);
    }, [setSelectedRegions]);

    const handlePolygonDrawn = useCallback(
        async (_coordinates: [number, number][], polygons: [number, number][][]) => {
            setAreaInputModeRaw('draw');
            setUploadedGeoJsonName(undefined);
            setGeoJsonUploadError(undefined);
            setLoadedCoordinates(undefined);
            setAllPolygons(polygons);
            resetRegionSelection();
        },
        [resetRegionSelection, setAreaInputModeRaw, setUploadedGeoJsonName, setGeoJsonUploadError],
    );

    const handlePolygonModified = useCallback(
        async (updatedPolygons: [number, number][][]) => {
            if (updatedPolygons.length > 0) setGeoJsonUploadError(undefined);
            setAllPolygons(updatedPolygons);
            resetRegionSelection();
        },
        [resetRegionSelection, setGeoJsonUploadError],
    );

    const handleGeoJsonUpload = useCallback(
        async (file: File): Promise<void> => {
            try {
                const parsed = JSON.parse(await file.text()) as unknown;
                const polygons = extractPolygonsFromGeoJSON(parsed);
                if (polygons.length === 0) {
                    throw new Error('Upload a GeoJSON file containing Polygon or MultiPolygon geometry.');
                }

                setAreaInputModeRaw('upload');
                setUploadedGeoJsonName(file.name);
                setGeoJsonUploadError(undefined);
                setLoadedCoordinates(polygons);
                setAllPolygons(polygons);
                resetRegionSelection();
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Could not read this GeoJSON file.';
                setGeoJsonUploadError(message);
            }
        },
        [resetRegionSelection, setAreaInputModeRaw, setUploadedGeoJsonName, setGeoJsonUploadError],
    );

    const beginRegionSelection = useCallback(() => {
        setIsResolvingRegion(true);
        setRegionSelectionError(undefined);
    }, []);

    // show picked regions
    const applyRegions = useCallback(
        (regions: SelectedRegion[]) => {
            setSelectedRegions(regions);
            if (regions.length === 0) {
                setAllPolygons([]);
                setLoadedCoordinates(undefined);
                setSelectedRegionName(undefined);
                setSelectedRegionCountry(undefined);
                setClearTrigger((prev) => prev + 1);
                return;
            }
            const polygons = regions.flatMap((region) => region.polygons);
            setAreaInputModeRaw('region');
            setUploadedGeoJsonName(undefined);
            setGeoJsonUploadError(undefined);
            setSelectedRegionName(regions.map((region) => region.name).join(', '));
            setSelectedRegionCountry(regions[0].country);
            setLoadedCoordinates(polygons);
            setAllPolygons(polygons);
        },
        [setAreaInputModeRaw, setGeoJsonUploadError, setSelectedRegions, setUploadedGeoJsonName],
    );

    const handleRegionSelected = useCallback(
        (region: AdministrativeRegionResult, options: RegionSelectOptions = {}) => {
            const polygons = extractPolygonsFromGeoJSON(region.geojson);
            setIsResolvingRegion(false);
            if (polygons.length === 0) {
                setRegionSelectionError('The selected region did not contain a usable Polygon or MultiPolygon boundary.');
                return;
            }
            setRegionSelectionError(undefined);

            let current = regionsRef.current;
            // saved area
            if (current.length === 0 && nameRef.current && polygonsRef.current.length > 0) {
                current = [{ id: 'saved', name: nameRef.current, polygons: polygonsRef.current, ancestors: [] }];
            }
            if (options.toggle && current.some((item) => item.id === region.id)) {
                applyRegions(current.filter((item) => item.id !== region.id));
                return;
            }
            const ancestors = options.ancestors ?? [];
            // skip child overlaps
            const kept = current.filter(
                (item) =>
                    item.id !== region.id &&
                    !ancestors.includes(item.id) &&
                    !item.ancestors.includes(region.id),
            );
            applyRegions([
                ...kept,
                { id: region.id, name: region.name, country: region.country || undefined, polygons, ancestors },
            ]);
        },
        [applyRegions],
    );

    const removeRegion = useCallback(
        (id: string) => applyRegions(regionsRef.current.filter((item) => item.id !== id)),
        [applyRegions],
    );

    const handleRegionSelectionError = useCallback((message: string) => {
        setIsResolvingRegion(false);
        setRegionSelectionError(message);
    }, []);

    const cancelRegionSelection = useCallback(() => {
        setIsResolvingRegion(false);
    }, []);

    const handleClearAllPolygons = useCallback(() => {
        setAllPolygons([]);
        setLoadedCoordinates(undefined);
        setUploadedGeoJsonName(undefined);
        setGeoJsonUploadError(undefined);
        resetRegionSelection();
        setClearTrigger((prev) => prev + 1);
    }, [resetRegionSelection, setUploadedGeoJsonName, setGeoJsonUploadError]);

    return {
        allPolygons,
        setAllPolygons,
        loadedCoordinates,
        setLoadedCoordinates,
        selectedRegions,
        removeRegion,
        selectedRegionName,
        setSelectedRegionName,
        selectedRegionCountry,
        setSelectedRegionCountry,
        isResolvingRegion,
        regionSelectionError,
        clearTrigger,
        handlePolygonDrawn,
        handlePolygonModified,
        handleGeoJsonUpload,
        beginRegionSelection,
        handleRegionSelected,
        handleRegionSelectionError,
        cancelRegionSelection,
        handleClearAllPolygons,
    };
};

export type MapDrawingApi = ReturnType<typeof useMapDrawing>;
