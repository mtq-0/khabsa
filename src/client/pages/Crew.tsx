import { Trophy, Users } from 'lucide-react';
import FriendsPage from './Friends.tsx';
import LeaderboardPage from './Leaderboard.tsx';
import { DestHeader, HubTabs } from '../ui2/hub.tsx';

/** الشلة: everything social in one destination: your friends (requests, invites, recent players) and the leaderboards. */
export default function CrewPage() {
  return (
    <div>
      <DestHeader eyebrow="الشلة" title="ناسك" sub="أصحابك، طلبات الصداقة، الدعوات، ومين ملك الخبصة." />
      <HubTabs
        testId="crew-hub"
        tabs={[
          { id: 'friends', label: 'الأصحاب', icon: <Users className="size-4" aria-hidden />, content: <FriendsPage /> },
          { id: 'leaderboard', label: 'المتصدرين', icon: <Trophy className="size-4" aria-hidden />, content: <LeaderboardPage /> },
        ]}
      />
    </div>
  );
}
