/**
 * A bracket name as people read it: "Rec Fall2026" becomes "Rec Fall 2026". The
 * season part is stored without a space on some brackets. Display only: admin
 * dialogs keep the stored name.
 */
export const formatBracketName = (name: string): string =>
  name.replace(/([a-z])(\d{4})(?!\d)/giu, '$1 $2');
