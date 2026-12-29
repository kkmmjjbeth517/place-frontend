"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import { CustomOverlayMap, Map } from "react-kakao-maps-sdk";
import { useApp } from "../AppProvider";
import MapTools from "./MapTools";
import Marker from "./Marker";
import { LEFT_PANEL, MOBILE_MAX, RIGHT_PANEL, type MapProps } from "./types";
import { hasApi, requestHomesInBounds, useMapHomes, type MapHome } from "@/lib/mapApi";

// 처음 화면은 피그마 시안처럼 강동역 일대를 보여줍니다. level은 숫자가 작을수록 확대입니다.
const START = { lat: 37.5365, lng: 127.1345 };
const START_LEVEL = 4;
const MAX_LEVEL = 9;

// 말풍선 하나가 차지하는 자리(px). 이보다 가까운 단지는 한 말풍선만 보여 줍니다.
const BALLOON = { width: 250, height: 100 };

/** 서로 겹치지 않는 말풍선만 고릅니다. 고른 단지(target)가 먼저이고, 나머지는 받은 순서(최근 거래가 많은 순)입니다. 확대하면 가려진 단지가 나옵니다. */
function withoutOverlap(map: kakao.maps.Map, homes: MapHome[], target: MapHome | null) {
  const projection = map.getProjection();
  const placed: { x: number; y: number }[] = [];
  const candidates = target?.live ? [target, ...homes.filter((home) => home.id !== target.id)] : homes;
  return candidates.filter((home) => {
    const { x, y } = projection.pointFromCoords(new kakao.maps.LatLng(home.lat, home.lng));
    if (placed.some((other) => Math.abs(other.x - x) < BALLOON.width && Math.abs(other.y - y) < BALLOON.height)) return false;
    placed.push({ x, y });
    return true;
  });
}

export default function KakaoMap({ target, focusKey, leftOpen, rightOpen, onSelect }: MapProps) {
  const { notice } = useApp();
  const homes = useMapHomes();
  const [map, setMap] = useState<kakao.maps.Map | null>(null);
  const [level, setLevel] = useState(START_LEVEL);

  // level은 계산에 직접 쓰이지 않지만, 확대 단계가 바뀌면 단지 사이의 px 거리가 달라져 다시 골라야 합니다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const balloons = useMemo(() => (hasApi && map ? withoutOverlap(map, homes, target) : homes), [map, homes, target, level]);

  // 지금 보이는 지도 영역의 단지를 백엔드에 요청합니다. 받은 목록은 useMapHomes()로 들어옵니다.
  const sendBounds = useCallback((current: kakao.maps.Map) => {
    const bounds = current.getBounds();
    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    requestHomesInBounds(
      { swLat: sw.getLat(), swLng: sw.getLng(), neLat: ne.getLat(), neLng: ne.getLng(), level: current.getLevel() },
      () => notice("아파트 목록을 불러오지 못했습니다. 잠시 후 지도를 다시 움직여 주세요."),
    );
  }, [notice]);

  const handleCreate = useCallback((created: kakao.maps.Map) => {
    // react-kakao-maps-sdk 1.2.2는 maxLevel과 minLevel 속성이 서로 바뀌어 있어 직접 설정합니다.
    created.setMaxLevel(MAX_LEVEL);
    setMap(created);
    sendBounds(created);
  }, [sendBounds]);

  // 패널이 지도를 덮고 있으므로, 실제로 보이는 영역의 가운데에 위치가 오도록 보정합니다.
  function centerOn(created: kakao.maps.Map, position: { lat: number; lng: number }) {
    const wide = window.innerWidth > MOBILE_MAX;
    const shift = wide ? ((leftOpen ? LEFT_PANEL : 0) - (rightOpen ? RIGHT_PANEL : 0)) / 2 : 0;
    const projection = created.getProjection();
    const point = projection.pointFromCoords(new kakao.maps.LatLng(position.lat, position.lng));
    created.panTo(projection.coordsFromPoint(new kakao.maps.Point(point.x - shift, point.y)));
  }

  function reset() {
    if (!map) return;
    map.setLevel(START_LEVEL);
    centerOn(map, START);
  }

  const focus = useEffectEvent((created: kakao.maps.Map) => {
    if (target) centerOn(created, target);
    else reset();
  });
  useEffect(() => {
    if (map) focus(map);
  }, [map, focusKey]);

  return (
    <div className="map live">
      <Map
        id="kakao-map"
        center={START}
        level={START_LEVEL}
        onCreate={handleCreate}
        onIdle={sendBounds}
        onZoomChanged={(changed) => setLevel(changed.getLevel())}
      >
        {balloons.map((home) => (
          <CustomOverlayMap key={home.id} position={home} yAnchor={1} zIndex={3} clickable>
            {/* 말풍선 꼬리까지 포함한 상자의 아래 끝이 단지 좌표를 가리킵니다. */}
            <div className="marker-anchor"><Marker home={home} onSelect={onSelect} /></div>
          </CustomOverlayMap>
        ))}
      </Map>
      <MapTools
        onReset={reset}
        onZoomIn={() => map?.setLevel(map.getLevel() - 1)}
        onZoomOut={() => map?.setLevel(map.getLevel() + 1)}
        canZoomIn={level > 1}
        canZoomOut={level < MAX_LEVEL}
      />
    </div>
  );
}
