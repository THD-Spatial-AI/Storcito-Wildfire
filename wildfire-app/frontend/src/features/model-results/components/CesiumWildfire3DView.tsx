import { useEffect, useRef, useState, type RefObject } from "react";
import * as Cesium from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { Plus, Minus, Mountain } from "lucide-react";
import { useTranslation } from "@/i18n";
import { withCartoBasemapKey } from "@/utils/carto-basemap";
import { riskStyle } from "@/lib/riskPalette";
import { decorateRiskImage } from "@/lib/risk-tile-accessibility";

/** keyboard camera controls */
export interface Terrain3DControls {
  zoomIn: () => void;
  zoomOut: () => void;
  /** fractional pan */
  pan: (dx: number, dy: number) => void;
}

interface CesiumWildfire3DViewProps {
  wmsUrl: string;
  /** geoserver layer name */
  layerName: string;
  /** model aoi geojson */
  aoi?: unknown;
  visibleRiskLevels?: Record<number, boolean>;
  /** risk drape visibility */
  layerVisible?: boolean;
  roadsVisible?: boolean;
  labelsVisible?: boolean;
  /** exposes camera controls */
  controlsRef?: RefObject<Terrain3DControls | null>;
  /** return 2d map */
  onExit?: () => void;
}

/** webgl availability usual */
const hasWebGL = (): boolean => {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
};

// transparent-background esri reference
const ESRI_TRANSPORTATION_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}";
const ESRI_PLACES_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
// drape alpha roads
const DRAPE_ALPHA_WITH_ROADS = 0.8;
// camera step fractions
const ZOOM_IN_FACTOR = 0.4;
const ZOOM_OUT_FACTOR = -0.6;
const PAN_FRACTION = 0.25;
// relief exaggeration options
const RELIEF_OPTIONS = [1, 2, 3, 5] as const;
const DEFAULT_RELIEF = 3;
// north-west hillshade light
const LIGHT_AZIMUTH_DEG = 315;
const LIGHT_ELEVATION_DEG = 45;
// no-aoi fallback
const FALLBACK_LIGHT_CENTER = Cesium.Cartographic.fromDegrees(-8.0, 42.8);

// same per-level geoserver
const RISK_LEVEL_STYLES: Record<number, string> = {
  1: "fire_risk_level_1",
  2: "fire_risk_level_2",
  3: "fire_risk_level_3",
  4: "fire_risk_level_4",
  5: "fire_risk_level_5",
};

const TERRAIN_URL = import.meta.env.VITE_CESIUM_TERRAIN_URL as string | undefined;
const SATELLITE_URL = import.meta.env.VITE_CESIUM_SATELLITE_URL as string | undefined;

function collectCoords(node: unknown, out: number[][]): void {
  if (!node) return;
  if (Array.isArray(node)) {
    if (typeof node[0] === "number" && typeof node[1] === "number") {
      out.push(node as number[]);
      return;
    }
    node.forEach((n) => collectCoords(n, out));
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.type === "FeatureCollection")
    (obj.features as unknown[])?.forEach((f) => collectCoords(f, out));
  else if (obj.type === "Feature") collectCoords(obj.geometry, out);
  else if (obj.coordinates) collectCoords(obj.coordinates, out);
}

function aoiRectangle(aoi: unknown): Cesium.Rectangle | null {
  const coords: number[][] = [];
  collectCoords(aoi, coords);
  if (coords.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of coords) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return Cesium.Rectangle.fromDegrees(minX, minY, maxX, maxY);
}

/** hillshade light direction */
function hillshadeLightDirection(rectangle: Cesium.Rectangle | null): Cesium.Cartesian3 {
  const center = rectangle ? Cesium.Rectangle.center(rectangle) : FALLBACK_LIGHT_CENTER;
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartographic.toCartesian(center));
  const azimuth = Cesium.Math.toRadians(LIGHT_AZIMUTH_DEG);
  const elevation = Cesium.Math.toRadians(LIGHT_ELEVATION_DEG);
  // negated sun vector
  const local = new Cesium.Cartesian3(
    -Math.cos(elevation) * Math.sin(azimuth),
    -Math.cos(elevation) * Math.cos(azimuth),
    -Math.sin(elevation)
  );
  const direction = Cesium.Matrix4.multiplyByPointAsVector(enu, local, new Cesium.Cartesian3());
  return Cesium.Cartesian3.normalize(direction, direction);
}

