import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, MapPinned } from "lucide-react";
import type Map from "ol/Map";
import GeoJSON from "ol/format/GeoJSON";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import { Fill, Stroke, Style, Text } from "ol/style";
import { useTranslation } from "@/i18n";

import type { StorcitoCoverageFeatureCollection } from "@/features/admin-dashboard";
import { loadEffectiveCoverage, USER_AREA_SCOPE } from "@/features/area-access";

interface StorcitoCoverageOverlayProps {
    map: Map | null;
}

const COVERAGE_LAYER_Z_INDEX = 2000;
const COLLAPSE_KEY = "coverage-card-collapsed";
const createCoverageStyle = (t: (key: string, data?: any) => string, own = false) => new Style({
    fill: new Fill({ color: "rgba(15, 23, 42, 0.10)" }),
    stroke: new Stroke({
        color: "rgba(15, 23, 42, 0.95)",
        width: 2.5,
        lineDash: [10, 6],
    }),
    text: new Text({
        text: own ? t("areaAccess.yourArea", "Your area") : t("configurator.coverage.availableData", "Wildfire data available"),
        font: "600 13px Inter, system-ui, sans-serif",
        fill: new Fill({ color: "#0f172a" }),
        stroke: new Stroke({ color: "rgba(255,255,255,0.92)", width: 4 }),
        overflow: true,
    }),
});

function getMainFootprintShare(coverage: StorcitoCoverageFeatureCollection | null) {
    const properties = coverage?.features?.[0]?.properties;
    const value = properties?.selected_component_area_fraction;
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.round(value * 100);
}

// legend example map
const MINI_AREA = "16,24 72,14 94,36 88,78 56,94 22,82 10,50";

// seven second loop
const MINI_MAP_CSS = `
.cm * { transform-box: fill-box; }
.cm-border { stroke-dasharray: 6 4; animation: cm-march 1.2s linear infinite; }
.cm-shade { animation: cm-shade 7s ease-in-out infinite; }
.cm-in { transform-origin: center; animation: cm-in 7s ease-out infinite; }
.cm-ok { stroke-dasharray: 20; animation: cm-ok 7s ease-out infinite; }
.cm-out { transform-origin: center; animation: cm-out 7s ease-out infinite; }
.cm-no { stroke-dasharray: 14; animation: cm-no 7s ease-out infinite; }
.cm-cursor { animation: cm-cursor 7s ease-in-out infinite; }
.cm-hl-in { animation: cm-hl-in 7s ease-in-out infinite; }
.cm-hl-out { animation: cm-hl-out 7s ease-in-out infinite; }
@keyframes cm-march { to { stroke-dashoffset: -20; } }
@keyframes cm-shade { 0% { opacity: .4; } 10%, 92% { opacity: 1; } 100% { opacity: .4; } }
@keyframes cm-in { 0%, 18% { opacity: 0; transform: scale(.2); } 25% { opacity: 1; transform: scale(1.08); } 29%, 90% { opacity: 1; transform: scale(1); } 97%, 100% { opacity: 0; } }
@keyframes cm-ok { 0%, 27% { stroke-dashoffset: 20; } 35%, 100% { stroke-dashoffset: 0; } }
@keyframes cm-out { 0%, 52% { opacity: 0; transform: scale(.2); } 58% { opacity: 1; transform: scale(1); } 62% { transform: translateX(-2.5px); } 65% { transform: translateX(2.5px); } 68% { transform: translateX(-1.5px); } 71%, 90% { opacity: 1; transform: translateX(0); } 97%, 100% { opacity: 0; } }
@keyframes cm-no { 0%, 60% { stroke-dashoffset: 14; } 68%, 100% { stroke-dashoffset: 0; } }
@keyframes cm-cursor { 0% { opacity: 0; transform: translate(10px, 8px); } 8% { opacity: 1; transform: translate(14px, 12px); } 20%, 44% { opacity: 1; transform: translate(44px, 48px); } 56%, 86% { opacity: 1; transform: translate(88px, 92px); } 96%, 100% { opacity: 0; transform: translate(88px, 92px); } }
@keyframes cm-hl-in { 0%, 20% { background-color: transparent; } 26%, 46% { background-color: rgb(16 185 129 / .12); } 52%, 100% { background-color: transparent; } }
@keyframes cm-hl-out { 0%, 54% { background-color: transparent; } 60%, 88% { background-color: rgb(239 68 68 / .12); } 94%, 100% { background-color: transparent; } }
@media (prefers-reduced-motion: reduce) {
  .cm *, .cm-hl-in, .cm-hl-out { animation: none !important; }
  .cm-cursor { display: none; }
}
.a11y-reduce-motion .cm *, .a11y-reduce-motion .cm-hl-in, .a11y-reduce-motion .cm-hl-out { animation: none !important; }
.a11y-reduce-motion .cm-cursor { display: none; }
`;

