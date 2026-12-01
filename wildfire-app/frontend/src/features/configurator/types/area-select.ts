import type { AdministrativeRegionResult } from '@/features/interactive-map';
import type { BoundarySelection } from '@/features/admin-boundaries';
import type { RegionSelectOptions, SelectedRegion } from '@/features/configurator/hooks/area-select/useMapDrawing';

export type AreaInputMode = 'draw' | 'upload' | 'region';

/** static hottest day */
export type CalculationMode = 'static' | 'dynamic';

interface DateParts {
	year: number;
	month: number;
	day: number;
}

export interface DateRangeSelection {
	start: DateParts;
	end: DateParts;
}

export interface UseAreaSelectProps {
	onCancel?: () => void;
	editMode?: boolean;
	existingModelId?: number;
}

export interface AreaSelectState {
	modelName: string;
	fromDate: string;
	toDate: string;
	/** nightly map ready */
	availablePrecomputedDates: string[];
	/** days with data */
	availableDates: string[];
	/** hottest day year */
	availableStaticDates: string[];
	calculationMode: CalculationMode;
	/** dates fit mode */
	dateSelectionValid: boolean;
	isLoadingDates: boolean;
	isSaving: boolean;
	savingAction: "save" | "run" | null;
	isLoadingModel: boolean;
	showAreaSelectTour: boolean;
	loadedCoordinates?: [number, number][][];
	allPolygons: [number, number][][];
	areaInputMode: AreaInputMode;
	uploadedGeoJsonName?: string;
	geoJsonUploadError?: string;
	/** picked boundaries */
	selectedRegions: SelectedRegion[];
	selectedRegionName?: string;
	selectedRegionCountry?: string;
	isResolvingRegion: boolean;
	regionSelectionError?: string;
	isDrawing: boolean;
	clearTrigger: number;
	cursorPos: { x: number; y: number } | null;
	bufferDistance: number;
}

export interface AreaSelectActions {
	handleUpdateRange: (range: DateRangeSelection) => void;
	setCalculationMode: (mode: CalculationMode) => void;
	/** optional model name */
	setModelName: (name: string) => void;
	setShowAreaSelectTour: (show: boolean) => void;
	handleTourComplete: () => void;
	handleTourSkip: () => void;
	/** save, run, open */
	handleSave: () => Promise<void>;
	/** save only */
	handleSaveOnly: () => Promise<void>;
	handleCancel: () => void;
	setAllPolygons: (polygons: [number, number][][]) => void;
	setAreaInputMode: (mode: AreaInputMode) => void;
	handleGeoJsonUpload: (file: File) => Promise<void>;
	beginRegionSelection: () => void;
	handleRegionSelected: (region: AdministrativeRegionResult, options?: RegionSelectOptions) => void;
	removeRegion: (id: string) => void;
	selectBoundary: (selection: BoundarySelection) => void;
	handleRegionSelectionError: (message: string) => void;
	cancelRegionSelection: () => void;
	handlePolygonDrawn: (coordinates: [number, number][], allPolygons: [number, number][][]) => Promise<void>;
	handlePolygonModified: (allPolygons: [number, number][][]) => Promise<void>;
	handleClearAllPolygons: () => void;
	setIsDrawing: (isDrawing: boolean) => void;
}
