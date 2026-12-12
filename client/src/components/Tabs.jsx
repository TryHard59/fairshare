const NEXT_KEYS = { ArrowRight: 1, ArrowLeft: -1 };

export function tabId(id) {
  return `tab-${id}`;
}

export function panelId(id) {
  return `panel-${id}`;
}

/**
 * A tab bar following the ARIA tabs pattern: only the selected tab is in the tab order, and
 * the arrow keys move between tabs.
 */
export function Tabs({ label, tabs, selected, onSelect }) {
  function handleKeyDown(event) {
    const step = NEXT_KEYS[event.key];
    if (step === undefined) {
      return;
    }
    event.preventDefault();
    const current = tabs.findIndex((tab) => tab.id === selected);
    const next = tabs[(current + step + tabs.length) % tabs.length];
    onSelect(next.id);
    document.getElementById(tabId(next.id)).focus();
  }

  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-stone-200">
      {tabs.map((tab) => {
        const isSelected = tab.id === selected;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={tabId(tab.id)}
            aria-selected={isSelected}
            aria-controls={panelId(tab.id)}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={handleKeyDown}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-teal-700 ${
              isSelected
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-stone-600 hover:text-stone-900'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ id, children }) {
  return (
    <div role="tabpanel" id={panelId(id)} aria-labelledby={tabId(id)} className="pt-6">
      {children}
    </div>
  );
}
