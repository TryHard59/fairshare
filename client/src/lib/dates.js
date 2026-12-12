// Expense dates are calendar days stored as midnight UTC, so they are formatted in UTC to show
// the same day wherever the reader is.
const calendarDay = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatCalendarDay(isoTimestamp) {
  return calendarDay.format(new Date(isoTimestamp));
}

/** The calendar day an expense dated midnight UTC falls on, as a date input expects it. */
export function toDateInput(isoTimestamp) {
  return isoTimestamp.slice(0, 10);
}

/** Today in the person's own time zone, which is the day they would say they spent money. */
export function todayAsDateInput() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const moment = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** A recorded instant, such as when a payment was made, in the reader's own time zone. */
export function formatMoment(isoTimestamp) {
  return moment.format(new Date(isoTimestamp));
}
