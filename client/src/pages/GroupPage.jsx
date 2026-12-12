import { Link, useParams, useSearchParams } from 'react-router';
import { useGroup } from '../api/groups.js';
import { BalancesTab } from '../components/BalancesTab.jsx';
import { ExpensesTab } from '../components/ExpensesTab.jsx';
import { MembersPanel } from '../components/MembersPanel.jsx';
import { QueryError } from '../components/QueryError.jsx';
import { SettleUpTab } from '../components/SettleUpTab.jsx';
import { PageSpinner } from '../components/Spinner.jsx';
import { TabPanel, Tabs } from '../components/Tabs.jsx';
import { HOME_PATH } from '../lib/destinations.js';

const TABS = [
  { id: 'expenses', label: 'Expenses', Panel: ExpensesTab },
  { id: 'balances', label: 'Balances', Panel: BalancesTab },
  { id: 'settle-up', label: 'Settle up', Panel: SettleUpTab },
];

export function GroupPage() {
  const { groupId } = useParams();
  const group = useGroup(groupId);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTab = TABS.find((tab) => tab.id === searchParams.get('tab')) ?? TABS[0];

  if (group.isPending) {
    return <PageSpinner label="Loading group" />;
  }
  if (group.isError) {
    return (
      <div className="space-y-6">
        <BackToGroups />
        <QueryError error={group.error} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <BackToGroups />
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{group.data.name}</h1>
      </header>
      <MembersPanel group={group.data} />
      <div>
        <Tabs
          label="Group sections"
          tabs={TABS}
          selected={selectedTab.id}
          onSelect={(tab) => setSearchParams({ tab })}
        />
        <TabPanel id={selectedTab.id}>
          <selectedTab.Panel group={group.data} />
        </TabPanel>
      </div>
    </div>
  );
}

function BackToGroups() {
  return (
    <Link to={HOME_PATH} className="text-sm font-medium text-teal-700 hover:underline">
      All groups
    </Link>
  );
}
