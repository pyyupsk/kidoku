// The website shows these too.
export const createTexts = (minutes: number) => ({
  wait: 'One moment, please. A person will answer you here.',
  unreachable: 'Sorry, I cannot reach our staff right now. Please try again later.',
  label: 'Wants to talk to a person',
  message: 'Message',
  note: `The bot is off here for ${minutes} minutes. Start it when you finish.`,
  resumeButton: 'Start the bot',
  pauseButton: 'Keep it off',
  resumed: 'The bot answers this customer again.',
  paused: `The bot stays off for ${minutes} more minutes.`,
});
