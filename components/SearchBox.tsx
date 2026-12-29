"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useApp } from "./AppProvider";
import Icon from "./Icon";
import { addressOf } from "@/lib/homes";
import { searchMapHomes, type MapHome } from "@/lib/mapApi";

/** 상단 바의 단지 검색창. 북마크·기록 화면에서 검색해도 홈 지도로 옮겨 그 단지를 보여 줍니다. */
export default function SearchBox() {
  const { notice, openHome } = useApp();
  const [query, setQuery] = useState("");
  const [showMatches, setShowMatches] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!form.current?.contains(event.target as Node)) setShowMatches(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // 글자를 멈추고 0.2초 뒤에 찾습니다. 그사이 글자가 바뀌면 이전 검색은 버립니다.
  const [found, setFound] = useState<{ query: string; homes: MapHome[] | null }>({ query: "", homes: [] });
  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchMapHomes(query, controller.signal).then(
        (homes) => { if (!controller.signal.aborted) setFound({ query, homes }); },
        () => { if (!controller.signal.aborted) setFound({ query, homes: null }); },
      );
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const matches = found.homes ?? [];
  const searching = found.query !== query;
  const select = (id: string) => openHome(id, { keepChat: true });

  async function submitSearch(event: FormEvent) {
    event.preventDefault();
    try {
      const [first] = searching || !found.homes ? await searchMapHomes(query) : found.homes;
      if (first) select(first.id);
      else notice("검색 결과가 없습니다. 다른 단지명으로 검색해 주세요.");
    } catch {
      notice("검색하지 못했습니다. 잠시 후 다시 검색해 주세요.");
    }
  }

  return (
    <form
      id="search-form" role="search" ref={form} onSubmit={submitSearch}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !showMatches) return;
        event.stopPropagation(); // 챗봇까지 함께 닫히지 않게 합니다.
        setShowMatches(false);
      }}
    >
      <label className="search-box">
        <Icon name="search" size={24} />
        <input
          id="query" type="search" placeholder="지역, 지하철역, 아파트 단지명 검색" aria-label="단지 검색" autoComplete="off"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setShowMatches(!!event.target.value.trim()); }}
        />
      </label>
      <div id="matches" hidden={!showMatches}>
        {matches.map((match) => (
          <button type="button" key={match.id} onClick={() => select(match.id)}>{match.name}{match.district && <small>{addressOf(match)}</small>}</button>
        ))}
        {!matches.length && <p>{searching ? "찾는 중이에요." : found.homes ? "검색 결과가 없습니다." : "검색하지 못했습니다. 잠시 후 다시 검색해 주세요."}</p>}
      </div>
    </form>
  );
}