function CoverageMiniMap() {
    return (
        <svg viewBox="0 0 104 104" className="cm h-[104px] w-[104px] rounded-xl border border-border bg-background" aria-hidden="true">
            <defs>
                <pattern id="coverage-grid" width="13" height="13" patternUnits="userSpaceOnUse">
                    <path d="M13 0H0V13" fill="none" className="stroke-border" strokeWidth="0.75" />
                </pattern>
            </defs>
            <rect width="104" height="104" fill="url(#coverage-grid)" />
            {/* shaded usable area */}
            <polygon points={MINI_AREA} className="cm-shade fill-foreground/15" />
            <polygon points={MINI_AREA} className="cm-border fill-none stroke-foreground/80" strokeWidth="2" strokeLinejoin="round" />
            {/* inside, accepted */}
            <g className="cm-in">
                <rect x="30" y="38" width="28" height="20" rx="3.5" className="fill-emerald-500/30 stroke-emerald-600" strokeWidth="1.6" />
                <path d="M38 48.5l4 4 7.5-8" fill="none" className="cm-ok stroke-emerald-700 dark:stroke-emerald-300" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            {/* outside, refused */}
            <g className="cm-out">
                <rect x="78" y="84" width="22" height="16" rx="3" className="fill-background stroke-red-500" strokeWidth="1.6" strokeDasharray="3 2" />
                <path d="M85 88.5l8 7M93 88.5l-8 7" fill="none" className="cm-no stroke-red-500" strokeWidth="1.8" strokeLinecap="round" />
            </g>
            {/* pointer demo */}
            <g className="cm-cursor">
                <path d="M0 0l0 11 3-3 2.5 5 2-1-2.5-5 4.5 0z" className="fill-foreground stroke-background" strokeWidth="0.8" strokeLinejoin="round" />
            </g>
        </svg>
    );
}

