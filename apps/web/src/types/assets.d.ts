declare module "*.jsx" {
  import type { ComponentType, RefObject } from "react";
  const Component: ComponentType<{ surfaceRef: RefObject<HTMLElement | null> }>;
  export default Component;
}

declare module "*?url" {
  const assetUrl: string;
  export default assetUrl;
}
