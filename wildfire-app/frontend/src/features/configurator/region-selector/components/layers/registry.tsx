import { MapPin } from "lucide-react";
import type { ReactNode } from "react";

interface LayerDef {
    id: number;
    title: string;
    subtitle: string;
    titleKey: string;
    subtitleKey: string;
    icon: ReactNode;
}

// one-step creator
export const LAYERS: LayerDef[] = [
    { id: 1, title: "New risk map", subtitle: "Choose an area and a day", titleKey: "configurator.registry.mapTitle", subtitleKey: "configurator.registry.mapSubtitle", icon: <MapPin className="w-4 h-4" /> },
];

export const LAYER_COUNT = LAYERS.length;

// step id
export const AREA_STEP = 1;
