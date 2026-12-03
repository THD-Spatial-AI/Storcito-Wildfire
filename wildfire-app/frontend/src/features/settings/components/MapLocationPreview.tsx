import { useCallback, useEffect, useRef } from 'react';
import MouseWheelZoom from 'ol/interaction/MouseWheelZoom';
import { CopyrightFooter } from '@/components/app-layout/CopyrightFooter';
import { MapContainer } from '@/components/shared/MapContainer';
import { MapControls } from '@/components/map-controls/MapControls';
import { geocodingService } from '@/features/interactive-map/services/geocoding';
import { useMapLocationStore } from '@/features/interactive-map/store/map-location';
import { updateMapToSavedLocation, useMapStore } from '@/features/interactive-map/store/map-store';
import { fitToFeatures, loadSearchBoundaryLayer, removeSearchBoundaryLayer } from '@/features/interactive-map/utils/searchBoundaryLayer';
import { useMapProvider } from '@/providers/map-context';
import { useTranslation } from '@/i18n';

export function MapLocationPreview() {
  const { t } = useTranslation();
  const location = useMapLocationStore(state => state.location);
  const map = useMapStore(state => state.map);
  const { mapRef, zoomIn, zoomOut } = useMapProvider();
  const boundaryRef = useRef<ReturnType<typeof loadSearchBoundaryLayer> | null>(null);

  const centerLocation = useCallback(() => {
    if (!map) return;
    const features = boundaryRef.current?.getSource()?.getFeatures() ?? [];
    if (features.length > 0) {
      map.getView().cancelAnimations();
      fitToFeatures(map, features, { padding: 24, maxZoom: 14 });
    } else {
      updateMapToSavedLocation(location);
    }
  }, [map, location]);

  useEffect(() => {
    if (!map) return;
    const target = mapRef.current;
    const wheelZoom = map.getInteractions().getArray().find(interaction => interaction instanceof MouseWheelZoom);
    const wheelWasActive = wheelZoom?.getActive();
    wheelZoom?.setActive(false);

    return () => {
      if (wheelWasActive !== undefined) wheelZoom?.setActive(wheelWasActive);
      if (map.getTargetElement() === target) map.setTarget(undefined);
    };
  }, [map, mapRef]);

  useEffect(() => {
    if (!map) return;
    let cancelled = false;
    let fitFrame = 0;
    removeSearchBoundaryLayer(map);
    updateMapToSavedLocation(location);

    const showBoundary = (geometry?: GeoJSON.GeoJSON) => {
      if (cancelled || (geometry?.type !== 'Polygon' && geometry?.type !== 'MultiPolygon')) return;
      boundaryRef.current = loadSearchBoundaryLayer(map, geometry, location.name);
      fitFrame = requestAnimationFrame(() => { if (!cancelled) centerLocation(); });
    };

    if (location.geojson) {
      showBoundary(location.geojson);
    } else {
      void geocodingService.search(location.name).then(results => {
        const boundaries = results.filter(result => result.geojson?.type === 'Polygon' || result.geojson?.type === 'MultiPolygon');
        const distance = (result: typeof boundaries[number]) =>
          Math.hypot(result.latitude - location.latitude, result.longitude - location.longitude);
        const result = boundaries.find(candidate => candidate.id === location.id)
          ?? boundaries.sort((a, b) => distance(a) - distance(b))[0];
        showBoundary(result?.geojson);
      });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(fitFrame);
      if (boundaryRef.current) map.removeLayer(boundaryRef.current);
      boundaryRef.current = null;
    };
  }, [map, location, centerLocation]);

  useEffect(() => {
    if (!map) return;
    map.on('change:size', centerLocation);
    return () => { map.un('change:size', centerLocation); };
  }, [map, centerLocation]);

  return (
    <div
      role="region"
      aria-label={t('settings.mapLocation.title')}
      className="relative h-60 overflow-hidden rounded-lg border border-border bg-muted sm:h-64"
    >
      <MapContainer
        topBar={null}
        modal={false}
        showSidebar={false}
        hideMapControls
        mapOverlays={
          <>
            <MapControls onZoomIn={zoomIn} onZoomOut={zoomOut} onCenterMap={centerLocation} />
            <CopyrightFooter className="absolute bottom-1 right-1 max-w-full [&_p]:bg-background/80 [&_p]:text-[10px] [&_p]:text-right" />
          </>
        }
      />
    </div>
  );
}
