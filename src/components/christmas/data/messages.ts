export interface HolidayMessages {
  dateLabel: string;
  title: string;
  subtitle: string;
  blessing: string;
  footerLine: string;
  loadingLine: string;
  hintLine: string;
  gateKicker: string;
  gateTitle: string;
  gateSubtitle: string;
  gateButton: string;
  gateError: string;
  gateLaunching: string;
}

/**
 * Editable romantic copy configuration.
 * Customize any text here without touching the 3D scene or UI components.
 */
export const HOLIDAY_MESSAGES: HolidayMessages = {
  dateLabel: 'December 25',
  title: 'Merry Christmas',
  subtitle: 'To My Favorite Person',
  blessing:
    'This Christmas, I want to give you a little universe made of our memories.',
  footerLine: 'Every light reminds me of a moment with you.',
  loadingLine: 'Gathering starlight for our memories...',
  hintLine: 'Touch any glowing star on the tree to open a memory',
  gateKicker: 'Twin Star Astrolabe',
  gateTitle: 'A Secret Sky for Two',
  gateSubtitle: 'Align our two birthday stars to awaken the Christmas memory tree.',
  gateButton: 'Ignite Our Stars',
  gateError: 'The two stars have not aligned yet — try both of our birthdays.',
  gateLaunching: 'Two starbeams rising into our winter night...',
};

