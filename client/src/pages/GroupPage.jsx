import { Link, useParams, useSearchParams } from 'react-router';
import { useGroup } from '../api/groups.js';
import { ExpensesTab } from '../components/ExpensesTab.jsx';
import { MembersPanel } from '../components/MembersPanel.jsx';
import { QueryError } from '../components/QueryError.jsx';
import { PageSpinner } from '../components/Spinner.jsx';
import { TabPanel, Tabs } from '../components/Tabs.jsx';
import { HOME_PATH } from '../lib/destinations.js';

const TABS = [{ id: 'expenses', label: 'Expenses' }];

export function GroupPage() {
  const { groupId } = useParams();
  const group = useGroup(groupId);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTab = TABS.find((tab) => tab.id === searchParams.get('tab'))?.id ?? TABS[0].id;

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
          selected={selectedTab}
          onSelect={(tab) => setSearchParams({ tab })}
        />
        <TabPanel id={selectedTab}>
          {selectedTab === 'expenses' ? <ExpensesTab group={group.data} /> : null}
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
