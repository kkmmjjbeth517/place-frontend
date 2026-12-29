"use client";

import { useEffect, useRef, useState } from "react";
import { useKakaoSdk } from "@/lib/kakaoSdk";

type Props = {
  lat: number;
  lng: number;
  /** 패널이 펼쳐져 있는지. 접혀 있으면 크기가 0이라 로드뷰를 그릴 수 없습니다. */
  open: boolean;
};

/** 단지 좌표에서 이 거리(m) 안에 있는 가장 가까운 로드뷰를 찾습니다. */
const RADIUS = 300;
/** 단지의 이 높이(m)쯤을 바라봅니다. */
const LOOK_HEIGHT = 30;
/** 단지가 바로 앞에 있어도 하늘만 보이지 않게 올려다보는 각도를 제한합니다. 음수일수록 위쪽입니다. */
const MAX_LOOK_UP = -20;

/**
 * 다른 위치로 이동하는 표시를 숨깁니다: 방향 화살표(_al_)와 바닥의 이동 위치 표시(_rns_, _rfs_).
 * 카카오에 공식 옵션이 없어 로드뷰 내부 요소의 id로 찾습니다. 카카오가 id를 바꾸면 다시 보일 수 있습니다.
 */
const HIDE_MOVE_MARKS = `
.hero-roadview [id^="_al_"], .hero-roadview [id^="_rns_"], .hero-roadview [id^="_rfs_"] { display: none !important; }
`;

/** 로드뷰가 이 시간(ms) 안에 준비되지 않으면 옆 위치의 로드뷰로 바꿔 봅니다. */
const INIT_TIMEOUT = 8000;
/** 로드뷰를 못 찾으면 이 시간(ms) 뒤에 한 번 더 물어봅니다. */
const RETRY_DELAY = 1500;
/** 찾아볼 위치. 단지에서 [북쪽으로 몇 m, 동쪽으로 몇 m] */
const SPOTS = [[0, 0], [80, 0], [-80, 0], [0, 80], [0, -80]];

// 한 번 찾은 로드뷰 번호를 기억해, 같은 단지를 다시 열 때 카카오에 또 묻지 않습니다(호출 횟수 절약).
const found = new Map<string, Promise<number | null>>();

function findPano(lat: number, lng: number) {
  const key = `${lat},${lng}`;
  const known = found.get(key);
  if (known) return known;
  const request = new Promise<number | null>((resolve) => {
    new kakao.maps.RoadviewClient().getNearestPanoId(new kakao.maps.LatLng(lat, lng), RADIUS, (panoId) => {
      if (!panoId) found.delete(key); // 실패는 기억하지 않습니다.
      resolve(panoId || null);
    });
  });
  found.set(key, request);
  return request;
}

/** 카카오 공식 예제에 있지만 타입 패키지(kakao.maps.d.ts)에는 빠져 있는 함수 */
type RoadviewProjection = {
  viewpointFromCoords(coords: kakao.maps.LatLng, altitude: number): kakao.maps.Viewpoint;
};

/** 카메라를 단지 쪽으로 돌립니다. 실패해도 로드뷰는 그대로 보입니다. */
function lookAt(view: kakao.maps.Roadview, home: kakao.maps.LatLng) {
  try {
    const projection = view.getProjection() as unknown as RoadviewProjection;
    const toHome = projection.viewpointFromCoords(home, LOOK_HEIGHT);
    view.setViewpoint(new kakao.maps.Viewpoint(toHome.pan, Math.max(toHome.tilt, MAX_LOOK_UP), 0));
  } catch (error) {
    console.warn("로드뷰 방향을 단지 쪽으로 맞추지 못했습니다.", error);
  }
}

