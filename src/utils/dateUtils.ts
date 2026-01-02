/**
 * Format a date to YYYY-MM-DD string using LOCAL timezone (not UTC)
 * This prevents timezone shifts that cause dates to appear off by one day
 */
export const formatLocalDate = (date: Date | string): string => {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Format a date string (YYYY-MM-DD) to a Date object in local timezone
 * Used for completion_date which is already a date string
 */
export const parseLocalDate = (dateString: string): Date => {
  // Parse YYYY-MM-DD as local date (not UTC)
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
};

