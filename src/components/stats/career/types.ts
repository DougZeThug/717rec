type CareerSortDirection = 'asc' | 'desc';

export interface CareerSortOptions {
  field: string;
  direction: CareerSortDirection;
}

/**
 * The narrowest this table can be drawn without overlap: the fixed columns
 * in CareerRankingsDesktopView (# 40, Power 86, Record 88, Win % 74, Games 96, GW % 74, Playoff 82,
 * Titles 92, SOS 76 = 708px) plus the Team column's 150px minimum. With less
 * room, CareerRankingsTable shows the cards instead. Change it with the widths.
 */
export const CAREER_TABLE_MIN_WIDTH = 858;