/** 단지 근처의 카카오 로드뷰. 준비되기 전이나 근처에 로드뷰가 없을 때는 투명해서 뒤에 있는 사진이 보입니다. */
export default function HeroRoadview({ lat, lng, open }: Props) {
  const status = useKakaoSdk();
  const container = useRef<HTMLDivElement>(null);
  const roadview = useRef<kakao.maps.Roadview | null>(null);
  const [started, setStarted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [problem, setProblem] = useState("");

  // 패널을 처음 펼칠 때 로드뷰를 준비합니다.
  if (open && !started) setStarted(true);

  useEffect(() => {
    const parent = container.current;
    if (status !== "ready" || !started || !parent) return;

    let cancelled = false;
    let box: HTMLDivElement | null = null;
    const home = new kakao.maps.LatLng(lat, lng);

    /** 로드뷰 하나를 그려 봅니다. 준비가 끝나면 true, 제한 시간 안에 안 되면 false */
    function draw(parent: HTMLElement, panoId: number) {
      return new Promise<boolean>((resolve) => {
        box?.remove();
        box = document.createElement("div");
        box.style.cssText = "width:100%;height:100%";
        parent.append(box);

        const view = new kakao.maps.Roadview(box);
        const timer = setTimeout(() => finish(false), INIT_TIMEOUT);
        const onInit = () => finish(true);
        function finish(ok: boolean) {
          clearTimeout(timer);
          kakao.maps.event.removeListener(view, "init", onInit);
          if (ok && !cancelled) {
            roadview.current = view;
            setVisible(true);
            lookAt(view, home);
          }
          resolve(ok);
        }
        kakao.maps.event.addListener(view, "init", onInit);
        view.setPanoId(panoId, home);
      });
    }

    async function show(parent: HTMLElement) {
      setProblem("");
      const tried = new Set<number>();
      for (const [north, east] of SPOTS) {
        const spot = { lat: lat + north / 111000, lng: lng + east / 88000 }; // m를 위도·경도로 바꿉니다.
        let panoId = await findPano(spot.lat, spot.lng);
        if (!panoId && !cancelled) {
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
          if (!cancelled) panoId = await findPano(spot.lat, spot.lng);
        }
        if (cancelled) return;
        if (!panoId) {
          if (!tried.size) return fail("A: 카카오가 근처 로드뷰를 알려 주지 않음");
          break;
        }
        if (tried.has(panoId)) continue;
        tried.add(panoId);
        if ((await draw(parent, panoId)) || cancelled) return;
      }
      box?.remove();
      fail(`B: 로드뷰 ${tried.size}곳을 찾았지만 열리지 않음`);
    }

    function fail(reason: string) {
      console.warn(`로드뷰를 띄우지 못했습니다. ${reason} (위도 ${lat}, 경도 ${lng})`);
      setProblem(reason);
    }

    show(parent).catch((error) => {
      console.error(error);
      if (!cancelled) fail("C: 코드 오류");
    });

    return () => {
      cancelled = true;
      roadview.current = null;
      setVisible(false);
      box?.remove();
    };
  }, [status, started, lat, lng]);

  // 접었다 펼치거나 화면 크기가 바뀌면 로드뷰 크기를 다시 맞춥니다.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth) roadview.current?.relayout();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // 로드뷰 위에서 휠을 굴리면 확대 대신 패널이 스크롤되게 합니다.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const keepScroll = (event: WheelEvent) => event.stopPropagation();
    element.addEventListener("wheel", keepScroll, { capture: true, passive: true });
    return () => element.removeEventListener("wheel", keepScroll, { capture: true });
  }, []);

  // 바닥 클릭과 키보드로 다른 위치로 이동하지 않게 합니다. 끌어서 둘러보기는 그대로 됩니다.
  // (카카오는 마우스가 로드뷰에 들어왔을 때(mouseenter)부터 키보드 이동을 받습니다.)
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const blockMove = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[id^="_view_"]')) event.stopPropagation();
    };
    element.addEventListener("click", blockMove, true);
    element.addEventListener("mouseenter", blockMove, true);
    return () => {
      element.removeEventListener("click", blockMove, true);
      element.removeEventListener("mouseenter", blockMove, true);
    };
  }, []);

  // 개발 중(npm run dev)에만 로드뷰가 안 뜨는 이유를 사진 위에 보여 줍니다. 배포한 사이트에는 나오지 않습니다.
  const reason = status === "no-key" ? "D: 카카오 키 없음" : status === "error" ? "E: 카카오 지도를 불러오지 못함" : problem;

  return (
    <>
      <div
        ref={container}
        className="hero-roadview"
        role="group"
        aria-label="단지 주변 로드뷰"
        aria-hidden={!visible}
        style={{ position: "absolute", inset: 0, zIndex: 0, visibility: visible ? "visible" : "hidden" }}
      >
        <style>{HIDE_MOVE_MARKS}</style>
      </div>
      {process.env.NODE_ENV === "development" && reason && !visible && (
        <small style={{ position: "absolute", left: 12, top: 12, zIndex: 1, padding: "4px 8px", borderRadius: 4, background: "rgba(0,0,0,.7)", fontSize: 13 }}>로드뷰 안 뜸 · {reason}</small>
      )}
    </>
  );
}
