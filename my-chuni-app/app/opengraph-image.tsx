import { renderChuniShiftOgImage } from "../lib/ogRenderer";

export const alt = "CHUNITHM SHIFT — Best 30 & New 20 Rating Analyzer";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return renderChuniShiftOgImage();
}
