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
    getBounds(): KakaoLatLngBounds;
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

  /** 최단 코스 동선(폴리라인) */
  interface KakaoPolyline {
    setMap(map: KakaoMap | null): void;
    setPath(path: KakaoLatLng[]): void;
    setOptions(options: Record<string, unknown>): void;
  }

  /** 작은 점 (나머지 정류장 표시용) */
  interface KakaoCircle {
    setMap(map: KakaoMap | null): void;
    setRadius(radius: number): void;
  }

  interface KakaoCircleOptions {
    map?: KakaoMap | null;
    center: KakaoLatLng;
    radius: number;
    strokeWeight?: number;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeStyle?: string;
    fillColor?: string;
    fillOpacity?: number;
    zIndex?: number;
  }

  /** 번호가 적힌 원형 핀 같은 DOM 오버레이 */
  interface KakaoCustomOverlay {
    setMap(map: KakaoMap | null): void;
    setPosition(position: KakaoLatLng): void;
    setContent(content: string | HTMLElement): void;
    getContent(): string | HTMLElement;
  }

  interface KakaoPolylineOptions {
    map?: KakaoMap | null;
    path: KakaoLatLng[];
    strokeWeight?: number;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeStyle?: string;
    endArrow?: boolean;
    zIndex?: number;
  }

  interface KakaoCustomOverlayOptions {
    map?: KakaoMap | null;
    position: KakaoLatLng;
    content: string | HTMLElement;
    xAnchor?: number;
    yAnchor?: number;
    zIndex?: number;
    clickable?: boolean;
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
    Polyline: new (options: KakaoPolylineOptions) => KakaoPolyline;
    CustomOverlay: new (options: KakaoCustomOverlayOptions) => KakaoCustomOverlay;
    Circle: new (options: KakaoCircleOptions) => KakaoCircle;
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