export const StorcitoCoverageOverlay = ({ map }: StorcitoCoverageOverlayProps) => {
    const { t } = useTranslation();
    // touch starts closed
    const [collapsed, setCollapsed] = useState(() => {
        try {
            const saved = localStorage.getItem(COLLAPSE_KEY);
            if (saved !== null) return saved === "1";
        } catch {
            // storage may fail
        }
        return globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
    });
    const toggle = (value: boolean) => {
        setCollapsed(value);
        try {
            localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
        } catch {
            // storage may fail
        }
    };
    const [coverage, setCoverage] = useState<StorcitoCoverageFeatureCollection | null>(null);
    const [error, setError] = useState<string | null>(null);
    // own area label
    const own = coverage?.features?.[0]?.properties?.scope === USER_AREA_SCOPE;
    const coverageStyle = useMemo(() => createCoverageStyle(t, own), [t, own]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const data = await loadEffectiveCoverage();
                if (!cancelled) {
                    setCoverage(data);
                    setError(null);
                }
            } catch {
                if (!cancelled) {
                    setCoverage(null);
                    setError(t("configurator.coverage.unavailable", "Coverage unavailable"));
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!map || !coverage || coverage.features.length === 0) return;

        const features = new GeoJSON().readFeatures(coverage, {
            dataProjection: "EPSG:4326",
            featureProjection: "EPSG:3857",
        });
        if (features.length === 0) return;

        const layer = new VectorLayer({
            source: new VectorSource({ features, wrapX: false }),
            style: coverageStyle,
            className: "ol-layer storcito-coverage-layer",
            declutter: true,
            zIndex: COVERAGE_LAYER_Z_INDEX,
        });
        layer.set("storcitoCoverage", true);
        map.addLayer(layer);

        return () => {
            map.removeLayer(layer);
        };
    }, [coverage, coverageStyle, map]);

    const footprintShare = getMainFootprintShare(coverage);
    const title = own ? t("areaAccess.yourArea", "Your area") : t("configurator.coverage.title", "Wildfire data coverage");

    if (!coverage && !error) return null;

    return (
        <div className="absolute bottom-4 right-4 z-20 hidden max-w-[calc(100vw-2rem)] lg:block">
            {!coverage ? (
                <div role="status" className="flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs text-foreground shadow-lg backdrop-blur-md">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    {error}
                </div>
            ) : collapsed ? (
                // collapsed status pill
                <button
                    type="button"
                    onClick={() => toggle(false)}
                    aria-expanded={false}
                    className="md-fade-in flex items-center gap-2 rounded-full border border-border bg-card/95 py-1.5 pl-2.5 pr-3 text-xs font-medium text-foreground shadow-lg backdrop-blur-md transition-colors hover:bg-muted"
                >
                    <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/60 motion-reduce:hidden" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                    {title}
                    <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
            ) : (
                <section className="md-fade-in w-[340px] rounded-2xl border border-border bg-card/95 p-3.5 text-card-foreground shadow-xl backdrop-blur-md">
                    <header className="flex items-start gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                            <MapPinned className="h-[18px] w-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <h3 className="flex items-center gap-1.5 text-sm font-semibold leading-tight text-foreground">
                                {title}
                                {footprintShare !== null && (
                                    <span
                                        title={t("configurator.coverage.exactFootprint", "Exact raster footprint")}
                                        className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium tabular-nums text-muted-foreground"
                                    >
                                        {footprintShare}%
                                    </span>
                                )}
                            </h3>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {t("configurator.coverage.subtitle", "Pick your model area inside it")}
                            </p>
                        </div>
                        <button
                            type="button"
                            data-compact
                            onClick={() => toggle(true)}
                            aria-label={t("configurator.coverage.hide", "Hide")}
                            aria-expanded
                            className="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <ChevronDown className="h-4 w-4" />
                        </button>
                    </header>

                    {/* map with legend */}
                    <div className="mt-3 grid grid-cols-[104px_1fr] items-center gap-3 border-t border-border pt-3">
                        <CoverageMiniMap />
                        <style>{MINI_MAP_CSS}</style>
                        <ul className="space-y-1 text-xs">
                            <li className="flex items-start gap-2 rounded-md px-1.5 py-1">
                                <span aria-hidden="true" className="mt-0.5 h-3.5 w-5 shrink-0 rounded-[3px] border-2 border-dashed border-foreground/80 bg-foreground/15" />
                                <span className="leading-snug text-foreground">
                                    {own
                                        ? t("configurator.coverage.legendOwn", "Shaded: where you can create models")
                                        : t("configurator.coverage.legendData", "Shaded: wildfire data available")}
                                </span>
                            </li>
                            <li className="cm-hl-in flex items-start gap-2 rounded-md px-1.5 py-1">
                                <span aria-hidden="true" className="mt-0.5 h-3.5 w-5 shrink-0 rounded-[3px] border-[1.5px] border-emerald-600 bg-emerald-500/30" />
                                <span className="leading-snug text-foreground">{t("configurator.coverage.legendInside", "Area inside: the model can run")}</span>
                            </li>
                            <li className="cm-hl-out flex items-start gap-2 rounded-md px-1.5 py-1">
                                <span aria-hidden="true" className="mt-0.5 h-3.5 w-5 shrink-0 rounded-[3px] border-[1.5px] border-dashed border-red-500 bg-background" />
                                <span className="leading-snug text-muted-foreground">{t("configurator.coverage.legendOutside", "Area outside: no data, cannot run")}</span>
                            </li>
                        </ul>
                    </div>
                </section>
            )}
        </div>
    );
};
