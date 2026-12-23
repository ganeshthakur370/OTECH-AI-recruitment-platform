import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Props = { src?: string | null; alt: string; className?: string };

export function ProtectedImage({ src, alt, className }: Props) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let currentUrl: string | null = null;
    setObjectUrl(null);
    if (src) {
      const endpoint = src.startsWith("/api/v1/")
        ? src.slice("/api/v1".length)
        : src;
      void api
        .get<Blob>(endpoint)
        .then(({ data }) => {
          if (!active) return;
          currentUrl = URL.createObjectURL(data);
          setObjectUrl(currentUrl);
        })
        .catch(() => {
          if (active) setObjectUrl(null);
        });
    }
    return () => {
      active = false;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [src]);
  if (!objectUrl) return null;
  return <img src={objectUrl} alt={alt} className={className} />;
}
