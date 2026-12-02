import LockedFeatureView from "@/components/LockedFeatureView"

export default function WatchPage() {
  return (
    <LockedFeatureView
      section="videos"
      badge="Bonus Video Hub"
      title="Video Section — Coming Soon"
      description="The Video Hub is temporarily locked while we finalize ad delivery and watch-time verification. Your existing wallet balance and payout history remain safe."
    />
  )
}
