// KakaoMap JS SDK (libraries=clusterer,services) 최소 타입 선언
// 공식 문서: https://apis.map.kakao.com/web/documentation/
export {};

declare global {
  interface KakaoLatLng {
    getLat(): number;
    getLng(): number;
  }

  interface KakaoLatLngBounds {
    getSouthWest(): KakaoLatLng;
    getNorthEast(): KakaoLatLng;
  }

  interface KakaoMap {
    setCenter(latlng: KakaoLatLng): void;
    getCenter(): KakaoLatLng;
    setLevel(level: number, options?: { animate?: boolean | { duration?: number } }): void;
    getLevel(): number;
    setBounds(bounds: KakaoLatLngBounds, paddingTop?: number, paddingRight?: number, paddingBottom?: number, paddingLeft?: number): void;
    panTo(latlng: KakaoLatLng): void;
    relayout(): void;
    setDraggable(draggable: boolean): void;
    setZoomable(zoomable: boolean): void;
  }

  interface KakaoMarker {
    setMap(map: KakaoMap | null): void;
    getMap(): KakaoMap | null;
    setTitle(title: string): void;
  }

  interface KakaoMarkerClustererOptions {
    map: KakaoMap;
    averageCenter?: boolean;
    minLevel?: number;
    minClusterSize?: number;
    disableClickZoom?: boolean;
    gridSize?: number;
    calculator?: number[];
    texts?: string[] | ((count: number) => string);
    styles?: Array<Record<string, string>>;
  }

  interface KakaoMarkerClusterer {
    addMarkers(markers: KakaoMarker[]): void;
    addMarker(marker: KakaoMarker): void;
    removeMarkers(markers: KakaoMarker[]): void;
    clear(): void;
    getMarkers(): KakaoMarker[];
    setMap(map: KakaoMap | null): void;
    getMap(): KakaoMap | null;
    redraw(): void;
  }

  interface KakaoMapsNamespace {
    load(callback: () => void): void;
    Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMap;
    LatLng: new (lat: number, lng: number) => KakaoLatLng;
    LatLngBounds: new (sw: KakaoLatLng, ne: KakaoLatLng) => KakaoLatLngBounds;
    Marker: new (options: { position: KakaoLatLng; title?: string; clickable?: boolean; zIndex?: number }) => KakaoMarker;
    MarkerClusterer: new (options: KakaoMarkerClustererOptions) => KakaoMarkerClusterer;
    event: {
      addListener(target: unknown, type: string, handler: (...args: unknown[]) => void): void;
      removeListener(target: unknown, type: string, handler: (...args: unknown[]) => void): void;
    };
  }

  interface Window {
    kakao?: {
      maps: KakaoMapsNamespace;
    };
  }
}
