import { ImageResponse } from "next/og";

export const size = {
  width: 512,
  height: 512,
};
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #0ea5e9 0%, #4f46e5 55%, #7c3aed 100%)",
          borderRadius: 112,
          color: "#ffffff",
          fontSize: 230,
          fontWeight: 900,
          letterSpacing: "-0.06em",
          fontFamily: "sans-serif",
        }}
      >
        CS
      </div>
    ),
    { ...size }
  );
}