/** 3d terrain view */
export const CesiumWildfire3DView = ({
  wmsUrl,
  layerName,
  aoi,
  visibleRiskLevels,
  layerVisible = true,
  roadsVisible = true,
  labelsVisible = false,
  controlsRef,
  onExit,
}: CesiumWildfire3DViewProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const riskLayersRef = useRef<{ level: number; layer: Cesium.ImageryLayer }[]>([]);
  const removalTimersRef = useRef<number[]>([]);
  const { t } = useTranslation();
  const [initError, setInitError] = useState<string | null>(null);
  const [webglMissing, setWebglMissing] = useState(false);
  const [relief, setRelief] = useState<number>(DEFAULT_RELIEF);
  const reliefRef = useRef(relief);
  reliefRef.current = relief;
  // refs mirror latest
  const drapeRef = useRef({ wmsUrl, layerName });
  drapeRef.current = { wmsUrl, layerName };
  const aoiRef = useRef(aoi);
  aoiRef.current = aoi;
  const aoiRectRef = useRef<Cesium.Rectangle | null>(null);
  {
    const r = aoiRectangle(aoi);
    if (r) {
      const padLon = Math.max((r.east - r.west) * 0.3, Cesium.Math.toRadians(0.05));
      const padLat = Math.max((r.north - r.south) * 0.3, Cesium.Math.toRadians(0.05));
      aoiRectRef.current = new Cesium.Rectangle(
        r.west - padLon,
        r.south - padLat,
        r.east + padLon,
        r.north + padLat
      );
    }
  }
  const visibleLevelsRef = useRef(visibleRiskLevels);
  visibleLevelsRef.current = visibleRiskLevels;
  const layerVisibleRef = useRef(layerVisible);
  layerVisibleRef.current = layerVisible;
  const roadsLayerRef = useRef<Cesium.ImageryLayer | null>(null);
  const labelsLayerRef = useRef<Cesium.ImageryLayer | null>(null);
  const roadsVisibleRef = useRef(roadsVisible);
  roadsVisibleRef.current = roadsVisible;
  const labelsVisibleRef = useRef(labelsVisible);
  labelsVisibleRef.current = labelsVisible;

  const applyDrape = (viewer: Cesium.Viewer) => {
    if (viewer.isDestroyed()) return;
    const previous = riskLayersRef.current;
    riskLayersRef.current = Object.entries(RISK_LEVEL_STYLES).map(([levelKey, style]) => {
      const level = Number(levelKey);
      const provider = new Cesium.WebMapServiceImageryProvider({
          url: drapeRef.current.wmsUrl,
          layers: drapeRef.current.layerName,
          parameters: { transparent: true, format: "image/png", styles: riskStyle(style) },
          ...(aoiRectRef.current ? { rectangle: aoiRectRef.current } : {}),
        });
      const requestImage = provider.requestImage.bind(provider);
      provider.requestImage = (...args) => requestImage(...args)?.then(image => decorateRiskImage(image));
      const layer = viewer.imageryLayers.addImageryProvider(provider);
      layer.show = layerVisibleRef.current && (visibleLevelsRef.current?.[level] ?? true);
      layer.alpha = roadsVisibleRef.current ? DRAPE_ALPHA_WITH_ROADS : 1.0;
      return { level, layer };
    });
    if (roadsLayerRef.current) viewer.imageryLayers.raiseToTop(roadsLayerRef.current);
    if (labelsLayerRef.current) viewer.imageryLayers.raiseToTop(labelsLayerRef.current);
    // keep previous day
    if (previous.length > 0) {
      let done = false;
      let unsubscribe: (() => void) | null = null;
      const finish = () => {
        if (done) return;
        done = true;
        unsubscribe?.();
        if (!viewer.isDestroyed()) {
          previous.forEach(({ layer }) => viewer.imageryLayers.remove(layer, true));
        }
      };
      unsubscribe = viewer.scene.globe.tileLoadProgressEvent.addEventListener((queued: number) => {
        if (queued === 0) finish();
      });
      removalTimersRef.current.push(window.setTimeout(finish, 8000));
    }
  };

  // create viewer container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let ro: ResizeObserver | null = null;

    const init = () => {
      if (disposed || viewerRef.current) return;
      if (!hasWebGL()) {
        console.warn("[Cesium3D] WebGL unavailable; 3D cannot start");
        setWebglMissing(true);
        return;
      }
      try {
        initInner();
        const canvas = container.querySelector("canvas");
        console.info(
          `[Cesium3D] initialized — container ${container.clientWidth}x${container.clientHeight}, canvas ${canvas?.width ?? 0}x${canvas?.height ?? 0}`
        );
      } catch (e) {
        console.error("[Cesium3D] viewer creation failed", e);
        setInitError(e instanceof Error ? e.message : String(e));
      }
    };

    const initInner = () => {
      const terrain = TERRAIN_URL
        ? new Cesium.Terrain(
            Cesium.CesiumTerrainProvider.fromUrl(TERRAIN_URL, { requestVertexNormals: true })
          )
        : undefined;
      terrain?.errorEvent.addEventListener((error) => {
        console.warn(
          `[Cesium3D] terrain failed to load from ${TERRAIN_URL}; falling back to flat ellipsoid`,
          error
        );
      });

      // carto base
      const baseLayer = new Cesium.ImageryLayer(
        new Cesium.UrlTemplateImageryProvider({
          url: withCartoBasemapKey(
            "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
          ),
          credit: "© OpenStreetMap contributors, © CARTO",
        })
      );

      const viewer = new Cesium.Viewer(container, {
        baseLayer,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        animation: false,
        timeline: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        useBrowserRecommendedResolution: false,
        terrain,
      });
      viewerRef.current = viewer;
      viewer.scene.globe.depthTestAgainstTerrain = true;

      if (TERRAIN_URL) {
        viewer.scene.verticalExaggeration = reliefRef.current;
        viewer.scene.globe.enableLighting = true;
        viewer.scene.light = new Cesium.DirectionalLight({
          direction: hillshadeLightDirection(aoiRectangle(aoiRef.current)),
          intensity: 2.0,
        });
      }

      const cam = viewer.scene.screenSpaceCameraController;
      cam.rotateEventTypes = [Cesium.CameraEventType.LEFT_DRAG];
      cam.tiltEventTypes = [
        Cesium.CameraEventType.RIGHT_DRAG,
        Cesium.CameraEventType.MIDDLE_DRAG,
        {
          eventType: Cesium.CameraEventType.LEFT_DRAG,
          modifier: Cesium.KeyboardEventModifier.CTRL,
        },
      ];
      cam.zoomEventTypes = [Cesium.CameraEventType.WHEEL, Cesium.CameraEventType.PINCH];

      // self-hosted sentinel-2 imagery
      if (SATELLITE_URL) {
        viewer.imageryLayers.addImageryProvider(
          new Cesium.UrlTemplateImageryProvider({
            url: `${SATELLITE_URL}/{z}/{x}/{y}.webp`,
            maximumLevel: 15,
            credit: "Contains modified Copernicus Sentinel data",
          })
        );
      }

      applyDrape(viewer);

      // transparent esri reference
      roadsLayerRef.current = viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: ESRI_TRANSPORTATION_URL,
          maximumLevel: 20,
          credit: "Esri, HERE, Garmin",
        })
      );
      roadsLayerRef.current.show = roadsVisibleRef.current;
      labelsLayerRef.current = viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: ESRI_PLACES_URL,
          maximumLevel: 19,
          credit: "Esri, HERE, Garmin",
        })
      );
      labelsLayerRef.current.show = labelsVisibleRef.current;

      // open centered aoi
      const rectangle = aoiRectangle(aoiRef.current);
      if (rectangle) {
        const sphere = Cesium.BoundingSphere.fromRectangle3D(rectangle);
        viewer.camera.viewBoundingSphere(
          sphere,
          new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-30), sphere.radius * 2.6)
        );
        viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY); // free navigation
      }
    };

    const rect = container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      init();
    } else {
      ro = new ResizeObserver(() => {
        const r = container.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          ro?.disconnect();
          ro = null;
          init();
        }
      });
      ro.observe(container);
    }

    return () => {
      disposed = true;
      ro?.disconnect();
      removalTimersRef.current.forEach((id) => clearTimeout(id));
      removalTimersRef.current = [];
      const viewer = viewerRef.current;
      if (viewer && !viewer.isDestroyed()) viewer.destroy();
      viewerRef.current = null;
      riskLayersRef.current = [];
      roadsLayerRef.current = null;
      labelsLayerRef.current = null;
    };
  }, []);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (viewer) applyDrape(viewer);
  }, [wmsUrl, layerName]);

  useEffect(() => {
    riskLayersRef.current.forEach(({ level, layer }) => {
      layer.show = layerVisible && (visibleRiskLevels?.[level] ?? true);
    });
    viewerRef.current?.scene.requestRender();
  }, [visibleRiskLevels, layerVisible]);

  // roads/labels toggles shared
  useEffect(() => {
    if (roadsLayerRef.current) roadsLayerRef.current.show = roadsVisible;
    if (labelsLayerRef.current) labelsLayerRef.current.show = labelsVisible;
    riskLayersRef.current.forEach(({ layer }) => {
      layer.alpha = roadsVisible ? DRAPE_ALPHA_WITH_ROADS : 1.0;
    });
  }, [roadsVisible, labelsVisible]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed() || !TERRAIN_URL) return;
    viewer.scene.verticalExaggeration = relief;
    viewer.scene.requestRender();
  }, [relief]);

  const zoom = (factor: number) => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    const h = v.camera.positionCartographic.height;
    v.camera.zoomIn(h * factor);
  };

  // height-scaled pan
  const panBy = (dx: number, dy: number) => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    const step = v.camera.positionCartographic.height * PAN_FRACTION;
    if (dx !== 0) v.camera.moveRight(step * dx);
    if (dy !== 0) v.camera.moveUp(step * dy);
  };

  // publish camera controls
  useEffect(() => {
    if (!controlsRef) return;
    controlsRef.current = {
      zoomIn: () => zoom(ZOOM_IN_FACTOR),
      zoomOut: () => zoom(ZOOM_OUT_FACTOR),
      pan: panBy,
    };
    return () => {
      controlsRef.current = null;
    };
  });

  return (
    <div className="absolute inset-0 z-[5]" style={{ background: "#dfe7ee" }}>
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {(initError || webglMissing) && (
        <div className="absolute left-1/2 top-1/2 z-[6] w-[420px] max-w-[90%] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card/95 p-4 text-center shadow-lg">
          <p className="text-sm font-semibold text-foreground">
            {t("modelResults.terrain.failedTitle", "3D terrain could not start")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {webglMissing
              ? t(
                  "modelResults.terrain.noWebgl",
                  "This browser or graphics driver does not support WebGL, which 3D terrain needs. The 2D map has the same results.",
                )
              : t(
                  "modelResults.terrain.failedBody",
                  "The 3D view could not be created. The 2D map has the same results.",
                )}
          </p>
          {initError && (
            <p className="mt-1 break-words text-[10px] text-muted-foreground/70">{initError}</p>
          )}
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="mt-3 inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
            >
              {t("modelResults.terrain.backToMap", "Back to the map")}
            </button>
          )}
        </div>
      )}

      {/* zoom controls 3d */}
      <div
        className="absolute z-[6] flex flex-col overflow-hidden rounded-lg border border-border bg-white/95 shadow-lg backdrop-blur"
        style={{ top: "3.5rem", right: "calc(1rem + var(--sidebar-offset, 0rem))" }}
      >
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => zoom(ZOOM_IN_FACTOR)}
          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => zoom(ZOOM_OUT_FACTOR)}
          className="flex h-9 w-9 items-center justify-center border-t border-border text-slate-700 hover:bg-slate-100"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      {/* relief exaggeration control */}
      {TERRAIN_URL && (
        <div
          role="group"
          aria-label={t("modelResults.terrain.relief", "Relief exaggeration")}
          title={t("modelResults.terrain.relief", "Relief exaggeration")}
          className="absolute z-[6] flex flex-col overflow-hidden rounded-lg border border-border bg-white/95 shadow-lg backdrop-blur"
          style={{ top: "8.5rem", right: "calc(1rem + var(--sidebar-offset, 0rem))" }}
        >
          <div className="flex h-8 w-9 items-center justify-center text-slate-500">
            <Mountain className="h-4 w-4" />
          </div>
          {RELIEF_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={relief === option}
              aria-label={t("modelResults.terrain.reliefOption", "{{value}}× relief", { value: option })}
              onClick={() => setRelief(option)}
              className={`flex h-8 w-9 items-center justify-center border-t border-border text-[11px] font-medium transition-colors ${
                relief === option
                  ? "bg-slate-800 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {option}×
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
