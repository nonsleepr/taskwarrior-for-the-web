import { TASKWARRIOR_DATE_REGEX, TASKWARRIOR_DATE_FORMAT_REGEX } from '../constants';

export function formatTaskDate(isoString: string): string {
    if (!isoString) return '-';
    // Taskwarrior ISO strings are like "20230103T152454Z"
    // JS Date constructor handles standard ISO 8601 "2023-01-03T15:24:54Z"
    // We need to format it if it's the compact format
    let dateStr = isoString;
    if (TASKWARRIOR_DATE_REGEX.test(isoString)) {
        dateStr = isoString.replace(TASKWARRIOR_DATE_FORMAT_REGEX, '$1-$2-$3T$4:$5:$6Z');
    }
    
    try {
        const date = new Date(dateStr);
        return date.toLocaleString();
    } catch (e) {
        return isoString;
    }
}

export function parseTaskDate(isoString: string): Date | null {
    if (!isoString) return null;
    let dateStr = isoString;
    if (TASKWARRIOR_DATE_REGEX.test(isoString)) {
        dateStr = isoString.replace(TASKWARRIOR_DATE_FORMAT_REGEX, '$1-$2-$3T$4:$5:$6Z');
    }
    const date = new Date(dateStr);
    return isNaN(date.getTime()) ? null : date;
}

export function formatDateForInput(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const formatted = dateStr.replace(TASKWARRIOR_DATE_FORMAT_REGEX, '$1-$2-$3');
    return formatted;
  } catch (e) {
    return '';
  }
}

export function formatDateForDisplay(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const date = new Date(dateStr.replace(TASKWARRIOR_DATE_FORMAT_REGEX, '$1-$2-$3T$4:$5:$6Z'));
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch (e) {
    return '-';
  }
}

export function getUrgencyColor(urgency: number): string {
    // Dynamic gradient from Red (High Urgency) to Blue (Low Urgency)
    // Max urgency 10, Min urgency 0
    
    const maxUrgency = 10;
    const minUrgency = 0;
    
    // Clamp urgency between 0 and 10 for color calculation
    const clampedUrgency = Math.max(minUrgency, Math.min(maxUrgency, urgency));
    
    // Calculate percentage (0 to 1)
    // High urgency (10) -> 100% (Red)
    // Low urgency (0) -> 0% (Blue)
    const ratio = clampedUrgency / (maxUrgency - minUrgency);
    
    // Interpolate between Blue (#3b82f6) and Red (#ef4444)
    // Red: 239, 68, 68
    // Blue: 59, 130, 246
    
    const r = Math.round(59 + (239 - 59) * ratio);
    const g = Math.round(130 + (68 - 130) * ratio);
    const b = Math.round(246 + (68 - 246) * ratio);
    
    return `linear-gradient(135deg, rgb(${r},${g},${b}), rgb(${Math.max(0, r-20)},${Math.max(0, g-20)},${Math.max(0, b-20)}))`;
}

export function getDueDateStatus(due: string): { colorClass: string; icon: string; label: string } {
    const date = parseTaskDate(due);
    if (!date) return { colorClass: 'bg-gray-100 text-gray-600', icon: '', label: '' };
    
    const now = new Date();
    const diffTime = date.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    let colorClass = 'bg-gray-100 text-gray-600';
    let icon = '📅';
    
    if (diffTime < 0) {
        // Overdue
        colorClass = 'bg-red-50 text-red-600 border border-red-200';
        icon = '⚠️';
    } else if (diffDays <= 1) {
        // Due today/tomorrow
        colorClass = 'bg-orange-50 text-orange-600 border border-orange-200';
    } else if (diffDays <= 7) {
        // Due this week
        colorClass = 'bg-blue-50 text-blue-600 border border-blue-200';
    }
    
    return {
        colorClass,
        icon,
        label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    };
}