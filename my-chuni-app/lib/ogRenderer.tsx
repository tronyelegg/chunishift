import { ImageResponse } from "next/og";

export function renderChuniShiftOgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(145deg, #090a0f 0%, #0f172a 55%, #111827 100%)",
          color: "#f8fafc",
          padding: "56px 68px",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top Neon Stripe */}
        <div
          style={{
            display: "flex",
            width: "100%",
            height: "10px",
            borderRadius: "999px",
            background: "linear-gradient(90deg, #38bdf8 0%, #6366f1 50%, #fbbf24 100%)",
          }}
        />

        {/* Center Brand & Value Prop */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "20px",
            }}
          >
            <div
              style={{
                width: "76px",
                height: "76px",
                borderRadius: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "linear-gradient(135deg, #38bdf8, #4f46e5)",
                color: "#ffffff",
                fontSize: "38px",
                fontWeight: 900,
              }}
            >
              CS
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "24px",
                fontWeight: 800,
                letterSpacing: "0.18em",
                color: "#38bdf8",
              }}
            >
              SCORE TRACKER &amp; CHART DB
            </div>
          </div>

          <div
            style={{
              display: "flex",
              fontSize: "76px",
              fontWeight: 900,
              letterSpacing: "-0.04em",
              color: "#ffffff",
              lineHeight: 1.05,
            }}
          >
            CHUNITHM SHIFT
          </div>

          <div
            style={{
              display: "flex",
              fontSize: "30px",
              fontWeight: 700,
              color: "#cbd5e1",
            }}
          >
            BEST 30 &amp; NEW 20 RATING ANALYZER
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid #1e293b",
            paddingTop: "28px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: "22px",
              fontWeight: 700,
              color: "#94a3b8",
              letterSpacing: "0.06em",
            }}
          >
            SONG CONSTANTS  •  TARGET ADVISOR  •  PUBLIC PROFILE
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "22px",
              fontWeight: 800,
              color: "#fbbf24",
            }}
          >
            chunishift.vercel.app
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
