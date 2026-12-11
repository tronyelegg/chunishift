import rawSongDB from "../../../data/chunimaru_db.json";

const API_URL = "https://chunimaru.fuwamofu.net/api/songdb/intl";

export async function GET() {
  try {
    const response = await fetch(API_URL, {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      throw new Error(`ChuniMaru API error: ${response.status}`);
    }

    const data = await response.json();
    if (!data || !Array.isArray(data.songs) || data.songs.length === 0) {
      throw new Error("Invalid songdb response format");
    }

    return Response.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.warn("Fallback to bundled songdb:", error);
    return Response.json(rawSongDB, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      },
    });
  }
}
