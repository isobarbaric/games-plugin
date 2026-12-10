import { useState } from "react";
interface ArtworkProps {
  url: string | null;
  title: string;
}
export function Artwork({ url, title }: ArtworkProps) {
  const [failed, setFailed] = useState<boolean>(false);
  function handleError() {
    setFailed(true);
  }
  if (url && !failed)
    return (
      <img
        className="art"
        src={url}
        alt=""
        onError={handleError}
        referrerPolicy="no-referrer"
      />
    );
  return (
    <div className="art placeholder" aria-label={`No artwork for ${title}`}>
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <path d="M32 20h56l16 42-10 7-22-17H48L26 69l-10-7z" />
        <path d="M39 29v18m-9-9h18m29-5h1m10 10h1" />
      </svg>
      <span>Artwork coming soon</span>
    </div>
  );
}
