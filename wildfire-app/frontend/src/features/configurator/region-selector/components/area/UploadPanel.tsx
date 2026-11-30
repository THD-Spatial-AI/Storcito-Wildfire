import { useRef, type ChangeEvent, type FC } from "react";
import { Download, UploadCloud } from "lucide-react";
import { useTranslation } from "@/i18n";

const SAMPLE = {
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            properties: { name: "Sample area" },
            geometry: {
                type: "Polygon",
                coordinates: [[
                    [-7.812, 42.188], [-7.8005, 42.1895], [-7.793, 42.186], [-7.792, 42.179],
                    [-7.8015, 42.1745], [-7.811, 42.177], [-7.815, 42.1825], [-7.812, 42.188],
                ]],
            },
        },
    ],
};

const downloadSample = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(SAMPLE, null, 2)], { type: "application/geo+json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "wildfire-area-sample.geojson";
    link.click();
    URL.revokeObjectURL(url);
};

interface UploadPanelProps {
    error?: string;
    onFile: (file: File) => void;
}

/** geojson picker */
export const UploadPanel: FC<UploadPanelProps> = ({ error, onFile }) => {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) onFile(file);
        event.target.value = "";
    };

    return (
        <div className="space-y-1.5">
            <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-border px-3 py-4 text-center transition-colors hover:border-muted-foreground/60 hover:bg-muted/40"
            >
                <UploadCloud className="h-5 w-5 text-muted-foreground" />
                <span className="text-xs font-medium text-foreground">
                    {t("configurator.area.uploadChoose", "Choose a GeoJSON file")}
                </span>
                <span className="text-[11px] text-muted-foreground">
                    {t("configurator.area.uploadFormat", "Polygon or MultiPolygon, WGS84")}
                </span>
            </button>
            <input
                ref={inputRef}
                type="file"
                accept=".geojson,.json,application/geo+json,application/json"
                className="sr-only"
                onChange={handleChange}
            />
            {error && <p className="text-[11px] leading-snug text-destructive">{error}</p>}
            <button
                type="button"
                onClick={downloadSample}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
                <Download className="h-3 w-3" />
                {t("configurator.area.sample", "Download a sample file")}
            </button>
        </div>
    );
};
