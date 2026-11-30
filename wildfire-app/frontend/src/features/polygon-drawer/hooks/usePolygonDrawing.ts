import { useEffect, useRef, useState, type RefObject } from "react";
import Draw, { type DrawEvent } from "ol/interaction/Draw";
import type MapBrowserEvent from "ol/MapBrowserEvent";
import Modify from "ol/interaction/Modify";
import VectorSource from "ol/source/Vector";
import VectorLayer from "ol/layer/Vector";
import { toLonLat, fromLonLat } from "ol/proj";
import type { Coordinate } from "ol/coordinate";
import type Polygon from "ol/geom/Polygon";
import type Map from "ol/Map";
import { Feature } from "ol";
import { Polygon as OLPolygon, Point } from "ol/geom";
import { EDIT_BADGE_PROPERTY } from "./usePolygonStyles";
import { platformModifierKeyOnly } from "ol/events/condition";
import type { StyleLike } from "ol/style/Style";
import { motionMs } from "@/lib/motion";

const setCursor = (map: Map, cursor: string) => {
  const viewport = map.getViewport();
  if (viewport) viewport.style.cursor = cursor;
};

interface PolygonDrawingLabels {
  clickToClose?: string;
  start?: string;
}

interface PolygonDrawingStyles {
  polygonStyle: StyleLike;
  bufferStyle: StyleLike;
  startPointStyle: StyleLike;
  sketchStyle: StyleLike;
  modifyStyle: StyleLike;
}

interface UsePolygonDrawingOptions {
  map: Map | null;
  onPolygonDrawn?: (coordinates: [number, number][], allPolygons: [number, number][][]) => void;
  onPolygonModified?: (allPolygons: [number, number][][]) => void;
  onDrawingChange?: (isDrawing: boolean) => void;
  onPointCountChange?: (count: number) => void;
  onClearAll?: () => void;
  allowMultiple: boolean;
  clearTrigger: number;
  initialPolygons?: [number, number][][];
  disableAfterDraw: boolean;
  drawingEnabled: boolean;
  readOnly: boolean;
  enableEditing: boolean;
  labels: PolygonDrawingLabels;
  styles: PolygonDrawingStyles;
  bufferSourceRef: RefObject<VectorSource | null>;
  bufferDistanceRef: RefObject<number>;
  bufferDistanceMeters: number;
  recomputeBuffers: (polygons: [number, number][][], distanceMeters?: number) => void;
  onEditRequest?: () => void;
  /** fit padding px */
  fitPadding?: [number, number, number, number];
}

const DEFAULT_FIT_PADDING: [number, number, number, number] = [50, 50, 50, 50];

const getNearStartState = (
  map: Map,
  startCoord: Coordinate | null,
  coords: Coordinate[],
  snapDistance: number
): boolean | null => {
  if (!startCoord || coords.length <= 3) return null;

  const cursorCoord = coords[coords.length - 1];
  const startPixel = map.getPixelFromCoordinate(startCoord);
  const cursorPixel = map.getPixelFromCoordinate(cursorCoord);
  if (!startPixel || !cursorPixel) return null;

  return Math.hypot(startPixel[0] - cursorPixel[0], startPixel[1] - cursorPixel[1]) < snapDistance;
};

/** badge hit radius */
const EDIT_BADGE_HIT_RADIUS = 26;

/** largest polygon only */
const markPrimaryEditFeature = (source: VectorSource) => {
  let primary: Feature | null = null;
  let largestArea = -1;

  for (const feature of source.getFeatures()) {
    feature.unset(EDIT_BADGE_PROPERTY, true);
    const geometry = feature.getGeometry();
    if (!(geometry instanceof OLPolygon)) continue;
    const area = geometry.getArea();
    if (area > largestArea) {
      largestArea = area;
      primary = feature;
    }
  }

  primary?.set(EDIT_BADGE_PROPERTY, true, true);
  source.changed();
};

