import { useCallback } from 'react';
import { useMapStore } from '@/features/interactive-map';
import { BOUNDARY_LEVELS, type BoundarySelection } from '@/features/admin-boundaries';
import { useMapProvider } from '@/providers/map-context';
import { useNotification } from '@/features/notifications';
import { useTranslation } from '@/i18n';
import type {
    AreaSelectState,
    AreaSelectActions,
    UseAreaSelectProps,
} from '@/features/configurator/types/area-select';
import { useAreaSelectState } from './area-select/useAreaSelectState';
import { useMapDrawing } from './area-select/useMapDrawing';
import { useModelCreation } from './area-select/useModelCreation';

export const useAreaSelect = ({
    onCancel,
    editMode = false,
    existingModelId,
}: UseAreaSelectProps) => {
    const state = useAreaSelectState({ editMode });
    const drawing = useMapDrawing({ state });
    const { t } = useTranslation();
    const { notification, showSuccess, showError, hide } = useNotification();

    const creation = useModelCreation({
        state,
        drawing,
            onCancel,
        editMode,
        existingModelId,
        onError: showError,
        errorMessages: {
            create: t('configurator.save.createFailed', 'The model could not be created. Please try again.'),
            save: t('configurator.save.updateFailed', 'The model could not be saved. Please try again.'),
            startCalculation: t('configurator.save.mapFailed', 'The model was saved, but the map could not be prepared.'),
            customArea: t('configurator.save.customArea', 'Custom area'),
        },
    });
    const { map } = useMapStore();
    const { mapRef } = useMapProvider();

    // official boundary pick
    const { handleRegionSelected } = drawing;
    const selectBoundary = useCallback(
        (selection: BoundarySelection) => {
            handleRegionSelected(
                {
                    id: `ine-${selection.level}-${selection.code}`,
                    name: selection.name,
                    displayName: [...selection.path].reverse().map((item) => item.name).join(', '),
                    country: selection.path[0]?.name ?? 'España',
                    countryCode: 'es',
                    source: 'ine',
                    geojson: selection.geometry,
                },
                {
                    // containing levels
                    ancestors: selection.path
                        .slice(0, -1)
                        .map((item, index) => `ine-${BOUNDARY_LEVELS[index]?.id}-${item.code}`),
                },
            );
            // polygon drawer zooms
        },
        [handleRegionSelected],
    );

    const exposedState: AreaSelectState = {
        modelName: state.modelName,
        fromDate: state.fromDate,
        toDate: state.toDate,
        availablePrecomputedDates: state.availablePrecomputedDates,
        availableDates: state.availableDates,
        availableStaticDates: state.availableStaticDates,
        calculationMode: state.calculationMode,
        dateSelectionValid: state.dateSelectionValid,
        isLoadingDates: state.isLoadingDates,
        isSaving: creation.isSaving,
        savingAction: creation.savingAction,
        isLoadingModel: creation.isLoadingModel,
        showAreaSelectTour: state.showAreaSelectTour,
        loadedCoordinates: drawing.loadedCoordinates,
        allPolygons: drawing.allPolygons,
        areaInputMode: state.areaInputMode,
        uploadedGeoJsonName: state.uploadedGeoJsonName,
        geoJsonUploadError: state.geoJsonUploadError,
        selectedRegions: drawing.selectedRegions,
        selectedRegionName: drawing.selectedRegionName,
        selectedRegionCountry: drawing.selectedRegionCountry,
        isResolvingRegion: drawing.isResolvingRegion,
        regionSelectionError: drawing.regionSelectionError,
        isDrawing: state.isDrawing,
        clearTrigger: drawing.clearTrigger,
        cursorPos: state.cursorPos,
        bufferDistance: state.bufferDistance,
    };

    const actions: AreaSelectActions = {
        handleUpdateRange: state.handleUpdateRange,
        setCalculationMode: state.setCalculationMode,
        setModelName: state.setModelName,
        setShowAreaSelectTour: state.setShowAreaSelectTour,
        handleTourComplete: state.handleTourComplete,
        handleTourSkip: state.handleTourSkip,
        handleSave: creation.handleSave,
        handleSaveOnly: creation.handleSaveOnly,
        handleCancel: creation.handleCancel,
        setAllPolygons: drawing.setAllPolygons,
        setAreaInputMode: state.setAreaInputMode,
        handleGeoJsonUpload: drawing.handleGeoJsonUpload,
        beginRegionSelection: drawing.beginRegionSelection,
        handleRegionSelected: drawing.handleRegionSelected,
        removeRegion: drawing.removeRegion,
        selectBoundary,
        handleRegionSelectionError: drawing.handleRegionSelectionError,
        cancelRegionSelection: drawing.cancelRegionSelection,
        handlePolygonDrawn: drawing.handlePolygonDrawn,
        handlePolygonModified: drawing.handlePolygonModified,
        handleClearAllPolygons: drawing.handleClearAllPolygons,
        setIsDrawing: state.setIsDrawing,
    };

    return {
        state: exposedState,
        actions,
        notification: { data: notification, showSuccess, showError, hide },
        setCursorPos: state.setCursorPos,
        map,
        mapRef,
    };
};
