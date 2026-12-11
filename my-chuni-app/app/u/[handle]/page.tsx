import type { Metadata } from "next";
import PublicProfileClient from "../../../components/PublicProfileClient";

type Props = {
  params: Promise<{ handle: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const cleanHandle = handle.trim().toLowerCase();

  return {
    title: `@${cleanHandle} 레이팅 프로필`,
    description: `${cleanHandle}님의 CHUNITHM Best 30 / New 20 레이팅 및 플레이 기록 프로필`,
    alternates: {
      canonical: `/u/${cleanHandle}`,
    },
    openGraph: {
      title: `@${cleanHandle} | CHUNITHM SHIFT`,
      description: `${cleanHandle}님의 CHUNITHM Best 30 / New 20 레이팅 프로필`,
    },
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { handle } = await params;
  return <PublicProfileClient handle={handle} />;
}