const toLonLatPolygon = (coords: Coordinate[]) => {
  let lonLatCoords = coords.map((coord: Coordinate) => {
    const [lon, lat] = toLonLat(coord);
    return [lon, lat] as [number, number];
  });

  if (
    lonLatCoords.length > 2 &&
    lonLatCoords[0][0] === lonLatCoords.at(-1)?.[0] &&
    lonLatCoords[0][1] === lonLatCoords.at(-1)?.[1]
  ) {
    lonLatCoords = lonLatCoords.slice(0, -1);
  }

  return lonLatCoords;
};

export const usePolygonDrawing = ({
  map,
  onPolygonDrawn,
  onPolygonModified,
  onDrawingChange,
  onPointCountChange,
  onClearAll,
  allowMultiple,
  clearTrigger,
  initialPolygons,
  disableAfterDraw,
  drawingEnabled,
  readOnly,
  enableEditing,
  styles,
  bufferSourceRef,
  bufferDistanceRef,
  bufferDistanceMeters,
  recomputeBuffers,
  onEditRequest,
  fitPadding = DEFAULT_FIT_PADDING,
}: UsePolygonDrawingOptions) => {
  const fitPaddingRef = useRef(fitPadding);
  fitPaddingRef.current = fitPadding;
  const onPolygonDrawnRef = useRef(onPolygonDrawn);
  const onPolygonModifiedRef = useRef(onPolygonModified);
  const onDrawingChangeRef = useRef(onDrawingChange);
  const onPointCountChangeRef = useRef(onPointCountChange);
  const onClearAllRef = useRef(onClearAll);
  const vectorSourceRef = useRef<VectorSource | null>(null);
  const startPointSourceRef = useRef<VectorSource | null>(null);
  const allPolygonsRef = useRef<[number, number][][]>([]);
  const drawingEnabledRef = useRef<boolean>(drawingEnabled);
  const onEditRequestRef = useRef(onEditRequest);
  useEffect(() => {
    onEditRequestRef.current = onEditRequest;
  }, [onEditRequest]);
  const drawInteractionRef = useRef<Draw | null>(null);
  const modifyInteractionRef = useRef<Modify | null>(null);
  const modifyDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sourceReady, setSourceReady] = useState(false);

  useEffect(() => {
    drawingEnabledRef.current = drawingEnabled;
  }, [drawingEnabled]);

  useEffect(() => {
    onPolygonDrawnRef.current = onPolygonDrawn;
    onPolygonModifiedRef.current = onPolygonModified;
    onDrawingChangeRef.current = onDrawingChange;
    onPointCountChangeRef.current = onPointCountChange;
    onClearAllRef.current = onClearAll;
  }, [onPolygonDrawn, onPolygonModified, onDrawingChange, onPointCountChange, onClearAll]);

  useEffect(() => {
    if (clearTrigger > 0 && vectorSourceRef.current) {
      vectorSourceRef.current.clear();
      bufferSourceRef.current?.clear();
      startPointSourceRef.current?.clear();
      allPolygonsRef.current = [];

      if (
        map &&
        drawInteractionRef.current &&
        drawingEnabledRef.current &&
        disableAfterDraw &&
        !allowMultiple
      ) {
        const interactions = map.getInteractions().getArray();
        if (!interactions.includes(drawInteractionRef.current)) {
          map.addInteraction(drawInteractionRef.current);
        }
      }
    }
  }, [allowMultiple, bufferSourceRef, clearTrigger, disableAfterDraw, map]);

  useEffect(() => {
    if (!initialPolygons?.length || !vectorSourceRef.current || !sourceReady || !map) return;

    vectorSourceRef.current.clear();
    allPolygonsRef.current = [];

    for (const polygonCoords of initialPolygons) {
      const mapCoords = polygonCoords.map(([lon, lat]) => fromLonLat([lon, lat]));
      mapCoords.push(mapCoords[0]);

      const polygon = new OLPolygon([mapCoords]);
      const feature = new Feature({ geometry: polygon });

      vectorSourceRef.current?.addFeature(feature);
      allPolygonsRef.current.push(polygonCoords);
    }

    if (vectorSourceRef.current) markPrimaryEditFeature(vectorSourceRef.current);

    if (bufferDistanceRef.current > 0) {
      recomputeBuffers(allPolygonsRef.current, bufferDistanceRef.current);
    }

    // one smooth fly-in
    const frame = requestAnimationFrame(() => {
      const extent = vectorSourceRef.current?.getExtent();
      if (!extent || extent[0] === Infinity) return;
      map.updateSize();
      const view = map.getView();
      view.cancelAnimations();
      view.fit(extent, { padding: fitPaddingRef.current, duration: motionMs(800), maxZoom: 16 });
    });

    if (disableAfterDraw && !allowMultiple && drawInteractionRef.current) {
      map.removeInteraction(drawInteractionRef.current);
    }

    return () => cancelAnimationFrame(frame);
  }, [
    allowMultiple,
    bufferDistanceRef,
    disableAfterDraw,
    initialPolygons,
    map,
    recomputeBuffers,
    sourceReady,
  ]);

  useEffect(() => {
    if (!map) return;

    const vectorSource = new VectorSource({ wrapX: false });
    vectorSourceRef.current = vectorSource;
    setSourceReady(true);

    const vectorLayer = new VectorLayer({
      source: vectorSource,
      style: styles.polygonStyle,
      zIndex: 2001,
      // declutter with labels
      declutter: true,
    });
    map.addLayer(vectorLayer);

    // hit-test by distance
    const badgePixel = () => {
      const feature = vectorSource.getFeatures().find((f) => f.get(EDIT_BADGE_PROPERTY));
      const geometry = feature?.getGeometry();
      if (!(geometry instanceof OLPolygon)) return null;
      const anchor = geometry.getInteriorPoint().getCoordinates().slice(0, 2);
      return { pixel: map.getPixelFromCoordinate(anchor), geometry };
    };

    const isOnBadge = (pixel: number[]) => {
      if (!drawingEnabledRef.current && !onEditRequestRef.current) return null;
      const badge = badgePixel();
      if (!badge?.pixel) return null;
      const distance = Math.hypot(badge.pixel[0] - pixel[0], badge.pixel[1] - pixel[1]);
      return distance <= EDIT_BADGE_HIT_RADIUS ? badge.geometry : null;
    };

    // zoom for editing
    const handleBadgeClick = (event: MapBrowserEvent) => {
      const geometry = isOnBadge(event.pixel);
      if (!geometry) return;
      event.stopPropagation();
      if (!drawingEnabledRef.current) {
        onEditRequestRef.current?.();
        return;
      }
      map.getView().fit(geometry.getExtent(), {
        padding: [60, 60, 60, 60],
        duration: motionMs(400),
        maxZoom: 17,
      });
    };

    const handleBadgeHover = (event: MapBrowserEvent) => {
      if (event.dragging) return;
      const viewport = map.getViewport();
      if (!viewport) return;
      if (isOnBadge(event.pixel)) {
        viewport.style.cursor = "pointer";
      } else if (viewport.style.cursor === "pointer") {
        viewport.style.cursor = "";
      }
    };

    map.on("singleclick", handleBadgeClick);
    map.on("pointermove", handleBadgeHover);

    const bufferSource = new VectorSource({ wrapX: false });
    bufferSourceRef.current = bufferSource;
    const bufferLayer = new VectorLayer({
      source: bufferSource,
      style: styles.bufferStyle,
      zIndex: 2000,
    });
    map.addLayer(bufferLayer);

    const startPointSource = new VectorSource({ wrapX: false });
    startPointSourceRef.current = startPointSource;
    const startPointLayer = new VectorLayer({
      source: startPointSource,
      style: styles.startPointStyle,
      zIndex: 2002,
    });
    map.addLayer(startPointLayer);

    const SNAP_DISTANCE = 20;
    const DRAW_SKETCH_Z_INDEX = 2003;
    const MODIFY_SKETCH_Z_INDEX = 2004;
    let startCoord: Coordinate | null = null;
    let isNearStartPoint = false;
    let handleKeyDown: ((e: KeyboardEvent) => void) | null = null;
    let handleContextMenu: ((e: MouseEvent) => void) | null = null;

    if (!readOnly) {
      const draw = new Draw({
        source: vectorSource,
        type: "Polygon",
        style: styles.sketchStyle,
      });
      drawInteractionRef.current = draw;

      map.addInteraction(draw);
      draw.setActive(drawingEnabledRef.current);
      draw.getOverlay().setZIndex(DRAW_SKETCH_Z_INDEX);

      let isFirstPoint = true;

      draw.on("drawstart", (event: DrawEvent) => {
        if (!drawingEnabledRef.current) {
          draw.abortDrawing();
          return;
        }

        if (!allowMultiple) {
          vectorSource.clear();
          bufferSourceRef.current?.clear();
          startPointSourceRef.current?.clear();
          allPolygonsRef.current = [];
        }

        isFirstPoint = true;
        startCoord = null;
        isNearStartPoint = false;

        const geom = event.feature.getGeometry() as Polygon;
        geom.on("change", () => {
          const coords = geom.getCoordinates()[0];
          const pointCount = Math.max(0, coords.length - 1);
          onPointCountChangeRef.current?.(pointCount);

          if (coords.length > 0 && isFirstPoint) {
            isFirstPoint = false;
            startCoord = coords[0];
            const startPoint = new Feature({ geometry: new Point(coords[0]) });
            startPoint.set("isNearStart", false);
            startPointSourceRef.current?.clear();
            startPointSourceRef.current?.addFeature(startPoint);
          }

          const nearStart = getNearStartState(map, startCoord, coords, SNAP_DISTANCE);
          if (nearStart === null || nearStart === isNearStartPoint) return;

          isNearStartPoint = nearStart;
          const features = startPointSourceRef.current?.getFeatures();
          features?.[0]?.set("isNearStart", isNearStartPoint);
          setCursor(map, isNearStartPoint ? "pointer" : "crosshair");
        });

        setCursor(map, "crosshair");
        onDrawingChangeRef.current?.(true);
      });

      draw.on("drawend", (event: DrawEvent) => {
        startPointSourceRef.current?.clear();
        startCoord = null;
        isNearStartPoint = false;
        setCursor(map, "");
        onPointCountChangeRef.current?.(0);

        const polygon = event.feature.getGeometry() as Polygon;
        const lonLatCoords = toLonLatPolygon(polygon.getCoordinates()[0]);
        allPolygonsRef.current.push(lonLatCoords);
        onPolygonDrawnRef.current?.(lonLatCoords, [...allPolygonsRef.current]);

        if (bufferDistanceRef.current > 0) {
          recomputeBuffers(allPolygonsRef.current, bufferDistanceRef.current);
        }

        onDrawingChangeRef.current?.(false);
        markPrimaryEditFeature(vectorSource);

        if (disableAfterDraw && !allowMultiple) {
          map.removeInteraction(draw);
        }
      });

      if (enableEditing) {
        const modify = new Modify({
          source: vectorSource,
          deleteCondition: (event) =>
            platformModifierKeyOnly(event) && event.type === "singleclick",
          style: styles.modifyStyle,
        });
        modifyInteractionRef.current = modify;
        map.addInteraction(modify);
        modify.setActive(drawingEnabledRef.current);
        modify.getOverlay().setZIndex(MODIFY_SKETCH_Z_INDEX);

        modify.on("modifyend", () => {
          const updatedPolygons: [number, number][][] = [];

          for (const feature of vectorSource.getFeatures()) {
            const geom = feature.getGeometry() as Polygon;
            if (geom) {
              updatedPolygons.push(toLonLatPolygon(geom.getCoordinates()[0]));
            }
          }

          allPolygonsRef.current = updatedPolygons;

          if (bufferDistanceRef.current > 0) {
            recomputeBuffers(allPolygonsRef.current, bufferDistanceRef.current);
          }

          if (modifyDebounceRef.current) {
            clearTimeout(modifyDebounceRef.current);
          }

          modifyDebounceRef.current = setTimeout(() => {
            onPolygonModifiedRef.current?.([...updatedPolygons]);
          }, 300);
        });
      }

      let currentPointCount = 0;
      handleContextMenu = (e: MouseEvent) => {
        if (currentPointCount >= 3 && drawInteractionRef.current) {
          e.preventDefault();
          e.stopPropagation();
          drawInteractionRef.current.finishDrawing();
        }
      };

      draw.on("drawstart", (evt: DrawEvent) => {
        currentPointCount = 0;
        const geom = evt.feature.getGeometry() as Polygon;
        geom.on("change", () => {
          const coords = geom.getCoordinates()[0];
          currentPointCount = Math.max(0, coords.length - 1);
        });
      });
      draw.on("drawend", () => {
        currentPointCount = 0;
      });

      map.getViewport()?.addEventListener("contextmenu", handleContextMenu);

      handleKeyDown = (e: KeyboardEvent) => {
        if (e.key !== "Escape") return;

        drawInteractionRef.current?.abortDrawing();
        startPointSourceRef.current?.clear();
        startCoord = null;
        isNearStartPoint = false;
        setCursor(map, "");
        onPointCountChangeRef.current?.(0);
        onDrawingChangeRef.current?.(false);
        vectorSourceRef.current?.clear();
        bufferSourceRef.current?.clear();
        allPolygonsRef.current = [];

        if (
          drawingEnabledRef.current &&
          disableAfterDraw &&
          !allowMultiple &&
          drawInteractionRef.current
        ) {
          const interactions = map.getInteractions().getArray();
          if (!interactions.includes(drawInteractionRef.current)) {
            map.addInteraction(drawInteractionRef.current);
          }
        }

        onClearAllRef.current?.();
      };

      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      map.un("singleclick", handleBadgeClick);
      map.un("pointermove", handleBadgeHover);
      if (handleKeyDown) document.removeEventListener("keydown", handleKeyDown);
      if (handleContextMenu)
        map.getViewport()?.removeEventListener("contextmenu", handleContextMenu);
      if (drawInteractionRef.current) map.removeInteraction(drawInteractionRef.current);
      if (modifyInteractionRef.current) map.removeInteraction(modifyInteractionRef.current);
      if (modifyDebounceRef.current) clearTimeout(modifyDebounceRef.current);
      map.removeLayer(vectorLayer);
      map.removeLayer(bufferLayer);
      map.removeLayer(startPointLayer);
      vectorSourceRef.current = null;
      bufferSourceRef.current = null;
      startPointSourceRef.current = null;
      drawInteractionRef.current = null;
      modifyInteractionRef.current = null;
      modifyDebounceRef.current = null;
      allPolygonsRef.current = [];
      setSourceReady(false);
    };
  }, [
    allowMultiple,
    bufferDistanceRef,
    bufferSourceRef,
    disableAfterDraw,
    enableEditing,
    map,
    readOnly,
    recomputeBuffers,
    styles.bufferStyle,
    styles.modifyStyle,
    styles.polygonStyle,
    styles.sketchStyle,
    styles.startPointStyle,
  ]);

  useEffect(() => {
    recomputeBuffers(allPolygonsRef.current, bufferDistanceMeters);
  }, [bufferDistanceMeters, recomputeBuffers]);

  useEffect(() => {
    if (drawingEnabled && map && drawInteractionRef.current) {
      const interactions = map.getInteractions().getArray();
      if (!interactions.includes(drawInteractionRef.current)) {
        map.addInteraction(drawInteractionRef.current);
      }
    }

    drawInteractionRef.current?.setActive(drawingEnabled);
    modifyInteractionRef.current?.setActive(drawingEnabled);

    if (!drawingEnabled) {
      drawInteractionRef.current?.abortDrawing();
      startPointSourceRef.current?.clear();
      if (map) {
        setCursor(map, "");
      }
      onPointCountChangeRef.current?.(0);
      onDrawingChangeRef.current?.(false);
    }
  }, [drawingEnabled, map]);

  return { vectorSourceRef, allPolygonsRef, sourceReady };
};
