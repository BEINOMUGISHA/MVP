/** The public viewing steps shown on the website and in the native app. */
export interface ViewingJourneyStep {
  icon: 'search' | 'calendar' | 'wallet' | 'key';
  title: string;
  description: string;
}

export const VIEWING_JOURNEY_STEPS: readonly ViewingJourneyStep[] = [
  {
    icon: 'search',
    title: 'Find a property',
    description:
      'Search every listing without an account. Filter by district, area, type and budget, and browse the photographs and videos.',
  },
  {
    icon: 'calendar',
    title: 'Choose a slot',
    description:
      'Pick a real time the agent has open. Nothing is lost in a message thread, and no slot that somebody else has taken is ever offered.',
  },
  {
    icon: 'wallet',
    title: 'Pay and unlock',
    description:
      'Where the agency charges an arrangement fee, pay it by mobile money — it is shown on the listing before you commit. The address opens the moment it clears.',
  },
  {
    icon: 'key',
    title: 'Turn up and look',
    description:
      'You get a reference code and turn-by-turn directions to the door. No registration, no paperwork to sign in advance, no deposit.',
  },
];
