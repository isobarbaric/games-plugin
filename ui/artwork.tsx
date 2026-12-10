import { useState } from "react";
import forest from "./covers/forest.png?inline";
import track from "./covers/track.png?inline";
import night from "./covers/night.png?inline";

import letterpress from "./covers/letterpress.png?inline";
import cloudstep from "./covers/cloudstep.png?inline";
import regatta from "./covers/regatta.png?inline";

const covers = [forest, track, night, letterpress, cloudstep, regatta];

function coverFor(title: string) {
  let hash = 0;
  for (const character of title) {
    hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  }
  return covers[hash % covers.length];
}

interface ArtworkProps {
  url: string | null;
  title: string;
}

export function Artwork({ url, title }: ArtworkProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const useThumbnail = Boolean(url && url !== failedUrl);
  return (
    <img
      className={useThumbnail ? "art" : "art pixel-cover"}
      src={useThumbnail && url ? url : coverFor(title)}
      alt=""
      onError={useThumbnail ? () => setFailedUrl(url) : undefined}
      referrerPolicy="no-referrer"
    />
  );
}
