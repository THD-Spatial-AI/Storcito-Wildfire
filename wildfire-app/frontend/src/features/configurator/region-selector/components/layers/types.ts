import type { AreaSelectState, AreaSelectActions } from "@/features/configurator/types/area-select";

export interface AreaStats {
    area: string;
    perimeter: string;
    regions: number;
}

export interface ConfiguratorContext {
    state: AreaSelectState;
    actions: AreaSelectActions;
    allPolygonsCount: number;
    areaStats: AreaStats | null;
}
